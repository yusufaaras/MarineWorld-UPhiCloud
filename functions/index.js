const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const express = require("express");
const nodemailer = require("nodemailer");
const crypto = require("crypto");

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const app = express();

app.use(express.json({ limit: "20mb" }));

// CORS headers for safety (same-origin rewrites don't need it, but custom domains / admin might)
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

function getTransporter() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = process.env.SMTP_USER || "contact@marineworld.city";
  const pass = (process.env.SMTP_PASS || "").replace(/\s+/g, "");

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
}

function getOtpDocId(email) {
  return crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "marineworld-api",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/email/status", (_req, res) => {
  res.json({
    configured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
    fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "contact@marineworld.city",
  });
});

// Step 01: Send 6-Digit Email Verification Code (OTP) via SMTP + Firestore persistence
app.post("/api/email/send-otp", async (req, res) => {
  try {
    const { email, companyName } = req.body || {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== "string" || !emailRegex.test(email.trim())) {
      res.status(400).json({ success: false, error: "A valid official email is required." });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes TTL

    // Persist OTP in Firestore so verification works across serverless instances
    const docId = getOtpDocId(cleanEmail);
    await db.collection("email_otps").doc(docId).set({
      email: cleanEmail,
      code,
      expiresAt,
      attempts: 0,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    const displayName = companyName ? String(companyName).trim() : "Valued Member";
    const fromName = process.env.SMTP_FROM_NAME || "MarineWorld";
    const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "contact@marineworld.city";

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your MarineWorld Account</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f1f5f9; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" max-width="580" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 36px 40px; text-align: center;">
              <div style="display: inline-block; padding: 8px 18px; background: rgba(255,255,255,0.12); border-radius: 999px; margin-bottom: 12px; border: 1px solid rgba(255,255,255,0.2);">
                <span style="color: #60a5fa; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;">MARINEWORLD GLOBAL NETWORK</span>
              </div>
              <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Official Email Verification</h1>
              <p style="color: #cbd5e1; margin: 6px 0 0 0; font-size: 13px;">Complete your company onboarding verification</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 36px 40px;">
              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                Hello <strong>${displayName}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Thank you for initiating your corporate registration with MarineWorld. To authenticate your official company contact email and proceed to the digital identity step, please use the 6-digit verification code below:
              </p>
              <div style="background-color: #f8fafc; border: 2px dashed #93c5fd; border-radius: 14px; padding: 24px; text-align: center; margin: 28px 0;">
                <div style="font-size: 11px; font-weight: 700; color: #2563eb; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 8px;">Your One-Time Security Code</div>
                <div style="font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #1e3a8a; font-family: 'Courier New', Courier, monospace; line-height: 1;">
                  ${code}
                </div>
                <div style="font-size: 12px; color: #64748b; margin-top: 10px;">
                  Valid for <strong>10 minutes</strong>. Do not share this code with anyone.
                </div>
              </div>
              <div style="background-color: #eff6ff; border-left: 4px solid #2563eb; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px;">
                <p style="margin: 0; font-size: 12px; color: #1e40af; line-height: 1.5;">
                  <strong>Why verify?</strong> Email authentication protects your company identity, ensures sovereign governance compliance, and secures your MarineWorld portal access.
                </p>
              </div>
              <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
                If you did not request this verification, please disregard this message or contact our security desk at <a href="mailto:contact@marineworld.city" style="color: #2563eb; text-decoration: none;">contact@marineworld.city</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 24px 40px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; color: #64748b; font-weight: 600;">
                MarineWorld.City — Sovereign Digital Maritime Platform
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                © ${new Date().getFullYear()} MarineWorld. All rights reserved. Automated security notification.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: cleanEmail,
      subject: `${code} is your MarineWorld Verification Code`,
      html,
      text: `Your MarineWorld verification code is: ${code}. This code will expire in 10 minutes.`,
    });

    console.log(`[Functions SMTP] Verification OTP sent successfully to: ${cleanEmail}`);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("[Functions API] Error in /api/email/send-otp:", err);
    res.status(500).json({
      success: false,
      error: (err && err.message) || "Failed to send verification email.",
    });
  }
});

// Step 01: Verify 6-Digit Email Verification Code (OTP) from Firestore
app.post("/api/email/verify-otp", async (req, res) => {
  try {
    const { email, code } = req.body || {};
    if (!email || !code) {
      res.status(400).json({ success: false, error: "Email and verification code are required." });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanCode = String(code).trim();
    const docRef = db.collection("email_otps").doc(getOtpDocId(cleanEmail));
    const snap = await docRef.get();

    if (!snap.exists) {
      res.status(400).json({ success: false, error: "No verification code found. Please request a new code." });
      return;
    }

    const record = snap.data();
    if (Date.now() > record.expiresAt) {
      await docRef.delete();
      res.status(400).json({ success: false, error: "Verification code has expired. Please request a new code." });
      return;
    }

    if ((record.attempts || 0) >= 5) {
      await docRef.delete();
      res.status(400).json({ success: false, error: "Too many failed attempts. Please request a new code." });
      return;
    }

    if (record.code !== cleanCode) {
      await docRef.update({ attempts: admin.firestore.FieldValue.increment(1) });
      res.status(400).json({ success: false, error: "Invalid verification code. Please check and try again." });
      return;
    }

    await docRef.delete();
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("[Functions API] Error in /api/email/verify-otp:", err);
    res.status(500).json({
      success: false,
      error: (err && err.message) || "Internal server error",
    });
  }
});

// Invoice email endpoint
app.post("/api/email/send-invoice", async (req, res) => {
  try {
    const payload = req.body || {};
    const to = String(payload.to || "").trim().toLowerCase();
    if (!to || !to.includes("@")) {
      res.status(400).json({ success: false, error: "Invalid email address." });
      return;
    }

    const fromName = process.env.SMTP_FROM_NAME || "MarineWorld Billing";
    const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "contact@marineworld.city";
    const amount = Number(payload.amount || 0);
    const currency = String(payload.currency || "USD").toUpperCase();
    const formattedAmount = `${currency} ${amount.toFixed(2)}`;
    const companyName = payload.companyName || "Valued Enterprise";
    const invoiceNumber = payload.invoiceNumber || `INV-${Date.now()}`;
    const planName = payload.planName || "Enterprise";
    const billingCycle = String(payload.billingCycle || "MONTHLY").toUpperCase();
    const paymentReference = payload.paymentReference || "CONFIRMED";

    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: `Invoice & Payment Receipt for ${companyName} (${invoiceNumber})`,
      text: `Thank you for your payment! Invoice ${invoiceNumber} for ${planName} (${billingCycle}, ${formattedAmount}) has been confirmed. Reference: ${paymentReference}`,
      html: `<p>Thank you for your payment, <strong>${companyName}</strong>!</p><p>Invoice <strong>${invoiceNumber}</strong> for <strong>${planName}</strong> (${billingCycle} — ${formattedAmount}) has been confirmed.</p><p>Payment Reference: <code>${paymentReference}</code></p>`,
    });

    res.status(200).json({ success: true });
  } catch (err) {
    console.error("[Functions API] Error in /api/email/send-invoice:", err);
    res.status(500).json({ success: false, error: (err && err.message) || "Failed to send invoice email." });
  }
});

