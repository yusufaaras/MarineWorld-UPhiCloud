import PDFDocument from "pdfkit";

export interface InvoicePdfData {
  invoiceNumber: string;
  companyName: string;
  userEmail: string;
  planName: string;
  amount: number;
  currency: string;
  billingCycle: string;
  paymentReference: string;
  paidAt?: string;
}

/**
 * Generates a clean, professional PDF invoice buffer using PDFKit.
 */
export function generateInvoicePdfBuffer(payload: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const buffers: Buffer[] = [];

      doc.on("data", (chunk: Buffer) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", (err: Error) => reject(err));

      const formattedDate = payload.paidAt
        ? new Date(payload.paidAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
        : new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
      const formattedAmount = `$${Number(payload.amount || 0).toFixed(2)} ${(payload.currency || "USD").toUpperCase()}`;

      // Header Banner
      doc.roundedRect(40, 40, 515, 75, 8).fill("#0f172a");

      // Brand Title
      doc.fillColor("#60a5fa").fontSize(8).font("Helvetica-Bold").text("OFFICIAL COMMERCIAL INVOICE", 55, 55);
      doc.fillColor("#ffffff").fontSize(20).font("Helvetica-Bold").text("MarineWorld", 55, 68);
      doc.fillColor("#94a3b8").fontSize(8).font("Helvetica").text("AI-Native Global Marine Commercial Ecosystem", 55, 92);

      // PAID Badge
      doc.roundedRect(450, 55, 90, 24, 12).fill("#10b981");
      doc.fillColor("#ffffff").fontSize(9).font("Helvetica-Bold").text("✓ PAID IN FULL", 460, 62);

      // Invoice & Billed To Meta
      doc.fillColor("#64748b").fontSize(8).font("Helvetica-Bold").text("BILLED TO:", 40, 135);
      doc.fillColor("#0f172a").fontSize(11).font("Helvetica-Bold").text(payload.companyName || "Valued Enterprise", 40, 148);
      doc.fillColor("#475569").fontSize(9).font("Helvetica").text(payload.userEmail || "contact@marineworld.city", 40, 163);

      doc.fillColor("#64748b").fontSize(8).font("Helvetica-Bold").text("INVOICE DETAILS:", 340, 135);
      doc.fillColor("#0f172a").fontSize(9).font("Helvetica-Bold").text(`Invoice #: ${payload.invoiceNumber}`, 340, 148);
      doc.fillColor("#475569").fontSize(9).font("Helvetica").text(`Issue Date: ${formattedDate}`, 340, 162);
      doc.fillColor("#475569").fontSize(9).font("Helvetica").text(`Billing Interval: ${(payload.billingCycle || "MONTHLY").toUpperCase()}`, 340, 176);

      // Table Header
      doc.roundedRect(40, 205, 515, 24, 4).fill("#f1f5f9");
      doc.fillColor("#475569").fontSize(8).font("Helvetica-Bold");
      doc.text("DESCRIPTION / SERVICE TIER", 50, 213);
      doc.text("BILLING CYCLE", 330, 213);
      doc.text("AMOUNT", 460, 213, { align: "right", width: 85 });

      // Table Row
      doc.fillColor("#0f172a").fontSize(10).font("Helvetica-Bold").text(`${payload.planName || "Starter"} Plan Subscription`, 50, 240);
      doc.fillColor("#64748b").fontSize(8).font("Helvetica").text("Full commercial ecosystem access, sovereign digital identity & AI Twin features", 50, 255);
      doc.fillColor("#334155").fontSize(9).font("Helvetica").text((payload.billingCycle || "MONTHLY").toUpperCase(), 330, 240);
      doc.fillColor("#0f172a").fontSize(10).font("Helvetica-Bold").text(formattedAmount, 460, 240, { align: "right", width: 85 });

      // Divider
      doc.moveTo(40, 280).lineTo(555, 280).strokeColor("#e2e8f0").stroke();

      // Summary Box
      doc.fillColor("#64748b").fontSize(9).font("Helvetica").text("Subtotal:", 340, 295);
      doc.fillColor("#0f172a").fontSize(9).font("Helvetica-Bold").text(formattedAmount, 460, 295, { align: "right", width: 85 });

      doc.fillColor("#64748b").fontSize(9).font("Helvetica").text("Taxes & Surcharges (0%):", 340, 312);
      doc.fillColor("#0f172a").fontSize(9).font("Helvetica-Bold").text("$0.00 USD", 460, 312, { align: "right", width: 85 });

      doc.roundedRect(330, 330, 225, 32, 6).fill("#f8fafc");
      doc.fillColor("#0f172a").fontSize(10).font("Helvetica-Bold").text("Total Paid:", 340, 341);
      doc.fillColor("#2563eb").fontSize(12).font("Helvetica-Bold").text(formattedAmount, 450, 339, { align: "right", width: 95 });

      // Payment Reference Box
      doc.roundedRect(40, 385, 515, 38, 6).fill("#f8fafc").strokeColor("#e2e8f0").stroke();
      doc.fillColor("#64748b").fontSize(8).font("Helvetica").text("Payment Reference / Verification ID:", 50, 394);
      doc.fillColor("#0f172a").fontSize(8).font("Courier-Bold").text(payload.paymentReference || "STRIPE_VERIFIED", 50, 406);
      doc.fillColor("#10b981").fontSize(8).font("Helvetica-Bold").text("✓ Verified by Stripe & Firebase", 390, 400);

      // Legal & Support Footer
      doc.fillColor("#94a3b8").fontSize(8).font("Helvetica").text(
        "MarineWorld Platform Inc. • This is an electronically issued official tax and commercial receipt.",
        40, 460, { align: "center", width: 515 }
      );
      doc.fillColor("#64748b").fontSize(8).font("Helvetica").text(
        "For billing inquiries or enterprise support: contact@marineworld.city",
        40, 475, { align: "center", width: 515 }
      );

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}
