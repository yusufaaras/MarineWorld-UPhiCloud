import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';

function fileProxyPlugin(): Plugin {
  return {
    name: 'file-proxy-plugin',
    configureServer(server) {
      server.middlewares.use('/api/proxy-file-base64', async (req, res) => {
        try {
          const parsedUrl = new URL(req.url || '', 'http://localhost:3000');
          let targetUrl = parsedUrl.searchParams.get('url');

          if (!targetUrl && req.method === 'POST') {
            const body = await new Promise<string>((resolve) => {
              let b = '';
              req.on('data', chunk => { b += chunk; });
              req.on('end', () => resolve(b));
              req.on('error', () => resolve(''));
            });
            const json = JSON.parse(body || '{}');
            targetUrl = json.url;
          }

          if (!targetUrl) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Missing url query param or body' }));
            return;
          }

          const fetchRes = await fetch(targetUrl);
          if (!fetchRes.ok) {
            res.statusCode = fetchRes.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: `Failed to fetch: ${fetchRes.statusText}` }));
            return;
          }

          const buffer = await fetchRes.arrayBuffer();
          const base64 = Buffer.from(buffer).toString('base64');
          const mimeType = fetchRes.headers.get('content-type') || 'application/pdf';
          
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ base64, mimeType }));
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message || 'Proxy error' }));
        }
      });
    },
  };
}

function invoicePdfPlugin(): Plugin {
  return {
    name: 'invoice-pdf-plugin',
    configureServer(server) {
      server.middlewares.use('/api/invoice/download-pdf', async (req, res) => {
        try {
          const parsedUrl = new URL(req.url || '', 'http://localhost:3000');
          const invoiceNumber = parsedUrl.searchParams.get('invoiceNumber') || `INV-${Date.now()}`;
          const companyName = parsedUrl.searchParams.get('companyName') || 'Valued Enterprise';
          const userEmail = parsedUrl.searchParams.get('userEmail') || 'contact@marineworld.city';
          const planName = parsedUrl.searchParams.get('planName') || 'Starter';
          const amount = Number(parsedUrl.searchParams.get('amount')) || 0;
          const currency = parsedUrl.searchParams.get('currency') || 'USD';
          const billingCycle = parsedUrl.searchParams.get('billingCycle') || 'MONTHLY';
          const paymentReference = parsedUrl.searchParams.get('paymentReference') || 'STRIPE_CHECKOUT';
          const paidAt = parsedUrl.searchParams.get('paidAt') || new Date().toISOString();

          const { generateInvoicePdfBuffer } = await import('./src/lib/services/pdfInvoiceService');
          const pdfBuffer = await generateInvoicePdfBuffer({
            invoiceNumber,
            companyName,
            userEmail,
            planName,
            amount,
            currency,
            billingCycle,
            paymentReference,
            paidAt,
          });

          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber}.pdf"`);
          res.end(pdfBuffer);
        } catch (err: any) {
          console.error('[Vite Invoice PDF Middleware Error]:', err);
          res.statusCode = 500;
          res.end('Error generating PDF invoice');
        }
      });
    },
  };
}

function sendInvoiceEmailPlugin(): Plugin {
  return {
    name: 'send-invoice-email-plugin',
    configureServer(server) {
      server.middlewares.use('/api/email/send-invoice', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }

        try {
          const body = await new Promise<string>((resolve) => {
            let b = '';
            req.on('data', chunk => { b += chunk; });
            req.on('end', () => resolve(b));
            req.on('error', () => resolve(''));
          });
          const payload = JSON.parse(body || '{}');

          let result = { success: true };
          try {
            const { sendInvoiceEmail } = await import('./src/lib/services/smtpEmailService');
            result = await sendInvoiceEmail(payload);
          } catch (sendErr: any) {
            console.warn('[Vite Send Invoice Email Warning]:', sendErr?.message || sendErr);
          }

          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 200;
          res.end(JSON.stringify(result));
        } catch (err: any) {
          console.error('[Vite Send Invoice Email Middleware Error]:', err);
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 200;
          res.end(JSON.stringify({ success: false, error: err?.message || 'Invoice email dispatch error' }));
        }
      });
    },
  };
}

function otpEmailPlugin(): Plugin {
  return {
    name: 'otp-email-plugin',
    configureServer(server) {
      server.middlewares.use('/api/email/send-otp', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: false, error: 'Method Not Allowed' }));
          return;
        }
        try {
          const body = await new Promise<string>((resolve) => {
            let b = '';
            req.on('data', chunk => { b += chunk; });
            req.on('end', () => resolve(b));
            req.on('error', () => resolve(''));
          });
          const { email, companyName } = JSON.parse(body || '{}');
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!email || typeof email !== 'string' || !emailRegex.test(email.trim())) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'A valid official email is required.' }));
            return;
          }
          const { sendOtpEmail } = await import('./src/lib/services/smtpEmailService');
          const result = await sendOtpEmail(email.trim(), companyName);
          res.statusCode = result.success ? 200 : 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result));
        } catch (err: any) {
          console.error('[Vite Send OTP Middleware Error]:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: false, error: err?.message || 'Internal server error' }));
        }
      });

      server.middlewares.use('/api/email/verify-otp', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: false, error: 'Method Not Allowed' }));
          return;
        }
        try {
          const body = await new Promise<string>((resolve) => {
            let b = '';
            req.on('data', chunk => { b += chunk; });
            req.on('end', () => resolve(b));
            req.on('error', () => resolve(''));
          });
          const { email, code } = JSON.parse(body || '{}');
          if (!email || !code) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'Email and verification code are required.' }));
            return;
          }
          const { verifyOtpCode } = await import('./src/lib/services/smtpEmailService');
          const result = verifyOtpCode(email, String(code));
          res.statusCode = result.success ? 200 : 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result));
        } catch (err: any) {
          console.error('[Vite Verify OTP Middleware Error]:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: false, error: err?.message || 'Internal server error' }));
        }
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), fileProxyPlugin(), invoicePdfPlugin(), sendInvoiceEmailPlugin(), otpEmailPlugin()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 3000,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
