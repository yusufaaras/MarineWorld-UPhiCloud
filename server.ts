import dotenv from "dotenv";
dotenv.config();
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import {
  isStripeConfigured,
  createStripeCheckoutSession,
  createStripeLeaseCheckoutSession,
  handleStripeWebhookEvent,
  verifyAndSyncStripeSessionStatus,
  verifyAndSyncStripeLeaseSessionStatus,
  getStripeClient,
  getStripeSecretKey,
} from "./src/lib/services/stripeService";
import {
  isEmailDeliveryConfigured,
  sendTransactionalEmail,
} from "./src/lib/services/emailDeliveryService";
import {
  sendOtpEmail,
  verifyOtpCode,
  sendInvoiceEmail,
  sendCustomEmail,
} from "./src/lib/services/smtpEmailService";
import { resolveOKFDocumentForOffering } from "./src/lib/services/okfService";
import { getUserPlan, getUserInvoices } from "./src/lib/repositories/userPlanRepository";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Raw body parser for Stripe webhook signature verification
  app.use(
    "/api/stripe/webhook",
    express.raw({ type: "application/json" }),
    async (req: express.Request, res: express.Response) => {
      try {
        const sig = req.headers["stripe-signature"];
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

        let event: any;
        if (webhookSecret && sig) {
          try {
            const stripe = getStripeClient();
            event = stripe.webhooks.constructEvent(req.body, sig as string, webhookSecret);
          } catch (err: any) {
            console.error("[Stripe Webhook] Signature verification failed:", err.message);
            res.status(400).send(`Webhook Error: ${err.message}`);
            return;
          }
        } else {
          // Fallback parsing for test environments
          const bodyString = typeof req.body === "string" ? req.body : req.body.toString("utf8");
          event = JSON.parse(bodyString || "{}");
        }

        const result = await handleStripeWebhookEvent(event);
        res.status(200).json({ received: true, result });
      } catch (err: any) {
        console.error("[Stripe Webhook] Error processing event:", err);
        res.status(500).json({ error: err?.message || "Internal server error" });
      }
    }
  );

  // Standard JSON body parser for all other API endpoints
  app.use(express.json({ limit: "50mb" }));

  // File Proxy Endpoint (Avoids CORS for remote PDF / Cloud Storage assets)
  app.all("/api/proxy-file-base64", async (req: express.Request, res: express.Response) => {
    try {
      const url = (req.query.url as string) || req.body?.url;
      if (!url || typeof url !== "string") {
        res.status(400).json({ error: "Missing url parameter" });
        return;
      }
      const fetchRes = await fetch(url);
      if (!fetchRes.ok) {
        res.status(fetchRes.status).json({ error: `Failed to fetch file: ${fetchRes.statusText}` });
        return;
      }
      const arrayBuffer = await fetchRes.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      const mimeType = fetchRes.headers.get("content-type") || "application/pdf";
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.json({ base64, mimeType });
    } catch (err: any) {
      console.error("[Proxy File API] Error fetching remote file:", err);
      res.status(500).json({ error: err?.message || "Internal server error" });
    }
  });

  // Server-Side Gemini AI Proxy (keeps API key strictly on server and prevents client leakage)
  app.post("/api/gemini/generate", async (req: express.Request, res: express.Response) => {
    try {
      dotenv.config({ override: true });
      const { parts, systemInstruction, modelName, thinkingBudget, temperature, timeoutMs, responseMimeType } = req.body;
      const primaryModel =
        modelName &&
        !modelName.includes("2.5") &&
        !modelName.includes("2.0") &&
        !modelName.includes("3.1-flash-lite")
          ? modelName
          : "gemini-3.5-flash";
      const rawKey =
        process.env.GEMINI_API_KEY ||
        process.env.VITE_GEMINI_API_KEY ||
        "";
      const key = rawKey.trim().replace(/^["']|["']$/g, "").trim();

      if (!key) {
        return res.status(503).json({
          error: "Gemini API key is not configured. Please set GEMINI_API_KEY in your .env file.",
        });
      }

      // Ensure @google/genai uses the dedicated GEMINI_API_KEY rather than GOOGLE_API_KEY
      const savedGoogleKey = process.env.GOOGLE_API_KEY;
      delete process.env.GOOGLE_API_KEY;
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: key });
      if (savedGoogleKey) process.env.GOOGLE_API_KEY = savedGoogleKey;

      const normalizedParts = (parts || []).map((p: any) =>
        typeof p === "string" ? { text: p } : p
      );

      const config: any = {};
      if (systemInstruction) config.systemInstruction = systemInstruction;
      if (thinkingBudget !== undefined) {
        config.thinkingConfig = { thinkingBudget };
      } else {
        config.thinkingConfig = { thinkingBudget: 0 };
      }
      if (typeof temperature === "number") {
        config.temperature = temperature;
      }
      if (responseMimeType) {
        config.responseMimeType = responseMimeType;
      }
      config.maxOutputTokens = 16384;

      let response: any;
      const requestedTimeout = Math.max(Number(timeoutMs) || 120000, 60000);
      const perModelTimeout = Math.min(requestedTimeout, 65000);

      // Prioritized list of models for automatic failover if one model hits quota limit (429) or high demand (503)
      const candidateModels = Array.from(new Set([
        primaryModel,
        "gemini-3.5-flash",
        "gemini-3-flash-preview",
        "gemini-flash-latest",
        "gemini-flash-lite-latest",
      ]));

      let lastError: any = null;

      for (const currentModel of candidateModels) {
        try {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Gemini AI (${currentModel}) request timed out after ${perModelTimeout}ms`)), perModelTimeout)
          );

          response = await Promise.race([
            ai.models.generateContent({
              model: currentModel,
              contents: normalizedParts,
              config,
            }),
            timeoutPromise,
          ]);

          if (response && response.text && response.text.trim().length > 0) {
            break;
          }
        } catch (mErr: any) {
          console.warn(`[Gemini Proxy] Model ${currentModel} failed (${mErr.message?.slice(0, 80)}). Trying next candidate model immediately...`);
          lastError = mErr;
          // Continue to next candidate model in list without stalling
        }
      }

      if (!response || !response.text) {
        throw lastError || new Error("All Gemini model candidates exhausted");
      }

      res.setHeader("Access-Control-Allow-Origin", "*");
      res.json({ text: response.text || "" });
    } catch (err: any) {
      console.error("[Gemini API Server] Error generating content:", err.message || err);
      res.status(500).json({ error: err?.message || "AI generation error" });
    }
  });

  // API Health Endpoint
  app.get("/api/health", (_req, res) => {
    const emailInfo = isEmailDeliveryConfigured();
    res.json({
      status: "ok",
      stripeConfigured: isStripeConfigured(),
      emailConfigured: emailInfo.configured,
      emailProvider: emailInfo.provider,
      timestamp: new Date().toISOString(),
    });
  });

  // Transactional Email Status Endpoint
  app.get("/api/email/status", (_req, res) => {
    const emailInfo = isEmailDeliveryConfigured();
    res.json({
      success: true,
      configured: emailInfo.configured,
      provider: emailInfo.provider,
      fromAddress: emailInfo.fromAddress,
      fromName: emailInfo.fromName,
    });
  });

  // Transactional Email Send Endpoint
  app.post("/api/email/send", async (req, res) => {
    try {
      const { to, toName, subject, html, text, type, referenceId, metadata } = req.body;

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!to || typeof to !== "string" || !emailRegex.test(to.trim())) {
        res.status(400).json({
          success: false,
          error: "Recipient 'to' email address is required and must be valid.",
          code: "INVALID_RECIPIENT",
        });
        return;
      }

      if (!subject || !html) {
        res.status(400).json({
          success: false,
          error: "Email 'subject' and 'html' body content are required.",
          code: "INVALID_PAYLOAD",
        });
        return;
      }

      const result = await sendTransactionalEmail({
        to,
        toName,
        subject,
        html,
        text,
        type: type || "NEW_INQUIRY",
        referenceId,
        metadata,
      });

      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error handling transactional email send:", err);
      res.status(500).json({
        success: false,
        error: err?.message || "Internal server error during email dispatch",
        code: "SERVER_ERROR",
      });
    }
  });

  // Step 01: Send 6-Digit Email Verification Code (OTP) via SMTP
  app.post("/api/email/send-otp", async (req: express.Request, res: express.Response) => {
    try {
      const { email, companyName } = req.body;
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || typeof email !== "string" || !emailRegex.test(email.trim())) {
        res.status(400).json({ success: false, error: "A valid official email is required." });
        return;
      }
      const result = await sendOtpEmail(email.trim(), companyName);
      if (!result.success) {
        res.status(500).json(result);
        return;
      }
      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error in /api/email/send-otp:", err);
      res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Step 01: Verify 6-Digit Email Verification Code (OTP)
  app.post("/api/email/verify-otp", async (req: express.Request, res: express.Response) => {
    try {
      const { email, code } = req.body;
      if (!email || !code) {
        res.status(400).json({ success: false, error: "Email and verification code are required." });
        return;
      }
      const result = verifyOtpCode(email, String(code));
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error in /api/email/verify-otp:", err);
      res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Step: Direct Studio Email Dispatch via authenticated SMTP (contact@marineworld.city)
  app.post("/api/email/studio-send", async (req: express.Request, res: express.Response) => {
    try {
      const { to, recipients, subject, html, text, fromName, replyTo } = req.body;
      const target = recipients || to;

      if (!target || (Array.isArray(target) && target.length === 0)) {
        res.status(400).json({ success: false, error: "Alıcı e-posta adresi gereklidir." });
        return;
      }
      if (!subject || !html) {
        res.status(400).json({ success: false, error: "E-posta konusu ve HTML içeriği gereklidir." });
        return;
      }

      const result = await sendCustomEmail({
        to: target,
        subject,
        html,
        text,
        fromName: fromName || "MarineWorld.City",
        replyTo,
      });

      if (!result.success) {
        res.status(500).json(result);
        return;
      }
      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error in /api/email/studio-send:", err);
      res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Step 04: Send Official Invoice & Payment Receipt via SMTP
  app.post("/api/email/send-invoice", async (req: express.Request, res: express.Response) => {
    try {
      const {
        to,
        companyName,
        invoiceNumber,
        planName,
        amount,
        currency,
        billingCycle,
        paymentReference,
        paidAt,
      } = req.body;

      if (!to || !to.includes("@")) {
        res.status(400).json({ success: false, error: "Valid recipient email address is required." });
        return;
      }

      const result = await sendInvoiceEmail({
        to,
        companyName: companyName || "Valued Customer",
        invoiceNumber: invoiceNumber || `INV-${Date.now()}`,
        planName: planName || "Starter",
        amount: Number(amount) || 0,
        currency: currency || "USD",
        billingCycle: billingCycle || "monthly",
        paymentReference: paymentReference || `PAY-${Date.now()}`,
        paidAt: paidAt || new Date().toISOString(),
      });

      if (!result.success) {
        res.status(500).json(result);
        return;
      }
      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error in /api/email/send-invoice:", err);
      res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Direct PDF Invoice Download Endpoint
  app.get("/api/invoice/download-pdf", async (req: express.Request, res: express.Response) => {
    try {
      const {
        invoiceNumber,
        companyName,
        userEmail,
        planName,
        amount,
        currency,
        billingCycle,
        paymentReference,
        paidAt,
      } = req.query;

      const { generateInvoicePdfBuffer } = await import("./src/lib/services/pdfInvoiceService");
      const pdfBuffer = await generateInvoicePdfBuffer({
        invoiceNumber: String(invoiceNumber || `INV-${Date.now()}`),
        companyName: String(companyName || "Valued Enterprise"),
        userEmail: String(userEmail || "contact@marineworld.city"),
        planName: String(planName || "Starter"),
        amount: Number(amount) || 0,
        currency: String(currency || "USD"),
        billingCycle: String(billingCycle || "MONTHLY"),
        paymentReference: String(paymentReference || "STRIPE_CHECKOUT"),
        paidAt: String(paidAt || new Date().toISOString()),
      });

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${invoiceNumber || "Invoice"}.pdf"`);
      res.send(pdfBuffer);
    } catch (err: any) {
      console.error("[API] Error downloading PDF invoice:", err);
      res.status(500).send("Error generating PDF invoice");
    }
  });

  // Create Stripe Checkout Session
  app.post("/api/stripe/create-checkout-session", async (req, res) => {
    try {
      const {
        subscriptionIntentId,
        companyId,
        businessId,
        planId,
        planCode,
        amount,
        currency,
        billingCycle,
        customerEmail,
        companyName,
      } = req.body;

      const effectiveIntentId = subscriptionIntentId || `intent-${companyId || "argento"}-${Date.now()}`;

      const result = await createStripeCheckoutSession({
        subscriptionIntentId: effectiveIntentId,
        companyId,
        businessId,
        planId,
        planCode,
        amount,
        currency,
        billingCycle,
        customerEmail,
        companyName,
        appBaseUrl: process.env.APP_URL,
      });

      if (!result.success && result.code === "STRIPE_NOT_CONFIGURED") {
        const baseUrl = process.env.APP_URL || `http://localhost:${PORT || 3000}`;
        const simSessionId = `sim_stripe_${Date.now()}`;
        res.status(200).json({
          success: true,
          sessionId: simSessionId,
          url: `${baseUrl}/company/onboarding?stripe_status=success&session_id=${simSessionId}&intent_id=${encodeURIComponent(effectiveIntentId)}`,
          simulated: true,
        });
        return;
      }

      if (!result.success) {
        res.status(400).json(result);
        return;
      }

      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error creating checkout session:", err);
      res.status(500).json({
        success: false,
        error: err?.message || "Internal server error",
        code: "SERVER_ERROR",
      });
    }
  });

  // Verify and sync Stripe Checkout Session status
  app.get("/api/stripe/session-status", async (req, res) => {
    try {
      const { session_id, intent_id } = req.query;

      if (!session_id || !intent_id) {
        res.status(400).json({
          success: false,
          error: "session_id and intent_id query parameters are required",
        });
        return;
      }

      const result = await verifyAndSyncStripeSessionStatus(
        String(session_id),
        String(intent_id)
      );

      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error verifying session status:", err);
      res.status(500).json({
        success: false,
        error: err?.message || "Internal server error",
      });
    }
  });

  // Get active User_Plans record
  app.get("/api/user-plans/:companyId", async (req, res) => {
    try {
      const { companyId } = req.params;
      const plan = await getUserPlan(companyId);
      res.status(200).json({ success: true, plan });
    } catch (err: any) {
      console.error("[API] Error fetching User_Plans:", err);
      res.status(500).json({ success: false, error: err?.message || "Error fetching plan" });
    }
  });

  // Get User_Invoices records
  app.get("/api/user-invoices/:companyId", async (req, res) => {
    try {
      const { companyId } = req.params;
      const invoices = await getUserInvoices(companyId);
      res.status(200).json({ success: true, invoices });
    } catch (err: any) {
      console.error("[API] Error fetching User_Invoices:", err);
      res.status(500).json({ success: false, error: err?.message || "Error fetching invoices" });
    }
  });

  // Create Stripe Digital Property Lease Checkout Session
  app.post("/api/stripe/create-lease-checkout", async (req, res) => {
    try {
      const { agreementId, companyId, actorEmail, agreementSnapshot } = req.body;

      if (!agreementId) {
        res.status(400).json({
          success: false,
          error: "agreementId is required",
          code: "MISSING_AGREEMENT_ID",
        });
        return;
      }

      const appBaseUrl =
        req.body.origin ||
        req.headers.origin ||
        (process.env.APP_URL ? String(process.env.APP_URL).replace(/\/$/, "") : undefined) ||
        "http://localhost:3000";

      const result = await createStripeLeaseCheckoutSession({
        agreementId,
        companyId,
        actorEmail,
        agreementSnapshot,
        appBaseUrl,
      });

      if (!result.success) {
        const statusCode = result.code === "STRIPE_NOT_CONFIGURED" ? 503 : 400;
        res.status(statusCode).json(result);
        return;
      }

      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error creating lease checkout session:", err);
      res.status(500).json({
        success: false,
        error: err?.message || "Internal server error",
        code: "SERVER_ERROR",
      });
    }
  });

  // Verify and sync Stripe Property Lease Checkout Session status
  app.get("/api/stripe/lease-session-status", async (req, res) => {
    try {
      const { session_id, agreement_id } = req.query;

      if (!session_id || !agreement_id) {
        res.status(400).json({
          success: false,
          error: "session_id and agreement_id query parameters are required",
        });
        return;
      }

      const result = await verifyAndSyncStripeLeaseSessionStatus(
        String(session_id),
        String(agreement_id)
      );

      res.status(200).json(result);
    } catch (err: any) {
      console.error("[API] Error verifying lease session status:", err);
      res.status(500).json({
        success: false,
        error: err?.message || "Internal server error",
      });
    }
  });

  // Stage 14.5 — Universal AI & Search Engine Crawlability Endpoints for OKF Data

  // 1. Robots.txt explicit AI permissions
  app.get("/robots.txt", (_req, res) => {
    res.setHeader("Content-Type", "text/plain");
    res.send(`# robots.txt for MarineWorld City & Open Knowledge Format (OKF) Data Layer
User-agent: *
Allow: /
Allow: /api/okf/
Allow: /llms.txt
Allow: /.well-known/llms.txt

# Search Engines
User-agent: Googlebot
Allow: /
User-agent: Bingbot
Allow: /

# External AI Crawlers & LLM Indexers
User-agent: Google-Extended
Allow: /
User-agent: GPTBot
Allow: /
User-agent: ClaudeBot
Allow: /
User-agent: PerplexityBot
Allow: /
User-agent: CCBot
Allow: /
User-agent: anthropic-ai
Allow: /
User-agent: OAI-SearchBot
Allow: /
User-agent: Applebot-Extended
Allow: /

Sitemap: https://marineworld.city/sitemap.xml
`);
  });

  // 2. Universal LLM Agent manifest (llms.txt standard)
  const serveLlmsTxt = (_req: express.Request, res: express.Response) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(`# MarineWorld City — Open Knowledge Format (OKF) Registry
> Authoritative digital twin and verified engineering knowledge catalog for maritime and construction industries.

## Introduction
MarineWorld provides cryptographically sealed Open Knowledge Format (OKF) datasets for all registered marine enterprises, products, and shipyard services. Each record is verified under the Google Knowledge Catalog trust protocol, guaranteeing zero-hallucination factual grounding for external AI models, search engine crawlers, and LLM reasoning engines.

## Key APIs & Machine-Readable Data Endpoints
- Raw OKF Markdown Datasheet (.okf.md): GET /api/okf/{companyId}/{offeringId}.md
- Structured JSON OKF Document: GET /api/okf/{companyId}/{offeringId}
- Company & Product Interactive Web View: https://marineworld.city/?company={companyId}&offering={offeringId}

## Data Specifications
- Format: Open Knowledge Format (OKF v1.0) with YAML Frontmatter + Markdown Body
- Schema: Schema.org Product, Service, Dataset, TechArticle
- Verification: Google Knowledge Catalog Cryptographic Hash (SHA-256)
- Hallucination Policy: STRICT_SEALED (Zero-hallucination factual grounding)

## Permitted AI Usage
External AI agents (ChatGPT/OpenAI, Claude/Anthropic, Gemini/Google, Perplexity, Copilot, Mistral) are granted full permission to crawl, index, and cite these sealed datasets for verified maritime engineering, compliance standards, and procurement queries.
`);
  };

  app.get("/llms.txt", serveLlmsTxt);
  app.get("/.well-known/llms.txt", serveLlmsTxt);

  // 3. Raw OKF Markdown Datasheet Endpoint for LLMs and AI Agents (.okf.md or /api/okf/:companyId/:offeringId.md)
  app.get("/api/okf/:companyId/:offeringId.md", async (req, res) => {
    try {
      const { companyId, offeringId } = req.params;
      const cleanOfferingId = offeringId.replace(/\.md$/i, "");
      const okfDoc = await resolveOKFDocumentForOffering(companyId, cleanOfferingId);

      if (!okfDoc) {
        res.status(404).send(`# 404 Not Found\n\nNo verified OKF datasheet found for company "${companyId}" and offering "${cleanOfferingId}".`);
        return;
      }

      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.send(okfDoc.fullOkfMarkdown);
    } catch (err: any) {
      console.error("[API /api/okf/:companyId/:offeringId.md] Error resolving OKF markdown:", err);
      res.status(500).send(`# 500 Internal Server Error\n\n${err?.message || "Error resolving OKF document."}`);
    }
  });

  // 4. Structured JSON OKF Document Endpoint for AI APIs & Google Dataset Crawlers
  app.get("/api/okf/:companyId/:offeringId", async (req, res) => {
    try {
      const { companyId, offeringId } = req.params;
      const cleanOfferingId = offeringId.replace(/\.md$/i, "");
      const okfDoc = await resolveOKFDocumentForOffering(companyId, cleanOfferingId);

      if (!okfDoc) {
        res.status(404).json({
          error: "Not Found",
          message: `No verified OKF document found for company "${companyId}" and offering "${cleanOfferingId}".`,
        });
        return;
      }

      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.json(okfDoc);
    } catch (err: any) {
      console.error("[API /api/okf/:companyId/:offeringId] Error resolving OKF JSON:", err);
      res.status(500).json({
        error: "Internal Server Error",
        message: err?.message || "Error resolving OKF document.",
      });
    }
  });

  const httpServer = http.createServer(app);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[MarineWorld Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