// Studio custom email endpoint
app.post("/api/email/studio-send", async (req, res) => {
  try {
    const { to, recipients, subject, html, text, fromName, replyTo } = req.body || {};
    const target = recipients || to;
    if (!target || !subject || (!html && !text)) {
      res.status(400).json({ success: false, error: "Missing recipient, subject, or message body." });
      return;
    }

    const rawList = Array.isArray(target) ? target : String(target).split(/[,;\n\r]+/);
    const cleanRecipients = rawList
      .map((e) => e.trim().toLowerCase())
      .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

    if (cleanRecipients.length === 0) {
      res.status(400).json({ success: false, error: "No valid recipient email addresses found." });
      return;
    }

    const resolvedFromName = fromName || process.env.SMTP_FROM_NAME || "MarineWorld.City";
    const resolvedFromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "contact@marineworld.city";

    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: `"${resolvedFromName}" <${resolvedFromEmail}>`,
      to: cleanRecipients.join(", "),
      subject,
      html: html || text,
      text: text || subject,
      replyTo: replyTo || resolvedFromEmail,
    });

    res.status(200).json({
      success: true,
      messageId: info.messageId,
      accepted: info.accepted || [],
      rejected: info.rejected || [],
    });
  } catch (err) {
    console.error("[Functions API] Error in /api/email/studio-send:", err);
    res.status(500).json({ success: false, error: (err && err.message) || "SMTP error" });
  }
});

