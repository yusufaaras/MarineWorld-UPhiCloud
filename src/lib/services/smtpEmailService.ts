import nodemailer from "nodemailer";

// In-memory OTP store: email (lowercase) -> { code, expiresAt, attempts }
const otpStore = new Map<string, { code: string; expiresAt: number; attempts: number }>();

function getTransporter() {
  const env = typeof process !== "undefined" ? process.env : ({} as Record<string, string | undefined>);
  const host = env?.SMTP_HOST || "smtp.gmail.com";
  const port = Number(env?.SMTP_PORT) || 465;
  const user = env?.SMTP_USER || "contact@marineworld.city";
  const pass = (env?.SMTP_PASS || "").replace(/\s+/g, "");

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

/**
 * Generates a secure 6-digit verification code and emails it to the user.
 */
export async function sendOtpEmail(toEmail: string, companyName?: string): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = toEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { success: false, error: "Invalid email address." };
  }

  // Generate 6-digit numeric code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes TTL

  otpStore.set(cleanEmail, { code, expiresAt, attempts: 0 });

  const env = typeof process !== "undefined" ? process.env : ({} as Record<string, string | undefined>);
  const displayName = companyName ? companyName.trim() : "Valued Member";
  const fromName = env?.SMTP_FROM_NAME || "MarineWorld";
  const fromEmail = env?.SMTP_FROM_EMAIL || "contact@marineworld.city";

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
          <!-- HEADER -->
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 36px 40px; text-align: center;">
              <div style="display: inline-block; padding: 8px 18px; background: rgba(255,255,255,0.12); border-radius: 999px; margin-bottom: 12px; border: 1px solid rgba(255,255,255,0.2);">
                <span style="color: #60a5fa; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;">MARINEWORLD GLOBAL NETWORK</span>
              </div>
              <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Official Email Verification</h1>
              <p style="color: #cbd5e1; margin: 6px 0 0 0; font-size: 13px;">Complete your company onboarding verification</p>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td style="padding: 36px 40px;">
              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                Hello <strong>${displayName}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Thank you for initiating your corporate registration with MarineWorld. To authenticate your official company contact email and proceed to the digital identity step, please use the 6-digit verification code below:
              </p>

              <!-- OTP CODE BOX -->
              <div style="background-color: #f8fafc; border: 2px dashed #93c5fd; border-radius: 14px; padding: 24px; text-align: center; margin: 28px 0;">
                <div style="font-size: 11px; font-weight: 700; color: #2563eb; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 8px;">Your One-Time Security Code</div>
                <div style="font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #1e3a8a; font-family: 'Courier New', Courier, monospace; line-height: 1;">
                  ${code}
                </div>
                <div style="font-size: 12px; color: #64748b; margin-top: 10px;">
                  ⏱ Valid for <strong>10 minutes</strong>. Do not share this code with anyone.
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

          <!-- FOOTER -->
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
</html>
  `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: cleanEmail,
      subject: `${code} is your MarineWorld Verification Code`,
      html,
      text: `Your MarineWorld verification code is: ${code}. This code will expire in 10 minutes.`,
    });
    console.log(`[SMTP] Verification OTP sent successfully to: ${cleanEmail}`);
    return { success: true };
  } catch (err: any) {
    console.error("[SMTP] Error sending OTP email:", err);
    return { success: false, error: err?.message || "Failed to send verification email." };
  }
}

/**
 * Verifies a 6-digit OTP code for a given email address.
 */
export function verifyOtpCode(toEmail: string, inputCode: string): { success: boolean; error?: string } {
  const cleanEmail = toEmail.trim().toLowerCase();
  const cleanCode = inputCode.trim();

  const record = otpStore.get(cleanEmail);
  if (!record) {
    return { success: false, error: "No verification code found. Please request a new code." };
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(cleanEmail);
    return { success: false, error: "Verification code has expired. Please request a new code." };
  }

  if (record.attempts >= 5) {
    otpStore.delete(cleanEmail);
    return { success: false, error: "Too many failed attempts. Please request a new code." };
  }

  if (record.code !== cleanCode) {
    record.attempts += 1;
    return { success: false, error: "Invalid verification code. Please check and try again." };
  }

  // OTP is verified! Remove from store to prevent reuse
  otpStore.delete(cleanEmail);
  return { success: true };
}

export interface InvoiceEmailPayload {
  to: string;
  companyName: string;
  invoiceNumber: string;
  planName: string;
  amount: number;
  currency: string;
  billingCycle: string;
  paymentReference: string;
  paidAt?: string;
}

/**
 * Sends a premium commercial invoice email in English upon plan purchase confirmation.
 */
export async function sendInvoiceEmail(payload: InvoiceEmailPayload): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = payload.to.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { success: false, error: "Invalid email address." };
  }

  const env = typeof process !== "undefined" ? process.env : ({} as Record<string, string | undefined>);
  const fromName = env?.SMTP_FROM_NAME || "MarineWorld Billing";
  const fromEmail = env?.SMTP_FROM_EMAIL || "contact@marineworld.city";
  const formattedDate = payload.paidAt ? new Date(payload.paidAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const formattedAmount = `${payload.currency.toUpperCase()} ${payload.amount.toFixed(2)}`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Payment Receipt & Invoice — ${payload.invoiceNumber}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f1f5f9; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" max-width="620" cellpadding="0" cellspacing="0" style="max-width: 620px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
          <!-- HEADER -->
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 36px 40px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <div style="font-size: 11px; font-weight: 700; color: #60a5fa; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 4px;">OFFICIAL INVOICE RECEIPT</div>
                    <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">MarineWorld</h1>
                  </td>
                  <td align="right">
                    <span style="display: inline-block; background-color: #10b981; color: #ffffff; font-size: 11px; font-weight: 800; padding: 6px 14px; border-radius: 999px; text-transform: uppercase; letter-spacing: 1px;">
                      ✓ PAID
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- INVOICE META ROW -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="50%" valign="top">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">BILLED TO</div>
                    <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 4px;">${payload.companyName}</div>
                    <div style="font-size: 12px; color: #64748b; margin-top: 2px;">${cleanEmail}</div>
                  </td>
                  <td width="50%" valign="top" align="right">
                    <div style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">INVOICE DETAILS</div>
                    <div style="font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 4px;">${payload.invoiceNumber}</div>
                    <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Date: ${formattedDate}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- BODY / LINE ITEMS -->
          <tr>
            <td style="padding: 32px 40px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
                <thead>
                  <tr style="border-bottom: 2px solid #e2e8f0;">
                    <th align="left" style="padding-bottom: 12px; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Description</th>
                    <th align="center" style="padding-bottom: 12px; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Cycle</th>
                    <th align="right" style="padding-bottom: 12px; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom: 1px solid #f1f5f9;">
                    <td style="padding: 16px 0;" valign="top">
                      <div style="font-size: 14px; font-weight: 700; color: #0f172a;">${payload.planName} Plan Subscription</div>
                      <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Full ecosystem access, digital identity verification & sovereign features</div>
                    </td>
                    <td align="center" style="padding: 16px 0; font-size: 13px; color: #475569; font-weight: 600;" valign="top">
                      ${payload.billingCycle.toUpperCase()}
                    </td>
                    <td align="right" style="padding: 16px 0; font-size: 15px; font-weight: 700; color: #0f172a;" valign="top">
                      ${formattedAmount}
                    </td>
                  </tr>
                </tbody>
              </table>

              <!-- SUMMARY TOTALS -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 20px;">
                <tr>
                  <td width="60%"></td>
                  <td width="40%">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Subtotal:</td>
                        <td align="right" style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a;">${formattedAmount}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Tax (0%):</td>
                        <td align="right" style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a;">$0.00</td>
                      </tr>
                      <tr style="border-top: 2px solid #0f172a;">
                        <td style="padding: 12px 0; font-size: 15px; font-weight: 800; color: #0f172a;">Total Paid:</td>
                        <td align="right" style="padding: 12px 0; font-size: 17px; font-weight: 900; color: #2563eb;">${formattedAmount}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- TRANSACTION REFERENCE -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin-top: 24px;">
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size: 11px; color: #64748b;">
                      <strong>Payment Reference:</strong> <span style="font-family: 'Courier New', Courier, monospace; color: #334155;">${payload.paymentReference}</span>
                    </td>
                    <td align="right" style="font-size: 11px; color: #10b981; font-weight: 700;">
                      ✓ Verified by Stripe &amp; Firebase
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 24px 40px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; color: #64748b; font-weight: 600;">
                Thank you for your business with MarineWorld!
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                Questions or support? Contact us at <a href="mailto:contact@marineworld.city" style="color: #2563eb; text-decoration: none;">contact@marineworld.city</a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  try {
    const transporter = getTransporter();
    const attachments: any[] = [];

    try {
      const { generateInvoicePdfBuffer } = await import("./pdfInvoiceService");
      const pdfBuffer = await generateInvoicePdfBuffer({
        invoiceNumber: payload.invoiceNumber,
        companyName: payload.companyName,
        userEmail: cleanEmail,
        planName: payload.planName,
        amount: payload.amount,
        currency: payload.currency,
        billingCycle: payload.billingCycle,
        paymentReference: payload.paymentReference,
        paidAt: payload.paidAt,
      });
      attachments.push({
        filename: `${payload.invoiceNumber}.pdf`,
        content: pdfBuffer,
        contentType: "application/pdf",
      });
    } catch (pdfErr) {
      console.warn("[SMTP] PDF invoice generation warning:", pdfErr);
    }

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: cleanEmail,
      subject: `Invoice & Payment Receipt for ${payload.companyName} (${payload.invoiceNumber})`,
      html,
      text: `Thank you for your payment! Invoice ${payload.invoiceNumber} for ${payload.planName} (${formattedAmount}) has been confirmed. Please find your official PDF invoice attached.`,
      attachments,
    });
    console.log(`[SMTP] Invoice email (with PDF attachment) sent successfully to: ${cleanEmail} for ${payload.invoiceNumber}`);
    return { success: true };
  } catch (err: any) {
    console.error("[SMTP] Error sending invoice email:", err);
    return { success: false, error: err?.message || "Failed to send invoice email." };
  }
}

export interface SendCustomEmailPayload {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
}

/**
 * Sends a custom email (e.g. from Email Studio) via MarineWorld's authenticated SMTP transporter
 * (sends from contact@marineworld.city).
 */
export async function sendCustomEmail(payload: SendCustomEmailPayload): Promise<{
  success: boolean;
  messageId?: string;
  accepted?: string[];
  rejected?: string[];
  error?: string;
}> {
  const env = typeof process !== "undefined" ? process.env : ({} as Record<string, string | undefined>);
  const fromName = payload.fromName || env?.SMTP_FROM_NAME || "MarineWorld.City";
  const fromEmail = payload.fromEmail || env?.SMTP_FROM_EMAIL || env?.SMTP_USER || "contact@marineworld.city";

  // Parse recipient list
  const rawList = Array.isArray(payload.to)
    ? payload.to
    : String(payload.to || "").split(/[,;\n\r]+/);

  const recipients = rawList
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

  if (recipients.length === 0) {
    return { success: false, error: "Geçerli bir alıcı e-posta adresi bulunamadı." };
  }

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: recipients.join(", "),
      subject: payload.subject,
      html: payload.html,
      text: payload.text || payload.subject,
      replyTo: payload.replyTo || fromEmail,
    });

    console.log(`[SMTP] Studio email sent to [${recipients.join(", ")}], MessageID: ${info.messageId}`);
    return {
      success: true,
      messageId: info.messageId,
      accepted: (info.accepted || []) as string[],
      rejected: (info.rejected || []) as string[],
    };
  } catch (err: any) {
    console.error("[SMTP] Error sending studio email:", err);
    return { success: false, error: err?.message || "E-posta gönderimi sırasında SMTP hatası oluştu." };
  }
}

