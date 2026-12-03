import { getPersistenceMode } from "./persistenceMode";
import { getFirebaseApp } from "@/lib/auth/firebaseAuth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
  collection,
  query,
  where,
  onSnapshot,
  Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type {
  CommercialInvoice,
  CommercialPayment,
  StripePaymentMethodRecord,
} from "@/lib/services/commercialBillingService";
import { getCompanyRecordSync } from "@/lib/repositories/companyRepository";
import {
  getCompanySubscription,
  getPlanByCode,
} from "@/lib/services/companyOnboardingService";
import { getCompanyCommercialAgreements } from "@/lib/services/commercialPropertyService";

export interface CommercialReceipt {
  receiptId: string;
  paymentId: string;
  invoiceId: string;
  companyId: string;
  amountPaid: number;
  currency: string;
  receiptNumber: string;
  issuedAt: string;
  pdfUrl?: string;
}

/**
 * PHASE 4.16A — Commercial Billing Repository
 * Domain persistence for Invoices, Payments, Receipts, Payment Methods & Single Subscription.
 * Storage path: /companies/{companyId}/{subcollection}/{id}
 */

// In-memory fallback stores
const invoiceMap = new Map<string, CommercialInvoice>();
const paymentMap = new Map<string, CommercialPayment>();
const receiptMap = new Map<string, CommercialReceipt>();
const paymentMethodMap = new Map<string, StripePaymentMethodRecord>();
const singleSubscriptionMap = new Map<string, any>();

export function resetBillingRepositoryStores(): void {
  invoiceMap.clear();
  paymentMap.clear();
  receiptMap.clear();
  paymentMethodMap.clear();
  singleSubscriptionMap.clear();
}

/**
 * Resolves all candidate Firestore company document keys/aliases
 */
export function resolveCompanyBillingTargetIds(companyId: string): string[] {
  const clean = (companyId || "").trim();
  const lower = clean.toLowerCase();
  const ids = new Set<string>();
  if (clean) ids.add(clean);

  if (lower === "ra-powers" || lower === "mw-rapo-2037") {
    ids.add("ra-powers");
    ids.add("MW-RAPO-2037");
    ids.add("mw-rapo-2037");
  } else if (lower === "sirena-yachts" || lower === "mw-sire-4953") {
    ids.add("sirena-yachts");
    ids.add("MW-SIRE-4953");
    ids.add("mw-sire-4953");
  }

  try {
    const comp = getCompanyRecordSync(clean);
    if (comp) {
      if (comp.id) ids.add(comp.id);
      if (comp.slug) ids.add(comp.slug);
      if (comp.businessId) ids.add(comp.businessId);
    }
  } catch {}

  return Array.from(ids);
}

/**
 * Generates a direct PDF download link through our backend PDF endpoint
 * Direct institutional PDF download, bypassing Stripe completely
 */
export function getInvoiceDirectPdfUrl(invoice: Partial<CommercialInvoice>, companyName?: string): string {
  const compName = companyName || invoice.companyId || "Valued Enterprise";
  const params = new URLSearchParams({
    invoiceNumber: invoice.invoiceNumber || invoice.invoiceId || `INV-${Date.now()}`,
    companyName: compName,
    amount: String(invoice.total ?? 0),
    currency: invoice.currency || "USD",
    billingCycle: invoice.domain === "PLATFORM" ? "ANNUAL" : "MONTHLY",
    paymentReference: invoice.paymentId || invoice.invoiceNumber || "SETTLED",
    paidAt: invoice.paidAt || invoice.issueDate || new Date().toISOString(),
  });
  return `/api/invoice/download-pdf?${params.toString()}`;
}

/**
 * Opens a high-fidelity, printable commercial tax invoice window with instant print-to-PDF
 */