// Remote file proxy endpoint (avoids CORS for Cloud Storage PDFs/assets)
app.all("/api/proxy-file-base64", async (req, res) => {
  try {
    const url = req.query.url || (req.body && req.body.url);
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
    res.json({ base64, mimeType });
  } catch (err) {
    console.error("[Functions API] Error in /api/proxy-file-base64:", err);
    res.status(500).json({ error: (err && err.message) || "Internal server error" });
  }
});

// ============================================================================
// DYNAMIC OPEN GRAPH (OG) RENDERER FOR /digital-id/:digitalId & /id/:digitalId
// Ensures WhatsApp / LinkedIn / iMessage / Slack previews display the EXACT
// Product/Company name, Digital ID, description, and cover image, while real
// browsers seamlessly boot the React SPA on /id/:digitalId.
// ============================================================================
let cachedSpaHtml = null;
let cachedSpaHtmlAt = 0;

function escapeHtmlAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function deriveDeterministicDigitalId(seed) {
  const cleanSeed = String(seed || "offering").trim().toLowerCase();
  let h1 = 2166136261;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < cleanSeed.length; i++) {
    const ch = cleanSeed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 2246822519);
  }
  const sixDigits = (Math.abs(h1 >>> 0) % 900000) + 100000;
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let keyPart = "";
  let v = Math.abs(h2 >>> 0);
  for (let i = 0; i < 5; i++) {
    keyPart += alphabet[v % alphabet.length];
    v = Math.floor(v / alphabet.length) ^ ((h1 >>> (i * 5)) & 0x1f);
  }
  return `mw-${sixDigits}-${keyPart}`;
}

function resolveDynamicVesselHeading(off, portParam) {
  let vesselType = (off && off.vesselType) || "";
  if (!vesselType && off) {
    const hay = `${off.category || ""} ${off.name || ""} ${off.shortDescription || ""}`.toLowerCase();
    if (/catamaran|katamaran|multihull/.test(hay)) vesselType = "CATAMARAN";
    else if (/sailing|yelkenli|sail\s*yacht|sloop|ketch|schooner/.test(hay)) vesselType = "SAILING_YACHT";
    else if (/motor\s*yacht|motoryat|superyacht|mega\s*yacht|flybridge|infynito|yacht/.test(hay)) vesselType = "MOTOR_YACHT";
    else if (/boat|tekne|bot|tender|rib|dayboat|speedboat|cruiser/.test(hay)) vesselType = "BOAT";
    else vesselType = "VESSEL";
  }
  const map = {
    MOTOR_YACHT: "MOTOR YACHT ID",
    SAILING_YACHT: "SAILING YACHT ID",
    CATAMARAN: "CATAMARAN ID",
    BOAT: "BOAT ID",
    VESSEL: "VESSEL ID",
  };
  const typeLabel = map[vesselType] || "VESSEL ID";
  const sanitizePort = (v) => {
    const s = String(v || "").split(",")[0].trim();
    if (!s || /^(\.+|-+|n\/?a|none|null|undefined|tbd|unknown)$/i.test(s)) return "";
    const letters = s.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, "");
    return letters.length >= 2 ? s : "";
  };
  const portLabel = (sanitizePort(off && off.registeredPort) || sanitizePort(portParam) || "BODRUM")
    .replace(/-/g, " ")
    .toUpperCase();
  return `${typeLabel} | ${portLabel}`;
}

async function getSpaIndexHtml() {
  if (cachedSpaHtml && Date.now() - cachedSpaHtmlAt < 60 * 1000) {
    return cachedSpaHtml;
  }
  try {
    const resp = await fetch("https://uphi-marineworld.web.app/index.html");
    if (resp.ok) {
      cachedSpaHtml = await resp.text();
      cachedSpaHtmlAt = Date.now();
      return cachedSpaHtml;
    }
  } catch (err) {
    console.warn("[Functions /id] Failed to fetch index.html:", err && err.message);
  }
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"UTF-8\"><title>MarineWorld.City</title></head><body><div id=\"root\"></div></body></html>";
}

