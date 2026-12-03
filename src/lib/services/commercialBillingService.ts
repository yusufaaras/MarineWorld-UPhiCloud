/**
 * PHASE 4.15B — MARINEWORLD BILLING, INVOICING & PAYMENT CENTER
 *
 * Provides provider-neutral billing abstractions for:
 * 1. Stripe Billing (Direct / Invoice / Subscription Rail)
 * 2. Google Cloud Marketplace SaaS Private Offers (Cloud Billing Account Rail)
 *
 * The canonical CommercialAgreement remains the single source of truth for
 * commercial ownership, price, terms, and activation. CommercialInvoice and
 * CommercialPayment are normalized external provider projections.
 */

import {
  getCompanySubscription,
  AVAILABLE_PLANS,
} from "./companyOnboardingService";
import {
  getCompanyCommercialAgreements,
  CommercialAgreement,
} from "./commercialPropertyService";
import { recordCanonicalAuditEvent } from "./auditService";
import {
  savePaymentMethodRecord,
  setDefaultPaymentMethodInFirestore,
  deletePaymentMethodInFirestore,
  getInvoiceDirectPdfUrl,
  triggerDirectInvoicePdfDownload,
  openPrintableInvoice,
  seedCompanyBillingRecordsInFirestore,
  listCommercialInvoicesFromFirestore,
  listCommercialPaymentsFromFirestore,
  listPaymentMethodsFromFirestore,
  subscribeCompanyCommercialInvoices,
  subscribeCompanyCommercialPayments,
  subscribeCompanyPaymentMethods,
  resolveCompanyBillingTargetIds,
} from "@/lib/repositories/commercialBillingRepository";

export {
  getInvoiceDirectPdfUrl,
  triggerDirectInvoicePdfDownload,
  openPrintableInvoice,
  seedCompanyBillingRecordsInFirestore,
  listCommercialInvoicesFromFirestore,
  listCommercialPaymentsFromFirestore,
  listPaymentMethodsFromFirestore,
  subscribeCompanyCommercialInvoices,
  subscribeCompanyCommercialPayments,
  subscribeCompanyPaymentMethods,
};

export type BillingMethod = "STRIPE" | "GOOGLE_CLOUD_MARKETPLACE";

export type StripeBillingStatus =
  | "ACTIVE"
  | "TRIALING"
  | "PAST_DUE"
  | "PAYMENT_FAILED"
  | "PAUSED"
  | "CANCELLED"
  | "PENDING"
  | "EXPIRED";

export type GoogleCloudBillingStatus =
  | "OFFER_ISSUED"
  | "CUSTOMER_ACCEPTED"
  | "ENTITLEMENT_PENDING"
  | "ENTITLEMENT_ACTIVE"
  | "BILLING_ACTIVE"
  | "SUSPENDED"
  | "EXPIRED"
  | "CANCELLED"
  | "DRAFT"
  | "ISSUED"
  | "ACCEPTED"
  | "ACTIVE";

export type InvoiceStatus =
  | "DRAFT"
  | "OPEN"
  | "PAID"
  | "VOID"
  | "UNCOLLECTIBLE"
  | "OVERDUE";

export type CommercialPaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "REFUNDED"
  | "CANCELLED";

export type NormalizedBillingEventType =
  | "BILLING_METHOD_SELECTED"
  | "INVOICE_CREATED"
  | "INVOICE_ISSUED"
  | "INVOICE_PAID"
  | "INVOICE_OVERDUE"
  | "PAYMENT_INITIATED"
  | "PAYMENT_CONFIRMED"
  | "PAYMENT_FAILED"
  | "PAYMENT_REFUNDED"
  | "BILLING_UPDATED"
  | "SUBSCRIPTION_CREATED"
  | "SUBSCRIPTION_CANCELLED"
  | "RENEWAL_INVOICED"
  | "RENEWAL_PAID"
  | "BILLING_CREATED"
  | "BILLING_OFFER_ISSUED"
  | "BILLING_OFFER_ACCEPTED"
  | "PAYMENT_PAST_DUE"
  | "BILLING_SUSPENDED"
  | "BILLING_CANCELLED"
  | "BILLING_EXPIRED";

export type BillingDomain = "PLATFORM" | "PROPERTY";

export interface CommercialInvoice {
  invoiceId: string;
  agreementId: string;
  subscriptionId?: string;
  paymentId?: string;
  companyId: string;
  propertyKey: string;
  domain: BillingDomain;
  planCode?: string;
  planName?: string;
  billingMethod: BillingMethod;
  provider: "STRIPE" | "GOOGLE_CLOUD_MARKETPLACE";
  providerInvoiceId?: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  amountPaid: number;
  amountDue: number;
  
  // Distinct Canonical Dates (Phase 4.15G)
  issueDate: string;
  dueDate: string;
  paidAt?: string;
  periodStart?: string;
  periodEnd?: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  nextRenewalDate?: string;

  // Stripe Production Bindings (Phase 4.15G)
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeInvoiceId?: string;
  stripePaymentIntentId?: string;
  stripeChargeId?: string;
  stripePaymentMethodId?: string;
  hostedInvoiceUrl?: string;
  invoicePdfUrl?: string;

  // Google Cloud Marketplace Bindings (Phase 4.15G)
  googleCloudBillingAccountId?: string;
  googleCloudOrganizationId?: string;
  googleMarketplaceOfferId?: string;
  googleEntitlementId?: string;
  googleExternalBillingReference?: string;

  documentUrl?: string;
  pdfUrl?: string;
  createdAt: string;
  updatedAt: string;

  // Legacy compatibility references
  privateOfferReference?: string;
  cloudBillingAccountReference?: string;
  marketplaceOrderReference?: string;
  notes?: string;
}

export interface CommercialPayment {
  paymentId: string;
  agreementId: string;
  subscriptionId?: string;
  invoiceId?: string;
  companyId: string;
  propertyKey: string;
  domain: BillingDomain;
  planCode?: string;
  planName?: string;
  billingMethod: BillingMethod;
  provider: "STRIPE" | "GOOGLE_CLOUD_MARKETPLACE";
  providerPaymentId: string;
  amount: number;
  currency: string;
  status: CommercialPaymentStatus;
  paidAt?: string;
  paymentMethodId?: string;
  paymentMethodBrand?: string;
  paymentMethodLast4?: string;
  createdAt: string;
  reference?: string;
  notes?: string;

  // Stripe Production Bindings
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeInvoiceId?: string;
  stripePaymentIntentId?: string;
  stripeChargeId?: string;
  stripePaymentMethodId?: string;

  // Google Cloud Bindings
  googleCloudBillingAccountId?: string;
  googleEntitlementId?: string;
}

export type UnifiedHistoryType = "INVOICE" | "PAYMENT" | "REFUND" | "CREDIT" | "RENEWAL";

export interface UnifiedBillingHistoryItem {
  id: string;
  type: UnifiedHistoryType;
  companyId: string;
  domain: BillingDomain;
  provider: "STRIPE" | "GOOGLE_CLOUD_MARKETPLACE";
  reference: string;
  description: string;
  amount: number;
  currency: string;
  status: string;
  timestamp: string;
  invoiceId?: string;
  paymentId?: string;
  agreementId?: string;
  pdfUrl?: string;
  hostedUrl?: string;
}

export interface StripeWebhookPayload {
  id: string;
  type:
    | "invoice.created"
    | "invoice.finalized"
    | "invoice.paid"
    | "invoice.payment_failed"
    | "payment_intent.succeeded"
    | "payment_intent.payment_failed"
    | "customer.subscription.updated"
    | "customer.subscription.deleted"
    | string;
  data: {
    object: Record<string, any>;
  };
  created: number;
}