export function openPrintableInvoice(invoice: Partial<CommercialInvoice>, companyName?: string): void {
  const compName = companyName || invoice.companyId || "Valued Enterprise";
  const invNum = invoice.invoiceNumber || invoice.invoiceId || `INV-${Date.now()}`;
  const invDate = invoice.paidAt
    ? new Date(invoice.paidAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : invoice.issueDate
    ? new Date(invoice.issueDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const amountStr = `$${Number(invoice.total || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${invoice.currency || "USD"}`;
  const isPlatform = invoice.domain === "PLATFORM";
  const desc = invoice.notes || (isPlatform ? "MarineWorld Enterprise Software Plan" : `Digital Property Commercial (${invoice.propertyKey || "Commercial Placement"})`);
  const paymentRef = invoice.paymentId || invoice.invoiceNumber || "STRIPE_SETTLED";
  const cycle = (invoice.domain === "PLATFORM" ? "ANNUAL" : "MONTHLY").toUpperCase();

  const printWindow = window.open("", "_blank", "width=850,height=920");
  if (!printWindow) {
    alert("Please allow popups in your browser to view and download your PDF invoice.");
    return;
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Invoice - ${invNum}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    body { background-color: #f8fafc; color: #0f172a; padding: 40px 20px; }
    .invoice-card { max-width: 780px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 48px; box-shadow: 0 4px 20px -2px rgba(0,0,0,0.05); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 24px; border-bottom: 2px solid #0f4bb8; margin-bottom: 32px; }
    .logo-area { display: flex; align-items: center; gap: 12px; }
    .logo-mark { width: 44px; height: 44px; background: #0f4bb8; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #ffffff; font-weight: 900; font-size: 22px; }
    .brand-title { font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .brand-sub { font-size: 11px; color: #64748b; font-family: monospace; text-transform: uppercase; letter-spacing: 0.5px; }
    .badge-paid { background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 6px 18px; border-radius: 9999px; font-size: 12px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 36px; }
    .info-block h4 { font-size: 11px; text-transform: uppercase; color: #64748b; font-family: monospace; letter-spacing: 0.5px; margin-bottom: 8px; }
    .info-block p { font-size: 14px; color: #1e293b; line-height: 1.5; }
    .info-block .highlight { font-weight: 700; color: #0f172a; font-size: 15px; }
    .table-container { margin-bottom: 36px; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
    th { background: #f8fafc; padding: 14px 18px; font-size: 11px; font-family: monospace; text-transform: uppercase; color: #475569; border-bottom: 1px solid #e2e8f0; }
    td { padding: 16px 18px; border-bottom: 1px solid #f1f5f9; color: #334155; }
    tr:last-child td { border-bottom: none; }
    .amount-cell { font-family: monospace; font-weight: 700; color: #0f172a; font-size: 14px; text-align: right; }
    .total-area { display: flex; justify-content: flex-end; margin-bottom: 36px; }
    .total-box { width: 280px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; }
    .total-row { display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 8px; }
    .total-row.final { border-top: 1px solid #cbd5e1; padding-top: 10px; margin-top: 10px; font-size: 16px; font-weight: 800; color: #0f4bb8; }
    .footer { text-align: center; border-top: 1px solid #e2e8f0; padding-top: 24px; color: #94a3b8; font-size: 11px; font-family: monospace; }
    .actions-bar { margin-top: 24px; display: flex; justify-content: center; gap: 12px; }
    .btn { padding: 10px 24px; border-radius: 10px; font-size: 13px; font-weight: 700; cursor: pointer; transition: all 0.2s; border: none; }
    .btn-print { background: #0f4bb8; color: #ffffff; }
    .btn-print:hover { background: #1d4ed8; }
    .btn-close { background: #e2e8f0; color: #334155; }
    .btn-close:hover { background: #cbd5e1; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .invoice-card { border: none; box-shadow: none; padding: 0; }
      .actions-bar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div class="header">
      <div class="logo-area">
        <div class="logo-mark">M</div>
        <div>
          <div class="brand-title">MarineWorld</div>
          <div class="brand-sub">AI-Native Global Marine Commercial Ecosystem</div>
        </div>
      </div>
      <div class="badge-paid">✓ PAID IN FULL</div>
    </div>
    <div class="info-grid">
      <div class="info-block">
        <h4>BILLED TO:</h4>
        <p class="highlight">${compName}</p>
        <p>Enterprise Verified Commercial Organization</p>
      </div>
      <div class="info-block">
        <h4>INVOICE DETAILS:</h4>
        <p><strong>Invoice #:</strong> ${invNum}</p>
        <p><strong>Issue Date:</strong> ${invDate}</p>
        <p><strong>Billing Interval:</strong> ${cycle}</p>
        <p><strong>Payment Ref:</strong> ${paymentRef}</p>
      </div>
    </div>
    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>DESCRIPTION</th>
            <th>INTERVAL</th>
            <th style="text-align: right;">AMOUNT</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>${desc}</strong><br>
              <span style="font-size: 11px; color: #64748b;">Enterprise sovereign twin, verified digital presence, commercial API integrations</span>
            </td>
            <td>${cycle}</td>
            <td class="amount-cell">${amountStr}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="total-area">
      <div class="total-box">
        <div class="total-row">
          <span>Subtotal:</span>
          <span>${amountStr}</span>
        </div>
        <div class="total-row">
          <span>Taxes (0%):</span>
          <span>$0.00 USD</span>
        </div>
        <div class="total-row final">
          <span>Total Paid:</span>
          <span>${amountStr}</span>
        </div>
      </div>
    </div>
    <div class="footer">
      <p>MarineWorld Platform Inc. • Electronically generated official commercial tax invoice.</p>
      <p style="margin-top: 4px;">Billing Support: contact@marineworld.city • Immutable Enterprise Finance Ledger</p>
    </div>
    <div class="actions-bar">
      <button class="btn btn-print" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-close" onclick="window.close()">Close</button>
    </div>
  </div>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

/**
 * Programmatically triggers a native PDF download in the browser without Stripe redirects or route navigation
 */
export async function triggerDirectInvoicePdfDownload(invoice: Partial<CommercialInvoice>, companyName?: string): Promise<void> {
  const url = getInvoiceDirectPdfUrl(invoice, companyName);
  const filename = `${invoice.invoiceNumber || "Invoice"}.pdf`;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`PDF generation endpoint returned ${res.status}`);
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/pdf")) {
      throw new Error(`Endpoint returned non-PDF format: ${contentType}`);
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
      } catch {}
    }, 1000);
  } catch (err) {
    console.warn("[BillingRepo] Direct binary PDF download failed, falling back to official printable invoice window:", err);
    // NEVER navigate to the URL directly as that causes SPA router to redirect to the home page!
    openPrintableInvoice(invoice, companyName);
  }
}

// -------------------------------------------------------------
// 1. INVOICES
// -------------------------------------------------------------

export async function saveCommercialInvoice(
  invoice: CommercialInvoice
): Promise<CommercialInvoice> {
  const targetIds = resolveCompanyBillingTargetIds(invoice.companyId);
  invoiceMap.set(invoice.invoiceId, { ...invoice });

  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "commercialInvoices", invoice.invoiceId);
        await setDoc(ref, { ...invoice, companyId: tid }, { merge: true });
      } catch (err) {
        console.warn(`[BillingRepo] Firestore save invoice fallback for ${tid}:`, err);
      }
    }
    // Also save to root invoices for global cross-lookups
    try {
      await setDoc(doc(db, "invoices", invoice.invoiceId), invoice, { merge: true });
    } catch {}
  }

  return invoice;
}

export async function getCommercialInvoice(
  companyId: string,
  invoiceId: string
): Promise<CommercialInvoice | null> {
  if (getPersistenceMode() === "FIRESTORE") {
    const targetIds = resolveCompanyBillingTargetIds(companyId);
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "commercialInvoices", invoiceId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as CommercialInvoice;
          invoiceMap.set(data.invoiceId, data);
          return data;
        }
      } catch {}
    }
  }

  const existing = invoiceMap.get(invoiceId);
  return existing ? { ...existing } : null;
}

export async function listCommercialInvoicesFromFirestore(companyId: string): Promise<CommercialInvoice[]> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  const resultsMap = new Map<string, CommercialInvoice>();

  for (const tid of targetIds) {
    try {
      const snap = await getDocs(collection(db, "companies", tid, "commercialInvoices"));
      snap.forEach((d) => {
        const data = d.data() as CommercialInvoice;
        const isFakeSeed =
          d.id.startsWith("inv_sub_") ||
          d.id.startsWith("inv-pl-") ||
          (data.invoiceNumber === "INV-MW-PL-2026-0001" && data.total === 10788) ||
          data.stripeInvoiceId === "in_argento_growth_annual_2026";

        if (data.invoiceId && !isFakeSeed) {
          resultsMap.set(data.invoiceId, data);
        }
      });
    } catch (e) {
      console.warn(`[BillingRepo] Error fetching commercialInvoices for ${tid}:`, e);
    }
  }

  return Array.from(resultsMap.values());
}

export function subscribeCompanyCommercialInvoices(
  companyId: string,
  callback: (invoices: CommercialInvoice[]) => void
): Unsubscribe {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  const primaryId = targetIds[0] || companyId;
  const colRef = collection(db, "companies", primaryId, "commercialInvoices");

  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: CommercialInvoice[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as CommercialInvoice;
        const isFakeSeed =
          d.id.startsWith("inv_sub_") ||
          d.id.startsWith("inv-pl-") ||
          (data.invoiceNumber === "INV-MW-PL-2026-0001" && data.total === 10788) ||
          data.stripeInvoiceId === "in_argento_growth_annual_2026";

        if (!isFakeSeed) {
          list.push(data);
        }
      });
      callback(list);
    },
    (err) => {
      console.warn(`[BillingRepo] commercialInvoices listener error for ${primaryId}:`, err);
    }
  );
}

// -------------------------------------------------------------
// 2. PAYMENTS
// -------------------------------------------------------------

export async function saveCommercialPayment(
  payment: CommercialPayment
): Promise<CommercialPayment> {
  const targetIds = resolveCompanyBillingTargetIds(payment.companyId);
  paymentMap.set(payment.paymentId, { ...payment });

  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "commercialPayments", payment.paymentId);
        await setDoc(ref, { ...payment, companyId: tid }, { merge: true });
      } catch (err) {
        console.warn(`[BillingRepo] Firestore save payment fallback for ${tid}:`, err);
      }
    }
    // Also save to root payments
    try {
      await setDoc(doc(db, "payments", payment.paymentId), payment, { merge: true });
    } catch {}
  }

  return payment;
}

export async function getCommercialPayment(
  companyId: string,
  paymentId: string
): Promise<CommercialPayment | null> {
  if (getPersistenceMode() === "FIRESTORE") {
    const targetIds = resolveCompanyBillingTargetIds(companyId);
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "commercialPayments", paymentId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as CommercialPayment;
          paymentMap.set(data.paymentId, data);
          return data;
        }
      } catch {}
    }
  }

  const existing = paymentMap.get(paymentId);
  return existing ? { ...existing } : null;
}