function extractFirstImage(data) {
  if (!data) return "";
  const direct = data.coverImage || data.primaryImage || data.imageUrl || data.logoUrl || data.logo;
  if (typeof direct === "string" && direct.startsWith("http") && !direct.toLowerCase().includes(".pdf")) {
    return direct;
  }
  const arrays = [data.images, data.gallery, data.mediaReferences, data.media];
  for (const arr of arrays) {
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      const u = typeof item === "string" ? item : item && item.url;
      if (typeof u === "string" && u.startsWith("http") && !u.toLowerCase().includes(".pdf")) {
        return u;
      }
    }
  }
  return "";
}

function matchesDigitalId(obj, docId, lowerId) {
  if (!obj && !docId) return false;
  const explicit = String((obj && obj.digitalId) || "").trim().toLowerCase();
  if (explicit && explicit === lowerId) return true;
  const seeds = [
    obj && obj.id,
    docId,
    obj && obj.offeringId,
    obj && obj.slug,
    obj && obj.name,
  ].filter(Boolean);
  for (const s of seeds) {
    if (deriveDeterministicDigitalId(s) === lowerId) return true;
  }
  return false;
}

async function lookupEntityByDigitalId(rawId) {
  const lowerId = String(rawId || "").trim().toLowerCase();
  const upperId = lowerId.toUpperCase();
  if (!lowerId) return null;

  // 1. Check Companies (direct businessId / digitalId AND embedded products/services/offerings arrays)
  const compSnapAll = await db.collection("companies").get();
  const companiesById = new Map();
  for (const docSnap of compSnapAll.docs) {
    const comp = { id: docSnap.id, ...docSnap.data() };
    companiesById.set(docSnap.id, comp);
    if (comp.slug) companiesById.set(String(comp.slug).toLowerCase(), comp);

    const bid = String(comp.businessId || "").trim().toUpperCase();
    const did = String(comp.digitalId || "").trim().toLowerCase();
    if (bid === upperId || did === lowerId) {
      return {
        kind: "COMPANY",
        companyId: docSnap.id,
        companySlug: comp.slug || docSnap.id,
        digitalId: bid || did || lowerId,
        company: comp,
      };
    }

    // Check embedded offering arrays on the company doc
    for (const arrKey of ["products", "services", "offerings"]) {
      const arr = comp[arrKey];
      if (!Array.isArray(arr)) continue;
      for (const item of arr) {
        if (item && matchesDigitalId(item, item.id, lowerId)) {
          return {
            kind: "OFFERING",
            offeringId: item.id || item.slug || "",
            offeringSlug: item.slug || item.id || "",
            companyId: docSnap.id,
            companySlug: comp.slug || docSnap.id,
            digitalId: lowerId,
            offering: { ...item, companyId: item.companyId || docSnap.id },
            company: comp,
          };
        }
      }
    }
  }

  // 2. Check collectionGroups: products, services, offerings
  for (const groupName of ["products", "services", "offerings"]) {
    try {
      const snap = await db.collectionGroup(groupName).get();
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        if (matchesDigitalId(d, docSnap.id, lowerId)) {
          const parentCompId = d.companyId || (docSnap.ref.parent && docSnap.ref.parent.parent && docSnap.ref.parent.parent.id) || "";
          const parentComp =
            companiesById.get(parentCompId) ||
            (parentCompId ? companiesById.get(String(parentCompId).toLowerCase()) : null) ||
            null;
          return {
            kind: "OFFERING",
            offeringId: d.id || docSnap.id,
            offeringSlug: d.slug || d.id || docSnap.id,
            companyId: parentCompId,
            companySlug: (parentComp && parentComp.slug) || d.companySlug || parentCompId,
            digitalId: lowerId,
            offering: { id: docSnap.id, ...d, companyId: parentCompId || d.companyId },
            company: parentComp,
          };
        }
      }
    } catch (err) {
      console.warn(`[lookupEntityByDigitalId] group ${groupName} scan note:`, err && err.message);
    }
  }

  return null;
}