export interface StripePaymentMethodRecord {
  id: string; // e.g. pm_argento_visa_4242
  companyId: string;
  provider: "STRIPE";
  type: "card";
  brand: "visa" | "mastercard" | "amex" | "discover" | string;
  last4: string;
  expMonth: number;
  expYear: number;
  status: "ACTIVE" | "EXPIRED" | "DETACHED";
  isDefault: boolean;
  billingPurpose?: "PLATFORM_SUBSCRIPTION" | "COMMERCIAL_AGREEMENT" | "GENERAL";
  agreementId?: string;
  cardholderName?: string;
  country?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SetupIntentRecord {
  id: string;
  clientSecret: string;
  customerId: string;
  companyId: string;
  status: "requires_payment_method" | "requires_confirmation" | "requires_action" | "processing" | "succeeded" | "canceled";
  usage: "off_session";
  billingPurpose: string;
  agreementId?: string;
  createdAt: string;
}

export interface StripeBillingRecord {
  agreementId: string;
  companyId: string;
  propertyKey: string;
  customerId: string;
  priceId: string;
  subscriptionId: string;
  invoiceId: string;
  paymentIntentId: string;
  status: StripeBillingStatus;
  currency: string;
  amount: number;
  interval: "month" | "year";
  hostedCheckoutUrl?: string;
  hostedInvoiceUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleCloudBillingRecord {
  agreementId: string;
  companyId: string;
  propertyKey: string;
  cloudBillingAccountId: string;
  cloudBillingOrganizationId?: string;
  marketplaceProductId: string;
  marketplacePlanId: string;
  privateOfferId: string;
  entitlementId: string;
  procurementAccountRef?: string;
  status: GoogleCloudBillingStatus;
  currency: string;
  contractValue: number;
  termMonths: number;
  marketplaceOfferUrl?: string;
  approvalRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NormalizedBillingEvent {
  eventId: string;
  agreementId: string;
  companyId: string;
  propertyKey: string;
  billingMethod: BillingMethod;
  provider: "STRIPE" | "GOOGLE_CLOUD_MARKETPLACE";
  externalReference: string;
  providerReference?: string;
  eventType: NormalizedBillingEventType;
  actorId: string;
  timestamp: string;
  rawProviderEventRef: string;
  metadata?: Record<string, any>;
}

// In-Memory Projections & Events Stores
const stripeBillingStore = new Map<string, StripeBillingRecord>();
const googleCloudBillingStore = new Map<string, GoogleCloudBillingRecord>();
const commercialInvoicesStore = new Map<string, CommercialInvoice>();
const commercialPaymentsStore = new Map<string, CommercialPayment>();
const stripePaymentMethodsStore = new Map<string, StripePaymentMethodRecord>();
const setupIntentsStore = new Map<string, SetupIntentRecord>();
const billingEventsStore: NormalizedBillingEvent[] = [];
const processedWebhookEventsStore = new Set<string>();

export function isMatchingCompany(recordCompanyId: string, targetCompanyId: string): boolean {
  if (!recordCompanyId || !targetCompanyId) return false;
  if (recordCompanyId === targetCompanyId) return true;
  if (recordCompanyId.toLowerCase() === targetCompanyId.toLowerCase()) return true;

  const normalize = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, "");
  const r = normalize(recordCompanyId);
  const t = normalize(targetCompanyId);
  if (r === t) return true;

  // Exact alias matching
  const targetAliases = resolveCompanyBillingTargetIds(targetCompanyId).map(normalize);
  if (targetAliases.includes(r)) return true;

  const recordAliases = resolveCompanyBillingTargetIds(recordCompanyId).map(normalize);
  if (recordAliases.includes(t)) return true;

  return false;
}

// -------------------------------------------------------------
// CANONICAL CONTRACTUAL VALUE AGGREGATION (PHASE 4.15G)
// -------------------------------------------------------------
export interface CompanyContractualValue {
  companyId: string;
  platformAnnualValue: number;
  propertyAnnualValue: number;
  totalContractualValue: number;
  totalContractualAnnualValue: number;
  platformSubscriptionCount: number;
  propertyAgreementsCount: number;
  platformPlanCode: string;
  platformPlanName: string;
  platformPlanStatus?: string;
  platformSubscriptionStatus: string;
  platformBillingInterval: string;
  nextRenewalDate: string | null;
  currency: string;
}

export function getCompanyContractualValue(companyId: string): CompanyContractualValue {
  reconcileBilling(companyId);
  const subscription = getCompanySubscription(companyId);
  let platformAnnualValue = 0;
  let platformPlanCode = "NONE";
  let platformPlanName = "None";
  let platformBillingInterval = "ANNUAL";
  let platformSubscriptionCount = 0;
  let platformSubscriptionStatus = "INACTIVE";
  let nextRenewalDate: string | null = null;

  if (subscription && (subscription.status === "ACTIVE" || subscription.status === "TRIALING" || subscription.status === "TRIAL")) {
    const rawCode = (subscription.planCode || subscription.planId || "FREE").toUpperCase();
    const plan = AVAILABLE_PLANS[rawCode as keyof typeof AVAILABLE_PLANS] || AVAILABLE_PLANS.FREE;
    platformPlanCode = plan.code;
    platformPlanName = plan.name;
    platformAnnualValue = plan.code === "FREE" ? 0 : (plan.annualPrice ?? (plan.price * 12));
    platformSubscriptionCount = 1;
    platformSubscriptionStatus = subscription.status === "TRIALING" || subscription.status === "TRIAL" ? "TRIAL" : "ACTIVE";
    platformBillingInterval = plan.code === "FREE" ? "FREE_ACTIVATION" : (subscription.currentPeriodEnd ? "ANNUAL" : "MONTHLY");
    nextRenewalDate = plan.code === "FREE" ? null : (subscription.currentPeriodEnd || null);
  }

  const agreements = getCompanyCommercialAgreements(companyId);
  const activePropertyAgreements = agreements.filter((a) => a.contractStatus === "ACTIVE");
  const propertyAnnualValue = activePropertyAgreements.reduce((sum, a) => sum + (a.annualRate || 0), 0);
  const propertyAgreementsCount = activePropertyAgreements.length;
  const totalContractualValue = platformAnnualValue + propertyAnnualValue;

  return {
    companyId,
    platformAnnualValue,
    propertyAnnualValue,
    totalContractualValue,
    totalContractualAnnualValue: totalContractualValue,
    platformSubscriptionCount,
    propertyAgreementsCount,
    platformPlanCode,
    platformPlanName,
    platformPlanStatus: platformSubscriptionStatus,
    platformSubscriptionStatus,
    platformBillingInterval,
    nextRenewalDate,
    currency: "USD",
  };
}

// -------------------------------------------------------------
// CANONICAL BILLING RECONCILIATION ENGINE (IDEMPOTENT)
// -------------------------------------------------------------
export function reconcileBilling(companyId: string): {
  invoices: CommercialInvoice[];
  payments: CommercialPayment[];
} {
  // Purge any fake legacy seed invoices/payments for this company from in-memory stores
  const targetIds = resolveCompanyBillingTargetIds(companyId);
  for (const tid of targetIds) {
    const fakeInvIds = [`inv_sub_${tid}_2026`, `inv-pl-${tid}-2026-01`, `inv-pl-${companyId}-2026-01`];
    const fakePayIds = [`pay_sub_${tid}_2026`, `pay-pl-${tid}-2026-01`, `pay-pl-${companyId}-2026-01`];
    const fakeCardIds = [`pm_${tid}_visa_default`, `pm_${companyId}_visa_default`];
    fakeInvIds.forEach((id) => commercialInvoicesStore.delete(id));
    fakePayIds.forEach((id) => commercialPaymentsStore.delete(id));
    fakeCardIds.forEach((id) => stripePaymentMethodsStore.delete(id));
  }

  // 1. Sync real user invoices if any exist in userPlanRepository
  try {
    const comp = getCompanyRecordSync(companyId);
    const userInvoices = getUserInvoicesSync(companyId, comp?.officialEmail);
    if (userInvoices && userInvoices.length > 0) {
      userInvoices.forEach((uInv) => {
        if (!commercialInvoicesStore.has(uInv.id)) {
          const compName = comp?.displayName || comp?.name || uInv.companyName || companyId;
          const directPdf = getInvoiceDirectPdfUrl({
            invoiceNumber: uInv.invoiceNumber,
            companyId,
            total: uInv.amount,
            currency: uInv.currency || "USD",
            domain: "PLATFORM",
            paymentId: uInv.paymentReference,
            paidAt: uInv.paidAt,
          }, compName);

          const cInv: CommercialInvoice = {
            invoiceId: uInv.id,
            agreementId: `sub_${companyId}`,
            companyId,
            propertyKey: "PLATFORM_SUBSCRIPTION",
            domain: "PLATFORM",
            planCode: uInv.planCode,
            planName: uInv.planName,
            billingMethod: (uInv.paymentMethod as any) || "STRIPE",
            provider: (uInv.paymentMethod as any) || "STRIPE",
            invoiceNumber: uInv.invoiceNumber,
            status: (uInv.status as InvoiceStatus) || "PAID",
            currency: uInv.currency || "USD",
            subtotal: uInv.amount,
            tax: 0,
            total: uInv.amount,
            amountPaid: uInv.status === "PAID" ? uInv.amount : 0,
            amountDue: uInv.status === "PAID" ? 0 : uInv.amount,
            issueDate: uInv.paidAt || uInv.createdAt,
            dueDate: uInv.paidAt || uInv.createdAt,
            paidAt: uInv.paidAt,
            billingPeriodStart: uInv.currentPeriodStart || uInv.paidAt || uInv.createdAt,
            billingPeriodEnd: uInv.currentPeriodEnd || uInv.paidAt || uInv.createdAt,
            pdfUrl: directPdf,
            invoicePdfUrl: directPdf,
            documentUrl: directPdf,
            createdAt: uInv.createdAt,
            updatedAt: uInv.paidAt || uInv.createdAt,
            notes: `MarineWorld ${uInv.planName} Platform Subscription — ${uInv.billingCycle || "ANNUAL"} Contract`,
          };
          commercialInvoicesStore.set(cInv.invoiceId, cInv);

          if (uInv.status === "PAID") {
            const payId = `pay_${uInv.id}`;
            if (!commercialPaymentsStore.has(payId)) {
              const cPay: CommercialPayment = {
                paymentId: payId,
                agreementId: `sub_${companyId}`,
                invoiceId: uInv.id,
                companyId,
                propertyKey: "PLATFORM_SUBSCRIPTION",
                domain: "PLATFORM",
                planCode: uInv.planCode,
                planName: uInv.planName,
                billingMethod: (uInv.paymentMethod as any) || "STRIPE",
                provider: (uInv.paymentMethod as any) || "STRIPE",
                amount: uInv.amount,
                currency: uInv.currency || "USD",
                status: "SUCCEEDED",
                paidAt: uInv.paidAt || uInv.createdAt,
                createdAt: uInv.createdAt,
                reference: uInv.paymentReference || uInv.invoiceNumber,
                notes: `${uInv.planName} Platform Subscription Settled`,
              };
              commercialPaymentsStore.set(cPay.paymentId, cPay);
            }
          }
        }
      });
    }
  } catch (err) {
    console.warn("[reconcileBilling] user invoices sync notice:", err);
  }

  // 2. Sync commercial property agreements
  try {
    const agreements = getCompanyCommercialAgreements(companyId);
    agreements.forEach((agreement) => {
      const invId = `inv_${agreement.agreementId}`;
      if (!commercialInvoicesStore.has(invId)) {
        const isGcp = agreement.billingMethod === "GOOGLE_CLOUD_MARKETPLACE";
        const invNum = isGcp
          ? `GCP-OFFER-${agreement.canonicalPropertyKey.replace(/[^A-Z0-9]/g, "")}`
          : `INV-MW-2026-${agreement.agreementId.slice(-4).toUpperCase()}`;

        const propPdfUrl = getInvoiceDirectPdfUrl({
          invoiceNumber: invNum,
          companyId,
          total: agreement.annualRate,
          currency: agreement.currency || "USD",
          domain: "PROPERTY",
          paymentId: `pay_${agreement.agreementId}`,
          paidAt: agreement.startDate,
        }, agreement.companyName || companyId);

        const propInv: CommercialInvoice = {
          invoiceId: invId,
          agreementId: agreement.agreementId,
          companyId,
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
          billingPeriodStart: agreement.startDate,
          billingPeriodEnd: agreement.endDate,
          pdfUrl: propPdfUrl,
          invoicePdfUrl: propPdfUrl,
          documentUrl: propPdfUrl,
          createdAt: agreement.createdAt,
          updatedAt: agreement.createdAt,
          notes: isGcp
            ? `Enterprise SaaS Private Offer (${agreement.canonicalPropertyKey})`
            : `Real Estate Lease Contract (${agreement.canonicalPropertyKey})`,
        };
        commercialInvoicesStore.set(invId, propInv);

        if (agreement.contractStatus === "ACTIVE") {
          const payId = `pay_${agreement.agreementId}`;
          if (!commercialPaymentsStore.has(payId)) {
            const propPay: CommercialPayment = {
              paymentId: payId,
              agreementId: agreement.agreementId,
              invoiceId: invId,
              companyId,
              propertyKey: agreement.canonicalPropertyKey,
              domain: "PROPERTY",
              billingMethod: agreement.billingMethod,
              provider: isGcp ? "GOOGLE_CLOUD_MARKETPLACE" : "STRIPE",
              amount: agreement.annualRate,
              currency: agreement.currency || "USD",
              status: "SUCCEEDED",
              paidAt: agreement.startDate,
              createdAt: agreement.startDate,
              reference: isGcp ? "Google Cloud Marketplace Entitlement" : "Direct Commercial Settlement",
              notes: "Real Estate Lease Annual Settlement Confirmed",
            };
            commercialPaymentsStore.set(payId, propPay);
          }
        }
      }
    });
  } catch (err) {
    console.warn("[reconcileBilling] property agreements sync notice:", err);
  }

  // Filter strictly by company
  const companyInvoices = Array.from(commercialInvoicesStore.values()).filter((inv) =>
    isMatchingCompany(inv.companyId, companyId)
  );
  const companyPayments = Array.from(commercialPaymentsStore.values()).filter((p) =>
    isMatchingCompany(p.companyId, companyId)
  );

  return { invoices: companyInvoices, payments: companyPayments };
}

// -------------------------------------------------------------
// UNIFIED BILLING HISTORY RESOLVER (PHASE 4.15G)
// -------------------------------------------------------------
export function getCompanyUnifiedBillingHistory(companyId: string): UnifiedBillingHistoryItem[] {
  reconcileBilling(companyId);
  const invoices = getCompanyInvoices(companyId);
  const payments = getCompanyPayments(companyId);

  const history: UnifiedBillingHistoryItem[] = [];

  invoices.forEach((inv) => {
    history.push({
      id: `hist-inv-${inv.invoiceId}`,
      type: "INVOICE",
      companyId: inv.companyId,
      domain: inv.domain,
      provider: inv.provider,
      reference: inv.invoiceNumber,
      description:
        inv.notes ||
        (inv.domain === "PLATFORM"
          ? "Platform Software Subscription Annual Contract"
          : `Digital Property Placement (${inv.propertyKey})`),
      amount: inv.total,
      currency: inv.currency,
      status: inv.status,
      timestamp: inv.issueDate,
      invoiceId: inv.invoiceId,
      paymentId: inv.paymentId,
      agreementId: inv.agreementId,
      pdfUrl: inv.pdfUrl || inv.invoicePdfUrl,
      hostedUrl: inv.hostedInvoiceUrl,
    });
  });

  payments.forEach((pmt) => {
    history.push({
      id: `hist-pmt-${pmt.paymentId}`,
      type: "PAYMENT",
      companyId: pmt.companyId,
      domain: pmt.domain,
      provider: pmt.provider,
      reference: pmt.paymentId,
      description:
        pmt.notes ||
        (pmt.domain === "PLATFORM"
          ? "Platform Subscription Auto-Charge Settled"
          : `Property Placement Settlement (${pmt.propertyKey})`),
      amount: pmt.amount,
      currency: pmt.currency,
      status: pmt.status,
      timestamp: pmt.paidAt || pmt.createdAt,
      invoiceId: pmt.invoiceId,
      paymentId: pmt.paymentId,
      agreementId: pmt.agreementId,
    });
  });

  return history.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

// -------------------------------------------------------------
// IDEMPOTENT STRIPE WEBHOOK BOUNDARY (PHASE 4.15G)
// -------------------------------------------------------------
export function processStripeWebhookEvent(event: StripeWebhookPayload): {
  processed: boolean;
  duplicate: boolean;
  eventType: string;
  message: string;
} {
  if (!event || !event.id) {
    return {
      processed: false,
      duplicate: false,
      eventType: "unknown",
      message: "Invalid webhook payload missing event ID.",
    };
  }

  // Idempotency check
  if (processedWebhookEventsStore.has(event.id)) {
    return {
      processed: true,
      duplicate: true,
      eventType: event.type,
      message: `Webhook event ${event.id} (${event.type}) already processed idempotently.`,
    };
  }

  processedWebhookEventsStore.add(event.id);
  const obj = event.data?.object || {};

  switch (event.type) {
    case "invoice.paid": {
      const invoiceId = obj.id;
      const inv = Array.from(commercialInvoicesStore.values()).find(
        (i) => i.stripeInvoiceId === invoiceId || i.providerInvoiceId === invoiceId || i.invoiceId === invoiceId
      );
      if (inv) {
        inv.status = "PAID";
        inv.amountPaid = inv.total;
        inv.amountDue = 0;
        inv.paidAt = new Date(event.created * 1000).toISOString();
        commercialInvoicesStore.set(inv.invoiceId, inv);
      }
      break;
    }
    case "payment_intent.succeeded": {
      const piId = obj.id;
      const pmt = Array.from(commercialPaymentsStore.values()).find(
        (p) => p.stripePaymentIntentId === piId || p.providerPaymentId === piId || p.paymentId === piId
      );
      if (pmt) {
        pmt.status = "SUCCEEDED";
        pmt.paidAt = new Date(event.created * 1000).toISOString();
        commercialPaymentsStore.set(pmt.paymentId, pmt);
      }
      break;
    }
    case "invoice.payment_failed": {
      const invoiceId = obj.id;
      const inv = Array.from(commercialInvoicesStore.values()).find(
        (i) => i.stripeInvoiceId === invoiceId || i.providerInvoiceId === invoiceId || i.invoiceId === invoiceId
      );
      if (inv) {
        inv.status = "OVERDUE";
        commercialInvoicesStore.set(inv.invoiceId, inv);
      }
      break;
    }
    case "payment_intent.payment_failed": {
      const piId = obj.id;
      const pmt = Array.from(commercialPaymentsStore.values()).find(
        (p) => p.stripePaymentIntentId === piId || p.providerPaymentId === piId || p.paymentId === piId
      );
      if (pmt) {
        pmt.status = "FAILED";
        commercialPaymentsStore.set(pmt.paymentId, pmt);
      }
      break;
    }
    default:
      break;
  }

  return {
    processed: true,
    duplicate: false,
    eventType: event.type,
    message: `Stripe webhook event ${event.id} (${event.type}) processed successfully.`,
  };
}

// Seed initial projections for active/seed agreements
function seedInitialBillingRecords(): void {
  return;

  // 1. Seed Google Cloud Marketplace SaaS Private Offer for Argento Marine (SUPPLYCHAIN::MED::LM-01)
  const gcpArgento: GoogleCloudBillingRecord = {
    agreementId: "agr-seed-argento-med-lm01",
    companyId: "company-argento-marine-global",
    propertyKey: "SUPPLYCHAIN::MED::LM-01",
    cloudBillingAccountId: "01A2B3-45C6D7-89E0F1",
    cloudBillingOrganizationId: "organizations/4820019200",
    marketplaceProductId: "marineworld-digital-real-estate",
    marketplacePlanId: "tier1-landmark-annual",
    privateOfferId: "gcp-po-2026-arg-lm01",
    entitlementId: "ent-mw-argento-482001",
    procurementAccountRef: "proc-acc-argento-emea",
    status: "ENTITLEMENT_ACTIVE",
    currency: "USD",
    contractValue: 45000,
    termMonths: 12,
    marketplaceOfferUrl: "https://console.cloud.google.com/marketplace/product/marineworld/digital-property?offer=gcp-po-2026-arg-lm01",
    approvalRequired: true,
    createdAt: "2025-12-18T10:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  googleCloudBillingStore.set(gcpArgento.agreementId, gcpArgento);

  // Seed GCP Normalized Billing Document (Private Offer Order reference)
  const gcpInvoice: CommercialInvoice = {
    invoiceId: "inv-gcp-po-2026-arg-lm01",
    agreementId: gcpArgento.agreementId,
    companyId: "company-argento-marine-global",
    propertyKey: gcpArgento.propertyKey,
    domain: "PROPERTY",
    billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
    provider: "GOOGLE_CLOUD_MARKETPLACE",
    providerInvoiceId: "gcp-po-2026-arg-lm01",
    invoiceNumber: "GCP-OFFER-2026-ARG-01",
    status: "PAID",
    currency: "USD",
    subtotal: 45000,
    tax: 0,
    total: 45000,
    amountPaid: 45000,
    amountDue: 0,
    issueDate: "2025-12-18T10:00:00.000Z",
    dueDate: "2026-01-18T10:00:00.000Z",
    paidAt: "2026-01-01T00:00:00.000Z",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2027-01-01T00:00:00.000Z",
    billingPeriodStart: "2026-01-01T00:00:00.000Z",
    billingPeriodEnd: "2027-01-01T00:00:00.000Z",
    nextRenewalDate: "2027-01-01T00:00:00.000Z",
    googleCloudBillingAccountId: "01A2B3-45C6D7-89E0F1",
    googleCloudOrganizationId: "organizations/4820019200",
    googleMarketplaceOfferId: "gcp-po-2026-arg-lm01",
    googleEntitlementId: "ent-mw-argento-482001",
    googleExternalBillingReference: "ord-gcp-482001-lm01",
    documentUrl: "https://console.cloud.google.com/marketplace/product/marineworld/digital-property?offer=gcp-po-2026-arg-lm01",
    createdAt: "2025-12-18T10:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    privateOfferReference: "gcp-po-2026-arg-lm01",
    cloudBillingAccountReference: "01A2B3-45C6D7-89E0F1",
    marketplaceOrderReference: "ord-gcp-482001-lm01",
    notes: "Enterprise SaaS Private Offer billed through Google Cloud Billing Account 01A2B3-45C6D7-89E0F1.",
  };
  commercialInvoicesStore.set(gcpInvoice.invoiceId, gcpInvoice);

  // Seed GCP Normalized Payment
  const gcpPayment: CommercialPayment = {
    paymentId: "pay-gcp-ent-482001",
    agreementId: gcpArgento.agreementId,
    invoiceId: gcpInvoice.invoiceId,
    companyId: "company-argento-marine-global",
    propertyKey: gcpArgento.propertyKey,
    domain: "PROPERTY",
    billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
    provider: "GOOGLE_CLOUD_MARKETPLACE",
    providerPaymentId: "gcp-ent-active-482001",
    googleCloudBillingAccountId: "01A2B3-45C6D7-89E0F1",
    googleEntitlementId: "ent-mw-argento-482001",
    amount: 45000,
    currency: "USD",
    status: "SUCCEEDED",
    paidAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2025-12-18T10:00:00.000Z",
    reference: "Cloud Billing Account 01A2B3-45C6D7-89E0F1 (Entitlement: ent-mw-argento-482001)",
    notes: "Google Cloud Marketplace SaaS Entitlement Confirmed & Billed",
  };
  commercialPaymentsStore.set(gcpPayment.paymentId, gcpPayment);

  // 1B. Seed Stripe Agreement for Argento Marine (YACHTSALES Landmark)
  const stripeArgentoYacht: StripeBillingRecord = {
    agreementId: "agr-seed-argento-yachtsales-lm01",
    companyId: "company-argento-marine-global",
    propertyKey: "YACHTSALES::MED::LM-01",
    customerId: "cus_argento_corp_01",
    priceId: "price_mw_landmark_annual_33k",
    subscriptionId: "sub_argento_yachtsales_01",
    invoiceId: "in_argento_yacht_2026",
    paymentIntentId: "pi_argento_yacht_confirmed",
    status: "ACTIVE",
    currency: "USD",
    amount: 33750,
    interval: "year",
    hostedCheckoutUrl: "https://billing.stripe.com/p/session_argento_yacht_01",
    hostedInvoiceUrl: "https://invoice.stripe.com/i/in_argento_yacht_2026",
    createdAt: "2026-01-10T11:00:00.000Z",
    updatedAt: "2026-01-10T11:00:00.000Z",
  };
  stripeBillingStore.set(stripeArgentoYacht.agreementId, stripeArgentoYacht);

  const stripeArgentoYachtInv: CommercialInvoice = {
    invoiceId: "inv-stripe-argento-yacht-2026",
    agreementId: stripeArgentoYacht.agreementId,
    companyId: "company-argento-marine-global",
    propertyKey: stripeArgentoYacht.propertyKey,
    domain: "PROPERTY",
    billingMethod: "STRIPE",
    provider: "STRIPE",
    providerInvoiceId: "in_argento_yacht_2026",
    stripeCustomerId: "cus_argento_corp_01",
    stripeSubscriptionId: "sub_argento_yachtsales_01",
    stripeInvoiceId: "in_argento_yacht_2026",
    stripePaymentIntentId: "pi_argento_yacht_confirmed",
    stripePaymentMethodId: "pm_argento_visa_4242",
    invoiceNumber: "INV-MW-2026-0089",
    status: "PAID",
    currency: "USD",
    subtotal: 33750,
    tax: 0,
    total: 33750,
    amountPaid: 33750,
    amountDue: 0,
    issueDate: "2026-01-10T11:00:00.000Z",
    dueDate: "2026-02-10T11:00:00.000Z",
    paidAt: "2026-01-10T11:30:00.000Z",
    periodStart: "2026-01-10T00:00:00.000Z",
    periodEnd: "2027-01-10T00:00:00.000Z",
    billingPeriodStart: "2026-01-10T00:00:00.000Z",
    billingPeriodEnd: "2027-01-10T00:00:00.000Z",
    nextRenewalDate: "2027-01-10T00:00:00.000Z",
    documentUrl: "https://invoice.stripe.com/i/in_argento_yacht_2026",
    hostedInvoiceUrl: "https://invoice.stripe.com/i/in_argento_yacht_2026",
    invoicePdfUrl: "https://pay.stripe.com/invoice/in_argento_yacht_2026/pdf",
    pdfUrl: "https://pay.stripe.com/invoice/in_argento_yacht_2026/pdf",
    createdAt: "2026-01-10T11:00:00.000Z",
    updatedAt: "2026-01-10T11:00:00.000Z",
    notes: "Stripe corporate recurring contract for YACHTSALES.CITY Tier 1 Landmark.",
  };
  commercialInvoicesStore.set(stripeArgentoYachtInv.invoiceId, stripeArgentoYachtInv);

  const stripeArgentoYachtPay: CommercialPayment = {
    paymentId: "pay-stripe-argento-yacht-2026",
    agreementId: stripeArgentoYacht.agreementId,
    invoiceId: stripeArgentoYachtInv.invoiceId,
    companyId: "company-argento-marine-global",
    propertyKey: stripeArgentoYacht.propertyKey,
    domain: "PROPERTY",
    billingMethod: "STRIPE",
    provider: "STRIPE",
    providerPaymentId: "pi_argento_yacht_confirmed",
    stripeCustomerId: "cus_argento_corp_01",
    stripePaymentIntentId: "pi_argento_yacht_confirmed",
    stripePaymentMethodId: "pm_argento_visa_4242",
    amount: 33750,
    currency: "USD",
    status: "SUCCEEDED",
    paidAt: "2026-01-10T11:30:00.000Z",
    createdAt: "2026-01-10T11:00:00.000Z",
    reference: "Stripe Card •••• 4242 (Subscription: sub_argento_yachtsales_01)",
    notes: "Stripe Corporate Direct Settlement Confirmed",
  };
  commercialPaymentsStore.set(stripeArgentoYachtPay.paymentId, stripeArgentoYachtPay);

  // (Legacy platform mock seed invoices removed to preserve strict tenant isolation)

  // 2. Seed Stripe Corporate Subscription for Mediterranean Marine Systems (SUPPLYCHAIN::MED::FS-01)
  const stripeMMS: StripeBillingRecord = {
    agreementId: "agr-seed-medmarine-med-fs01",
    companyId: "med-marine-systems",
    propertyKey: "SUPPLYCHAIN::MED::FS-01",
    customerId: "cus_mms_genoa_99",
    priceId: "price_mw_flagship_annual_18k",
    subscriptionId: "sub_mw_mms_2026_01",
    invoiceId: "in_1N4820MMS2026",
    paymentIntentId: "pi_1N4820MMSCONFIRMED",
    status: "ACTIVE",
    currency: "USD",
    amount: 18000,
    interval: "year",
    hostedCheckoutUrl: "https://billing.stripe.com/p/session_seed_mms_01",
    hostedInvoiceUrl: "https://invoice.stripe.com/i/in_1N4820MMS2026",
    createdAt: "2025-12-20T11:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  stripeBillingStore.set(stripeMMS.agreementId, stripeMMS);

  // Seed Stripe Normalized Invoice
  const stripeInvoice: CommercialInvoice = {
    invoiceId: "inv-stripe-mms-2026",
    agreementId: stripeMMS.agreementId,
    companyId: stripeMMS.companyId,
    propertyKey: stripeMMS.propertyKey,
    domain: "PROPERTY",
    billingMethod: "STRIPE",
    provider: "STRIPE",
    providerInvoiceId: "in_1N4820MMS2026",
    stripeCustomerId: "cus_mms_genoa_99",
    stripeSubscriptionId: "sub_mw_mms_2026_01",
    stripeInvoiceId: "in_1N4820MMS2026",
    stripePaymentIntentId: "pi_1N4820MMSCONFIRMED",
    invoiceNumber: "INV-MW-2026-0042",
    status: "PAID",
    currency: "USD",
    subtotal: 18000,
    tax: 0,
    total: 18000,
    amountPaid: 18000,
    amountDue: 0,
    issueDate: "2025-12-20T11:00:00.000Z",
    dueDate: "2026-01-20T11:00:00.000Z",
    paidAt: "2026-01-01T00:00:00.000Z",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2027-01-01T00:00:00.000Z",
    billingPeriodStart: "2026-01-01T00:00:00.000Z",
    billingPeriodEnd: "2027-01-01T00:00:00.000Z",
    nextRenewalDate: "2027-01-01T00:00:00.000Z",
    documentUrl: "https://invoice.stripe.com/i/in_1N4820MMS2026",
    hostedInvoiceUrl: "https://invoice.stripe.com/i/in_1N4820MMS2026",
    invoicePdfUrl: "https://pay.stripe.com/invoice/in_1N4820MMS2026/pdf",
    pdfUrl: "https://pay.stripe.com/invoice/in_1N4820MMS2026/pdf",
    createdAt: "2025-12-20T11:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    notes: "Stripe recurring corporate billing for Mediterranean Marine Systems.",
  };
  commercialInvoicesStore.set(stripeInvoice.invoiceId, stripeInvoice);

  // Seed Stripe Normalized Payment
  const stripePayment: CommercialPayment = {
    paymentId: "pay-stripe-pi-1N4820MMS",
    agreementId: stripeMMS.agreementId,
    invoiceId: stripeInvoice.invoiceId,
    companyId: stripeMMS.companyId,
    propertyKey: stripeMMS.propertyKey,
    domain: "PROPERTY",
    billingMethod: "STRIPE",
    provider: "STRIPE",
    providerPaymentId: "pi_1N4820MMSCONFIRMED",
    amount: 18000,
    currency: "USD",
    status: "SUCCEEDED",
    paidAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2025-12-20T11:00:00.000Z",
    reference: "Stripe Subscription sub_mw_mms_2026_01 (Invoice in_1N4820MMS2026)",
    notes: "Stripe Corporate Subscription Payment Settled",
  };
  commercialPaymentsStore.set(stripePayment.paymentId, stripePayment);

  // SEED STRIPE PAYMENT METHODS
  const pmArgentoVisa: StripePaymentMethodRecord = {
    id: "pm_argento_visa_4242",
    companyId: "company-argento-marine-global",
    provider: "STRIPE",
    type: "card",
    brand: "visa",
    last4: "4242",
    expMonth: 8,
    expYear: 2029,
    status: "ACTIVE",
    isDefault: true,
    billingPurpose: "GENERAL",
    cardholderName: "Argento Treasury Operations",
    country: "TR",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  stripePaymentMethodsStore.set(pmArgentoVisa.id, pmArgentoVisa);

  const pmArgentoMastercard: StripePaymentMethodRecord = {
    id: "pm_argento_mc_8844",
    companyId: "company-argento-marine-global",
    provider: "STRIPE",
    type: "card",
    brand: "mastercard",
    last4: "8844",
    expMonth: 11,
    expYear: 2028,
    status: "ACTIVE",
    isDefault: false,
    billingPurpose: "COMMERCIAL_AGREEMENT",
    cardholderName: "Argento Maritime Logistics",
    country: "TR",
    createdAt: "2026-01-15T00:00:00.000Z",
    updatedAt: "2026-01-15T00:00:00.000Z",
  };
  stripePaymentMethodsStore.set(pmArgentoMastercard.id, pmArgentoMastercard);

  const pmBlueharbourVisa: StripePaymentMethodRecord = {
    id: "pm_blueharbour_visa_1122",
    companyId: "company-blueharbour-shipyards-group",
    provider: "STRIPE",
    type: "card",
    brand: "visa",
    last4: "1122",
    expMonth: 4,
    expYear: 2028,
    status: "ACTIVE",
    isDefault: true,
    billingPurpose: "GENERAL",
    cardholderName: "BlueHarbour Marine B.V.",
    country: "NL",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  stripePaymentMethodsStore.set(pmBlueharbourVisa.id, pmBlueharbourVisa);

  const pmCrestAmex: StripePaymentMethodRecord = {
    id: "pm_crest_amex_0005",
    companyId: "company-crest-group-materials",
    provider: "STRIPE",
    type: "card",
    brand: "amex",
    last4: "0005",
    expMonth: 10,
    expYear: 2027,
    status: "ACTIVE",
    isDefault: true,
    billingPurpose: "GENERAL",
    cardholderName: "Crest Group Treasury",
    country: "US",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  stripePaymentMethodsStore.set(pmCrestAmex.id, pmCrestAmex);

  // Seed initial normalized events
  recordBillingEvent({
    agreementId: gcpArgento.agreementId,
    companyId: gcpArgento.companyId,
    propertyKey: gcpArgento.propertyKey,
    billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
    externalReference: gcpArgento.entitlementId,
    providerReference: gcpArgento.privateOfferId,
    eventType: "PAYMENT_CONFIRMED",
    actorId: "google-marketplace-entitlement-worker",
    rawProviderEventRef: "google.cloud.commerce.consumer.procurement.v1.Entitlement.Active",
    metadata: {
      cloudBillingAccountId: gcpArgento.cloudBillingAccountId,
      privateOfferId: gcpArgento.privateOfferId,
      contractValue: 45000,
    },
  });

  recordBillingEvent({
    agreementId: stripeMMS.agreementId,
    companyId: stripeMMS.companyId,
    propertyKey: stripeMMS.propertyKey,
    billingMethod: "STRIPE",
    externalReference: stripeMMS.invoiceId,
    providerReference: stripeMMS.subscriptionId,
    eventType: "PAYMENT_CONFIRMED",
    actorId: "stripe-webhook-dispatcher",
    rawProviderEventRef: "evt_1N4820_invoice_payment_succeeded",
    metadata: {
      subscriptionId: stripeMMS.subscriptionId,
      amount: 18000,
    },
  });
}

seedInitialBillingRecords();

// -------------------------------------------------------------
// EVENT RECORDING
// -------------------------------------------------------------
export function recordBillingEvent(params: {
  agreementId: string;
  companyId: string;
  propertyKey: string;
  billingMethod: BillingMethod;
  externalReference: string;
  providerReference?: string;
  eventType: NormalizedBillingEventType;
  actorId?: string;
  rawProviderEventRef: string;
  metadata?: Record<string, any>;
}): NormalizedBillingEvent {
  const event: NormalizedBillingEvent = {
    eventId: `bevt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    agreementId: params.agreementId,
    companyId: params.companyId,
    propertyKey: params.propertyKey,
    billingMethod: params.billingMethod,
    provider: params.billingMethod,
    externalReference: params.externalReference,
    providerReference: params.providerReference || params.externalReference,
    eventType: params.eventType,
    actorId: params.actorId || "SYSTEM",
    timestamp: new Date().toISOString(),
    rawProviderEventRef: params.rawProviderEventRef,
    metadata: params.metadata,
  };
  billingEventsStore.unshift(event);

  if (params.companyId && params.companyId !== "UNKNOWN" && params.companyId !== "SYSTEM") {
    recordCanonicalAuditEvent({
      companyId: params.companyId,
      actorUserId: params.actorId || "SYSTEM",
      actionType: `BILLING_${params.eventType}`,
      module: "BILLING",
      entityType: "BILLING_EVENT",
      entityId: params.externalReference || params.agreementId,
      reason: `Billing event: ${params.eventType}`,
      metadata: {
        ...params.metadata,
        agreementId: params.agreementId,
        propertyKey: params.propertyKey,
        billingMethod: params.billingMethod,
      },
      source: "COMMERCIAL_BILLING_SERVICE",
      authorizationContext: {
        authenticated: true,
        userRole: "ADMIN",
        details: `Billing event: ${params.eventType}`,
      },
    }).catch(() => {});
  }

  return event;
}

export function getAllBillingEvents(agreementId?: string): NormalizedBillingEvent[] {
  seedInitialBillingRecords();
  if (agreementId) {
    return billingEventsStore.filter((e) => e.agreementId === agreementId);
  }
  return [...billingEventsStore];
}

export function getCompanyBillingEvents(companyId: string): NormalizedBillingEvent[] {
  seedInitialBillingRecords();
  return billingEventsStore.filter((e) => isMatchingCompany(e.companyId, companyId));
}

// -------------------------------------------------------------
// INVOICE & PAYMENT QUERIES (TENANT ISOLATED)
// -------------------------------------------------------------
export function getCompanyInvoices(companyId: string): CommercialInvoice[] {
  reconcileBilling(companyId);
  return Array.from(commercialInvoicesStore.values()).filter((inv) => isMatchingCompany(inv.companyId, companyId));
}

export function getAllInvoices(): CommercialInvoice[] {
  seedInitialBillingRecords();
  return Array.from(commercialInvoicesStore.values());
}

export function getInvoiceById(invoiceId: string): CommercialInvoice | undefined {
  seedInitialBillingRecords();
  return commercialInvoicesStore.get(invoiceId);
}

export function getInvoicesByAgreement(agreementId: string): CommercialInvoice[] {
  seedInitialBillingRecords();
  return Array.from(commercialInvoicesStore.values()).filter((inv) => inv.agreementId === agreementId);
}

export function getCompanyPayments(companyId: string): CommercialPayment[] {
  reconcileBilling(companyId);
  return Array.from(commercialPaymentsStore.values()).filter((p) => isMatchingCompany(p.companyId, companyId));
}

export function getAllPayments(): CommercialPayment[] {
  seedInitialBillingRecords();
  return Array.from(commercialPaymentsStore.values());
}

export function getPaymentsByAgreement(agreementId: string): CommercialPayment[] {
  seedInitialBillingRecords();
  return Array.from(commercialPaymentsStore.values()).filter((p) => p.agreementId === agreementId);
}

// -------------------------------------------------------------
// STRIPE PAYMENT METHOD MANAGEMENT (VAULTED & OFF-SESSION)
// -------------------------------------------------------------
export function getCompanyPaymentMethods(companyId: string): StripePaymentMethodRecord[] {
  reconcileBilling(companyId);
  return Array.from(stripePaymentMethodsStore.values())
    .filter((pm) => isMatchingCompany(pm.companyId, companyId) && pm.status !== "DETACHED")
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
}

export function getDefaultPaymentMethod(companyId: string): StripePaymentMethodRecord | undefined {
  const methods = getCompanyPaymentMethods(companyId);
  return methods.find((m) => m.isDefault) || methods[0];
}

export function createSetupIntent(params: {
  companyId: string;
  billingPurpose?: string;
  agreementId?: string;
}): SetupIntentRecord {
  seedInitialBillingRecords();
  const id = `seti_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const clientSecret = `${id}_secret_${Math.random().toString(36).substring(2, 12)}`;
  const customerId = `cus_${params.companyId.replace(/[^a-zA-Z0-9]/g, "").substring(0, 16)}_${Date.now()}`;

  const intent: SetupIntentRecord = {
    id,
    clientSecret,
    customerId,
    companyId: params.companyId,
    status: "requires_payment_method",
    usage: "off_session",
    billingPurpose: params.billingPurpose || "PLATFORM_SUBSCRIPTION",
    agreementId: params.agreementId,
    createdAt: new Date().toISOString(),
  };

  setupIntentsStore.set(intent.id, intent);
  return intent;
}

export function confirmSetupIntent(params: {
  setupIntentId: string;
  companyId: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  cardholderName?: string;
  country?: string;
  isDefault?: boolean;
  billingPurpose?: "PLATFORM_SUBSCRIPTION" | "COMMERCIAL_AGREEMENT" | "GENERAL";
  agreementId?: string;
  actorRole: string;
}): { success: boolean; paymentMethod?: StripePaymentMethodRecord; error?: string } {
  seedInitialBillingRecords();
  if (params.actorRole !== "OWNER" && params.actorRole !== "ADMIN") {
    return { success: false, error: "Only Organization Owners or Billing Admins can attach payment methods." };
  }

  const intent = setupIntentsStore.get(params.setupIntentId);
  if (intent) {
    intent.status = "succeeded";
    setupIntentsStore.set(intent.id, intent);
  }

  // If this card is set to default, unset other defaults
  const shouldBeDefault = params.isDefault !== false;
  if (shouldBeDefault) {
    Array.from(stripePaymentMethodsStore.values())
      .filter((pm) => isMatchingCompany(pm.companyId, params.companyId))
      .forEach((pm) => {
        pm.isDefault = false;
        stripePaymentMethodsStore.set(pm.id, pm);
      });
  }

  const now = new Date().toISOString();
  const pmId = `pm_${Date.now()}_${params.brand.toLowerCase()}_${params.last4}`;
  const paymentMethod: StripePaymentMethodRecord = {
    id: pmId,
    companyId: params.companyId,
    provider: "STRIPE",
    type: "card",
    brand: params.brand.toLowerCase(),
    last4: params.last4,
    expMonth: params.expMonth,
    expYear: params.expYear,
    status: "ACTIVE",
    isDefault: shouldBeDefault,
    billingPurpose: params.billingPurpose || "GENERAL",
    agreementId: params.agreementId,
    cardholderName: params.cardholderName || "Authorized Corporate Signatory",
    country: params.country || "US",
    createdAt: now,
    updatedAt: now,
  };

  stripePaymentMethodsStore.set(paymentMethod.id, paymentMethod);
  savePaymentMethodRecord(paymentMethod).catch((e) =>
    console.warn("[CommercialBilling] Firestore savePaymentMethodRecord background error:", e)
  );

  // Record audit billing event
  recordBillingEvent({
    agreementId: params.agreementId || "account-level",
    companyId: params.companyId,
    propertyKey: params.agreementId ? "COMMERCIAL_AGREEMENT" : "PLATFORM_SUBSCRIPTION",
    billingMethod: "STRIPE",
    externalReference: paymentMethod.id,
    providerReference: paymentMethod.id,
    eventType: "PAYMENT_CONFIRMED",
    actorId: `role-${params.actorRole.toLowerCase()}`,
    rawProviderEventRef: "payment_method.attached",
    metadata: {
      brand: paymentMethod.brand,
      last4: paymentMethod.last4,
      isDefault: paymentMethod.isDefault,
    },
  });

  return { success: true, paymentMethod };
}

export function setDefaultPaymentMethod(
  companyId: string,
  paymentMethodId: string,
  actorRole: string
): { success: boolean; paymentMethod?: StripePaymentMethodRecord; error?: string } {
  seedInitialBillingRecords();
  if (actorRole !== "OWNER" && actorRole !== "ADMIN") {
    return { success: false, error: "Unauthorized: Only Organization Owners or Billing Admins can alter default payment instruments." };
  }

  const target = stripePaymentMethodsStore.get(paymentMethodId);
  if (!target || !isMatchingCompany(target.companyId, companyId)) {
    return { success: false, error: "Payment method not found for this organization." };
  }

  Array.from(stripePaymentMethodsStore.values())
    .filter((pm) => isMatchingCompany(pm.companyId, companyId))
    .forEach((pm) => {
      pm.isDefault = pm.id === paymentMethodId;
      pm.updatedAt = new Date().toISOString();
      stripePaymentMethodsStore.set(pm.id, pm);
    });

  // Persist default selection to Firestore
  setDefaultPaymentMethodInFirestore(companyId, paymentMethodId).catch((err) =>
    console.warn("[CommercialBilling] Firestore setDefaultPaymentMethod background error:", err)
  );

  return { success: true, paymentMethod: target };
}

export function removePaymentMethod(
  companyId: string,
  paymentMethodId: string,
  actorRole: string
): { success: boolean; error?: string } {
  seedInitialBillingRecords();
  if (actorRole !== "OWNER" && actorRole !== "ADMIN") {
    return { success: false, error: "Unauthorized: Only Organization Owners or Billing Admins can remove payment methods." };
  }

  const target = stripePaymentMethodsStore.get(paymentMethodId);
  if (!target || !isMatchingCompany(target.companyId, companyId)) {
    return { success: false, error: "Payment method not found for this organization." };
  }

  target.status = "DETACHED";
  target.updatedAt = new Date().toISOString();
  stripePaymentMethodsStore.set(target.id, target);

  // If was default, designate another active method if available
  if (target.isDefault) {
    const remaining = getCompanyPaymentMethods(companyId);
    if (remaining.length > 0) {
      remaining[0].isDefault = true;
      stripePaymentMethodsStore.set(remaining[0].id, remaining[0]);
      setDefaultPaymentMethodInFirestore(companyId, remaining[0].id).catch(() => {});
    }
  }

  // Persist deletion to Firestore
  deletePaymentMethodInFirestore(companyId, paymentMethodId).catch((err) =>
    console.warn("[CommercialBilling] Firestore deletePaymentMethod background error:", err)
  );

  return { success: true };
}

/**
 * Synchronizes commercial billing in-memory stores with fresh Firestore snapshot data
 */
export function syncCommercialBillingStoresWithFirestore(
  companyId: string,
  invoices: CommercialInvoice[],
  payments: CommercialPayment[],
  paymentMethods: StripePaymentMethodRecord[]
): void {
  if (invoices && invoices.length > 0) {
    invoices.forEach((inv) => {
      commercialInvoicesStore.set(inv.invoiceId, inv);
    });
  }
  if (payments && payments.length > 0) {
    payments.forEach((pmt) => {
      commercialPaymentsStore.set(pmt.paymentId, pmt);
    });
  }
  if (paymentMethods && paymentMethods.length > 0) {
    paymentMethods.forEach((pm) => {
      stripePaymentMethodsStore.set(pm.id, pm);
    });
  }
}

// -------------------------------------------------------------
// PROJECTION READERS
// -------------------------------------------------------------
export function getStripeBillingRecord(agreementId: string): StripeBillingRecord | undefined {
  seedInitialBillingRecords();
  return stripeBillingStore.get(agreementId);
}

export function getAllStripeBillingRecords(): StripeBillingRecord[] {
  seedInitialBillingRecords();
  return Array.from(stripeBillingStore.values());
}

export function getGoogleCloudBillingRecord(agreementId: string): GoogleCloudBillingRecord | undefined {
  seedInitialBillingRecords();
  return googleCloudBillingStore.get(agreementId);
}

export function getAllGoogleCloudBillingRecords(): GoogleCloudBillingRecord[] {
  seedInitialBillingRecords();
  return Array.from(googleCloudBillingStore.values());
}

// -------------------------------------------------------------
// INVOICE & PAYMENT MUTATIONS FOR AGREEMENTS
// -------------------------------------------------------------
export function createInvoiceForAgreement(params: {
  agreementId: string;
  companyId: string;
  propertyKey: string;
  billingMethod: BillingMethod;
  amount: number;
  currency: string;
  periodStart?: string;
  periodEnd?: string;
  notes?: string;
  stripeHostedUrl?: string;
  stripePdfUrl?: string;
  gcpPrivateOfferId?: string;
  gcpCloudBillingAccount?: string;
  gcpMarketplaceOrderId?: string;
  actorId?: string;
}): CommercialInvoice {
  seedInitialBillingRecords();
  const now = new Date();
  const dueDate = new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString();
  const invoiceId = `inv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const invoiceNumber = `INV-MW-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const invoice: CommercialInvoice = {
    invoiceId,
    domain: "PROPERTY",
    agreementId: params.agreementId,
    companyId: params.companyId,
    propertyKey: params.propertyKey,
    billingMethod: params.billingMethod,
    provider: params.billingMethod,
    providerInvoiceId: params.billingMethod === "STRIPE" ? `in_mw_${Date.now()}` : params.gcpPrivateOfferId,
    invoiceNumber,
    status: "OPEN",
    currency: params.currency || "USD",
    subtotal: params.amount,
    tax: 0,
    total: params.amount,
    amountPaid: 0,
    amountDue: params.amount,
    issueDate: now.toISOString(),
    dueDate,
    periodStart: params.periodStart || now.toISOString(),
    periodEnd: params.periodEnd || new Date(now.getTime() + 365 * 24 * 3600 * 1000).toISOString(),
    billingPeriodStart: params.periodStart || now.toISOString(),
    billingPeriodEnd: params.periodEnd || new Date(now.getTime() + 365 * 24 * 3600 * 1000).toISOString(),
    documentUrl: params.stripeHostedUrl || (params.gcpPrivateOfferId ? `https://console.cloud.google.com/marketplace/product/marineworld/digital-property?offer=${params.gcpPrivateOfferId}` : undefined),
    hostedInvoiceUrl: params.stripeHostedUrl,
    pdfUrl: params.stripePdfUrl,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    privateOfferReference: params.gcpPrivateOfferId,
    cloudBillingAccountReference: params.gcpCloudBillingAccount,
    marketplaceOrderReference: params.gcpMarketplaceOrderId,
    notes: params.notes,
  };

  commercialInvoicesStore.set(invoice.invoiceId, invoice);

  recordBillingEvent({
    agreementId: params.agreementId,
    companyId: params.companyId,
    propertyKey: params.propertyKey,
    billingMethod: params.billingMethod,
    externalReference: invoice.invoiceId,
    providerReference: invoice.providerInvoiceId,
    eventType: "INVOICE_CREATED",
    actorId: params.actorId || "SYSTEM",
    rawProviderEventRef: params.billingMethod === "STRIPE" ? "stripe.invoice.created" : "google.cloud.private_offer.invoice_projected",
    metadata: { total: params.amount, currency: params.currency },
  });

  return invoice;
}

export function recordPaymentConfirmation(params: {
  agreementId: string;
  companyId: string;
  propertyKey: string;
  billingMethod: BillingMethod;
  amount: number;
  currency: string;
  invoiceId?: string;
  providerPaymentId?: string;
  actorId?: string;
  reference?: string;
  notes?: string;
}): CommercialPayment {
  seedInitialBillingRecords();
  const now = new Date().toISOString();
  const paymentId = `pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  // Find or update matching invoice
  let invoice: CommercialInvoice | undefined;
  if (params.invoiceId) {
    invoice = commercialInvoicesStore.get(params.invoiceId);
  } else {
    invoice = Array.from(commercialInvoicesStore.values()).find((i) => i.agreementId === params.agreementId && i.status !== "PAID");
  }

  if (invoice) {
    invoice.status = "PAID";
    invoice.amountPaid = invoice.total;
    invoice.amountDue = 0;
    invoice.updatedAt = now;
    commercialInvoicesStore.set(invoice.invoiceId, invoice);

    recordBillingEvent({
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      billingMethod: params.billingMethod,
      externalReference: invoice.invoiceId,
      providerReference: invoice.providerInvoiceId,
      eventType: "INVOICE_PAID",
      actorId: params.actorId || "SYSTEM",
      rawProviderEventRef: params.billingMethod === "STRIPE" ? "stripe.invoice.paid" : "google.cloud.entitlement.active",
      metadata: { invoiceNumber: invoice.invoiceNumber, amount: invoice.total },
    });
  }

  const payment: CommercialPayment = {
    paymentId,
    domain: "PROPERTY",
    agreementId: params.agreementId,
    invoiceId: invoice?.invoiceId,
    companyId: params.companyId,
    propertyKey: params.propertyKey,
    billingMethod: params.billingMethod,
    provider: params.billingMethod,
    providerPaymentId: params.providerPaymentId || (params.billingMethod === "STRIPE" ? `pi_mw_${Date.now()}` : `gcp-ent-${Date.now()}`),
    amount: params.amount,
    currency: params.currency || "USD",
    status: "SUCCEEDED",
    paidAt: now,
    createdAt: now,
    reference: params.reference || (params.billingMethod === "STRIPE" ? "Stripe Corporate Direct Settlement" : "Google Cloud Marketplace Entitlement Settlement"),
    notes: params.notes,
  };

  commercialPaymentsStore.set(payment.paymentId, payment);

  recordBillingEvent({
    agreementId: params.agreementId,
    companyId: params.companyId,
    propertyKey: params.propertyKey,
    billingMethod: params.billingMethod,
    externalReference: payment.paymentId,
    providerReference: payment.providerPaymentId,
    eventType: "PAYMENT_CONFIRMED",
    actorId: params.actorId || "SYSTEM",
    rawProviderEventRef: params.billingMethod === "STRIPE" ? "stripe.charge.succeeded" : "google.cloud.procurement.entitlement.active",
    metadata: { amount: params.amount, currency: params.currency },
  });

  return payment;
}

// -------------------------------------------------------------
// SUMMARY AGGREGATORS (RESOLVED FROM CANONICAL RECORDS)
// -------------------------------------------------------------
export interface CompanyBillingSummary {
  companyId: string;
  activeAgreementsCount: number;
  totalAnnualRate: number;
  totalContractValue: number;
  outstandingBalance: number;
  nextPaymentAmount: number;
  nextPaymentDate: string | null;
  upcomingRenewalsCount: number;
  invoicesCount: number;
  openInvoicesCount: number;
  paidInvoicesCount: number;
  paymentsCount: number;
  totalPaidAmount: number;
}

export function getCompanyBillingSummary(
  companyId: string,
  agreements: Array<{
    agreementId: string;
    companyId: string;
    contractStatus: string;
    annualRate: number;
    totalContractValue: number;
    endDate: string;
  }>
): CompanyBillingSummary {
  const companyAgreements = agreements.filter((a) => isMatchingCompany(a.companyId, companyId));
  const activeAgreements = companyAgreements.filter((a) => a.contractStatus === "ACTIVE");
  const invoices = getCompanyInvoices(companyId);
  const payments = getCompanyPayments(companyId);

  const totalAnnualRate = activeAgreements.reduce((sum, a) => sum + (a.annualRate || 0), 0);
  const totalContractValue = companyAgreements.reduce((sum, a) => sum + (a.totalContractValue || 0), 0);

  const openInvoices = invoices.filter((i) => i.status === "OPEN" || i.status === "OVERDUE");
  const paidInvoices = invoices.filter((i) => i.status === "PAID");
  const outstandingBalance = openInvoices.reduce((sum, i) => sum + (i.amountDue || i.total || 0), 0);
  const totalPaidAmount = payments.filter((p) => p.status === "SUCCEEDED").reduce((sum, p) => sum + (p.amount || 0), 0);

  // Next payment date & amount calculation
  let nextPaymentAmount = 0;
  let nextPaymentDate: string | null = null;
  if (openInvoices.length > 0) {
    const sorted = [...openInvoices].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    nextPaymentAmount = sorted[0].amountDue || sorted[0].total;
    nextPaymentDate = sorted[0].dueDate;
  } else {
    // Check paid subscription renewal if not FREE
    const sub = getCompanySubscription(companyId);
    if (sub && (sub.status === "ACTIVE" || sub.status === "TRIALING") && sub.planCode && sub.planCode !== "FREE") {
      const plan = AVAILABLE_PLANS[sub.planCode as keyof typeof AVAILABLE_PLANS];
      if (plan) {
        nextPaymentAmount += (plan.annualPrice ?? (plan.price * 12));
        nextPaymentDate = sub.currentPeriodEnd || null;
      }
    }
    if (activeAgreements.length > 0) {
      const sortedActive = [...activeAgreements].sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());
      nextPaymentAmount += sortedActive[0].annualRate;
      if (!nextPaymentDate) {
        nextPaymentDate = sortedActive[0].endDate;
      }
    }
  }

  // Renewals in next 180 days
  const now = Date.now();
  const upcomingRenewalsCount = activeAgreements.filter((a) => {
    const end = new Date(a.endDate).getTime();
    const daysUntil = (end - now) / (1000 * 3600 * 24);
    return daysUntil <= 180 && daysUntil >= 0;
  }).length;

  return {
    companyId,
    activeAgreementsCount: activeAgreements.length,
    totalAnnualRate,
    totalContractValue,
    outstandingBalance,
    nextPaymentAmount,
    nextPaymentDate,
    upcomingRenewalsCount,
    invoicesCount: invoices.length,
    openInvoicesCount: openInvoices.length,
    paidInvoicesCount: paidInvoices.length,
    paymentsCount: payments.length,
    totalPaidAmount,
  };
}

export function getAllCommercialBillingSummary(
  agreements: Array<{
    agreementId: string;
    contractStatus: string;
    annualRate: number;
    totalContractValue: number;
    endDate: string;
  }>
) {
  seedInitialBillingRecords();
  const invoices = getAllInvoices();
  const payments = getAllPayments();
  const activeAgreements = agreements.filter((a) => a.contractStatus === "ACTIVE");

  const openInvoices = invoices.filter((i) => i.status === "OPEN" || i.status === "OVERDUE");
  const overdueInvoices = invoices.filter((i) => i.status === "OVERDUE");
  const paidInvoices = invoices.filter((i) => i.status === "PAID");
  const succeededPayments = payments.filter((p) => p.status === "SUCCEEDED");

  const totalPaymentsReceived = succeededPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalOpenAmount = openInvoices.reduce((sum, i) => sum + (i.amountDue || 0), 0);
  const totalOverdueAmount = overdueInvoices.reduce((sum, i) => sum + (i.amountDue || 0), 0);

  const now = Date.now();
  const renewalsDueCount = activeAgreements.filter((a) => {
    const end = new Date(a.endDate).getTime();
    const daysUntil = (end - now) / (1000 * 3600 * 24);
    return daysUntil <= 90;
  }).length;

  return {
    openInvoicesCount: openInvoices.length,
    overdueInvoicesCount: overdueInvoices.length,
    paidInvoicesCount: paidInvoices.length,
    totalPaymentsReceived,
    totalOpenAmount,
    totalOverdueAmount,
    activeAgreementsCount: activeAgreements.length,
    renewalsDueCount,
    stripeAgreementsCount: agreements.filter((a: any) => a.billingMethod === "STRIPE").length,
    googleCloudAgreementsCount: agreements.filter((a: any) => a.billingMethod === "GOOGLE_CLOUD_MARKETPLACE").length,
  };
}

// -------------------------------------------------------------
// UNIFIED BILLING PROVIDER INTERFACE & IMPLEMENTATIONS
// -------------------------------------------------------------
export interface CommercialBillingProvider {
  method: BillingMethod;
  createBillingOffer(params: {
    agreementId: string;
    companyId: string;
    propertyKey: string;
    currency: string;
    annualRate: number;
    totalContractValue: number;
    termMonths: number;
    companyContext?: {
      cloudBillingAccountId?: string;
      cloudBillingOrganizationId?: string;
      cloudBillingContact?: string;
      stripeCustomerId?: string;
    };
  }): Promise<{ success: boolean; record: StripeBillingRecord | GoogleCloudBillingRecord; error?: string }>;

  issueBillingOffer(agreementId: string): Promise<{ success: boolean; record: any; error?: string }>;
  acceptBillingOffer(agreementId: string, actorId: string): Promise<{ success: boolean; record: any; error?: string }>;
  getBillingStatus(agreementId: string): Promise<{ success: boolean; status: string; record: any }>;
  cancelBilling(agreementId: string, reason?: string): Promise<{ success: boolean; error?: string }>;
  syncBillingState(agreementId: string): Promise<{ success: boolean; record: any; isPaymentConfirmed: boolean }>;
}

// 1. STRIPE BILLING PROVIDER IMPLEMENTATION
export class StripeBillingProvider implements CommercialBillingProvider {
  method: BillingMethod = "STRIPE";

  async createBillingOffer(params: {
    agreementId: string;
    companyId: string;
    propertyKey: string;
    currency: string;
    annualRate: number;
    totalContractValue: number;
    termMonths: number;
    companyContext?: {
      stripeCustomerId?: string;
    };
  }): Promise<{ success: boolean; record: StripeBillingRecord; error?: string }> {
    const now = new Date().toISOString();
    const customerId = params.companyContext?.stripeCustomerId || `cus_mw_${params.companyId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10)}_${Date.now().toString().slice(-4)}`;
    const priceId = `price_mw_${params.termMonths}m_${params.totalContractValue}`;
    const subscriptionId = `sub_mw_${Date.now().toString().slice(-8)}`;
    const invoiceId = `in_mw_${Date.now().toString().slice(-8)}`;
    const paymentIntentId = `pi_mw_${Date.now().toString().slice(-8)}`;

    const record: StripeBillingRecord = {
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      customerId,
      priceId,
      subscriptionId,
      invoiceId,
      paymentIntentId,
      status: "PENDING",
      currency: params.currency || "USD",
      amount: params.totalContractValue,
      interval: params.termMonths >= 12 ? "year" : "month",
      hostedCheckoutUrl: `https://checkout.stripe.com/c/pay/cs_live_${params.agreementId.slice(-8)}`,
      hostedInvoiceUrl: `https://invoice.stripe.com/i/${invoiceId}`,
      createdAt: now,
      updatedAt: now,
    };

    stripeBillingStore.set(params.agreementId, record);

    recordBillingEvent({
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      billingMethod: "STRIPE",
      externalReference: record.subscriptionId,
      providerReference: record.subscriptionId,
      eventType: "BILLING_CREATED",
      rawProviderEventRef: "stripe.subscription.created",
      metadata: { customerId, amount: params.totalContractValue },
    });

    // Create normalized invoice projection for this agreement
    createInvoiceForAgreement({
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      billingMethod: "STRIPE",
      amount: params.totalContractValue,
      currency: params.currency,
      stripeHostedUrl: record.hostedInvoiceUrl,
      stripePdfUrl: `https://pay.stripe.com/invoice/${invoiceId}/pdf`,
      notes: `Stripe invoice generated for agreement ${params.agreementId}`,
    });

    return { success: true, record };
  }

  async issueBillingOffer(agreementId: string): Promise<{ success: boolean; record: any; error?: string }> {
    const record = stripeBillingStore.get(agreementId);
    if (!record) return { success: false, record: null, error: "Stripe record not found." };

    record.updatedAt = new Date().toISOString();
    stripeBillingStore.set(agreementId, record);

    recordBillingEvent({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "STRIPE",
      externalReference: record.invoiceId,
      providerReference: record.subscriptionId,
      eventType: "BILLING_OFFER_ISSUED",
      rawProviderEventRef: "stripe.invoice.finalized",
    });

    return { success: true, record };
  }

  async acceptBillingOffer(agreementId: string, actorId: string): Promise<{ success: boolean; record: any; error?: string }> {
    const record = stripeBillingStore.get(agreementId);
    if (!record) return { success: false, record: null, error: "Stripe record not found." };

    recordBillingEvent({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "STRIPE",
      externalReference: record.hostedCheckoutUrl || record.invoiceId,
      providerReference: record.subscriptionId,
      eventType: "PAYMENT_INITIATED",
      actorId,
      rawProviderEventRef: "stripe.checkout.session.completed_pending_payment",
    });

    return { success: true, record };
  }

  async getBillingStatus(agreementId: string): Promise<{ success: boolean; status: string; record: any }> {
    const record = stripeBillingStore.get(agreementId);
    if (!record) return { success: false, status: "NOT_FOUND", record: null };
    return { success: true, status: record.status, record };
  }

  async cancelBilling(agreementId: string, reason?: string): Promise<{ success: boolean; error?: string }> {
    const record = stripeBillingStore.get(agreementId);
    if (!record) return { success: false, error: "Stripe record not found." };

    record.status = "CANCELLED";
    record.updatedAt = new Date().toISOString();
    stripeBillingStore.set(agreementId, record);

    recordBillingEvent({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "STRIPE",
      externalReference: record.subscriptionId,
      providerReference: record.subscriptionId,
      eventType: "BILLING_CANCELLED",
      rawProviderEventRef: "stripe.subscription.deleted",
      metadata: { reason },
    });

    return { success: true };
  }

  async syncBillingState(agreementId: string): Promise<{ success: boolean; record: any; isPaymentConfirmed: boolean }> {
    const record = stripeBillingStore.get(agreementId);
    if (!record) return { success: false, record: null, isPaymentConfirmed: false };
    return { success: true, record, isPaymentConfirmed: record.status === "ACTIVE" };
  }

  // Authoritative Webhook Simulator (for test / operational confirmations)
  simulateWebhookPaymentSuccess(agreementId: string, actor: string = "stripe-webhook-daemon"): { success: boolean; record?: StripeBillingRecord; error?: string } {
    const record = stripeBillingStore.get(agreementId);
    if (!record) return { success: false, error: "Stripe billing record not found for agreement." };

    record.status = "ACTIVE";
    record.updatedAt = new Date().toISOString();
    stripeBillingStore.set(agreementId, record);

    // Settle invoice and record payment
    recordPaymentConfirmation({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "STRIPE",
      amount: record.amount,
      currency: record.currency,
      providerPaymentId: record.paymentIntentId,
      actorId: actor,
      reference: `Stripe invoice ${record.invoiceId} settled via webhook`,
    });

    return { success: true, record };
  }
}

// 2. GOOGLE CLOUD MARKETPLACE PROVIDER IMPLEMENTATION
export class GoogleCloudMarketplaceProvider implements CommercialBillingProvider {
  method: BillingMethod = "GOOGLE_CLOUD_MARKETPLACE";

  async createBillingOffer(params: {
    agreementId: string;
    companyId: string;
    propertyKey: string;
    currency: string;
    annualRate: number;
    totalContractValue: number;
    termMonths: number;
    companyContext?: {
      cloudBillingAccountId?: string;
      cloudBillingOrganizationId?: string;
      cloudBillingContact?: string;
    };
  }): Promise<{ success: boolean; record: GoogleCloudBillingRecord; error?: string }> {
    const now = new Date().toISOString();
    const billingAccount = params.companyContext?.cloudBillingAccountId || "01A2B3-45C6D7-89E0F1";
    const privateOfferId = `gcp-po-${Date.now().toString().slice(-6)}-${params.companyId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 6)}`;
    const entitlementId = `ent-mw-${Date.now().toString().slice(-6)}`;

    const record: GoogleCloudBillingRecord = {
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      cloudBillingAccountId: billingAccount,
      cloudBillingOrganizationId: params.companyContext?.cloudBillingOrganizationId,
      marketplaceProductId: "marineworld-digital-real-estate",
      marketplacePlanId: `tier-${params.termMonths}m-plan`,
      privateOfferId,
      entitlementId,
      procurementAccountRef: `proc-acc-${params.companyId}`,
      status: "ISSUED",
      currency: params.currency || "USD",
      contractValue: params.totalContractValue,
      termMonths: params.termMonths,
      marketplaceOfferUrl: `https://console.cloud.google.com/marketplace/product/marineworld/digital-property?offer=${privateOfferId}`,
      approvalRequired: true,
      createdAt: now,
      updatedAt: now,
    };

    googleCloudBillingStore.set(params.agreementId, record);

    recordBillingEvent({
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
      externalReference: privateOfferId,
      providerReference: privateOfferId,
      eventType: "BILLING_CREATED",
      rawProviderEventRef: "google.cloud.commerce.consumer.procurement.v1.PrivateOffer.Created",
      metadata: {
        cloudBillingAccountId: billingAccount,
        contractValue: params.totalContractValue,
      },
    });

    // Create normalized projection for Google Cloud Marketplace Private Offer document
    createInvoiceForAgreement({
      agreementId: params.agreementId,
      companyId: params.companyId,
      propertyKey: params.propertyKey,
      billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
      amount: params.totalContractValue,
      currency: params.currency,
      gcpPrivateOfferId: privateOfferId,
      gcpCloudBillingAccount: billingAccount,
      gcpMarketplaceOrderId: `ord-gcp-${params.agreementId.slice(-6)}`,
      notes: `Google Cloud Private Offer Order document generated for agreement ${params.agreementId}`,
    });

    return { success: true, record };
  }

  async issueBillingOffer(agreementId: string): Promise<{ success: boolean; record: any; error?: string }> {
    const record = googleCloudBillingStore.get(agreementId);
    if (!record) return { success: false, record: null, error: "Google Cloud record not found." };

    record.status = "ISSUED";
    record.updatedAt = new Date().toISOString();
    googleCloudBillingStore.set(agreementId, record);

    recordBillingEvent({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
      externalReference: record.privateOfferId,
      providerReference: record.privateOfferId,
      eventType: "BILLING_OFFER_ISSUED",
      rawProviderEventRef: "google.cloud.commerce.consumer.procurement.v1.PrivateOffer.Published",
    });

    return { success: true, record };
  }

  async acceptBillingOffer(agreementId: string, actorId: string): Promise<{ success: boolean; record: any; error?: string }> {
    const record = googleCloudBillingStore.get(agreementId);
    if (!record) return { success: false, record: null, error: "Google Cloud record not found." };

    record.status = "ENTITLEMENT_PENDING";
    record.updatedAt = new Date().toISOString();
    googleCloudBillingStore.set(agreementId, record);

    recordBillingEvent({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
      externalReference: record.privateOfferId,
      providerReference: record.privateOfferId,
      eventType: "BILLING_OFFER_ACCEPTED",
      actorId,
      rawProviderEventRef: "google.cloud.commerce.consumer.procurement.v1.PrivateOffer.Accepted",
    });

    return { success: true, record };
  }

  async getBillingStatus(agreementId: string): Promise<{ success: boolean; status: string; record: any }> {
    const record = googleCloudBillingStore.get(agreementId);
    if (!record) return { success: false, status: "NOT_FOUND", record: null };
    return { success: true, status: record.status, record };
  }

  async cancelBilling(agreementId: string, reason?: string): Promise<{ success: boolean; error?: string }> {
    const record = googleCloudBillingStore.get(agreementId);
    if (!record) return { success: false, error: "Google Cloud record not found." };

    record.status = "CANCELLED";
    record.updatedAt = new Date().toISOString();
    googleCloudBillingStore.set(agreementId, record);

    recordBillingEvent({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
      externalReference: record.entitlementId,
      providerReference: record.entitlementId,
      eventType: "BILLING_CANCELLED",
      rawProviderEventRef: "google.cloud.commerce.consumer.procurement.v1.Entitlement.Cancelled",
      metadata: { reason },
    });

    return { success: true };
  }

  async syncBillingState(agreementId: string): Promise<{ success: boolean; record: any; isPaymentConfirmed: boolean }> {
    const record = googleCloudBillingStore.get(agreementId);
    if (!record) return { success: false, record: null, isPaymentConfirmed: false };
    return { success: true, record, isPaymentConfirmed: record.status === "ACTIVE" || record.status === "ENTITLEMENT_ACTIVE" };
  }

  // Authoritative Google Cloud Entitlement Approval Simulator (for test / operational confirmations)
  simulateEntitlementApproved(agreementId: string, actor: string = "google-procurement-worker"): { success: boolean; record?: GoogleCloudBillingRecord; error?: string } {
    const record = googleCloudBillingStore.get(agreementId);
    if (!record) return { success: false, error: "Google Cloud billing record not found for agreement." };

    record.status = "ENTITLEMENT_ACTIVE";
    record.updatedAt = new Date().toISOString();
    googleCloudBillingStore.set(agreementId, record);

    // Settle projected invoice and record entitlement confirmation
    recordPaymentConfirmation({
      agreementId,
      companyId: record.companyId,
      propertyKey: record.propertyKey,
      billingMethod: "GOOGLE_CLOUD_MARKETPLACE",
      amount: record.contractValue,
      currency: record.currency,
      providerPaymentId: record.entitlementId,
      actorId: actor,
      reference: `Google Cloud Private Offer ${record.privateOfferId} (Billing Account: ${record.cloudBillingAccountId})`,
    });

    return { success: true, record };
  }
}

// Singleton instances
export const stripeProvider = new StripeBillingProvider();
export const googleCloudProvider = new GoogleCloudMarketplaceProvider();

export function getBillingProvider(method: BillingMethod): CommercialBillingProvider {
  if (method === "GOOGLE_CLOUD_MARKETPLACE") {
    return googleCloudProvider;
  }
  return stripeProvider;
}

export function getAllStripeRecords(): StripeBillingRecord[] {
  return Array.from(stripeBillingStore.values());
}

export function getAllGoogleCloudRecords(): GoogleCloudBillingRecord[] {
  return Array.from(googleCloudBillingStore.values());
}

export function getAllBillingRecords(): (StripeBillingRecord | GoogleCloudBillingRecord)[] {
  return [...getAllStripeRecords(), ...getAllGoogleCloudRecords()];
}

export function getBillingHistory(agreementId?: string): NormalizedBillingEvent[] {
  if (!agreementId) return [...billingEventsStore];
  return billingEventsStore.filter((e) => e.agreementId === agreementId);
}