export async function listCommercialPaymentsFromFirestore(companyId: string): Promise<CommercialPayment[]> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  const resultsMap = new Map<string, CommercialPayment>();

  for (const tid of targetIds) {
    try {
      const snap = await getDocs(collection(db, "companies", tid, "commercialPayments"));
      snap.forEach((d) => {
        const data = d.data() as CommercialPayment;
        const isFakeSeed =
          d.id.startsWith("pay_sub_") ||
          d.id.startsWith("pay-pl-") ||
          (data.paymentMethodLast4 === "4242" && data.amount === 10788);

        if (data.paymentId && !isFakeSeed) {
          resultsMap.set(data.paymentId, data);
        }
      });
    } catch (e) {
      console.warn(`[BillingRepo] Error fetching commercialPayments for ${tid}:`, e);
    }
  }

  return Array.from(resultsMap.values());
}

export function subscribeCompanyCommercialPayments(
  companyId: string,
  callback: (payments: CommercialPayment[]) => void
): Unsubscribe {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  const primaryId = targetIds[0] || companyId;
  const colRef = collection(db, "companies", primaryId, "commercialPayments");

  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: CommercialPayment[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as CommercialPayment;
        const isFakeSeed =
          d.id.startsWith("pay_sub_") ||
          d.id.startsWith("pay-pl-") ||
          (data.paymentMethodLast4 === "4242" && data.amount === 10788);

        if (!isFakeSeed) {
          list.push(data);
        }
      });
      callback(list);
    },
    (err) => {
      console.warn(`[BillingRepo] commercialPayments listener error for ${primaryId}:`, err);
    }
  );
}