// ============================================================================
// SERVER-SIDE STRIPE ECOSYSTEM CHECKOUT & VERIFICATION
// Keeps STRIPE_SECRET_KEY securely on Cloud Functions (never in browser bundle)
// ============================================================================
app.post("/api/stripe/create-ecosystem-checkout", async (req, res) => {
  try {
    const secretKey = String(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_API_KEY || "").trim();
    if (!secretKey) {
      return res.status(500).json({ success: false, error: "STRIPE_SECRET_KEY is not configured on backend." });
    }

    const { draftId, organizationName, officialEmail, billingCycle = "ANNUAL", amountUsd, appBaseUrl } = req.body || {};
    if (!draftId || !organizationName || !officialEmail) {
      return res.status(400).json({ success: false, error: "draftId, organizationName, and officialEmail are required." });
    }

    const host = req.headers["x-forwarded-host"] || req.headers.host || "marineworld.city";
    const baseUrl = String(appBaseUrl || `https://${host}`).replace(/\/$/, "");
    const amountCents = Math.round((Number(amountUsd) || (billingCycle === "ANNUAL" ? 10000 : 1000)) * 100);
    const interval = billingCycle === "ANNUAL" ? "year" : "month";

    const successUrl = `${baseUrl}/ecosystem/onboarding?mode=create&eco_stripe_status=success&session_id={CHECKOUT_SESSION_ID}&draft_id=${encodeURIComponent(draftId)}`;
    const cancelUrl = `${baseUrl}/ecosystem/onboarding?mode=create&eco_stripe_status=canceled&draft_id=${encodeURIComponent(draftId)}`;

    const form = new URLSearchParams();
    form.append("mode", "subscription");
    form.append("payment_method_types[0]", "card");
    form.append("customer_email", String(officialEmail).trim());
    form.append("line_items[0][price_data][currency]", "usd");
    form.append("line_items[0][price_data][unit_amount]", String(amountCents));
    form.append("line_items[0][price_data][recurring][interval]", interval);
    form.append(
      "line_items[0][price_data][product_data][name]",
      `MarineWorld Ecosystem Hub — ${String(organizationName).trim()}`
    );
    form.append(
      "line_items[0][price_data][product_data][description]",
      `Official EaaS Ecosystem / Digital Marine City subscription (${billingCycle === "ANNUAL" ? "Annual" : "Monthly"}).`
    );
    form.append("line_items[0][quantity]", "1");
    form.append("metadata[draftId]", String(draftId));
    form.append("metadata[organizationName]", String(organizationName).trim());
    form.append("metadata[billingCycle]", String(billingCycle));
    form.append("success_url", successUrl);
    form.append("cancel_url", cancelUrl);

    const stripeResp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
    const data = await stripeResp.json();
    if (stripeResp.ok && data && data.id && data.url) {
      return res.status(200).json({ success: true, sessionId: data.id, url: data.url });
    }
    return res.status(400).json({
      success: false,
      error: (data && data.error && data.error.message) || "Failed to create Stripe Checkout session.",
    });
  } catch (err) {
    console.error("[Functions /api/stripe/create-ecosystem-checkout] Error:", err);
    return res.status(500).json({ success: false, error: (err && err.message) || "Stripe checkout error." });
  }
});

app.get("/api/stripe/verify-ecosystem-session", async (req, res) => {
  try {
    const sessionId = String(req.query.session_id || "").trim();
    if (!sessionId || !sessionId.startsWith("cs_")) {
      return res.status(400).json({ verified: false, status: "INVALID_SESSION", sessionId, error: "Invalid Stripe session ID." });
    }
    const secretKey = String(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_API_KEY || "").trim();
    if (!secretKey) {
      return res.status(500).json({ verified: false, status: "NO_KEY", sessionId, error: "STRIPE_SECRET_KEY is not configured." });
    }

    const stripeResp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const session = await stripeResp.json();
    if (!stripeResp.ok || !session || session.error) {
      return res.status(400).json({
        verified: false,
        status: "ERROR",
        sessionId,
        error: (session && session.error && session.error.message) || "Could not verify Stripe session.",
      });
    }

    const isPaid = session.payment_status === "paid" || session.status === "complete";
    return res.status(200).json({
      verified: isPaid,
      status: isPaid ? "PAID" : String(session.payment_status || session.status || "UNPAID").toUpperCase(),
      sessionId: session.id,
      amountPaid: typeof session.amount_total === "number" ? session.amount_total / 100 : undefined,
      customerEmail: (session.customer_details && session.customer_details.email) || session.customer_email,
      metadata: session.metadata || {},
    });
  } catch (err) {
    console.error("[Functions /api/stripe/verify-ecosystem-session] Error:", err);
    return res.status(500).json({ verified: false, status: "ERROR", error: (err && err.message) || "Verification failed." });
  }
});

