import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApplication } from './server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const portFlagIndex = args.findIndex((arg) => arg === '--port' || arg.startsWith('--port='));
let cliPort = 0;
if (portFlagIndex >= 0) {
  const flag = args[portFlagIndex];
  cliPort = flag.includes('=') ? Number(flag.split('=')[1]) : Number(args[portFlagIndex + 1]);
}

const port = cliPort || Number(process.env.PORT || 3000);
const host = process.env.BIND_HOST || '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

const backend = await createApplication();
const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) {
    void backend.handleApi(req, res);
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.usercontent.goog"
  );
  next();
});

app.get('/logo.png', (_req, res) => {
  res.sendFile(path.join(here, 'public', 'logo.png'));
});

// Block direct unauthenticated access to legacy public html/js files when Vite publicDir is active
app.use((req, res, next) => {
  const blocked = new Set([
    '/login.html',
    '/login.js',
    '/manager.html',
    '/manager.js',
    '/session.js',
    '/account-admin.js',
  ]);
  const pathname = req.path;
  if (blocked.has(pathname)) {
    res.status(404).json({ error: 'Bulunamadı.' });
    return;
  }
  next();
});

if (!isProd) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distDir = path.join(here, 'dist');
  app.use(express.static(distDir, { index: false }));
  app.get('*', (_req, res) => {
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
      return;
    }
    res.status(404).send('Build output not found.');
  });
}

app.listen(port, host, () => {
  console.log(`MARINE EXCHANGE: http://${host}:${port} (${backend.origin})`);
  console.log(`İlk kurulum gerekiyorsa admin kodu: ${backend.bootstrapFile}`);
});