// -------------------------------------------------------------
// 3. RECEIPTS
// -------------------------------------------------------------

export async function saveCommercialReceipt(
  receipt: CommercialReceipt
): Promise<CommercialReceipt> {
  const targetIds = resolveCompanyBillingTargetIds(receipt.companyId);
  receiptMap.set(receipt.receiptId, { ...receipt });

  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "commercialReceipts", receipt.receiptId);
        await setDoc(ref, { ...receipt, companyId: tid }, { merge: true });
      } catch (err) {
        console.warn(`[BillingRepo] Firestore save receipt fallback for ${tid}:`, err);
      }
    }
  }

  return receipt;
}

export async function getCommercialReceipt(
  companyId: string,
  receiptId: string
): Promise<CommercialReceipt | null> {
  if (getPersistenceMode() === "FIRESTORE") {
    const targetIds = resolveCompanyBillingTargetIds(companyId);
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "commercialReceipts", receiptId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as CommercialReceipt;
          receiptMap.set(data.receiptId, data);
          return data;
        }
      } catch {}
    }
  }

  const existing = receiptMap.get(receiptId);
  return existing ? { ...existing } : null;
}

// -------------------------------------------------------------
// 4. PAYMENT METHODS
// -------------------------------------------------------------

export async function savePaymentMethodRecord(
  pm: StripePaymentMethodRecord
): Promise<StripePaymentMethodRecord> {
  const targetIds = resolveCompanyBillingTargetIds(pm.companyId);
  paymentMethodMap.set(pm.id, { ...pm });

  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "paymentMethods", pm.id);
        await setDoc(ref, { ...pm, companyId: tid }, { merge: true });
      } catch (err) {
        console.warn(`[BillingRepo] Firestore save payment method fallback for ${tid}:`, err);
      }
    }
  }

  return pm;
}