// Authoritative Backend JSON Resolver for any Digital ID (bypasses client Firestore rules & cold-cache misses)
app.get("/api/digital-id/:digitalId", async (req, res) => {
  try {
    const rawId = decodeURIComponent(String(req.params.digitalId || "")).trim();
    if (!rawId) {
      return res.status(400).json({ ok: false, error: "Digital ID is required" });
    }
    const entity = await lookupEntityByDigitalId(rawId);
    if (!entity) {
      return res.status(404).json({ ok: false, error: "Digital ID not found" });
    }
    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    return res.status(200).json({ ok: true, entity });
  } catch (err) {
    console.error("[Functions /api/digital-id] Error:", err);
    return res.status(500).json({ ok: false, error: "Failed to resolve Digital ID" });
  }
});

async function handleDigitalIdOgRoute(req, res) {
  const rawId = String(req.params.digitalId || "").trim();
  const lowerId = rawId.toLowerCase();
  const portParam = req.params.port ? String(req.params.port).trim() : "";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "marineworld.city";
  const pageUrl = `https://${host}${req.originalUrl || req.url}`;

  let title = `Digital ID: ${lowerId} | MarineWorld.City`;
  let description = `Verified Sovereign Maritime Digital ID (${lowerId}) on MarineWorld.City — interactive showroom, specifications & direct commercial access.`;
  let image = "https://marineworld.city/og-cover.png";

  try {
    const entity = await lookupEntityByDigitalId(rawId);
    if (entity && entity.kind === "COMPANY" && entity.company) {
      const comp = entity.company;
      const compName = comp.displayName || comp.name || comp.legalName || entity.digitalId;
      title = `${compName} (${entity.digitalId}) — MarineWorld.City Verified Company`;
      description = comp.shortDescription || comp.description || `Verified maritime enterprise profile for ${compName} (${entity.digitalId}) on MarineWorld.City.`;
      const compImg = extractFirstImage(comp);
      if (compImg) image = compImg;
    } else if (entity && entity.kind === "OFFERING" && entity.offering) {
      const off = entity.offering;
      const offName = off.name || lowerId;
      const dynamicBadge = resolveDynamicVesselHeading(off, portParam);
      title = `${offName} — Digital ID: ${lowerId} | MarineWorld.City`;
      description =
        (off.shortDescription || off.detailedDescription || `${offName} — ${dynamicBadge} (${lowerId}) on MarineWorld.City.`)
          .replace(/\*\*/g, "")
          .slice(0, 220);
      const offImg = extractFirstImage(off);
      if (offImg) image = offImg;
    }
  } catch (err) {
    console.warn("[Functions /digital-id] Metadata lookup note:", err && err.message);
  }

  let html = await getSpaIndexHtml();
  const safeTitle = escapeHtmlAttr(title);
  const safeDesc = escapeHtmlAttr(description);
  const safeImg = escapeHtmlAttr(image);
  const safeUrl = escapeHtmlAttr(pageUrl);

  const ogBlock = `
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="MarineWorld.City" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImg}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImg}" />
  `;

  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>/gi, "")
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>/gi, "")
    .replace(/<meta[^>]+name=["']description["'][^>]*>/gi, "")
    .replace(/<head>/i, `<head>${ogBlock}`);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=120");
  res.status(200).send(html);
}

app.get("/digital-id/:digitalId", handleDigitalIdOgRoute);
app.get("/:port/yacht-id/:digitalId", handleDigitalIdOgRoute);
app.get("/:port/vessel-id/:digitalId", handleDigitalIdOgRoute);
app.get("/yacht-id/:port/:digitalId", handleDigitalIdOgRoute);
app.get("/vessel-id/:port/:digitalId", handleDigitalIdOgRoute);
app.get("/id/:digitalId", handleDigitalIdOgRoute);

// Catch-all for unknown /api/* routes so they ALWAYS return JSON, never HTML
app.use("/api", (_req, res) => {
  res.status(404).json({ success: false, error: "API endpoint not found." });
});

exports.api = onRequest(
  {
    region: "us-central1",
    memory: "256MiB",
    timeoutSeconds: 60,
    invoker: "public",
  },
  app
);