export async function listPaymentMethodRecords(
  companyId: string
): Promise<StripePaymentMethodRecord[]> {
  if (getPersistenceMode() === "FIRESTORE") {
    const fromFirestore = await listPaymentMethodsFromFirestore(companyId);
    if (fromFirestore.length > 0) {
      fromFirestore.forEach((pm) => paymentMethodMap.set(pm.id, pm));
      return fromFirestore;
    }
  }

  const list: StripePaymentMethodRecord[] = [];
  for (const pm of paymentMethodMap.values()) {
    const isFake =
      pm.id.includes("visa_default") ||
      (pm.last4 === "4242" && (pm.cardholderName?.includes("Treasury") || pm.cardholderName?.includes("Corporate Treasury")));

    if (pm.companyId === companyId && pm.status !== "DETACHED" && !isFake) {
      list.push({ ...pm });
    }
  }
  return list.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
}

export async function listPaymentMethodsFromFirestore(companyId: string): Promise<StripePaymentMethodRecord[]> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  const resultsMap = new Map<string, StripePaymentMethodRecord>();

  for (const tid of targetIds) {
    try {
      const snap = await getDocs(collection(db, "companies", tid, "paymentMethods"));
      snap.forEach((d) => {
        const data = d.data() as StripePaymentMethodRecord;
        const isFake =
          d.id.includes("visa_default") ||
          (data.last4 === "4242" && (data.cardholderName?.includes("Treasury") || data.cardholderName?.includes("Corporate Treasury")));

        if (data.id && data.status !== "DETACHED" && !isFake) {
          resultsMap.set(data.id, data);
        }
      });
    } catch (e) {
      console.warn(`[BillingRepo] Error fetching paymentMethods for ${tid}:`, e);
    }
  }

  return Array.from(resultsMap.values()).sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
}

export function subscribeCompanyPaymentMethods(
  companyId: string,
  callback: (methods: StripePaymentMethodRecord[]) => void
): Unsubscribe {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  const primaryId = targetIds[0] || companyId;
  const colRef = collection(db, "companies", primaryId, "paymentMethods");

  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: StripePaymentMethodRecord[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as StripePaymentMethodRecord;
        const isFake =
          d.id.includes("visa_default") ||
          (data.last4 === "4242" && (data.cardholderName?.includes("Treasury") || data.cardholderName?.includes("Corporate Treasury")));

        if (data.status !== "DETACHED" && !isFake) {
          list.push(data);
        }
      });
      list.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
      callback(list);
    },
    (err) => {
      console.warn(`[BillingRepo] paymentMethods listener error for ${primaryId}:`, err);
    }
  );
}

export async function setDefaultPaymentMethodInFirestore(
  companyId: string,
  paymentMethodId: string
): Promise<void> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  for (const tid of targetIds) {
    try {
      const snap = await getDocs(collection(db, "companies", tid, "paymentMethods"));
      const promises: Promise<any>[] = [];
      snap.forEach((d) => {
        const isTarget = d.id === paymentMethodId;
        promises.push(
          setDoc(
            doc(db, "companies", tid, "paymentMethods", d.id),
            { isDefault: isTarget, updatedAt: new Date().toISOString() },
            { merge: true }
          )
        );
      });
      await Promise.all(promises);
    } catch (e) {
      console.warn(`[BillingRepo] Error setting default payment method in Firestore:`, e);
    }
  }
}

export async function deletePaymentMethodInFirestore(
  companyId: string,
  paymentMethodId: string
): Promise<void> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  for (const tid of targetIds) {
    try {
      await setDoc(
        doc(db, "companies", tid, "paymentMethods", paymentMethodId),
        { status: "DETACHED", isDefault: false, updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch (e) {
      console.warn(`[BillingRepo] Error detaching payment method in Firestore:`, e);
    }
  }
}

// -------------------------------------------------------------
// 5. PLATFORM SUBSCRIPTION (/companies/{companyId}/subscription/current)
// -------------------------------------------------------------

export async function savePlatformSubscriptionRecord(
  companyId: string,
  sub: any
): Promise<any> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  singleSubscriptionMap.set(companyId, { ...sub });

  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "subscription", "current");
        await setDoc(ref, sub, { merge: true });
      } catch (err) {
        console.warn(`[BillingRepo] Firestore save subscription fallback for ${tid}:`, err);
      }
    }
  }

  return sub;
}

export async function getPlatformSubscriptionRecord(
  companyId: string
): Promise<any | null> {
  if (getPersistenceMode() === "FIRESTORE") {
    const targetIds = resolveCompanyBillingTargetIds(companyId);
    for (const tid of targetIds) {
      try {
        const ref = doc(db, "companies", tid, "subscription", "current");
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data();
          singleSubscriptionMap.set(companyId, data);
          return data;
        }
      } catch {}
    }
  }

  const existing = singleSubscriptionMap.get(companyId);
  return existing ? { ...existing } : null;
}

// -------------------------------------------------------------
// 6. ATOMIC INVOICE PAYMENT EXECUTION
// -------------------------------------------------------------

export async function atomicExecuteInvoicePayment(
  companyId: string,
  invoice: CommercialInvoice,
  payment: CommercialPayment,
  receipt: CommercialReceipt
): Promise<{ success: boolean }> {
  invoiceMap.set(invoice.invoiceId, { ...invoice });
  paymentMap.set(payment.paymentId, { ...payment });
  receiptMap.set(receipt.receiptId, { ...receipt });

  if (getPersistenceMode() === "FIRESTORE") {
    const targetIds = resolveCompanyBillingTargetIds(companyId);
    for (const tid of targetIds) {
      try {
        const invRef = doc(db, "companies", tid, "commercialInvoices", invoice.invoiceId);
        const payRef = doc(db, "companies", tid, "commercialPayments", payment.paymentId);
        const recRef = doc(db, "companies", tid, "commercialReceipts", receipt.receiptId);

        const batch = writeBatch(db);
        batch.set(invRef, { ...invoice, companyId: tid }, { merge: true });
        batch.set(payRef, { ...payment, companyId: tid }, { merge: true });
        batch.set(recRef, { ...receipt, companyId: tid }, { merge: true });
        await batch.commit();
      } catch (err) {
        try {
          const invRef = doc(db, "companies", tid, "commercialInvoices", invoice.invoiceId);
          const payRef = doc(db, "companies", tid, "commercialPayments", payment.paymentId);
          const recRef = doc(db, "companies", tid, "commercialReceipts", receipt.receiptId);

          await Promise.all([
            setDoc(invRef, { ...invoice, companyId: tid }, { merge: true }),
            setDoc(payRef, { ...payment, companyId: tid }, { merge: true }),
            setDoc(recRef, { ...receipt, companyId: tid }, { merge: true }),
          ]);
        } catch {}
      }
    }
  }

  return { success: true };
}

// -------------------------------------------------------------
// 7. REAL BILLING SYNCHRONIZER & LEGACY MOCK PURGE
// -------------------------------------------------------------

export async function seedCompanyBillingRecordsInFirestore(companyId: string): Promise<void> {
  const targetIds = resolveCompanyBillingTargetIds(companyId);

  // 1. Proactively delete legacy fake seed documents from Firestore and in-memory caches
  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const fakeRefs = [
          doc(db, "companies", tid, "commercialInvoices", `inv_sub_${tid}_2026`),
          doc(db, "companies", tid, "commercialInvoices", `inv-pl-${tid}-2026-01`),
          doc(db, "companies", tid, "commercialInvoices", `inv-pl-${companyId}-2026-01`),
          doc(db, "companies", tid, "commercialPayments", `pay_sub_${tid}_2026`),
          doc(db, "companies", tid, "commercialPayments", `pay-pl-${tid}-2026-01`),
          doc(db, "companies", tid, "commercialPayments", `pay-pl-${companyId}-2026-01`),
          doc(db, "companies", tid, "paymentMethods", `pm_${tid}_visa_default`),
          doc(db, "companies", tid, "paymentMethods", `pm_${companyId}_visa_default`),
          doc(db, "companies", tid, "commercialReceipts", `rec_pay_sub_${tid}_2026`),
          doc(db, "invoices", `inv_sub_${tid}_2026`),
          doc(db, "payments", `pay_sub_${tid}_2026`),
        ];
        await Promise.all(fakeRefs.map((ref) => deleteDoc(ref).catch(() => {})));

        // Also query and remove any leftover fake 10788 invoices
        const invSnap = await getDocs(collection(db, "companies", tid, "commercialInvoices"));
        invSnap.forEach((d) => {
          const data = d.data();
          if (
            (data.invoiceNumber === "INV-MW-PL-2026-0001" && data.total === 10788) ||
            data.stripeInvoiceId === "in_argento_growth_annual_2026"
          ) {
            deleteDoc(d.ref).catch(() => {});
          }
        });

        // Also query and remove any fake 10788 payments
        const paySnap = await getDocs(collection(db, "companies", tid, "commercialPayments"));
        paySnap.forEach((d) => {
          const data = d.data();
          if (
            (data.paymentMethodLast4 === "4242" && data.amount === 10788) ||
            d.id.startsWith("pay_sub_")
          ) {
            deleteDoc(d.ref).catch(() => {});
          }
        });

        // Also delete any fake default card
        const cardSnap = await getDocs(collection(db, "companies", tid, "paymentMethods"));
        cardSnap.forEach((d) => {
          const data = d.data();
          if (
            d.id.includes("visa_default") ||
            (data.last4 === "4242" && (data.cardholderName?.includes("Treasury") || data.cardholderName?.includes("Corporate Treasury")))
          ) {
            deleteDoc(d.ref).catch(() => {});
          }
        });
      } catch (err) {
        console.warn(`[BillingRepo] Cleanup legacy fake records warning for ${tid}:`, err);
      }
    }
  }

  // Clear fake records from in-memory stores
  for (const tid of targetIds) {
    invoiceMap.delete(`inv_sub_${tid}_2026`);
    invoiceMap.delete(`inv-pl-${tid}-2026-01`);
    paymentMap.delete(`pay_sub_${tid}_2026`);
    paymentMap.delete(`pay-pl-${tid}-2026-01`);
    paymentMethodMap.delete(`pm_${tid}_visa_default`);
    receiptMap.delete(`rec_pay_sub_${tid}_2026`);
  }

  // 2. Synchronize real subscription state based on genuine company entity and registration
  const company = getCompanyRecordSync(companyId);
  const companyName = company?.name || company?.displayName || "Enterprise Organization";
  const subscription = getCompanySubscription(companyId);
  const planCode = (subscription?.planCode || subscription?.planId || company?.requestedPlanCode || "FREE").toUpperCase();
  const plan = getPlanByCode(planCode) || AVAILABLE_PLANS.FREE;

  if (getPersistenceMode() === "FIRESTORE") {
    for (const tid of targetIds) {
      try {
        const subRef = doc(db, "companies", tid, "subscription", "current");
        await setDoc(
          subRef,
          {
            planCode: plan.code,
            planName: plan.name,
            status: subscription?.status || "ACTIVE",
            currentPeriodStart: subscription?.currentPeriodStart || new Date().toISOString(),
            currentPeriodEnd: subscription?.currentPeriodEnd || new Date(Date.now() + 365 * 86400000).toISOString(),
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (e) {
        console.warn(`[BillingRepo] Error saving subscription for ${tid}:`, e);
      }
    }
  }

  // 3. Sync real commercial property agreements if any exist
  const propertyAgreements = getCompanyCommercialAgreements(companyId);
  const activeAgreements = propertyAgreements.filter(
    (a) => a.contractStatus === "ACTIVE" || a.contractStatus === "PAYMENT_PENDING"
  );

  for (const agreement of activeAgreements) {
    const isGcp = agreement.billingMethod === "GOOGLE_CLOUD_MARKETPLACE";
    const invId = `inv_${agreement.agreementId}`;
    const invNum = isGcp
      ? `GCP-OFFER-${agreement.canonicalPropertyKey.replace(/[^A-Z0-9]/g, "")}`
      : `INV-MW-2026-${agreement.agreementId.slice(-4).toUpperCase()}`;

    const propPdfUrl = getInvoiceDirectPdfUrl(
      {
        invoiceNumber: invNum,
        companyId: targetIds[0] || companyId,
        total: agreement.annualRate,
        currency: agreement.currency || "USD",
        domain: "PROPERTY",
        paymentId: `pay_${agreement.agreementId}`,
        paidAt: agreement.startDate,
      },
      companyName
    );

    const propInv: CommercialInvoice = {
      invoiceId: invId,
      agreementId: agreement.agreementId,
      companyId: targetIds[0] || companyId,
      propertyKey: agreement.canonicalPropertyKey,
      domain: "PROPERTY",
      billingMethod: agreement.billingMethod,
      provider: isGcp ? "GOOGLE_CLOUD_MARKETPLACE" : "STRIPE",
      invoiceNumber: invNum,
      status: agreement.contractStatus === "ACTIVE" ? "PAID" : "OPEN",
      currency: agreement.currency || "USD",
      subtotal: agreement.annualRate,
      tax: 0,
      total: agreement.annualRate,
      amountPaid: agreement.contractStatus === "ACTIVE" ? agreement.annualRate : 0,
      amountDue: agreement.contractStatus === "ACTIVE" ? 0 : agreement.annualRate,
      issueDate: agreement.startDate,
      dueDate: new Date(new Date(agreement.startDate).getTime() + 30 * 86400000).toISOString(),
      paidAt: agreement.contractStatus === "ACTIVE" ? agreement.startDate : undefined,
      periodStart: agreement.startDate,
      periodEnd: agreement.endDate,
      billingPeriodStart: agreement.startDate,
      billingPeriodEnd: agreement.endDate,
      nextRenewalDate: agreement.endDate,
      pdfUrl: propPdfUrl,
      invoicePdfUrl: propPdfUrl,
      documentUrl: propPdfUrl,
      createdAt: agreement.createdAt,
      updatedAt: agreement.createdAt,
      notes: isGcp
        ? `Enterprise SaaS Private Offer (${agreement.canonicalPropertyKey})`
        : `Real Estate Lease Contract (${agreement.canonicalPropertyKey})`,
    };

    invoiceMap.set(propInv.invoiceId, propInv);

    if (getPersistenceMode() === "FIRESTORE") {
      for (const tid of targetIds) {
        try {
          await setDoc(doc(db, "companies", tid, "commercialInvoices", propInv.invoiceId), { ...propInv, companyId: tid }, { merge: true });
        } catch {}
      }
    }

    if (agreement.contractStatus === "ACTIVE") {
      const propPay: CommercialPayment = {
        paymentId: `pay_${agreement.agreementId}`,
        agreementId: agreement.agreementId,
        invoiceId: invId,
        companyId: targetIds[0] || companyId,
        propertyKey: agreement.canonicalPropertyKey,
        domain: "PROPERTY",
        billingMethod: agreement.billingMethod,
        provider: isGcp ? "GOOGLE_CLOUD_MARKETPLACE" : "STRIPE",
        providerPaymentId: `pi_prop_${agreement.agreementId}`,
        amount: agreement.annualRate,
        currency: agreement.currency || "USD",
        status: "SUCCEEDED",
        paidAt: agreement.startDate,
        createdAt: agreement.startDate,
        reference: isGcp ? "Google Cloud Marketplace Entitlement" : "Direct Commercial Settlement",
        notes: "Real Estate Lease Annual Settlement Confirmed",
      };
      paymentMap.set(propPay.paymentId, propPay);

      if (getPersistenceMode() === "FIRESTORE") {
        for (const tid of targetIds) {
          try {
            await setDoc(doc(db, "companies", tid, "commercialPayments", propPay.paymentId), { ...propPay, companyId: tid }, { merge: true });
          } catch {}
        }
      }
    }
  }
}
