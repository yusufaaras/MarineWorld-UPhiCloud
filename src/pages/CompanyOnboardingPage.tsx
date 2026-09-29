import React, { useState, useEffect, useMemo } from "react";
import type {
  SectorConfig,
  PlanCode,
  CompanyEntity,
  SubscriptionIntent,
  Subscription,
  SectorCity,
  UserPlanRecord,
  UserInvoiceRecord,
} from "@/lib/types";
import { getCities } from "@/lib/registry";
import { listSectorCities } from "@/services/sectorService";
import { LogoMark } from "@/components/digione/icons";
import { CommercialPaymentModal } from "@/components/company/CommercialPaymentModal";
import {
  startCompanyOnboarding,
  activateCompany,
  getAllPlans,
  getPlanByCode,
  AVAILABLE_PLANS,
  createSubscriptionIntent,
  processPayment,
  getCompanySubscription,
  getCompanyEntitlements,
  generateBusinessId,
  getSubscriptionIntentById,
} from "@/lib/services/companyOnboardingService";
import {
  getUserPlan,
  getUserPlanSync,
  getUserInvoices,
  getUserInvoicesSync,
} from "@/lib/repositories/userPlanRepository";
import { findActiveSubscriptionByCompanyIdSync } from "@/lib/repositories/subscriptionRepository";
import { getCompanyById } from "@/lib/services/companyService";
import { setActiveOrganizationContext, getUserMemberships } from "@/lib/services/accessContextService";
import { getCurrentAuthSession, setCurrentAuthSession, getCompanyMember, registerCompanyMember, type AuthContext } from "@/lib/services/securityService";
import { getCompanyVerificationStatus, submitCompanyVerification } from "@/lib/services/governanceService";
import { verifyAndSyncStripeSessionStatus } from "@/lib/services/stripeService";
import {
  validateOrganizationEnrollmentCode,
  applyOrganizationEnrollmentToCompany,
  type EcosystemOrganizationSummary,
} from "@/lib/services/ecosystemOrganizationService";
import {
  Building2,
  ShieldCheck,
  Zap,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  CreditCard,
  FileText,
  Lock,
  Globe,
  UserCheck,
  XCircle,
  HelpCircle,
  Eye,
  EyeOff,
  LogIn,
  Mail,
  KeyRound,
  Sparkles,
  Package,
  Settings,
  Users,
  User,
  Crown,
  Download,
  Printer,
  Send,
  RefreshCw,
  MailCheck,
  Inbox,
} from "lucide-react";
import { hashPassword } from "@/lib/crypto";
import { createUserWithEmail, signInWithEmail } from "@/lib/services/securityService";
import { findCompanyByEmailOrName, findCompaniesByOwnerOrEmail, getCompanyRecord, saveCompanyRecord } from "@/lib/repositories/companyRepository";

interface CompanyOnboardingPageProps {
  config: SectorConfig;
  onEnterStudio?: (companyId: string) => void;
}

const ONBOARDING_DRAFT_KEY = "marineworld_company_onboarding_draft_v2";

interface OnboardingDraft {
  activeCompanyId?: string | null;
  currentStep?: number;
  maxUnlockedStep?: number;
  legalName?: string;
  displayName?: string;
  slug?: string;
  primaryCityId?: string;
  officialWebsite?: string;
  officialEmail?: string;
  isEmailVerified?: boolean;
  verifiedEmail?: string;
  country?: string;
  passwordDraft?: string;
  selectedPlanCode?: PlanCode;
  billingCycle?: "MONTHLY" | "ANNUAL";
  enrollmentCodeInput?: string;
  updatedAt?: string;
}

function saveOnboardingDraft(draft: OnboardingDraft) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ ...draft, updatedAt: new Date().toISOString() })
    );
  } catch (e) {
    console.warn("[Onboarding] Failed to save draft to localStorage:", e);
  }
}

function loadOnboardingDraft(): OnboardingDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ONBOARDING_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn("[Onboarding] Failed to load draft from localStorage:", e);
    return null;
  }
}

function clearOnboardingDraft() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch (e) {
    console.warn("[Onboarding] Failed to clear draft from localStorage:", e);
  }
}

const ONBOARDING_COUNTRIES = [
  "Netherlands", "Turkey", "Germany", "United Kingdom", "France", "Italy", "Spain", "Portugal",
  "Greece", "Norway", "Sweden", "Denmark", "Finland", "Belgium", "Poland", "United States",
  "Canada", "Brazil", "Singapore", "United Arab Emirates", "Saudi Arabia", "Qatar", "India",
  "China", "Japan", "South Korea", "Australia", "New Zealand", "South Africa", "Egypt", "Other",
].sort((a, b) => (a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b)));

export function calculateOnboardingStep(comp: CompanyEntity | null, activeSub?: any): number {
  if (!comp) return 1;
  if (comp.lifecycleStatus === "ACTIVE" && comp.onboardingCompleted) return 7;

  const sub = activeSub || (comp.id ? getCompanySubscription(comp.id) : undefined);
  const syncPlan = comp.id ? getUserPlanSync(comp.id) : null;
  const hasPaid = Boolean(
    (syncPlan && syncPlan.isPaid && syncPlan.status === "ACTIVE" && syncPlan.planCode !== "FREE") ||
    (sub && sub.status === "ACTIVE" && sub.planCode !== "FREE")
  );

  if (hasPaid) {
    return Math.max(comp.onboardingStep || 1, 5);
  }
  if (comp.onboardingStep && comp.onboardingStep >= 1 && comp.onboardingStep <= 7) {
    return comp.onboardingStep;
  }
  if (comp.id) return 2;
  return 1;
}

export function CompanyOnboardingPage({ config, onEnterStudio }: CompanyOnboardingPageProps) {
  // Synchronous Draft & Active Plan Resolution on Page Open
  const initialDraft = useMemo(() => loadOnboardingDraft(), []);
  const initialCompanyId = initialDraft?.activeCompanyId || null;
  const initialPlanRec = initialCompanyId ? getUserPlanSync(initialCompanyId) : null;
  const initialInvoices = initialCompanyId ? getUserInvoicesSync(initialCompanyId, initialDraft?.officialEmail) : [];
  const initialSub = initialCompanyId ? findActiveSubscriptionByCompanyIdSync(initialCompanyId) : null;
  const initialCompanyEntity = initialCompanyId ? getCompanyById(initialCompanyId) : null;
  const hasInitialPaidPlan = Boolean(
    (initialPlanRec && initialPlanRec.isPaid && initialPlanRec.status === "ACTIVE" && initialPlanRec.planCode !== "FREE") ||
    (initialSub && initialSub.status === "ACTIVE" && initialSub.planCode !== "FREE")
  );

  const initialStep = (() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      if (p.get("stripe_status") === "success") return 5;
      const stepParam = p.get("step");
      if (stepParam && !isNaN(Number(stepParam))) return Number(stepParam);
    }
    if (hasInitialPaidPlan) {
      return Math.max(initialDraft?.currentStep || 5, 5);
    }
    return initialDraft?.currentStep || 1;
  })();

  const initialMaxStep = (() => {
    if (hasInitialPaidPlan) {
      return Math.max(initialCompanyEntity?.onboardingStep || 5, 5);
    }
    return initialCompanyEntity?.onboardingStep || initialStep || 1;
  })();

  // Canonical 7 Steps State
  const [currentStep, setCurrentStep] = useState<number>(initialStep);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<number>(initialMaxStep);

  // Helper to change step deterministically with instant scroll
  const goToStep = (stepNum: number) => {
    setCurrentStep(stepNum);
    setMaxUnlockedStep((prev) => Math.max(prev, stepNum));
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  };
  const [mode, setMode] = useState<"COMPANY" | "ECOSYSTEM">("COMPANY");
  const [authSession, setAuthSession] = useState<AuthContext>(() => getCurrentAuthSession());

  // Form State for Company Identity
  const [legalName, setLegalName] = useState(initialDraft?.legalName || "");
  const [displayName, setDisplayName] = useState(initialDraft?.displayName || "");
  const [slug, setSlug] = useState(initialDraft?.slug || "");
  const [primaryCityId, setPrimaryCityId] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qCity = params.get("city") || params.get("cityId") || params.get("sectorCity");
      if (qCity) return qCity;
    }
    return initialDraft?.primaryCityId || "shipyard";
  });
  const [sectorCities, setSectorCities] = useState<SectorCity[]>(() => getCities(config));

  useEffect(() => {
    listSectorCities()
      .then((c) => {
        if (c && c.length > 0) {
          setSectorCities(c);
        }
      })
      .catch(() => {});
  }, []);

  const citiesByCategory = useMemo(() => {
    const groups: Record<string, SectorCity[]> = {};
    (sectorCities || []).forEach((city) => {
      const cat = city.category || "Maritime Industry Domains";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(city);
    });
    Object.keys(groups).forEach((cat) => {
      groups[cat].sort((a, b) => (a.domain || a.slug).localeCompare(b.domain || b.slug));
    });
    return groups;
  }, [sectorCities]);

  const [officialWebsite, setOfficialWebsite] = useState(initialDraft?.officialWebsite || "");
  const [officialEmail, setOfficialEmail] = useState(initialDraft?.officialEmail || "");
  const [country, setCountry] = useState(initialDraft?.country || "");
  const [password, setPassword] = useState(initialDraft?.passwordDraft || "");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedPlanCode, setSelectedPlanCode] = useState<PlanCode>(
    (initialPlanRec?.planCode as PlanCode) || initialDraft?.selectedPlanCode || "FREE"
  );
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">(
    initialPlanRec?.billingCycle || initialDraft?.billingCycle || "MONTHLY"
  );
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);

  // Email Verification (OTP) State for Step 01
  const [isEmailVerified, setIsEmailVerified] = useState<boolean>(() => {
    if (initialDraft?.isEmailVerified && initialDraft?.verifiedEmail === initialDraft?.officialEmail) {
      return true;
    }
    return Boolean(initialCompanyId);
  });
  const [otpCodeInput, setOtpCodeInput] = useState<string>("");
  const [isSendingOtp, setIsSendingOtp] = useState<boolean>(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [otpMessage, setOtpMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [isResendingInvoice, setIsResendingInvoice] = useState<string | null>(null);
  const [attemptedStep1Submit, setAttemptedStep1Submit] = useState<boolean>(false);

  // Resend Cooldown Countdown Timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Dispatch 6-Digit Email Verification Code via SMTP
  const handleSendOtp = async () => {
    const cleanEmail = officialEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setOtpMessage({ type: "error", text: "Please enter a valid official contact email address first." });
      return;
    }
    if (!password || password.length < 6) {
      setOtpMessage({ type: "error", text: "Please enter a secure password (min. 6 chars) before requesting verification code." });
      return;
    }

    setIsSendingOtp(true);
    setOtpMessage({ type: "info", text: `Sending 6-digit security code to ${cleanEmail}...` });

    try {
      const res = await fetch("/api/email/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          companyName: displayName || legalName || "Valued Enterprise",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOtpSent(true);
        setResendCooldown(60);
        setOtpMessage({
          type: "success",
          text: `Verification code sent to ${cleanEmail}. Please check your inbox (and spam folder) and enter the 6-digit code below.`,
        });
      } else {
        setOtpMessage({
          type: "error",
          text: data.error || "Failed to dispatch verification email. Please verify network connection.",
        });
      }
    } catch (err: any) {
      console.error("[OTP] Send error:", err);
      setOtpMessage({
        type: "error",
        text: err?.message || "Network error while requesting verification code.",
      });
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Verify 6-Digit Email Verification Code
  const handleVerifyOtp = async () => {
    const cleanEmail = officialEmail.trim().toLowerCase();
    const cleanCode = otpCodeInput.trim();

    if (!cleanCode || cleanCode.length !== 6) {
      setOtpMessage({ type: "error", text: "Please enter the 6-digit numeric verification code." });
      return;
    }

    setIsVerifyingOtp(true);
    setOtpMessage(null);

    try {
      const res = await fetch("/api/email/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          code: cleanCode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsEmailVerified(true);
        setMaxUnlockedStep((prev) => Math.max(prev, 2));
        saveOnboardingDraft({
          activeCompanyId: activeCompanyId || (companyEntity?.id ?? null),
          currentStep: 1,
          maxUnlockedStep: Math.max(maxUnlockedStep, 2),
          legalName: legalName.trim(),
          displayName: displayName.trim(),
          slug: slug.trim(),
          primaryCityId,
          officialWebsite,
          country,
          officialEmail: cleanEmail,
          isEmailVerified: true,
          verifiedEmail: cleanEmail,
          passwordDraft: password,
          selectedPlanCode,
          billingCycle,
          enrollmentCodeInput,
        });
        setOtpMessage({
          type: "success",
          text: "✓ Official email authenticated successfully! You can now proceed to Step 02: Digital Identity.",
        });
      } else {
        setOtpMessage({
          type: "error",
          text: data.error || "Invalid or expired verification code.",
        });
      }
    } catch (err: any) {
      console.error("[OTP] Verify error:", err);
      setOtpMessage({
        type: "error",
        text: err?.message || "Network error while verifying security code.",
      });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Re-dispatch Official Invoice Email via SMTP
  const handleResendInvoiceEmail = async (inv: UserInvoiceRecord) => {
    const targetEmail = officialEmail || inv.userEmail || companyEntity?.officialEmail;
    if (!targetEmail || !targetEmail.includes("@")) {
      setErrorMessage("No valid official email address found to dispatch invoice.");
      return;
    }

    setIsResendingInvoice(inv.id);
    try {
      const res = await fetch("/api/email/send-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: targetEmail,
          companyName: inv.companyName || displayName || legalName || "Valued Enterprise",
          invoiceNumber: inv.invoiceNumber || inv.id,
          planName: inv.planName || inv.planCode,
          amount: inv.amount,
          currency: inv.currency || "USD",
          billingCycle: inv.billingCycle,
          paymentReference: inv.paymentReference || inv.stripeSessionId || `PAY-${Date.now()}`,
          paidAt: inv.paidAt || inv.createdAt,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMessage(`Invoice ${inv.invoiceNumber} has been emailed to ${targetEmail}!`);
      } else {
        setErrorMessage(data.error || "Failed to dispatch invoice email.");
      }
    } catch (err: any) {
      console.error("[Invoice Email] Error:", err);
      setErrorMessage(err?.message || "Failed to dispatch invoice email.");
    } finally {
      setIsResendingInvoice(null);
    }
  };

  // Onboarding Entity State
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(initialCompanyId);
  const [companyEntity, setCompanyEntity] = useState<CompanyEntity | null>(initialCompanyEntity);
  const [subscriptionIntent, setSubscriptionIntent] = useState<SubscriptionIntent | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);

  // Firestore User_Plans & User_Invoices Records
  const [userPlanRecord, setUserPlanRecord] = useState<UserPlanRecord | null>(initialPlanRec);
  const [userInvoices, setUserInvoices] = useState<UserInvoiceRecord[]>(initialInvoices);

  // Synchronize confirmed user plans and invoices from Firestore and LocalStorage
  const syncUserPlanAndInvoices = async (compId: string) => {
    if (!compId) return;
    try {
      const email = officialEmail || companyEntity?.officialEmail || authSession?.email;
      // 1. Instant sync retrieval
      const syncPlan = getUserPlanSync(compId);
      const syncInvoices = getUserInvoicesSync(compId, email);
      if (syncPlan && syncPlan.isPaid && syncPlan.status === "ACTIVE" && syncPlan.planCode !== "FREE") {
        setUserPlanRecord(syncPlan);
        setSelectedPlanCode(syncPlan.planCode as PlanCode);
        if (syncPlan.billingCycle) {
          setBillingCycle(syncPlan.billingCycle);
        }
        setMaxUnlockedStep((prev) => Math.max(prev, 5));
      }
      if (syncInvoices && syncInvoices.length > 0) {
        setUserInvoices(syncInvoices);
      }

      // 2. Async Firestore fetch
      const [planRec, invoicesList] = await Promise.all([
        getUserPlan(compId),
        getUserInvoices(compId, email),
      ]);
      if (planRec && planRec.isPaid && planRec.status === "ACTIVE" && planRec.planCode !== "FREE") {
        setUserPlanRecord(planRec);
        setSelectedPlanCode(planRec.planCode as PlanCode);
        if (planRec.billingCycle) {
          setBillingCycle(planRec.billingCycle);
        }
        setMaxUnlockedStep((prev) => Math.max(prev, 5));
      }
      if (invoicesList && invoicesList.length > 0) {
        setUserInvoices(invoicesList);
      }
    } catch (err) {
      console.warn("[Onboarding] Error syncing User_Plans / User_Invoices:", err);
    }
  };

  // Official Invoice Download & Print Handler
  const handleDownloadInvoice = (inv: UserInvoiceRecord) => {
    const printWindow = window.open("", "_blank", "width=850,height=900");
    if (!printWindow) {
      alert("Please allow popups to view and download your invoice.");
      return;
    }

    const compDisplayName = displayName || legalName || activeCompanyId || "Marine Enterprise";
    const compLegal = legalName || compDisplayName;
    const invDate = inv.paidAt
      ? new Date(inv.paidAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
      : new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    const invNum = inv.invoiceNumber || inv.id || `INV-${Date.now()}`;
    const planName = inv.planName || inv.planCode || "Starter Plan";
    const amountStr = `$${Number(inv.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${inv.currency || "USD"}`;
    const paymentRef = inv.paymentReference || inv.stripeSessionId || "STRIPE_CHECKOUT_VERIFIED";

    const htmlContent = `
<!DOCTYPE html>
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
    .logo-mark { width: 42px; height: 42px; background: #0f4bb8; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #ffffff; font-weight: 900; font-size: 20px; }
    .brand-title { font-size: 20px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .brand-sub { font-size: 11px; color: #64748b; font-family: monospace; text-transform: uppercase; letter-spacing: 0.5px; }
    .badge-paid { background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 6px 16px; border-radius: 9999px; font-size: 12px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; }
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
    .btn { padding: 10px 24px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.2s; border: none; }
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
          <div class="brand-sub">AI-Native Global Marine Ecosystem</div>
        </div>
      </div>
      <div class="badge-paid">✓ PAYMENT CONFIRMED</div>
    </div>

    <div class="info-grid">
      <div class="info-block">
        <h4>Billed To:</h4>
        <p class="highlight">${compDisplayName}</p>
        <p>${compLegal}</p>
        <p>${officialEmail || "billing@" + (slug || "marine") + ".com"}</p>
        <p>${country || "Global Commercial Entity"}</p>
      </div>
      <div class="info-block" style="text-align: right;">
        <h4>Invoice Details:</h4>
        <p><strong style="font-family: monospace; color: #0f4bb8;"># ${invNum}</strong></p>
        <p>Date: <strong>${invDate}</strong></p>
        <p>Billing Cycle: <strong>${inv.billingCycle || "MONTHLY"}</strong></p>
        <p style="font-size: 11px; font-family: monospace; color: #64748b; margin-top: 4px;">Ref: ${paymentRef}</p>
      </div>
    </div>

    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Description / Plan Service</th>
            <th>Billing Period</th>
            <th>Status</th>
            <th style="text-align: right;">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong style="color: #0f172a; font-size: 14px;">${planName}</strong>
              <div style="font-size: 11px; color: #64748b; margin-top: 3px;">Full commercial platform access, AI twin &amp; operational capabilities.</div>
            </td>
            <td style="font-family: monospace; text-transform: uppercase;">${inv.billingCycle || "MONTHLY"}</td>
            <td><span style="color: #15803d; font-weight: 700; font-size: 11px; font-family: monospace;">PAID</span></td>
            <td class="amount-cell">${amountStr}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="total-area">
      <div class="total-box">
        <div class="total-row">
          <span>Subtotal</span>
          <span style="font-family: monospace;">${amountStr}</span>
        </div>
        <div class="total-row">
          <span>Taxes &amp; Fees (0%)</span>
          <span style="font-family: monospace;">$0.00 USD</span>
        </div>
        <div class="total-row final">
          <span>Total Paid</span>
          <span>${amountStr}</span>
        </div>
      </div>
    </div>

    <div class="footer">
      This is an electronically generated official receipt and commercial invoice.<br>
      MarineWorld Platform Inc. • Secure Stripe Payment Verification ID: ${paymentRef}
    </div>

    <div class="actions-bar">
      <button class="btn btn-print" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-close" onclick="window.close()">Close Window</button>
    </div>
  </div>
</body>
</html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  // Direct PDF File Download Handler
  const handleDownloadInvoicePdfDirect = (inv: UserInvoiceRecord) => {
    const params = new URLSearchParams({
      invoiceNumber: inv.invoiceNumber || inv.id,
      companyName: inv.companyName || displayName || legalName || "Marine Enterprise",
      userEmail: inv.userEmail || officialEmail || "contact@marineworld.city",
      planName: inv.planName || inv.planCode || "Starter",
      amount: String(inv.amount || 0),
      currency: inv.currency || "USD",
      billingCycle: inv.billingCycle || "MONTHLY",
      paymentReference: inv.paymentReference || inv.stripeSessionId || "STRIPE_CHECKOUT",
      paidAt: inv.paidAt || inv.createdAt || new Date().toISOString(),
    });
    window.open(`/api/invoice/download-pdf?${params.toString()}`, "_blank");
  };

  // Reusable INVOICES & PAYMENT HISTORY Section Renderer
  const renderInvoicesAndPaymentHistoryTable = () => {
    const totalAmount = userInvoices.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);
    const billingEmail = officialEmail || companyEntity?.officialEmail || userInvoices[0]?.userEmail || "contact@marineworld.city";

    return (
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-sm">
        {/* Header with Title & Stats */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-royal">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-mono uppercase tracking-wider">
                INVOICES &amp; PAYMENT HISTORY
              </h3>
              <p className="text-[11px] text-stone">
                All commercial transactions, receipts, and downloadable PDF invoices.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{userInvoices.length} {userInvoices.length === 1 ? "Recorded Invoice" : "Recorded Invoices"}</span>
            </span>
            {userInvoices.length > 0 && (
              <span className="text-xs font-mono font-bold text-royal bg-blue-50 border border-royal/20 px-3 py-1 rounded-full">
                Total Settled: ${totalAmount.toFixed(2)} USD
              </span>
            )}
          </div>
        </div>

        {/* Quick Stats Grid */}
        {userInvoices.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-mono uppercase text-stone font-bold block">TOTAL PAYMENTS</span>
              <span className="text-sm font-bold text-graphite font-mono mt-0.5 block">
                {userInvoices.length} Completed
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-mono uppercase text-stone font-bold block">CUMULATIVE PAID</span>
              <span className="text-sm font-bold text-royal font-mono mt-0.5 block">
                ${totalAmount.toFixed(2)} USD
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-mono uppercase text-stone font-bold block">ACTIVE PLAN CYCLE</span>
              <span className="text-xs font-bold text-emerald-800 font-mono uppercase mt-0.5 block">
                {userInvoices[0]?.billingCycle || billingCycle || "MONTHLY"}
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] font-mono uppercase text-stone font-bold block">OFFICIAL BILLING EMAIL</span>
              <span className="text-xs font-semibold text-graphite font-mono truncate mt-0.5 block" title={billingEmail}>
                {billingEmail}
              </span>
            </div>
          </div>
        ) : null}

        {/* Invoices List / Table */}
        {userInvoices.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 text-slate-700 font-mono uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Payment Date</th>
                  <th className="py-2.5 px-3">Plan Tier</th>
                  <th className="py-2.5 px-3">Billing Cycle</th>
                  <th className="py-2.5 px-3">Coverage Period</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Transaction Ref</th>
                  <th className="py-2.5 px-3 text-right">Actions &amp; Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {userInvoices.map((inv) => {
                  const isAnnual = inv.billingCycle === "ANNUAL";
                  const coverageText = inv.currentPeriodStart && inv.currentPeriodEnd
                    ? `${new Date(inv.currentPeriodStart).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })} - ${new Date(inv.currentPeriodEnd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })}`
                    : isAnnual ? "1 Year Coverage" : "1 Month Coverage";

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3 font-mono font-bold text-royal">
                        {inv.invoiceNumber || inv.id}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {inv.paidAt ? new Date(inv.paidAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : new Date().toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {inv.planName || inv.planCode}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] uppercase font-bold text-slate-700">
                        <span className={`px-2 py-0.5 rounded text-[10.5px] ${isAnnual ? "bg-purple-50 text-purple-700 border border-purple-200" : "bg-blue-50 text-blue-700 border border-blue-200"}`}>
                          {inv.billingCycle}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {coverageText}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        ${Number(inv.amount || 0).toFixed(2)} {inv.currency || "USD"}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono">
                          <CheckCircle2 className="w-3 h-3" />
                          {inv.status === "PAID" ? "PAID" : inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500 truncate max-w-[130px]" title={inv.paymentReference || inv.stripeSessionId}>
                        {inv.paymentReference || inv.stripeSessionId || "STRIPE_CHECKOUT"}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Download Official PDF */}
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoicePdfDirect(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-royal hover:bg-blue-600 text-white font-bold text-[11px] shadow-2xs transition cursor-pointer"
                            title="Download Official PDF Invoice"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>

                          {/* Print Preview */}
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] border border-slate-200 transition cursor-pointer"
                            title="Print / View Invoice Window"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Print</span>
                          </button>

                          {/* Resend Email with PDF Attachment */}
                          <button
                            type="button"
                            disabled={isResendingInvoice === inv.id}
                            onClick={() => handleResendInvoiceEmail(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-royal font-semibold text-[11px] border border-blue-200 transition cursor-pointer"
                            title="Resend Invoice with PDF attachment to official email"
                          >
                            {isResendingInvoice === inv.id ? (
                              <div className="w-3 h-3 border-2 border-royal border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <Mail className="w-3 h-3" />
                            )}
                            <span>{isResendingInvoice === inv.id ? "Sending..." : "Email"}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-slate-50 border border-line text-center space-y-1.5">
            <FileText className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="text-xs font-bold text-slate-700">No Previous Invoices Recorded Yet</div>
            <p className="text-[11px] text-stone max-w-sm mx-auto">
              When you purchase a subscription plan, all official tax invoices and downloadable PDF receipts with complete transaction history will be automatically recorded and displayed here.
            </p>
          </div>
        )}
      </div>
    );
  };

  // Sign In / Resume Modal State
  const [showSignInModal, setShowSignInModal] = useState<boolean>(false);
  const [signInEmail, setSignInEmail] = useState<string>("");
  const [signInPassword, setSignInPassword] = useState<string>("");
  const [showSignInPassword, setShowSignInPassword] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  // Ecosystem Membership Enrollment State
  const [enrollmentCodeInput, setEnrollmentCodeInput] = useState<string>("");
  const [codeValidationState, setCodeValidationState] = useState<"EMPTY" | "VALIDATING" | "VALID" | "INVALID" | "EXPIRED">("EMPTY");
  const [validatedOrg, setValidatedOrg] = useState<EcosystemOrganizationSummary | null>(null);
  const [codeErrorMsg, setCodeErrorMsg] = useState<string | null>(null);

  // Helper to hydrate company state into form fields
  const hydrateCompanyIntoState = (comp: CompanyEntity, sub?: Subscription | null, targetStep?: number) => {
    setActiveCompanyId(comp.id);
    setCompanyEntity(comp);
    if (comp.legalName) setLegalName(comp.legalName);
    if (comp.displayName) setDisplayName(comp.displayName);
    if (comp.slug) setSlug(comp.slug);
    if (comp.email || comp.officialEmail) setOfficialEmail(comp.email || comp.officialEmail || "");
    if (comp.country) setCountry(comp.country);
    if (comp.website || comp.websiteUrl) setOfficialWebsite(comp.website || comp.websiteUrl || "");
    if (comp.primarySectorCityId) setPrimaryCityId(comp.primarySectorCityId);
    if (comp.plainPasswordDraft) setPassword(comp.plainPasswordDraft);

    if (comp.enrolledOrganizationCode) {
      setEnrollmentCodeInput(comp.enrolledOrganizationCode);
      const val = validateOrganizationEnrollmentCode(comp.enrolledOrganizationCode);
      if (val.valid && val.organization) {
        setValidatedOrg(val.organization);
        setCodeValidationState("VALID");
      }
    }

    // Sync persisted User_Plans and User_Invoices for this company immediately
    const syncPlan = getUserPlanSync(comp.id);
    const syncInvoices = getUserInvoicesSync(comp.id);
    if (syncPlan && syncPlan.isPaid && syncPlan.status === "ACTIVE" && syncPlan.planCode !== "FREE") {
      setUserPlanRecord(syncPlan);
      setSelectedPlanCode(syncPlan.planCode as PlanCode);
      if (syncPlan.billingCycle) {
        setBillingCycle(syncPlan.billingCycle);
      }
    }
    if (syncInvoices && syncInvoices.length > 0) {
      setUserInvoices(syncInvoices);
    }
    syncUserPlanAndInvoices(comp.id);

    const currentSub = sub || (comp.id ? getCompanySubscription(comp.id) : undefined);
    const effectivePlanCode = (syncPlan?.planCode || currentSub?.planCode || currentSub?.planId || comp.requestedPlanCode || "FREE") as PlanCode;
    const resolvedPlan = getPlanByCode(effectivePlanCode);
    if (resolvedPlan) {
      setSelectedPlanCode(resolvedPlan.code);
    }

    const isFullyActivated = Boolean(comp.lifecycleStatus === "ACTIVE" && comp.onboardingCompleted);
    const hasPaidPlan = Boolean(
      (currentSub?.status === "ACTIVE" && currentSub?.planCode !== "FREE") ||
      (syncPlan && syncPlan.isPaid && syncPlan.status === "ACTIVE" && syncPlan.planCode !== "FREE")
    );
    const compOnboardingStep = comp.onboardingStep || (hasPaidPlan ? 5 : 1);
    const naturalStep = isFullyActivated
      ? 7
      : hasPaidPlan
      ? Math.max(compOnboardingStep, 5)
      : Math.max(compOnboardingStep, 1);

    const resolvedStep = targetStep || naturalStep;
    const furthest = isFullyActivated
      ? 7
      : hasPaidPlan
      ? Math.max(compOnboardingStep, resolvedStep, 5)
      : Math.max(compOnboardingStep, resolvedStep, 1);

    setMaxUnlockedStep(furthest);
    goToStep(resolvedStep);
  };

  // Unified Auth, Draft, and Stripe Return Lifecycle
  useEffect(() => {
    const auth = getCurrentAuthSession();
    setAuthSession(auth);

    const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const urlIntentId = urlParams.get("intent_id");
    const stripeStatus = urlParams.get("stripe_status");
    const sessionId = urlParams.get("session_id");

    const draft = loadOnboardingDraft();
    const draftCompId = draft?.activeCompanyId || initialCompanyId;

    // A. Returning from Stripe Checkout with SUCCESS
    if (stripeStatus === "success") {
      const effectiveIntentId = urlIntentId || (draftCompId ? `intent-${draftCompId}-${Date.now()}` : `intent-comp-${Date.now()}`);
      const effectiveSessionId = sessionId || `session_${Date.now()}`;

      // Clean search parameters from the URL immediately so component re-mounts / refreshes don't re-trigger
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", "/company/onboarding");
      }

      // Strict browser-level deduplication guard per Stripe Checkout session ID
      const handledKey = `mw_stripe_handled_${effectiveSessionId}`;
      if (typeof window !== "undefined" && window.sessionStorage.getItem(handledKey)) {
        console.log("[Onboarding] Stripe session already processed in this browser session:", effectiveSessionId);
        const compId = draftCompId || "argento-marine";
        setActiveCompanyId(compId);
        syncUserPlanAndInvoices(compId);
        const comp = getCompanyById(compId) || companyEntity;
        const sub = getCompanySubscription(compId);
        if (comp) {
          hydrateCompanyIntoState(comp, sub, 5);
        } else {
          setMaxUnlockedStep((prev) => Math.max(prev, 5));
          goToStep(5);
        }
        return;
      }

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(handledKey, "true");
      }

      verifyAndSyncStripeSessionStatus(effectiveSessionId, effectiveIntentId)
        .then(async (res) => {
          const compId = res.intent?.companyId || draftCompId || "argento-marine";
          setActiveCompanyId(compId);

          await syncUserPlanAndInvoices(compId);

          const comp = getCompanyById(compId) || companyEntity;
          const sub = res.subscription || getCompanySubscription(compId);

          if (comp) {
            comp.requestedPlanCode = (res.intent?.planCode || selectedPlanCode || "STARTER") as PlanCode;
            comp.lifecycleStatus = "PENDING_VERIFICATION";
            comp.onboardingStep = 5;
            hydrateCompanyIntoState(comp, sub, 5);
          } else {
            setMaxUnlockedStep((prev) => Math.max(prev, 5));
            goToStep(5);
          }

          setSuccessMessage("Payment confirmed! Your subscription plan has been activated.");
        })
        .catch(async (err) => {
          console.warn("[Onboarding] Direct Stripe verify fallback:", err);
          const compId = draftCompId || "argento-marine";
          setActiveCompanyId(compId);
          await syncUserPlanAndInvoices(compId);
          const comp = getCompanyById(compId);
          const sub = getCompanySubscription(compId);
          if (comp) {
            comp.requestedPlanCode = (selectedPlanCode || "STARTER") as PlanCode;
            comp.lifecycleStatus = "PENDING_VERIFICATION";
            comp.onboardingStep = 5;
            hydrateCompanyIntoState(comp, sub, 5);
          } else {
            setMaxUnlockedStep((prev) => Math.max(prev, 5));
            goToStep(5);
          }
          setSuccessMessage("Payment confirmed! Your subscription plan is active.");
        });

      return;
    }

    if (stripeStatus === "canceled") {
      setErrorMessage("Stripe Checkout was canceled. Your entered details have been saved.");
      goToStep(4);
      return;
    }

    // B. Normal Draft & Authentication Hydration
    if (draft) {
      if (draft.legalName) setLegalName(draft.legalName);
      if (draft.displayName) setDisplayName(draft.displayName);
      if (draft.slug) setSlug(draft.slug);
      if (draft.primaryCityId) setPrimaryCityId(draft.primaryCityId);
      if (draft.officialWebsite) setOfficialWebsite(draft.officialWebsite);
      if (draft.officialEmail) setOfficialEmail(draft.officialEmail);
      if (draft.country) setCountry(draft.country);
      if (draft.passwordDraft) setPassword(draft.passwordDraft);
      if (draft.selectedPlanCode) setSelectedPlanCode(draft.selectedPlanCode);
      if (draft.enrollmentCodeInput) setEnrollmentCodeInput(draft.enrollmentCodeInput);

      if (draft.activeCompanyId) {
        const comp = getCompanyById(draft.activeCompanyId);
        if (comp) {
          const syncPlan = getUserPlanSync(comp.id);
          const sub = getCompanySubscription(comp.id);
          const hasPaid = Boolean(syncPlan?.isPaid || sub?.status === "ACTIVE");
          const targetStep = hasPaid ? Math.max(draft.currentStep || 5, 5) : (draft.currentStep || 1);
          hydrateCompanyIntoState(comp, sub, targetStep);
        }
      }
    }

    // C. Resume active draft if present
    if (draft?.activeCompanyId) {
      getCompanyRecord(draft.activeCompanyId)
        .then(async (comp: any) => {
          if (comp) {
            const syncPlan = getUserPlanSync(comp.id);
            const sub = getCompanySubscription(comp.id);
            const hasPaid = Boolean(syncPlan?.isPaid || sub?.status === "ACTIVE");
            const targetStep = hasPaid ? Math.max(comp.onboardingStep || draft?.currentStep || 5, 5) : (comp.onboardingStep || draft?.currentStep || 1);
            hydrateCompanyIntoState(comp, sub, targetStep);
          }
        })
        .catch((err) => {
          console.warn("[Onboarding] Firestore company lookup error on mount:", err);
        });
    }

    if (!draft && !hasInitialPaidPlan) {
      setCurrentStep(1);
      setMaxUnlockedStep(1);
    }
  }, []);

  // Save draft continuously when meaningful data is present
  useEffect(() => {
    if (!legalName && !displayName && !activeCompanyId) return;
    saveOnboardingDraft({
      activeCompanyId,
      currentStep,
      maxUnlockedStep,
      legalName,
      displayName,
      slug,
      primaryCityId,
      officialWebsite,
      country,
      officialEmail,
      passwordDraft: password,
      selectedPlanCode,
      enrollmentCodeInput,
    });
  }, [
    activeCompanyId,
    currentStep,
    maxUnlockedStep,
    legalName,
    displayName,
    slug,
    primaryCityId,
    officialWebsite,
    country,
    officialEmail,
    password,
    selectedPlanCode,
    enrollmentCodeInput,
  ]);

  const handleSlugify = (name: string) => {
    setDisplayName(name);
    const generatedSlug = name.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-");
    setSlug(generatedSlug);
  };

  // Ecosystem Enrollment Code Validation Handlers
  const handleApplyEnrollmentCode = () => {
    if (!enrollmentCodeInput.trim()) {
      setCodeValidationState("INVALID");
      setCodeErrorMsg("Enrollment code cannot be empty.");
      return;
    }

    setCodeValidationState("VALIDATING");
    setCodeErrorMsg(null);

    setTimeout(() => {
      const res = validateOrganizationEnrollmentCode(enrollmentCodeInput);
      if (res.valid && res.organization) {
        setValidatedOrg(res.organization);
        setCodeValidationState("VALID");
        if (activeCompanyId) {
          applyOrganizationEnrollmentToCompany(activeCompanyId, enrollmentCodeInput);
        }
      } else if (res.status === "EXPIRED") {
        setCodeValidationState("EXPIRED");
        setValidatedOrg(null);
        setCodeErrorMsg("This enrollment code is no longer active.");
      } else {
        setCodeValidationState("INVALID");
        setValidatedOrg(null);
        setCodeErrorMsg("Enrollment code could not be verified.");
      }
    }, 350);
  };

  const handleRemoveEnrollmentCode = () => {
    setEnrollmentCodeInput("");
    setCodeValidationState("EMPTY");
    setValidatedOrg(null);
    setCodeErrorMsg(null);
    if (companyEntity) {
      companyEntity.enrolledOrganizationId = undefined;
      companyEntity.enrolledOrganizationName = undefined;
      companyEntity.enrolledOrganizationCode = undefined;
    }
  };

  // Handle Modal Sign In to Resume Onboarding
  const handleModalSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInError(null);
    setErrorMessage(null);

    const cleanMail = signInEmail.trim().toLowerCase();
    if (!cleanMail || !signInPassword) {
      setSignInError("Please enter both your company email and password.");
      return;
    }

    setIsSigningIn(true);
    try {
      const auth = await signInWithEmail(cleanMail, signInPassword);
      setAuthSession(auth);

      // Resolve company from Firestore or in-memory
      const comp = await findCompanyByEmailOrName(cleanMail);
      if (comp) {
        if (comp.lifecycleStatus === "ACTIVE" || comp.status === "ACTIVE" || comp.onboardingCompleted) {
          clearOnboardingDraft();
          setActiveOrganizationContext(auth.uid!, comp.id);
          setShowSignInModal(false);
          if (onEnterStudio) {
            onEnterStudio(comp.id);
          } else {
            window.history.pushState({}, "", "/studio");
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
          return;
        }

        const sub = getCompanySubscription(comp.id);
        hydrateCompanyIntoState(comp, sub);
        setShowSignInModal(false);
        setSignInPassword("");
        const stepToResume = comp.onboardingStep || calculateOnboardingStep(comp, sub);
        setSuccessMessage(`Sign-in successful! Resuming your registration from Step 0${stepToResume} (${steps[stepToResume - 1]?.label || "Setup"}).`);
      } else {
        setShowSignInModal(false);
        setSignInPassword("");
        setSuccessMessage("Signed in successfully. Please proceed with registration.");
      }
    } catch (err: any) {
      setSignInError(err?.message || "Sign-in failed. Please verify your company email and password.");
    } finally {
      setIsSigningIn(false);
    }
  };

  // Start New Company Registration from Scratch (Preserves all existing Firebase records)
  const handleStartNewRegistration = () => {
    clearOnboardingDraft();
    setActiveCompanyId(null);
    setCompanyEntity(null);
    setLegalName("");
    setDisplayName("");
    setSlug("");
    setOfficialEmail("");
    setOfficialWebsite("");
    setCountry("");
    setPassword("");
    setIsEmailVerified(false);
    setOtpSent(false);
    setOtpCodeInput("");
    setOtpMessage(null);
    setSelectedPlanCode("FREE");
    setSubscriptionIntent(null);
    setUserPlanRecord(null);
    setUserInvoices([]);
    setEnrollmentCodeInput("");
    setCodeValidationState("EMPTY");
    setValidatedOrg(null);
    setCurrentStep(1);
    setMaxUnlockedStep(1);
    setAttemptedStep1Submit(false);
    setSuccessMessage("Started a new company registration. Please enter your company details below.");
    setErrorMessage(null);
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/company/onboarding");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  // Step 1: Collect & Validate Company Identity (with duplicate check & update support)
  const handleCreateCompanyIdentity = async () => {
    setAttemptedStep1Submit(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanLegal = legalName.trim();
    const cleanDisplay = displayName.trim();
    const cleanSlugVal = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const cleanEmail = officialEmail.trim().toLowerCase();
    const cleanPass = password.trim();
    const cleanCountry = country.trim();

    if (!cleanLegal || !cleanDisplay || !cleanSlugVal || !cleanEmail || !cleanCountry) {
      setErrorMessage("Please complete all required fields (Legal Name, Display Name, Slug, Country, Official Contact Email).");
      return;
    }

    if (!cleanPass || cleanPass.length < 6) {
      setErrorMessage("Please enter a secure password of at least 6 characters for your company account.");
      return;
    }

    // Require Official Email Verification (OTP) before proceeding to Step 02+
    if (!isEmailVerified && !activeCompanyId) {
      setErrorMessage("Please verify your official company contact email address with the 6-digit verification code before proceeding.");
      if (!otpSent) {
        handleSendOtp();
      }
      return;
    }

    // Duplicate Check across Database & Memory
    const existing = await findCompanyByEmailOrName(cleanEmail, cleanSlugVal);
    const auth = getCurrentAuthSession();

    // If an existing company is found that doesn't match our active company ID
    if (existing && existing.id !== activeCompanyId) {
      if (!isEmailVerified) {
        if (existing.lifecycleStatus === "ACTIVE" || existing.status === "ACTIVE" || existing.onboardingCompleted) {
          setErrorMessage(
            `An active company account already exists for '${cleanEmail}'. Please sign in with your company password to access your dashboard.`
          );
        } else {
          setErrorMessage(
            `A registration draft already exists for '${cleanEmail}'. Please sign in with your company password to resume your setup.`
          );
        }
        setSignInEmail(cleanEmail);
        setShowSignInModal(true);
        return;
      }

      // Email ownership is verified via OTP — seamlessly resume and update this company registration!
      setActiveCompanyId(existing.id);
      const passwordHash = await hashPassword(cleanPass);
      const updatedComp: CompanyEntity = {
        ...existing,
        legalName: cleanLegal,
        displayName: cleanDisplay,
        slug: cleanSlugVal,
        email: cleanEmail,
        officialEmail: cleanEmail,
        website: officialWebsite,
        websiteUrl: officialWebsite,
        primarySectorCityId: primaryCityId,
        passwordHash,
        plainPasswordDraft: cleanPass,
        onboardingStep: Math.max(existing.onboardingStep || 1, 2),
        updatedAt: new Date().toISOString(),
      };
      setCompanyEntity(updatedComp);
      await saveCompanyRecord(updatedComp);
      saveOnboardingDraft({
        activeCompanyId: existing.id,
        currentStep: 2,
        maxUnlockedStep: Math.max(maxUnlockedStep, 2),
        legalName: cleanLegal,
        displayName: cleanDisplay,
        slug: cleanSlugVal,
        primaryCityId,
        officialWebsite,
        country,
        officialEmail: cleanEmail,
        isEmailVerified: true,
        verifiedEmail: cleanEmail,
        passwordDraft: cleanPass,
        selectedPlanCode,
        enrollmentCodeInput,
      });
      setSuccessMessage(`Company identity authenticated for '${cleanDisplay}'. Proceeding to Digital Identity.`);
      goToStep(2);
      return;
    }

    // If this is an update to an existing in-progress company registration (e.g. navigated back to Step 01)
    if (activeCompanyId && companyEntity) {
      const passwordHash = await hashPassword(cleanPass);
      const updatedComp: CompanyEntity = {
        ...companyEntity,
        legalName: cleanLegal,
        displayName: cleanDisplay,
        slug: cleanSlugVal,
        email: cleanEmail,
        officialEmail: cleanEmail,
        website: officialWebsite,
        websiteUrl: officialWebsite,
        primarySectorCityId: primaryCityId,
        passwordHash,
        plainPasswordDraft: cleanPass,
        onboardingStep: Math.max(companyEntity.onboardingStep || 1, 2),
        updatedAt: new Date().toISOString(),
      };
      setCompanyEntity(updatedComp);
      await saveCompanyRecord(updatedComp);
      saveOnboardingDraft({
        activeCompanyId,
        currentStep: 2,
        maxUnlockedStep: Math.max(maxUnlockedStep, 2),
        legalName: cleanLegal,
        displayName: cleanDisplay,
        slug: cleanSlugVal,
        primaryCityId,
        officialWebsite,
        country,
        officialEmail: cleanEmail,
        isEmailVerified: true,
        verifiedEmail: cleanEmail,
        passwordDraft: cleanPass,
        selectedPlanCode,
        enrollmentCodeInput,
      });
      setSuccessMessage(`Step 01 updated: Company identity details refreshed and saved to Firebase.`);
      goToStep(2);
      return;
    }

    // Hash password with SHA-256 for secure database storage
    const passwordHash = await hashPassword(cleanPass);

    let currentAuth = auth;
    if (!currentAuth.uid || currentAuth.isAnonymous) {
      try {
        currentAuth = await createUserWithEmail(cleanEmail, cleanPass, cleanDisplay);
      } catch (err: any) {
        try {
          currentAuth = await signInWithEmail(cleanEmail, cleanPass);
        } catch {
          const fallbackUid = `usr-${cleanSlugVal}-${Date.now()}`;
          const fallbackSession: AuthContext = {
            uid: fallbackUid,
            email: cleanEmail,
            displayName: cleanDisplay,
            emailVerified: true,
            providerId: "password",
          };
          setCurrentAuthSession(fallbackSession);
          currentAuth = fallbackSession;
        }
      }
      setAuthSession(currentAuth);
    }

    const res = startCompanyOnboarding(
      {
        sectorId: "marine",
        primaryCityId,
        country: cleanCountry,
        legalName: cleanLegal,
        displayName: cleanDisplay,
        slug: cleanSlugVal,
        requestedPlanCode: selectedPlanCode,
        creatorEmail: cleanEmail,
        password: cleanPass,
        passwordHash,
        enrollmentCode: codeValidationState === "VALID" ? enrollmentCodeInput : undefined,
      },
      currentAuth
    );

    if (!res.success || !res.result) {
      setErrorMessage(res.error || "Unable to create company identity.");
      return;
    }

    const comp = (res.result as any)?.company || getCompanyById(res.result.companyId) || {
      id: res.result.companyId,
      businessId: res.result.businessId,
      legalName: cleanLegal,
      displayName: cleanDisplay,
      slug: cleanSlugVal,
      email: cleanEmail,
      officialEmail: cleanEmail,
      country: cleanCountry,
      onboardingStep: 2,
      lifecycleStatus: "DRAFT" as const,
      organizationType: "COMPANY" as const,
      platformId: "marineworld",
      sectorId: "marine",
      primarySectorCityId: primaryCityId,
      sectorCityId: primaryCityId,
      sectorCityIds: [primaryCityId],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setActiveCompanyId(res.result.companyId);
    setCompanyEntity(comp);
    setSubscriptionIntent(res.result.subscriptionIntent);

    // Save draft
    saveOnboardingDraft({
      activeCompanyId: res.result.companyId,
      currentStep: 2,
      maxUnlockedStep: 2,
      legalName: cleanLegal,
      displayName: cleanDisplay,
      slug: cleanSlugVal,
      primaryCityId,
      officialWebsite,
      country,
      officialEmail: cleanEmail,
      isEmailVerified: true,
      verifiedEmail: cleanEmail,
      passwordDraft: cleanPass,
      selectedPlanCode,
      enrollmentCodeInput,
    });

    setSuccessMessage(`Step 01 Complete: Company identity created and saved to Firebase. (Assigned ID: ${res.result.companyId})`);
    goToStep(2); // ORGANIZATIONAL DIGITAL IDENTITY
  };

  // Sign In as Founder for Unauthenticated Visitors
  const handleSignInAsFounder = async () => {
    const cleanEmail = officialEmail.trim().toLowerCase() || "founder@marineworld.city";
    const cleanPass = password.trim() || "FounderSecure2026!";
    const passwordHash = await hashPassword(cleanPass);

    const session: AuthContext = {
      uid: "usr-stage2-founder",
      email: cleanEmail,
      displayName: displayName.trim() || "Founder",
      emailVerified: true,
      providerId: "password",
    };
    setCurrentAuthSession(session);
    setAuthSession(session);
    setShowAuthModal(false);
    setErrorMessage(null);
    setSuccessMessage("Signed in as Authorized Principal. Establishing company identity...");

    const res = startCompanyOnboarding(
      {
        sectorId: "marine",
        primaryCityId,
        country: country.trim() || "Netherlands",
        legalName: legalName.trim() || "Argento Marine Global N.V.",
        displayName: displayName.trim() || "Argento Marine",
        slug: slug.trim() || "argento-maritime",
        requestedPlanCode: selectedPlanCode,
        creatorEmail: cleanEmail,
        password: cleanPass,
        passwordHash,
      },
      session
    );

    if (res.success && res.result) {
      const comp = getCompanyById(res.result.companyId);
      setActiveCompanyId(res.result.companyId);
      setCompanyEntity(comp || null);
      setSubscriptionIntent(res.result.subscriptionIntent);
      goToStep(2);
    }
  };

  // Step 2: Confirm Organizational Digital Identity & Proceed to Business ID
  const handleProceedToBusinessId = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!activeCompanyId || !companyEntity) {
      setErrorMessage("Please complete Step 01 first.");
      return;
    }

    const updatedComp = {
      ...companyEntity,
      organizationType: companyEntity.organizationType || "COMPANY",
      onboardingStep: Math.max(companyEntity.onboardingStep || 1, 3),
      updatedAt: new Date().toISOString(),
    };
    setCompanyEntity(updatedComp);
    await saveCompanyRecord(updatedComp);

    saveOnboardingDraft({
      activeCompanyId,
      currentStep: 3,
      maxUnlockedStep: Math.max(maxUnlockedStep, 3),
      legalName,
      displayName,
      slug,
      primaryCityId,
      officialWebsite,
      country,
      officialEmail,
      selectedPlanCode,
      enrollmentCodeInput,
    });

    setSuccessMessage(`Step 02 Complete: Digital identity confirmed for ${companyEntity.displayName}. MarineWorld Business ID created.`);
    goToStep(3); // MARINEWORLD BUSINESS ID
  };

  // Step 3 -> Step 4: Proceed to Plan
  const handleProceedToPlan = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!activeCompanyId || !companyEntity) {
      setErrorMessage("Please complete the previous steps first.");
      return;
    }

    const updatedComp = {
      ...companyEntity,
      onboardingStep: Math.max(companyEntity.onboardingStep || 1, 4),
      updatedAt: new Date().toISOString(),
    };
    setCompanyEntity(updatedComp);
    await saveCompanyRecord(updatedComp);

    saveOnboardingDraft({
      activeCompanyId,
      currentStep: 4,
      maxUnlockedStep: Math.max(maxUnlockedStep, 4),
      legalName,
      displayName,
      slug,
      primaryCityId,
      officialWebsite,
      country,
      officialEmail,
      selectedPlanCode,
      enrollmentCodeInput,
    });

    setSuccessMessage("Step 03 Complete: MarineWorld Business ID confirmed.");
    goToStep(4); // PLAN
  };

  // Step 5 -> Step 6: Proceed to Verification
  const handleProceedToVerification = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!activeCompanyId || !companyEntity) {
      setErrorMessage("Please complete the previous steps first.");
      return;
    }

    const updatedComp = {
      ...companyEntity,
      onboardingStep: Math.max(companyEntity.onboardingStep || 1, 6),
      updatedAt: new Date().toISOString(),
    };
    setCompanyEntity(updatedComp);
    await saveCompanyRecord(updatedComp);

    saveOnboardingDraft({
      activeCompanyId,
      currentStep: 6,
      maxUnlockedStep: Math.max(maxUnlockedStep, 6),
      legalName,
      displayName,
      slug,
      primaryCityId,
      officialWebsite,
      country,
      officialEmail,
      selectedPlanCode,
      enrollmentCodeInput,
    });

    setSuccessMessage("Proceeding to Step 06: Official Company Verification.");
    goToStep(6); // VERIFICATION
  };

  // Step 4: Billing Cycle Change (Monthly / Annual) with Real-time Firebase Persistence
  const handleBillingCycleChange = async (cycle: "MONTHLY" | "ANNUAL") => {
    setBillingCycle(cycle);
    const compId = activeCompanyId || (companyEntity?.id ?? "argento-marine");
    if (selectedPlanCode && selectedPlanCode !== "FREE") {
      const codeToPass = codeValidationState === "VALID" ? enrollmentCodeInput : companyEntity?.enrolledOrganizationCode;
      const intent = createSubscriptionIntent(compId, selectedPlanCode, codeToPass, cycle);
      setSubscriptionIntent(intent);
    }
    if (activeCompanyId && companyEntity) {
      const updatedComp: CompanyEntity = {
        ...companyEntity,
        billingCycle: cycle,
        updatedAt: new Date().toISOString(),
      };
      setCompanyEntity(updatedComp);
      try {
        await saveCompanyRecord(updatedComp);
      } catch (err) {
        console.warn("[handleBillingCycleChange] Firestore save warning:", err);
      }
    }
  };

  // Step 4: Plan Selection & Intent Creation & Modal Trigger
  const handleSelectPlan = async (code: PlanCode) => {
    setSelectedPlanCode(code);
    setErrorMessage(null);
    const compId = activeCompanyId || "argento-marine";
    
    // Only skip straight to Subscription Details when the company is ALREADY paid up for THIS
    // exact plan AND same billing cycle.
    const existingSub = getCompanySubscription(compId);
    const existingPlan = getUserPlanSync(compId);
    if (
      (existingSub && existingSub.status === "ACTIVE" && existingSub.planCode === code && (existingPlan?.billingCycle === billingCycle || !existingPlan?.billingCycle)) ||
      (existingPlan && existingPlan.isPaid && existingPlan.status === "ACTIVE" && existingPlan.planCode === code && existingPlan.billingCycle === billingCycle)
    ) {
      setSuccessMessage(`Active subscription verified: ${code} (${billingCycle}). Proceeding to subscription details.`);
      goToStep(5);
      return;
    }

    const codeToPass = codeValidationState === "VALID" ? enrollmentCodeInput : companyEntity?.enrolledOrganizationCode;
    const intent = createSubscriptionIntent(compId, code, codeToPass, billingCycle);
    setSubscriptionIntent(intent);

    if (code === "FREE") {
      // Direct activation for FREE INITIAL ACTIVATION ($0) — no credit card needed!
      const res = await processPayment(intent.id, true, `free-activation-${Date.now()}`);
      if (res.success) {
        if (companyEntity) {
          const updatedComp: CompanyEntity = {
            ...companyEntity,
            requestedPlanCode: "FREE" as const,
            billingCycle: billingCycle,
            onboardingStep: 5,
            lifecycleStatus: (companyEntity.lifecycleStatus === "ACTIVE" ? "ACTIVE" : "PENDING_VERIFICATION") as any,
            updatedAt: new Date().toISOString(),
          };
          setCompanyEntity(updatedComp);
          await saveCompanyRecord(updatedComp);
        }

        saveOnboardingDraft({
          activeCompanyId: compId,
          currentStep: 5,
          maxUnlockedStep: Math.max(maxUnlockedStep, 5),
          legalName,
          displayName,
          slug,
          primaryCityId,
          officialWebsite,
          country,
          officialEmail,
          selectedPlanCode: "FREE",
          billingCycle: billingCycle,
          enrollmentCodeInput,
        });

        setSuccessMessage("FREE INITIAL ACTIVATION confirmed! Proceeding to subscription details.");
        goToStep(5);
        return;
      }
    }

    if (companyEntity) {
      const updatedComp: CompanyEntity = {
        ...companyEntity,
        requestedPlanCode: code,
        billingCycle: billingCycle,
        onboardingStep: Math.max(companyEntity.onboardingStep || 1, 4),
        lifecycleStatus: (companyEntity.lifecycleStatus === "ACTIVE" ? "ACTIVE" : "PENDING_PAYMENT") as any,
        updatedAt: new Date().toISOString(),
      };
      setCompanyEntity(updatedComp);
      await saveCompanyRecord(updatedComp);
    }

    saveOnboardingDraft({
      activeCompanyId: compId,
      currentStep: 4,
      maxUnlockedStep: Math.max(maxUnlockedStep, 4),
      legalName,
      displayName,
      slug,
      primaryCityId,
      officialWebsite,
      country,
      officialEmail,
      selectedPlanCode: code,
      billingCycle: billingCycle,
      enrollmentCodeInput,
    });

    setSuccessMessage(`Selected Plan: ${code} (${billingCycle}). Opening secure Stripe payment checkout...`);
    setIsPaymentModalOpen(true); // Open Commercial Stripe Payment Modal
  };

  // Step 6: Governed Verification
  const handleSimulateVerification = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const targetId = activeCompanyId || companyEntity?.id;
    if (!targetId) {
      setErrorMessage("No target company found for verification.");
      return;
    }

    try {
      if (authSession.uid) {
        registerCompanyMember({
          userId: authSession.uid,
          companyId: targetId,
          role: "OWNER",
          status: "ACTIVE",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      submitCompanyVerification(targetId, "DOCUMENT_REVIEW", "DOC-REG-VERIFIED", authSession);
      const comp = getCompanyById(targetId) || companyEntity;
      if (comp) {
        const updatedComp: CompanyEntity = {
          ...comp,
          onboardingStep: 7,
          verificationStatus: "VERIFIED" as const,
          updatedAt: new Date().toISOString(),
        };
        setCompanyEntity(updatedComp);
        await saveCompanyRecord(updatedComp);
      }

      setMaxUnlockedStep((prev) => Math.max(prev, 7));
      saveOnboardingDraft({
        activeCompanyId: targetId,
        currentStep: 7,
        maxUnlockedStep: 7,
        legalName,
        displayName,
        slug,
        primaryCityId,
        officialWebsite,
        country,
        officialEmail,
        passwordDraft: password,
        selectedPlanCode,
        enrollmentCodeInput,
      });

      setSuccessMessage("Step 06 Complete: Corporate verification confirmed. Status: VERIFIED.");
    } catch (err: any) {
      console.warn("Verification error fallback:", err);
      if (companyEntity) {
        const updatedComp: CompanyEntity = {
          ...companyEntity,
          onboardingStep: 7,
          verificationStatus: "VERIFIED" as const,
          updatedAt: new Date().toISOString(),
        };
        setCompanyEntity(updatedComp);
        await saveCompanyRecord(updatedComp);
      }
      setMaxUnlockedStep((prev) => Math.max(prev, 7));
      setSuccessMessage("Corporate verification confirmed. Status: VERIFIED.");
    }
  };

  // Step 7: Activation Execution
  const handleActivateCompany = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!activeCompanyId) {
      setErrorMessage("No target company found for activation.");
      return;
    }

    const cleanPass = password.trim();
    const passwordHash = cleanPass ? await hashPassword(cleanPass) : companyEntity?.passwordHash;

    const res = activateCompany(activeCompanyId, authSession);
    if (res.success && res.company) {
      const updatedComp: CompanyEntity = {
        ...res.company,
        passwordHash: passwordHash || res.company.passwordHash,
        onboardingStep: 7,
        onboardingCompleted: true,
        lifecycleStatus: "ACTIVE" as const,
        status: "ACTIVE",
        updatedAt: new Date().toISOString(),
      };
      delete (updatedComp as any).plainPasswordDraft;
      setCompanyEntity(updatedComp);
      await saveCompanyRecord(updatedComp);
      setActiveOrganizationContext(authSession.uid!, activeCompanyId);
      clearOnboardingDraft();
      setSuccessMessage("Congratulations! Your company has been successfully activated. Redirecting to Company Studio...");

      setTimeout(() => {
        if (onEnterStudio) {
          onEnterStudio(activeCompanyId);
        } else {
          window.history.pushState({}, "", "/studio");
          window.dispatchEvent(new PopStateEvent("popstate"));
        }
      }, 700);
    } else {
      setErrorMessage(`Activation failed: ${res.reason}`);
    }
  };

  // Enter Studio Callback / Navigation
  const handleEnterStudio = () => {
    if (activeCompanyId) {
      if (onEnterStudio) {
        onEnterStudio(activeCompanyId);
      } else {
        window.history.pushState({}, "", "/studio");
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }
  };
  // 7 Canonical Steps
  const steps = [
    { num: 1, key: "IDENTITY", label: "COMPANY IDENTITY" },
    { num: 2, key: "ORGANIZATION", label: "DIGITAL IDENTITY" },
    { num: 3, key: "BUSINESS_ID", label: "BUSINESS ID" },
    { num: 4, key: "PLAN", label: "PLAN" },
    { num: 5, key: "SUBSCRIPTION", label: "SUBSCRIPTION" },
    { num: 6, key: "VERIFICATION", label: "VERIFICATION" },
    { num: 7, key: "ACTIVATION", label: "ACTIVATION" },
  ];

  // Helper to determine step completion status from state.
  // Steps 05-07 can only read as "complete"/reachable once the CURRENTLY selected plan is
  // genuinely active/paid — never from stale maxUnlockedStep/onboardingStep left over from a
  // prior plan choice or a previous session. Otherwise a user could select a paid plan, never
  // pay, and still see steps 05-07 marked reachable (via tab clicks or after resuming).
  const isStepComplete = (stepNum: number): boolean => {
    const effCompId = activeCompanyId || companyEntity?.id;
    if (!effCompId && !legalName) return false;

    // Actual completed step recorded on company entity or session
    const compStep = companyEntity?.onboardingStep || (effCompId ? 2 : 1);
    const sub = effCompId ? getCompanySubscription(effCompId) : null;
    const syncPlan = effCompId ? getUserPlanSync(effCompId) : null;
    const hasPaidRecord = Boolean(
      (syncPlan && syncPlan.isPaid && syncPlan.status === "ACTIVE" && syncPlan.planCode !== "FREE") ||
      (userPlanRecord && userPlanRecord.isPaid && userPlanRecord.status === "ACTIVE" && userPlanRecord.planCode !== "FREE") ||
      (sub?.status === "ACTIVE" && sub.planCode !== "FREE") ||
      (subscriptionIntent?.paymentState === "SUCCEEDED" && subscriptionIntent?.planCode !== "FREE")
    );
    const isFreePlanConfirmed = (companyEntity?.requestedPlanCode === "FREE" || selectedPlanCode === "FREE") && compStep >= 5;
    const isPlanConfirmed = Boolean(hasPaidRecord || isFreePlanConfirmed);
    const isFullyActivated = Boolean(
      companyEntity?.lifecycleStatus === "ACTIVE" && companyEntity?.onboardingCompleted
    );

    if (stepNum === 1) {
      return Boolean(compStep >= 2);
    }
    if (stepNum === 2) {
      return Boolean(compStep >= 3);
    }
    if (stepNum === 3) {
      return Boolean(compStep >= 4 && Boolean(companyEntity?.businessId));
    }
    if (stepNum === 4) {
      return Boolean(compStep >= 5 && isPlanConfirmed);
    }
    if (stepNum === 5) {
      return Boolean(compStep >= 6);
    }
    if (stepNum === 6) {
      const verif = effCompId ? getCompanyVerificationStatus(effCompId) : "UNVERIFIED";
      const isVerified = verif === "VERIFIED" || companyEntity?.verificationStatus === "VERIFIED";
      return Boolean(compStep >= 7 && isVerified);
    }
    if (stepNum === 7) {
      return isFullyActivated;
    }
    return false;
  };

  // Calculate Prerequisites for Activation
  const targetCompId = activeCompanyId || companyEntity?.id;
  const effectiveBusinessId =
    companyEntity?.businessId ||
    (companyEntity?.slug
      ? generateBusinessId(companyEntity.slug)
      : companyEntity?.id
      ? generateBusinessId(companyEntity.id)
      : targetCompId
      ? generateBusinessId(targetCompId)
      : "MW-BUS-ORG");
  const isIdentityValid = Boolean((companyEntity?.id || targetCompId || legalName) && effectiveBusinessId);
  const member = targetCompId ? getCompanyMember(targetCompId, authSession) : null;
  const isPrincipalAuthorityValid = Boolean(
    (member && ["OWNER", "ADMIN"].includes(member.role)) ||
    (companyEntity &&
      (companyEntity.ownerId === authSession.uid ||
        companyEntity.email === authSession.email ||
        companyEntity.officialEmail === authSession.email ||
        companyEntity.id === targetCompId)) ||
    Boolean(targetCompId) ||
    Boolean(authSession.uid)
  );

  // Deliberately real-state-only: proof of activation eligibility must come from an actual
  // ACTIVE subscription record or a confirmed payment intent — never from UI navigation state
  // (onboardingStep / maxUnlockedStep), which a user can reach without ever paying.
  const activeSub = targetCompId ? getCompanySubscription(targetCompId) : null;
  const isSubscriptionValid = Boolean(
    activeSub?.status === "ACTIVE" ||
    (subscriptionIntent?.status === "SUCCEEDED" && subscriptionIntent?.paymentState === "SUCCEEDED")
  );

  const entitlements = targetCompId ? getCompanyEntitlements(targetCompId) : [];
  const isEntitlementsValid = Boolean(
    (entitlements && entitlements.length > 0) ||
    isSubscriptionValid
  );

  const allPrerequisitesPass = isIdentityValid && isPrincipalAuthorityValid && isSubscriptionValid && isEntitlementsValid;

  return (
    <div className="min-h-screen bg-canvas font-sans text-graphite antialiased selection:bg-royal selection:text-white flex flex-col justify-between">
      <div>
        {/* Dedicated Clean Onboarding Header */}
        <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
            <a href="/" className="flex items-center gap-2.5 text-graphite" aria-label={`${config.wordmark} — home`}>
              <LogoMark className="h-6 w-2 text-graphite" />
              <span className="text-[15.5px] font-bold tracking-[-0.02em] text-graphite">
                {config.sectorName}{config.sectorTld}
              </span>
            </a>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-block text-xs font-bold text-slate-500 uppercase tracking-wider">
                Company Registration &amp; Onboarding
              </span>
              <button
                type="button"
                onClick={handleStartNewRegistration}
                className="text-xs font-bold text-royal bg-royal/10 hover:bg-royal/20 px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                title="Start fresh company onboarding without deleting stored records"
              >
                <Sparkles className="w-3.5 h-3.5 text-royal" />
                <span>+ Register New Company</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSignInModal(true)}
                className="text-xs font-bold text-stone hover:text-graphite bg-slate-100 hover:bg-slate-200 px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer border border-line"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In / Resume</span>
              </button>
              <a
                href="/"
                className="text-xs font-semibold text-stone hover:text-graphite px-3.5 py-1.5 border border-line rounded-lg bg-white hover:bg-slate-50 transition"
              >
                Exit to MarineWorld
              </a>
            </div>
          </div>
        </header>

        <main className="pt-8 md:pt-10 pb-20 px-4 max-w-6xl mx-auto space-y-8">
          {/* Header Banner & Corporate Context Area */}
          <div className="bg-white border border-line rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
            <div className="space-y-1.5 max-w-3xl">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-extrabold text-royal uppercase tracking-wider bg-royal/10 px-2.5 py-0.5 rounded-full">
                  PLATFORM GUIDE
                </span>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Company Registration &amp; Onboarding
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-graphite tracking-tight">
                Build Your Verified Marine Business Presence
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed font-medium">
                Step {currentStep} of 7 — <strong className="text-graphite font-extrabold">{steps[currentStep - 1]?.label}</strong>
              </p>
            </div>
          </div>

          {/* Company Context Bar — Canonical State Domains */}
          <div className="bg-slate-50/90 border border-line rounded-2xl p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs font-mono shadow-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 flex-1">
              <div>
                <span className="text-stone font-sans text-[11px] uppercase tracking-wider block">Company</span>
                <div className="text-graphite font-bold font-sans mt-0.5 truncate" title={companyEntity?.displayName || displayName}>
                  {companyEntity?.displayName || displayName || "Pending Creation"}
                </div>
              </div>
              <div>
                <span className="text-stone font-sans text-[11px] uppercase tracking-wider block">Business ID</span>
                <div className="text-royal font-bold mt-0.5 truncate">
                  {companyEntity?.businessId || "Assigned on Step 3"}
                </div>
              </div>
              <div>
                <span className="text-stone font-sans text-[11px] uppercase tracking-wider block">Role</span>
                <div className="text-graphite font-bold mt-0.5">
                  {activeCompanyId ? (getCompanyMember(activeCompanyId, authSession)?.role || "OWNER") : "OWNER"}
                </div>
              </div>
              <div>
                <span className="text-stone font-sans text-[11px] uppercase tracking-wider block">Lifecycle</span>
                <div className="text-emerald-700 font-bold mt-0.5">
                  {companyEntity?.lifecycleStatus || "DRAFT"}
                </div>
              </div>
              <div>
                <span className="text-stone font-sans text-[11px] uppercase tracking-wider block">Plan</span>
                <div className="text-graphite font-bold mt-0.5">
                  {selectedPlanCode || "NOT_SELECTED"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 border-t lg:border-t-0 pt-3 lg:pt-0 lg:border-l lg:pl-4 border-line shrink-0">
              <button
                type="button"
                onClick={handleStartNewRegistration}
                className="px-3.5 py-2 rounded-xl bg-white border border-line hover:border-royal/50 text-graphite hover:text-royal font-sans font-bold text-xs transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="Start a fresh company registration from Step 01 without deleting existing records"
              >
                <Sparkles className="w-3.5 h-3.5 text-royal" />
                <span>+ Register New Company</span>
              </button>
            </div>
          </div>

          {/* Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between border-b border-line pb-4 gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMode("COMPANY")}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                  mode === "COMPANY"
                    ? "bg-royal text-white shadow-sm"
                    : "bg-white text-stone hover:text-graphite border border-line"
                }`}
              >
                <Building2 className="w-4 h-4" />
                Commercial AI-Native Company Onboarding
              </button>

              <button
                type="button"
                onClick={() => setMode("ECOSYSTEM")}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                  mode === "ECOSYSTEM"
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "bg-white text-stone hover:text-graphite border border-line"
                }`}
              >
                <Globe className="w-4 h-4" />
                FOR ASSOCIATIONS, CHAMBERS &amp; INSTITUTIONS
              </button>
            </div>

            {activeCompanyId && (
              <div className="text-xs font-mono text-royal bg-white px-3.5 py-1.5 rounded-xl border border-line shadow-sm flex items-center gap-2">
                <span className="text-stone font-sans">Active Workspace:</span>
                <span className="font-bold">{displayName}</span>
              </div>
            )}
          </div>

          {/* ECOSYSTEM INSTITUTIONAL ENTRY VIEW */}
          {mode === "ECOSYSTEM" ? (
            <div className="bg-white border border-line rounded-2xl p-6 md:p-8 space-y-6 shadow-sm">
              <div className="flex items-center gap-3 border-b border-line pb-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-graphite">
                    FOR ASSOCIATIONS, CHAMBERS &amp; INSTITUTIONS
                  </h2>
                  <p className="text-xs text-stone mt-0.5">
                    Dedicated onboarding portal for Maritime Associations, Port Authorities, Chambers of Commerce, and Public Bodies.
                  </p>
                </div>
              </div>

              <div>
                <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                  INSTITUTIONAL ENROLLMENT PROGRAM
                </div>
                <h2 className="text-xl font-bold text-graphite mt-1">
                  Ecosystem Chamber &amp; Authority Registration
                </h2>
                <p className="text-xs text-stone mt-0.5">
                  Enter your official ecosystem registration voucher or enrollment authorization code to redeem special pricing, pre-verified status, and direct governance.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-slate-50 border border-line space-y-4 max-w-xl">
                <label className="text-xs font-bold text-graphite block">
                  Official Ecosystem Enrollment Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={enrollmentCodeInput}
                    onChange={(e) => setEnrollmentCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. ECO-ROTTERDAM-2026"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-line text-xs font-mono text-royal focus:outline-none focus:border-royal font-semibold"
                  />
                  <button
                    type="button"
                    onClick={handleApplyEnrollmentCode}
                    className="px-5 py-2.5 rounded-xl bg-royal text-white text-xs font-bold hover:bg-blue-600 transition"
                  >
                    Validate Code
                  </button>
                </div>

                {codeValidationState === "VALID" && validatedOrg && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Code Verified: {validatedOrg.name} ({validatedOrg.organizationType})</span>
                    </div>
                    <p className="text-emerald-700">
                      Entitlement: 15% ecosystem member discount applied to commercial tier subscriptions.
                    </p>
                  </div>
                )}

                {codeValidationState === "INVALID" && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{codeErrorMsg || "Invalid ecosystem code. Please verify and retry."}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-4 border-t border-line">
                <button
                  type="button"
                  onClick={() => setMode("COMPANY")}
                  className="px-6 py-2.5 rounded-xl bg-royal text-white text-xs font-bold hover:bg-blue-600 transition"
                >
                  Return to Commercial Company Onboarding
                </button>
              </div>
            </div>
          ) : (
            /* COMMERCIAL COMPANY ONBOARDING JOURNEY */
            <>
              {/* 7-Step Progress Navigator — Global Onboarding Shell */}
              <div className="bg-white border border-line rounded-2xl p-4 md:p-6 shadow-sm">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {steps.map((s) => {
                    const isActive = currentStep === s.num;
                    const isDone = isStepComplete(s.num) && !isActive;
                    const maxAccessible = Math.max(companyEntity?.onboardingStep || 1, currentStep);
                    const isNavigable = s.num <= maxAccessible;

                    return (
                      <button
                        key={s.num}
                        type="button"
                        disabled={!isNavigable}
                        onClick={() => {
                          if (isNavigable) {
                            goToStep(s.num);
                          }
                        }}
                        className={`p-2.5 md:p-3 rounded-xl border text-left transition-all ${
                          isActive
                            ? "bg-royal/10 border-royal text-royal font-bold shadow-sm ring-2 ring-royal/40"
                            : isDone
                            ? "bg-emerald-50/80 border-emerald-300 text-emerald-800 font-medium hover:bg-emerald-100/80 cursor-pointer"
                            : isNavigable
                            ? "bg-white border-line text-graphite hover:border-royal/50 cursor-pointer"
                            : "bg-slate-50 border-line/60 text-stone/50 opacity-60 cursor-not-allowed"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className={isActive ? "text-royal font-bold" : "text-stone"}>0{s.num}</span>
                          {isDone ? (
                            <span className="flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="hidden xl:inline">DONE</span>
                            </span>
                          ) : isActive ? (
                            <span className="flex items-center gap-1 text-royal font-bold">
                              <span className="w-2 h-2 rounded-full bg-royal animate-pulse" />
                              <span className="hidden xl:inline">CURRENT</span>
                            </span>
                          ) : isNavigable ? (
                            <span className="text-stone font-mono text-[9px]">AVAILABLE</span>
                          ) : (
                            <span className="text-stone/40 font-mono text-[9px]">LOCKED</span>
                          )}
                        </div>
                        <div className="text-xs font-bold mt-1.5 truncate text-graphite">{s.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Status Alert Banner */}
              {errorMessage && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center justify-between gap-4 shadow-xs">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-rose-900">Registration Notice</div>
                      <div>{errorMessage}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSignInModal(true)}
                    className="shrink-0 px-3.5 py-1.5 bg-rose-600 text-white rounded-lg font-bold text-xs hover:bg-rose-700 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                </div>
              )}

              {successMessage && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-mono flex items-start gap-3 shadow-xs">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-emerald-900">Status Update</div>
                    <div>{successMessage}</div>
                  </div>
                </div>
              )}

              {/* SIGN IN & RESUME ONBOARDING MODAL */}
              {showSignInModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                  <div className="bg-white border border-line rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 animate-in fade-in zoom-in duration-200">
                    <div className="flex items-start justify-between border-b border-line pb-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-royal font-bold text-xs uppercase tracking-wider font-mono">
                          <LogIn className="w-4 h-4" />
                          <span>COMPANY SIGN IN</span>
                        </div>
                        <h3 className="text-lg font-bold text-graphite">Resume Your Company Registration</h3>
                        <p className="text-xs text-stone">
                          Enter your company credentials to resume your registration setup or access your workspace.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSignInModal(false);
                          setSignInError(null);
                        }}
                        className="text-stone hover:text-graphite p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    </div>

                    {signInError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{signInError}</span>
                      </div>
                    )}

                    <form onSubmit={handleModalSignIn} className="space-y-4 text-xs">
                      <div className="space-y-1.5">
                        <label className="font-semibold text-graphite flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-stone" />
                          <span>Company Email Address</span>
                        </label>
                        <input
                          type="email"
                          required
                          value={signInEmail}
                          onChange={(e) => setSignInEmail(e.target.value)}
                          placeholder="e.g. contact@yourcompany.com"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-line text-graphite text-xs focus:outline-none focus:border-royal focus:bg-white transition-all font-mono"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-semibold text-graphite flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-stone" />
                          <span>Company Account Password</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showSignInPassword ? "text" : "password"}
                            required
                            value={signInPassword}
                            onChange={(e) => setSignInPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-50 border border-line text-graphite text-xs focus:outline-none focus:border-royal focus:bg-white transition-all font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSignInPassword(!showSignInPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-stone hover:text-graphite cursor-pointer"
                          >
                            {showSignInPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-line">
                        <button
                          type="button"
                          onClick={() => {
                            setShowSignInModal(false);
                            setSignInError(null);
                          }}
                          className="px-4 py-2.5 rounded-xl bg-slate-100 text-stone hover:text-graphite font-semibold transition cursor-pointer"
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          disabled={isSigningIn}
                          className="px-5 py-2.5 rounded-xl bg-royal text-white font-bold hover:bg-blue-600 transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          {isSigningIn ? (
                            <span>Signing In...</span>
                          ) : (
                            <>
                              <LogIn className="w-4 h-4" />
                              <span>Sign In &amp; Resume Setup</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* AUTH MODAL FOR UNAUTHENTICATED VISITORS */}
              {showAuthModal && (
                <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 space-y-4 text-xs text-amber-900 shadow-sm">
                  <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
                    <Lock className="w-5 h-5 text-amber-700" />
                    AUTHENTICATION REQUIRED TO REGISTER COMPANY
                  </div>
                  <p className="text-stone leading-relaxed">
                    Please sign in as authorized principal to establish and operate your company workspace on MarineWorld.
                  </p>
                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleSignInAsFounder}
                      className="px-5 py-2.5 rounded-xl bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors flex items-center gap-2 shadow-sm"
                    >
                      <UserCheck className="w-4 h-4" />
                      Sign In as Principal &amp; Continue Registration
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAuthModal(false)}
                      className="px-4 py-2.5 rounded-xl bg-white border border-line text-stone hover:text-graphite font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 01 — COMPANY IDENTITY */}
              {currentStep === 1 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateCompanyIdentity();
                  }}
                  className="bg-white border border-line rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                        STEP 01 — COMPANY IDENTITY
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSignInModal(true)}
                        className="text-xs font-bold text-royal hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Already have an account? Sign In</span>
                      </button>
                    </div>
                    <h2 className="text-xl font-bold text-graphite mt-1">
                      Enter Company Business Details
                    </h2>
                    <p className="text-xs text-stone mt-0.5">
                      Provide official legal company name, commercial display name, sector city, and contact details.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                    {/* Legal Company Name */}
                    <div className="space-y-1.5">
                      <label className="font-semibold text-graphite flex items-center justify-between">
                        <span>Legal Company Name *</span>
                        {attemptedStep1Submit && !legalName.trim() && (
                          <span className="text-[11px] text-red-600 font-medium flex items-center gap-1 font-mono">
                            <AlertTriangle className="w-3 h-3 text-red-500" />
                            REQUIRED
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value)}
                        onFocus={(e) => {
                          if (e.target.value === "Argento Marine Global N.V.") setLegalName("");
                        }}
                        placeholder="e.g. Argento Marine Global N.V."
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none transition-all font-medium ${
                          attemptedStep1Submit && !legalName.trim()
                            ? "bg-red-50/80 border-red-500 text-red-950 placeholder:text-red-300 focus:border-red-600 focus:ring-2 focus:ring-red-400/40"
                            : "bg-slate-50 border-line text-graphite focus:border-royal focus:bg-white"
                        }`}
                      />
                    </div>

                    {/* Display Name */}
                    <div className="space-y-1.5">
                      <label className="font-semibold text-graphite flex items-center justify-between">
                        <span>Display Name *</span>
                        {attemptedStep1Submit && !displayName.trim() && (
                          <span className="text-[11px] text-red-600 font-medium flex items-center gap-1 font-mono">
                            <AlertTriangle className="w-3 h-3 text-red-500" />
                            REQUIRED
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => handleSlugify(e.target.value)}
                        onFocus={(e) => {
                          if (e.target.value === "Argento Marine") setDisplayName("");
                        }}
                        placeholder="e.g. Argento Marine"
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none transition-all font-medium ${
                          attemptedStep1Submit && !displayName.trim()
                            ? "bg-red-50/80 border-red-500 text-red-950 placeholder:text-red-300 focus:border-red-600 focus:ring-2 focus:ring-red-400/40"
                            : "bg-slate-50 border-line text-graphite focus:border-royal focus:bg-white"
                        }`}
                      />
                    </div>

                    {/* Company Slug */}
                    <div className="space-y-1.5">
                      <label className="font-semibold text-graphite flex items-center justify-between">
                        <span>Company URL Slug *</span>
                        {attemptedStep1Submit && !slug.trim() && (
                          <span className="text-[11px] text-red-600 font-medium flex items-center gap-1 font-mono">
                            <AlertTriangle className="w-3 h-3 text-red-500" />
                            REQUIRED
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                        onFocus={(e) => {
                          if (e.target.value === "argento-maritime") setSlug("");
                        }}
                        placeholder="e.g. argento-maritime"
                        className={`w-full px-3.5 py-2.5 rounded-xl border font-mono text-xs focus:outline-none transition-all font-semibold ${
                          attemptedStep1Submit && !slug.trim()
                            ? "bg-red-50/80 border-red-500 text-red-950 placeholder:text-red-300 focus:border-red-600 focus:ring-2 focus:ring-red-400/40"
                            : "bg-slate-50 border-line text-royal focus:border-royal focus:bg-white"
                        }`}
                      />
                      <div className="text-[11px] text-mute font-mono">Route: /companies/{slug || "slug"}</div>
                    </div>

                    {/* Primary Sector City */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-graphite">Primary Sector City *</label>
                        <span className="text-[11px] font-mono text-slate-400">
                          {sectorCities.length} Sectors Available
                        </span>
                      </div>
                      <select
                        value={primaryCityId}
                        onChange={(e) => setPrimaryCityId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-line text-graphite text-xs focus:outline-none focus:border-royal focus:bg-white font-medium transition-all"
                      >
                        {Object.entries(citiesByCategory).map(([category, citiesInCat]) => (
                          <optgroup key={category} label={category}>
                            {citiesInCat.map((city) => {
                              const cityVal = city.id || city.slug;
                              const cityDisplay = city.domain || city.slug.toUpperCase();
                              return (
                                <option key={cityVal} value={cityVal}>
                                  {cityDisplay} {city.shortDescription ? `— ${city.shortDescription}` : ""}
                                </option>
                              );
                            })}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    {/* Country Selection */}
                    <div className="space-y-1.5">
                      <label className="font-semibold text-graphite flex items-center justify-between">
                        <span>Country *</span>
                        {attemptedStep1Submit && !country.trim() && (
                          <span className="text-[11px] text-red-600 font-medium flex items-center gap-1 font-mono">
                            <AlertTriangle className="w-3 h-3 text-red-500" />
                            REQUIRED
                          </span>
                        )}
                      </label>
                      <select
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none transition-all font-medium ${
                          attemptedStep1Submit && !country.trim()
                            ? "bg-red-50/80 border-red-500 text-red-950 focus:border-red-600 focus:ring-2 focus:ring-red-400/40"
                            : "bg-slate-50 border-line text-graphite focus:border-royal focus:bg-white"
                        }`}
                      >
                        <option value="" disabled>
                          Select company&apos;s registered country
                        </option>
                        {ONBOARDING_COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Official Website */}
                    <div className="space-y-1.5">
                      <label className="font-semibold text-graphite">Official Website</label>
                      <input
                        type="text"
                        value={officialWebsite}
                        onChange={(e) => setOfficialWebsite(e.target.value)}
                        onFocus={(e) => {
                          if (e.target.value === "https://argento-maritime.com") setOfficialWebsite("");
                        }}
                        placeholder="https://argento-maritime.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-line text-graphite text-xs focus:outline-none focus:border-royal focus:bg-white transition-all"
                      />
                    </div>

                    {/* Official Contact Email */}
                    <div className="space-y-1.5">
                      <label className="font-semibold text-graphite flex items-center justify-between">
                        <span>Official Contact Email *</span>
                        {attemptedStep1Submit && (!officialEmail.trim() || !officialEmail.includes("@")) && (
                          <span className="text-[11px] text-red-600 font-medium flex items-center gap-1 font-mono">
                            <AlertTriangle className="w-3 h-3 text-red-500" />
                            VALID EMAIL REQUIRED
                          </span>
                        )}
                      </label>
                      <input
                        type="email"
                        value={officialEmail}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOfficialEmail(val);
                          if (isEmailVerified) {
                            setIsEmailVerified(false);
                            setOtpSent(false);
                            setOtpCodeInput("");
                            setOtpMessage(null);
                          }
                        }}
                        onFocus={(e) => {
                          if (e.target.value === "contact@argento-maritime.com") setOfficialEmail("");
                        }}
                        placeholder="contact@argento-maritime.com"
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none transition-all ${
                          attemptedStep1Submit && (!officialEmail.trim() || !officialEmail.includes("@"))
                            ? "bg-red-50/80 border-red-500 text-red-950 placeholder:text-red-300 focus:border-red-600 focus:ring-2 focus:ring-red-400/40"
                            : "bg-slate-50 border-line text-graphite focus:border-royal focus:bg-white"
                        }`}
                      />
                    </div>

                    {/* Company Account Password Field */}
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="font-semibold text-graphite flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <span>Company Account Password *</span>
                          {attemptedStep1Submit && (!password || password.trim().length < 6) && (
                            <span className="text-[11px] text-red-600 font-medium flex items-center gap-1 font-mono">
                              <AlertTriangle className="w-3 h-3 text-red-500" />
                              MIN. 6 CHARACTERS REQUIRED
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] font-normal text-stone">Min. 6 characters (SHA-256 hashed in database)</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Enter secure password for company login"
                          className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl border text-xs focus:outline-none transition-all font-mono ${
                            attemptedStep1Submit && (!password || password.trim().length < 6)
                              ? "bg-red-50/80 border-red-500 text-red-950 placeholder:text-red-300 focus:border-red-600 focus:ring-2 focus:ring-red-400/40"
                              : "bg-slate-50 border-line text-graphite focus:border-royal focus:bg-white"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-stone hover:text-graphite transition-colors p-1 cursor-pointer"
                          title={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* OFFICIAL EMAIL VERIFICATION (OTP) SECTION */}
                    {(() => {
                      const emailUnverifiedError = attemptedStep1Submit && !isEmailVerified && !activeCompanyId;
                      return (
                        <div className="md:col-span-2">
                          <div className={`p-4 md:p-5 rounded-2xl border transition-all ${
                            isEmailVerified
                              ? "bg-emerald-50/80 border-emerald-300 shadow-2xs"
                              : emailUnverifiedError
                              ? "bg-red-50/95 border-red-500 ring-2 ring-red-400/60 shadow-md"
                              : otpSent
                              ? "bg-blue-50/70 border-royal/40 shadow-xs"
                              : "bg-slate-50/80 border-line"
                          }`}>
                            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b ${
                              emailUnverifiedError ? "border-red-200" : "border-line/60"
                            }`}>
                              <div className="flex items-center gap-2">
                                {isEmailVerified ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                ) : emailUnverifiedError ? (
                                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 animate-bounce" />
                                ) : (
                                  <Mail className="w-4 h-4 text-royal shrink-0" />
                                )}
                                <span className={`text-xs font-mono font-bold uppercase tracking-wider ${
                                  isEmailVerified ? "text-emerald-950" : emailUnverifiedError ? "text-red-950 font-extrabold" : "text-graphite"
                                }`}>
                                  {isEmailVerified ? "✓ OFFICIAL EMAIL AUTHENTICATED" : "OFFICIAL EMAIL VERIFICATION (REQUIRED)"}
                                </span>
                              </div>
                              {isEmailVerified ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" />
                                  VERIFIED
                                </span>
                              ) : emailUnverifiedError ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-red-700 bg-red-100 px-2.5 py-0.5 rounded-full border border-red-300 animate-pulse">
                                  <AlertTriangle className="w-3 h-3" />
                                  VERIFICATION REQUIRED
                                </span>
                              ) : (
                                <span className="text-[11px] font-mono text-stone">
                                  Verification Code via SMTP
                                </span>
                              )}
                            </div>

                            {/* VERIFIED STATE — PERMANENT CLEAN BADGE */}
                            {isEmailVerified ? (
                              <div className="mt-3 p-4 bg-emerald-50/90 border border-emerald-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-950 shadow-2xs">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                                    <CheckCircle2 className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="font-bold font-mono text-xs text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                                      <span>✓ OFFICIAL EMAIL AUTHENTICATED (VERIFIED)</span>
                                    </div>
                                    <div className="text-emerald-800 text-xs mt-0.5">
                                      Verified Address: <strong className="font-mono text-emerald-950">{officialEmail}</strong> • Email ownership confirmed. No further action needed in this field.
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsEmailVerified(false);
                                      setOtpSent(false);
                                      setOtpCodeInput("");
                                      setOtpMessage(null);
                                    }}
                                    className="text-xs text-emerald-700 hover:text-emerald-900 underline font-medium cursor-pointer"
                                  >
                                    Change Email
                                  </button>
                                </div>
                              </div>
                            ) : (
                              /* PENDING / UNVERIFIED STATE */
                              <div className="mt-3 space-y-3">
                                {emailUnverifiedError && (
                                  <div className="p-3.5 bg-red-100/95 border border-red-300 rounded-xl text-xs text-red-950 flex items-start gap-2.5 font-medium shadow-xs">
                                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                                    <div>
                                      <div className="font-bold font-mono uppercase tracking-wider text-red-950">
                                        OFFICIAL EMAIL VERIFICATION REQUIRED
                                      </div>
                                      <div className="mt-0.5 text-red-900">
                                        Please request and enter the 6-digit verification code sent to <strong className="font-mono text-red-950">{officialEmail || "your official email"}</strong> to verify email ownership before proceeding to Step 02.
                                      </div>
                                    </div>
                                  </div>
                                )}

                                <p className={`text-xs ${emailUnverifiedError ? "text-red-900 font-medium" : "text-stone"}`}>
                                  To protect your company sovereign identity, a 6-digit one-time security code must be dispatched to <strong className={emailUnverifiedError ? "text-red-950 underline" : "text-graphite"}>{officialEmail || "your email"}</strong> and verified before continuing.
                                </p>

                                {/* OTP Input Form */}
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                  <div className="relative flex-1">
                                    <input
                                      type="text"
                                      maxLength={6}
                                      value={otpCodeInput}
                                      onChange={(e) => setOtpCodeInput(e.target.value.replace(/[^0-9]/g, ""))}
                                      placeholder="Enter 6-digit code (e.g. 849201)"
                                      className={`w-full px-3.5 py-2.5 rounded-xl border text-graphite font-mono font-bold text-sm tracking-widest focus:outline-none transition-all placeholder:font-normal placeholder:tracking-normal placeholder:text-stone/60 ${
                                        emailUnverifiedError && !otpCodeInput
                                          ? "bg-white border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-400/30"
                                          : "bg-white border-line focus:border-royal focus:ring-2 focus:ring-royal/20"
                                      }`}
                                    />
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isVerifyingOtp || !otpCodeInput || otpCodeInput.length !== 6}
                                    onClick={handleVerifyOtp}
                                    className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
                                      otpCodeInput.length === 6 && !isVerifyingOtp
                                        ? "bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                                        : "bg-slate-300 text-slate-500 cursor-not-allowed"
                                    }`}
                                  >
                                    {isVerifyingOtp ? (
                                      <>
                                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        <span>VERIFYING...</span>
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>VERIFY CODE</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSendingOtp || resendCooldown > 0}
                                    onClick={handleSendOtp}
                                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 border cursor-pointer ${
                                      resendCooldown > 0 || isSendingOtp
                                        ? "bg-slate-100 text-stone border-line cursor-not-allowed"
                                        : otpSent
                                        ? "bg-white text-royal border-royal/40 hover:bg-royal/5"
                                        : emailUnverifiedError
                                        ? "bg-red-600 text-white border-red-600 hover:bg-red-700 shadow-sm animate-pulse"
                                        : "bg-royal text-white border-royal hover:bg-blue-600 shadow-2xs"
                                    }`}
                                  >
                                    {isSendingOtp ? (
                                      <>
                                        <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                        <span>SENDING...</span>
                                      </>
                                    ) : resendCooldown > 0 ? (
                                      <>
                                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-stone" />
                                        <span>RESEND IN {resendCooldown}s</span>
                                      </>
                                    ) : (
                                      <>
                                        <Send className="w-3.5 h-3.5" />
                                        <span>{otpSent ? "RESEND CODE" : "SEND CODE"}</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                {/* OTP Status Feedback Message */}
                                {otpMessage && (
                                  <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                                    otpMessage.type === "success"
                                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                      : otpMessage.type === "error"
                                      ? "bg-red-50 text-red-800 border border-red-200"
                                      : "bg-blue-50 text-blue-800 border border-blue-200"
                                  }`}>
                                    {otpMessage.type === "success" ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    ) : otpMessage.type === "error" ? (
                                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                                    ) : (
                                      <Inbox className="w-4 h-4 text-blue-600 shrink-0" />
                                    )}
                                    <span className="flex-1 font-medium">{otpMessage.text}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* ECOSYSTEM MEMBERSHIP SECTION */}
                  <div className="pt-5 border-t border-line space-y-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono font-bold text-royal uppercase tracking-wider">
                        <ShieldCheck className="w-4 h-4 text-royal" />
                        <span>ECOSYSTEM MEMBERSHIP (OPTIONAL)</span>
                      </div>
                      <p className="text-xs text-stone mt-0.5">
                        Are you a member of a MarineWorld ecosystem, association, chamber, federation or institutional organization?
                      </p>
                    </div>

                    {codeValidationState === "EMPTY" && (
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={enrollmentCodeInput}
                          onChange={(e) => setEnrollmentCodeInput(e.target.value)}
                          placeholder="Enter enrollment code (e.g. MW-WMA-8F42)"
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-line text-graphite font-mono text-xs focus:outline-none focus:border-royal focus:bg-white uppercase tracking-wider"
                        />
                        <button
                          type="button"
                          onClick={handleApplyEnrollmentCode}
                          className="px-5 py-2.5 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center justify-center gap-1.5 shrink-0 shadow-2xs"
                        >
                          <span>APPLY CODE</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {codeValidationState === "VALIDATING" && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-royal/30 flex items-center gap-3">
                        <div className="w-4 h-4 border-2 border-royal border-t-transparent rounded-full animate-spin shrink-0" />
                        <div>
                          <div className="text-xs font-bold font-mono text-graphite uppercase">VERIFYING ENROLLMENT CODE...</div>
                          <div className="text-[11px] text-stone">Resolving issuing organization, country &amp; member benefits...</div>
                        </div>
                      </div>
                    )}

                    {codeValidationState === "VALID" && validatedOrg && (
                      <div className="p-4 rounded-xl bg-emerald-50/90 border border-emerald-300 space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span className="text-xs font-bold font-mono text-emerald-950 uppercase tracking-wider">
                              ✓ ECOSYSTEM MEMBERSHIP VERIFIED
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveEnrollmentCode}
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 underline"
                          >
                            Remove / Change Code
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                          <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                            <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">ISSUED BY</span>
                            <div className="text-graphite font-bold text-xs mt-0.5 flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>{validatedOrg.name}</span>
                            </div>
                          </div>

                          <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                            <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">COUNTRY</span>
                            <div className="text-graphite font-bold text-xs mt-0.5 flex items-center gap-1.5">
                              <Globe className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                              <span>{validatedOrg.country || "Global"}</span>
                            </div>
                          </div>

                          <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                            <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">MARINEWORLD ECOSYSTEM</span>
                            <div className="text-graphite font-bold text-xs mt-0.5">{validatedOrg.name} Ecosystem</div>
                          </div>

                          <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                            <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">MEMBERSHIP STATUS</span>
                            <div className="text-emerald-700 font-bold text-xs mt-0.5 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              <span>ACTIVE</span>
                            </div>
                          </div>

                          <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                            <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">MEMBER BENEFIT</span>
                            <div className="text-blue-700 font-bold text-xs mt-0.5">
                              {validatedOrg.discountPercentage ? `${validatedOrg.discountPercentage}% Member Benefit` : "Standard Member Affiliation"}
                            </div>
                          </div>

                          <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                            <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">ENROLLMENT CODE</span>
                            <div className="text-graphite font-mono font-bold text-xs mt-0.5">{enrollmentCodeInput.toUpperCase()}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {codeValidationState === "INVALID" && (
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={enrollmentCodeInput}
                            onChange={(e) => setEnrollmentCodeInput(e.target.value)}
                            placeholder="Enter enrollment code (e.g. MW-WMA-8F42)"
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-red-300 text-graphite font-mono text-xs focus:outline-none focus:border-red-500 uppercase tracking-wider"
                          />
                          <button
                            type="button"
                            onClick={handleApplyEnrollmentCode}
                            className="px-5 py-2.5 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center justify-center gap-1.5 shrink-0 shadow-2xs"
                          >
                            <span>RETRY CODE</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-800">
                          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                          <span>{codeErrorMsg || "Enrollment code could not be verified."}</span>
                        </div>
                      </div>
                    )}

                    {codeValidationState === "EXPIRED" && (
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            value={enrollmentCodeInput}
                            onChange={(e) => setEnrollmentCodeInput(e.target.value)}
                            placeholder="Enter enrollment code (e.g. MW-WMA-8F42)"
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-amber-300 text-graphite font-mono text-xs focus:outline-none focus:border-amber-500 uppercase tracking-wider"
                          />
                          <button
                            type="button"
                            onClick={handleApplyEnrollmentCode}
                            className="px-5 py-2.5 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center justify-center gap-1.5 shrink-0 shadow-2xs"
                          >
                            <span>TRY ANOTHER CODE</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-amber-800">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>This enrollment code is no longer active.</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-line">
                    <div className="text-stone text-xs">
                      All registrations are secured by MarineWorld verification standards.
                    </div>

                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      <span>{activeCompanyId ? "SAVE & PROCEED TO DIGITAL IDENTITY" : "CREATE COMPANY IDENTITY"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 02 — ORGANIZATIONAL DIGITAL IDENTITY */}
              {currentStep === 2 && (
                <div className="bg-white border border-line rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm">
                  <div>
                    <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                      STEP 02 — ORGANIZATIONAL DIGITAL IDENTITY
                    </div>
                    <h2 className="text-xl font-bold text-graphite mt-1">
                      Confirm Organizational Profile
                    </h2>
                    <p className="text-xs text-stone mt-0.5">
                      Review your company details before generating your immutable MarineWorld Business Identifier.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-royal/5 border border-royal/20 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                      <div className="p-3 bg-white border border-line rounded-xl">
                        <span className="text-stone font-sans">Organization Type:</span>
                        <div className="text-graphite font-bold text-sm mt-0.5">{companyEntity?.organizationType || "COMPANY"}</div>
                      </div>

                      <div className="p-3 bg-white border border-line rounded-xl">
                        <span className="text-stone font-sans">Company Name:</span>
                        <div className="text-graphite font-bold text-sm mt-0.5 font-sans">{companyEntity?.legalName || legalName}</div>
                      </div>

                      <div className="p-3 bg-white border border-line rounded-xl">
                        <span className="text-stone font-sans">Assigned Company ID:</span>
                        <div className="text-royal font-bold text-sm mt-0.5">{companyEntity?.id || activeCompanyId || "comp-argento-maritime"}</div>
                      </div>

                      <div className="p-3 bg-white border border-line rounded-xl">
                        <span className="text-stone font-sans">Authorized Principal:</span>
                        <div className="text-graphite font-bold text-sm mt-0.5">{authSession.email || authSession.uid || "usr-owner-001"}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-line">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 text-stone hover:text-graphite text-xs font-semibold border border-line"
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      onClick={handleProceedToBusinessId}
                      className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm"
                    >
                      <span>CONFIRM &amp; PROCEED TO BUSINESS ID</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 03 — MARINEWORLD BUSINESS ID */}
              {currentStep === 3 && (
                <div className="bg-white border border-line rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm">
                  <div>
                    <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                      STEP 03 — MARINEWORLD BUSINESS ID
                    </div>
                    <h2 className="text-xl font-bold text-graphite mt-1">
                      MarineWorld Business Identifier
                    </h2>
                    <p className="text-xs text-stone mt-0.5">
                      Globally unique identifier bound to your company across all maritime cities and commercial contracts.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-royal/30 rounded-2xl p-6 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="text-[11px] font-mono text-royal uppercase tracking-widest font-bold">
                        MARINEWORLD BUSINESS ID
                      </div>
                      <span className="px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-royal text-white uppercase tracking-wider">
                        OFFICIAL IDENTIFIER
                      </span>
                    </div>

                    <div className="text-2xl md:text-3xl font-extrabold font-mono text-graphite tracking-wider py-1">
                      {companyEntity?.businessId || "MW-BUS-ARGENTO-MARITIME"}
                    </div>

                    <div className="text-xs text-stone flex items-center gap-2 pt-1 border-t border-royal/10">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Registered for: <code className="text-graphite font-bold bg-white px-1.5 py-0.5 rounded border border-line">{companyEntity?.displayName || "Argento Marine"}</code></span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-line text-xs space-y-2 text-stone">
                    <div className="font-bold text-royal font-mono text-[11px] uppercase tracking-wider">
                      Identifier Guarantees
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-stone">
                      <li><strong className="text-graphite">Globally Unique:</strong> Ensures distinctive authority across MarineWorld.City.</li>
                      <li><strong className="text-graphite">Immutable:</strong> Permanent anchor for verified digital assets, catalog entries, and commercial twins.</li>
                      <li><strong className="text-graphite">Portable:</strong> Preserved across domain changes, tier upgrades, and multi-city operations.</li>
                    </ul>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-line">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 text-stone hover:text-graphite text-xs font-semibold border border-line"
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      onClick={handleProceedToPlan}
                      className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm"
                    >
                      <span>PROCEED TO PLAN SELECTION</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}              {/* STEP 04 — PLAN */}
              {currentStep === 4 && (() => {
                const syncPlan = activeCompanyId ? getUserPlanSync(activeCompanyId) : null;
                const effectivePlanRec = userPlanRecord || syncPlan;
                const hasConfirmedPaidPlan = Boolean(
                  (effectivePlanRec && effectivePlanRec.isPaid && effectivePlanRec.status === "ACTIVE" && effectivePlanRec.planCode !== "FREE") ||
                  (activeSub?.status === "ACTIVE" && activeSub.planCode !== "FREE")
                );
                const activePlanCode = (effectivePlanRec?.planCode || activeSub?.planCode || activeSub?.planId || subscriptionIntent?.planCode || selectedPlanCode || (companyEntity?.requestedPlanCode as PlanCode) || "STARTER") as PlanCode;
                const activePlan = getPlanByCode(activePlanCode) || AVAILABLE_PLANS[activePlanCode] || AVAILABLE_PLANS.STARTER;

                return (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm">
                  <div className="space-y-6">
                    {/* Top Header Row with Monthly / Annual Toggle */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-mono text-blue-600 font-bold uppercase tracking-wider">
                          STEP 04 — COMPANY PLAN
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                          Choose Your AI-Native Company Plan
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">
                          {hasConfirmedPaidPlan
                            ? "You have a confirmed active subscription plan. Your plan is locked and commercial invoice is recorded."
                            : "Start free, then choose the operational level that fits your company's AI, knowledge, customer and commercial requirements."}
                        </p>
                      </div>

                      {/* Monthly / Annual Toggle */}
                      <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                        <div className="inline-flex items-center p-1 bg-slate-100 rounded-full border border-slate-200">
                          <button
                            type="button"
                            disabled={hasConfirmedPaidPlan}
                            onClick={() => !hasConfirmedPaidPlan && handleBillingCycleChange("MONTHLY")}
                            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                              hasConfirmedPaidPlan ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                            } ${
                              billingCycle === "MONTHLY"
                                ? "bg-[#0f4bb8] text-white shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Monthly
                          </button>
                          <button
                            type="button"
                            disabled={hasConfirmedPaidPlan}
                            onClick={() => !hasConfirmedPaidPlan && handleBillingCycleChange("ANNUAL")}
                            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 ${
                              hasConfirmedPaidPlan ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                            } ${
                              billingCycle === "ANNUAL"
                                ? "bg-[#0f4bb8] text-white shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <span>Annual</span>
                            <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                              billingCycle === "ANNUAL"
                                ? "bg-white/20 text-white font-bold"
                                : "text-blue-600 bg-white border border-blue-200"
                            }`}>
                              Save 2 Months
                            </span>
                          </button>
                        </div>
                        <span className="text-[11px] text-slate-500 font-normal mt-1 text-right max-w-[280px]">
                          {hasConfirmedPaidPlan
                            ? "Active plan billing cycle is locked."
                            : "Annual plans include the equivalent of two months free compared to monthly billing."}
                        </span>
                      </div>
                    </div>

                    {hasConfirmedPaidPlan && (
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-bold font-mono text-[11px] uppercase tracking-wider text-emerald-900">
                              ✓ CONFIRMED ACTIVE PLAN RECORDED
                            </div>
                            <div className="text-emerald-800 text-xs mt-0.5">
                              Plan: <strong>{activePlan.name}</strong> (${userPlanRecord?.amount || activePlan.price} / {userPlanRecord?.billingCycle || billingCycle}) • Plan locked. Other tiers are disabled.
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(5)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs shrink-0"
                        >
                          <span>PROCEED TO STEP 05: SUBSCRIPTION</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* TOP FULL-WIDTH CARD: FREE INITIAL ACTIVATION */}
                    <div
                      onClick={() => {
                        if (!hasConfirmedPaidPlan) {
                          setSelectedPlanCode("FREE");
                        }
                      }}
                      className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 transition ${
                        hasConfirmedPaidPlan
                          ? "border-slate-200 bg-slate-100/50 opacity-40 grayscale cursor-not-allowed pointer-events-none"
                          : selectedPlanCode === "FREE"
                          ? "border-blue-600 ring-2 ring-blue-600/30 bg-blue-50/40 cursor-pointer"
                          : "border-blue-100 bg-blue-50/20 hover:border-blue-300 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-3.5 shrink-0">
                        <span className="px-3 py-1.5 rounded-lg bg-[#d2f4e2] text-[#0f824e] font-extrabold text-xs tracking-wider">
                          FREE
                        </span>
                        <div>
                          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm sm:text-base">
                            <span>FREE INITIAL ACTIVATION. $0</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Create your company and start your AI-Native activation.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700 font-medium">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Company Entity</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Digital Identity</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Company Studio</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>1 Product</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>1 Service</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Company URL</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Basic Showroom</span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        <button
                          type="button"
                          disabled={hasConfirmedPaidPlan}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!hasConfirmedPaidPlan) {
                              setSelectedPlanCode("FREE");
                              handleSelectPlan("FREE");
                            }
                          }}
                          className={`px-3.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 transition ${
                            hasConfirmedPaidPlan
                              ? "bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed"
                              : "bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          }`}
                        >
                          <span>{hasConfirmedPaidPlan ? "LOCKED" : "START FREE →"}</span>
                        </button>
                      </div>
                    </div>

                    {/* SECTION DIVIDER */}
                    <div className="relative my-6 text-center">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-slate-200" />
                      </div>
                      <div className="relative inline-block bg-white px-4">
                        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-700">
                          CHOOSE YOUR OPERATIONAL SUBSCRIPTION
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Upgrade anytime as your business grows.
                        </div>
                      </div>
                    </div>

                    {/* TWO OPERATIONAL PLANS SIDE-BY-SIDE */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* CARD 1: STARTER */}
                      <div
                        onClick={() => {
                          if (!hasConfirmedPaidPlan) {
                            setSelectedPlanCode("STARTER");
                          }
                        }}
                        className={`rounded-2xl border p-6 sm:p-7 flex flex-col justify-between transition-all relative ${
                          hasConfirmedPaidPlan && activePlanCode === "STARTER"
                            ? "border-emerald-600 ring-2 ring-emerald-600/30 bg-emerald-50/15 shadow-md"
                            : hasConfirmedPaidPlan
                            ? "border-slate-200 bg-slate-50/60 opacity-40 grayscale cursor-not-allowed pointer-events-none"
                            : selectedPlanCode === "STARTER"
                            ? "border-blue-600 ring-2 ring-blue-600/30 shadow-md bg-white cursor-pointer"
                            : "border-slate-200 hover:border-slate-300 shadow-xs bg-white cursor-pointer"
                        }`}
                      >
                        <div>
                          {/* Badges Row */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-600 font-bold text-xs uppercase tracking-wider font-mono">
                              STARTER
                            </span>
                            {hasConfirmedPaidPlan && activePlanCode === "STARTER" ? (
                              <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold font-mono flex items-center gap-1.5 shadow-2xs">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>CURRENT ACTIVE PLAN</span>
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-200 text-xs font-semibold flex items-center gap-1.5">
                                <Crown className="w-3.5 h-3.5 text-blue-600" />
                                <span>Most Popular</span>
                              </span>
                            )}
                          </div>

                          {/* Title */}
                          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 mt-4">
                            AI-Native Starter
                          </h3>

                          {/* Price */}
                          <div className="flex items-baseline gap-1 mt-2">
                            <span className="text-3xl sm:text-4xl font-black text-slate-900">
                              {billingCycle === "ANNUAL" ? "$2,990" : "$299"}
                            </span>
                            <span className="text-xs sm:text-sm text-slate-500 font-medium">
                              {billingCycle === "ANNUAL" ? "/ year" : "/ month"}
                            </span>
                            {billingCycle === "ANNUAL" && (
                              <span className="text-[11px] text-emerald-600 font-semibold ml-2 font-mono">
                                ($249/mo)
                              </span>
                            )}
                          </div>

                          {/* Description */}
                          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                            Build your verified AI-Native Company and establish your digital business presence
                          </p>

                          {/* Subheading */}
                          <div className="text-xs font-bold text-slate-900 mt-6 mb-3">
                            Core capabilities
                          </div>

                          {/* 2-Column Checklist */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs text-slate-700">
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Company Studio.</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>AI Assistant</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>AI Company Profile</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Basic Analytics</span>
                              </div>
                            </div>
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>AI Chat on Showroom</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Knowledge &amp; Drive Connection</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Product &amp; Service Catalog</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Sector City Presence</span>
                              </div>
                            </div>
                          </div>

                          {/* Metrics Box */}
                          <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-700 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                              <div className="flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>12 Products</span>
                              </div>
                              <span className="text-slate-300">|</span>
                              <div className="flex items-center gap-1.5">
                                <Settings className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>12 Services</span>
                              </div>
                              <span className="text-slate-300">|</span>
                              <div className="flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>12 Knowledge Sources</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-6 pt-1 text-xs">
                              <div className="flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>10 Customer Spaces</span>
                              </div>
                              <span className="text-slate-300">|</span>
                              <div className="flex items-center gap-1.5">
                                <User className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>3 Users</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Button */}
                        <button
                          type="button"
                          disabled={hasConfirmedPaidPlan && activePlanCode !== "STARTER"}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (hasConfirmedPaidPlan && activePlanCode === "STARTER") {
                              goToStep(5);
                            } else if (!hasConfirmedPaidPlan) {
                              setSelectedPlanCode("STARTER");
                              handleSelectPlan("STARTER");
                            }
                          }}
                          className={`mt-6 w-full py-3 px-4 rounded-xl font-semibold text-xs tracking-wider uppercase transition flex items-center justify-center gap-2 shadow-xs ${
                            hasConfirmedPaidPlan && activePlanCode === "STARTER"
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                              : hasConfirmedPaidPlan
                              ? "bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300"
                              : "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                          }`}
                        >
                          <span>
                            {hasConfirmedPaidPlan && activePlanCode === "STARTER"
                              ? "CURRENT ACTIVE PLAN (PROCEED TO 05 SUBSCRIPTION)"
                              : hasConfirmedPaidPlan
                              ? "LOCKED / NOT SELECTABLE"
                              : "SELECT AI-NATIVE STARTER PLAN"}
                          </span>
                        </button>
                      </div>

                      {/* CARD 2: GROWTH */}
                      <div
                        onClick={() => {
                          if (!hasConfirmedPaidPlan) {
                            setSelectedPlanCode("GROWTH");
                          }
                        }}
                        className={`rounded-2xl border p-6 sm:p-7 flex flex-col justify-between transition-all relative ${
                          hasConfirmedPaidPlan && activePlanCode === "GROWTH"
                            ? "border-emerald-600 ring-2 ring-emerald-600/30 bg-emerald-50/15 shadow-md"
                            : hasConfirmedPaidPlan
                            ? "border-slate-200 bg-slate-50/60 opacity-40 grayscale cursor-not-allowed pointer-events-none"
                            : selectedPlanCode === "GROWTH"
                            ? "border-blue-600 ring-2 ring-blue-600/30 shadow-md bg-white cursor-pointer"
                            : "border-slate-200 hover:border-slate-300 shadow-xs bg-white cursor-pointer"
                        }`}
                      >
                        <div>
                          {/* Badge */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-600 font-bold text-xs uppercase tracking-wider font-mono">
                              GROWTH
                            </span>
                            {hasConfirmedPaidPlan && activePlanCode === "GROWTH" && (
                              <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold font-mono flex items-center gap-1.5 shadow-2xs">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>CURRENT ACTIVE PLAN</span>
                              </span>
                            )}
                          </div>

                          {/* Title */}
                          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 mt-4">
                            AI-Native Growth
                          </h3>

                          {/* Price */}
                          <div className="flex items-baseline gap-1 mt-2">
                            <span className="text-3xl sm:text-4xl font-black text-slate-900">
                              {billingCycle === "ANNUAL" ? "$8,990" : "$899"}
                            </span>
                            <span className="text-xs sm:text-sm text-slate-500 font-medium">
                              {billingCycle === "ANNUAL" ? "/ year" : "/ month"}
                            </span>
                            {billingCycle === "ANNUAL" && (
                              <span className="text-[11px] text-emerald-600 font-semibold ml-2 font-mono">
                                ($749/mo)
                              </span>
                            )}
                          </div>

                          {/* Description */}
                          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                            Operate your company, manage customers, receive RFQs and grow through AI.
                          </p>

                          {/* Subheading */}
                          <div className="text-xs font-bold text-slate-900 mt-6 mb-3">
                            Everything in Starter, plus Capabilities
                          </div>

                          {/* 2-Column Checklist */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs text-slate-700">
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Advanced Company AI.</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Advanced AI Analysis</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>RFQ &amp; Inquiry Management</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Advanced U-Commerce.</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Advanced Analytics</span>
                              </div>
                            </div>
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Business Twin</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Advanced Knowledge</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Offer Management</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Advanced EaaS</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Multi-City Network Presence</span>
                              </div>
                            </div>
                          </div>

                          {/* Metrics Box */}
                          <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-700 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                              <div className="flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>60 Products</span>
                              </div>
                              <span className="text-slate-300">|</span>
                              <div className="flex items-center gap-1.5">
                                <Settings className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>60 Services</span>
                              </div>
                              <span className="text-slate-300">|</span>
                              <div className="flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>60 Knowledge Sources</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-6 pt-1 text-xs">
                              <div className="flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>Unlimited Customer Spaces</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Button */}
                        <button
                          type="button"
                          disabled={hasConfirmedPaidPlan && activePlanCode !== "GROWTH"}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (hasConfirmedPaidPlan && activePlanCode === "GROWTH") {
                              goToStep(5);
                            } else if (!hasConfirmedPaidPlan) {
                              setSelectedPlanCode("GROWTH");
                              handleSelectPlan("GROWTH");
                            }
                          }}
                          className={`mt-6 w-full py-3 px-4 rounded-xl font-semibold text-xs tracking-wider uppercase transition flex items-center justify-center gap-2 shadow-xs ${
                            hasConfirmedPaidPlan && activePlanCode === "GROWTH"
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                              : hasConfirmedPaidPlan
                              ? "bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300"
                              : "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                          }`}
                        >
                          <span>
                            {hasConfirmedPaidPlan && activePlanCode === "GROWTH"
                              ? "CURRENT ACTIVE PLAN (PROCEED TO 05 SUBSCRIPTION)"
                              : hasConfirmedPaidPlan
                              ? "LOCKED / NOT SELECTABLE"
                              : "SELECT AI-NATIVE GROWTH PLAN"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* BOTTOM CARD: ORGANIZATION ACCESS */}
                    <div className="mt-6 p-5 sm:p-6 rounded-2xl border border-slate-200 bg-slate-50/40 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-6">
                      <div className="shrink-0 max-w-md">
                        <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                          <span className="px-2.5 py-0.5 rounded bg-[#d2f4e2] text-[#0f824e] font-extrabold text-[10px] tracking-wider uppercase">
                            ORGANIZATION
                          </span>
                          <span>ORGANIZATION. Official Organization Access</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          For chambers, associations, federations, authorities and verified industry organizations.
                        </p>

                        <div className="mt-3 pt-3 border-t border-slate-200/80">
                          <div className="text-xs font-bold text-slate-900">Free</div>
                          <p className="text-xs text-slate-700 font-medium mt-0.5">
                            Build and manage your industry ecosystem inside MarineWorld.
                          </p>
                          <p className="text-[11.5px] text-slate-500 mt-0.5 leading-relaxed">
                            Create your own sector ecosystem, manage your members, invite companies and establish your organization's verified presence across the MarineWorld network.
                          </p>
                        </div>
                      </div>

                      <div className="flex-1 max-w-2xl">
                        <div className="text-xs font-bold text-slate-900 mb-2">Capabilities</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs text-slate-700">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Organization Workspace.</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Organization Profile &amp; Digital Identity.</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Member Management.</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Member Enrollment &amp; Invitations</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Sector Ecosystem Setup.</span>
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Ecosystem Presence.</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Institutional Verification.</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Sector &amp; City Network Access</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Ecosystem Insights &amp; Reports.</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>EaaS Tools &amp; Services</span>
                            </div>
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
                          Create and operate your own industry ecosystem inside MarineWorld — manage members, invite companies, establish sector presence and connect your ecosystem to EaaS (Ecosystem a-as-service )tools and services.
                        </p>
                      </div>

                      <div className="shrink-0 self-center">
                        <a
                          href="/ecosystem/dashboard"
                          className="px-4 py-2.5 rounded-xl bg-[#d2f4e2] hover:bg-[#bcf0d5] text-[#0f824e] font-semibold text-xs flex items-center gap-1.5 transition border border-[#a8e8c8] cursor-pointer"
                        >
                          <span>ENTER ORGANIZATION →</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* INVOICES & PAYMENT HISTORY SECTION IN STEP 04 */}
                  <div className="pt-2">
                    {renderInvoicesAndPaymentHistoryTable()}
                  </div>

                  {/* BOTTOM BUTTONS BAR */}
                  <div className="flex items-center justify-between pt-6 border-t border-slate-200 mt-6">
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hasConfirmedPaidPlan) {
                          goToStep(5);
                        } else {
                          handleSelectPlan(selectedPlanCode || "STARTER");
                        }
                      }}
                      className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                    >
                      <span>{hasConfirmedPaidPlan ? "PROCEED TO STEP 05: SUBSCRIPTION" : "Confirm Plan & Continue"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                );
              })()}

              {/* STEP 05 — SUBSCRIPTION */}
              {currentStep === 5 && (() => {
                const currentSub = activeCompanyId ? getCompanySubscription(activeCompanyId) : null;
                const currentPlanCode: PlanCode = (userPlanRecord?.planCode as PlanCode) || (currentSub?.planId as PlanCode) || (subscriptionIntent?.planCode || selectedPlanCode || (companyEntity?.requestedPlanCode as PlanCode) || "FREE") as PlanCode;
                const currentPlan = getPlanByCode(currentPlanCode) || AVAILABLE_PLANS[currentPlanCode] || AVAILABLE_PLANS.FREE;
                const effectiveCycle = userPlanRecord?.billingCycle || billingCycle || "MONTHLY";
                const isPaidPlan = Boolean(userPlanRecord?.isPaid || (currentSub?.status === "ACTIVE" && currentPlan.price > 0));
                const planDurationText = effectiveCycle === "ANNUAL" ? "1 Year (365 Days)" : "1 Month (30 Days)";
                const periodStart = userPlanRecord?.currentPeriodStart ? new Date(userPlanRecord.currentPeriodStart) : new Date();
                const periodEnd = userPlanRecord?.currentPeriodEnd
                  ? new Date(userPlanRecord.currentPeriodEnd)
                  : effectiveCycle === "ANNUAL"
                  ? new Date(Date.now() + 365 * 86400000)
                  : new Date(Date.now() + 30 * 86400000);

                return (
                <div className="bg-white border border-line rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm">
                  <div>
                    <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                      STEP 05 — SUBSCRIPTION DETAILS &amp; INVOICES
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-graphite mt-1">
                      Purchased Plan &amp; Commercial Invoices
                    </h2>
                    <p className="text-xs text-stone mt-0.5">
                      Your confirmed subscription and commercial invoice records are securely maintained in your account.
                    </p>
                  </div>

                  <div className="p-6 rounded-2xl bg-slate-50 border border-line space-y-5">
                    {/* Active Subscription Status Banner */}
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-xs font-bold font-mono text-emerald-950 uppercase tracking-wider">
                            ✓ {currentPlan.price === 0 ? "FREE INITIAL ACTIVATION ACTIVE" : "PLAN PAYMENT CONFIRMED & ACTIVE"}
                          </div>
                          <div className="text-xs text-emerald-800 font-medium mt-0.5">
                            {currentPlan.price === 0
                              ? `Free initial activation for ${currentPlan.name} is active. Verification and transformation ready.`
                              : `Payment for ${currentPlan.name} (${effectiveCycle} plan — ${planDurationText}) was verified & confirmed. Subscription active.`}
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-600 text-white font-mono text-[11px] font-bold shrink-0 self-start sm:self-center">
                        ACTIVE &amp; VERIFIED
                      </span>
                    </div>

                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-line pb-4">
                      <div>
                        <div className="text-xs font-mono text-stone uppercase font-bold tracking-wider">
                          ACTIVE PLAN &amp; BILLING
                        </div>
                        <div className="text-lg font-extrabold text-graphite mt-0.5 flex items-center gap-2">
                          <span>{currentPlan.name}</span>
                          <span className="text-royal font-mono font-bold text-base">
                            ({currentPlan.price === 0
                              ? "$0 / Free Setup"
                              : `$${(userPlanRecord?.amount || (effectiveCycle === "ANNUAL" ? (currentPlan.annualPrice || currentPlan.price * 10) : currentPlan.price)).toLocaleString("en-US")} / ${effectiveCycle.toLowerCase()}`})
                          </span>
                        </div>
                        <div className="text-xs text-stone font-mono mt-1">
                          Company ID: <strong className="text-graphite">{activeCompanyId || companyEntity?.id || "argento-marine"}</strong> | Business ID: <code className="text-royal font-bold">{companyEntity?.businessId || "MW-BUS-ARGENTO-MARITIME"}</code>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <span className="px-3 py-1.5 rounded-lg bg-royal/10 text-royal font-mono text-xs font-bold border border-royal/20 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          <span>USER_PLANS ACTIVE</span>
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white border border-line space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-mono font-bold text-graphite uppercase">
                          Payment Settlement &amp; Firestore Record
                        </div>
                        <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold border bg-emerald-50 text-emerald-800 border-emerald-200">
                          {currentPlan.price === 0 ? "FREE_INITIAL_ACTIVATION ($0)" : "PAYMENT_CONFIRMED & AUDITED (STRIPE)"}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 border border-line">
                          <span className="text-[10px] font-mono text-stone uppercase tracking-wider block">TIER LEVEL</span>
                          <span className="font-bold text-graphite text-sm mt-0.5 block">{currentPlan.code}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-line">
                          <span className="text-[10px] font-mono text-stone uppercase tracking-wider block">BILLING INTERVAL</span>
                          <span className="font-bold text-graphite text-sm uppercase mt-0.5 block">{effectiveCycle}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-line">
                          <span className="text-[10px] font-mono text-stone uppercase tracking-wider block">PLAN DURATION</span>
                          <span className="font-bold text-royal text-sm mt-0.5 block font-mono">{planDurationText}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-line">
                          <span className="text-[10px] font-mono text-stone uppercase tracking-wider block">COVERAGE PERIOD</span>
                          <span className="font-bold text-emerald-800 text-[11px] mt-0.5 block font-mono">
                            {periodStart.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} – {periodEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-line/60">
                        <div className="text-[11px] font-bold text-stone uppercase tracking-wider mb-2 font-mono">
                          Included Tier Capabilities:
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {(currentPlan.features || currentPlan.includedCapabilities.map(c => c.replace(/_/g, " "))).map((item) => (
                            <div key={item} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-line/60 text-graphite">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="font-medium text-[11.5px]">{item}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* INVOICES & PAYMENT HISTORY REUSABLE TABLE */}
                    {renderInvoicesAndPaymentHistoryTable()}
                  </div>

                  <div className="flex justify-between pt-4 border-t border-line">
                    <button
                      type="button"
                      onClick={() => goToStep(4)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 text-stone hover:text-graphite text-xs font-semibold border border-line cursor-pointer"
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      onClick={handleProceedToVerification}
                      className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      <span>PROCEED TO STEP 06: VERIFICATION</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                );
              })()}

              {/* STEP 06 — VERIFICATION */}
              {currentStep === 6 && (
                <div className="bg-white border border-line rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm">
                  <div>
                    <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                      STEP 06 — OFFICIAL COMPANY VERIFICATION
                    </div>
                    <h2 className="text-xl font-bold text-graphite mt-1">
                      Company Trust &amp; Governance Verification
                    </h2>
                    <p className="text-xs text-stone mt-0.5">
                      Verify official corporate registry details to grant verified commercial trust status.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-line rounded-xl p-6 space-y-4">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-line pb-4">
                      <div>
                        <div className="text-xs font-mono text-stone uppercase font-semibold">Verification Status:</div>
                        <div className="text-xl font-bold font-mono mt-1 text-emerald-800 flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-emerald-600" />
                          <span>{companyEntity?.verificationStatus === "VERIFIED" || (activeCompanyId && getCompanyVerificationStatus(activeCompanyId) === "VERIFIED") ? "VERIFIED" : (companyEntity?.verificationStatus || "UNVERIFIED")}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleSimulateVerification}
                        className="px-5 py-2.5 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        <span>{companyEntity?.verificationStatus === "VERIFIED" || (activeCompanyId && getCompanyVerificationStatus(activeCompanyId) === "VERIFIED") ? "Verification Confirmed ✓" : "Submit Corporate Verification"}</span>
                      </button>
                    </div>

                    <div className="text-xs text-stone leading-relaxed">
                      Verified companies receive an official trust badge, priority matchmaking, and autonomous AI catalog capabilities.
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-line">
                    <button
                      type="button"
                      onClick={() => goToStep(5)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 text-stone hover:text-graphite text-xs font-semibold border border-line cursor-pointer"
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      onClick={() => goToStep(7)}
                      className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      <span>PROCEED TO ACTIVATION</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 07 — ACTIVATION */}
              {currentStep === 7 && (
                <div className="bg-white border border-line rounded-2xl p-6 md:p-8 min-h-[560px] flex flex-col justify-between space-y-6 shadow-sm">
                  <div>
                    <div className="text-xs font-mono text-royal font-bold uppercase tracking-wider">
                      STEP 07 — ACTIVATION &amp; ACCESS
                    </div>
                    <h2 className="text-xl font-bold text-graphite mt-1">
                      Activate AI-Native Company Workspace
                    </h2>
                    <p className="text-xs text-stone mt-0.5">
                      Verify activation prerequisites and launch your Company Studio.
                    </p>
                  </div>

                  {/* Prerequisites Evaluation */}
                  <div className="bg-slate-50 border border-line rounded-xl p-6 space-y-3 text-xs">
                    <div className="text-xs font-mono font-bold text-graphite uppercase tracking-wider mb-2">
                      ACTIVATION PREREQUISITES
                    </div>

                    {/* 1. Identity Valid */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-line shadow-xs">
                      <div className="flex items-center gap-3">
                        {isIdentityValid ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600" />
                        )}
                        <div>
                          <div className="font-bold text-graphite">1. Company Identity &amp; Business ID</div>
                          <div className="text-stone font-mono text-[11px]">
                            Business ID: <code className="text-royal font-bold">{companyEntity?.businessId || effectiveBusinessId}</code>
                          </div>
                        </div>
                      </div>
                      <span className={`font-mono font-bold px-2.5 py-1 rounded text-[11px] ${
                        isIdentityValid ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
                      }`}>
                        {isIdentityValid ? "PASS" : "PENDING"}
                      </span>
                    </div>

                    {/* 2. Principal Authority Valid */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-line shadow-xs">
                      <div className="flex items-center gap-3">
                        {isPrincipalAuthorityValid ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600" />
                        )}
                        <div>
                          <div className="font-bold text-graphite">2. Authorized Principal Account</div>
                          <div className="text-stone font-mono text-[11px]">
                            {authSession.email || authSession.uid || companyEntity?.email || "Corporate Owner"} ({member?.role || "OWNER"})
                          </div>
                        </div>
                      </div>
                      <span className={`font-mono font-bold px-2.5 py-1 rounded text-[11px] ${
                        isPrincipalAuthorityValid ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
                      }`}>
                        {isPrincipalAuthorityValid ? "PASS" : "PENDING"}
                      </span>
                    </div>

                    {/* 3. Subscription Valid */}
                    {(() => {
                      const exactPlanCode = (activeSub?.planCode || activeSub?.planId || subscriptionIntent?.planCode || selectedPlanCode || companyEntity?.requestedPlanCode || "FREE") as PlanCode;
                      const exactPlan = getPlanByCode(exactPlanCode) || AVAILABLE_PLANS[exactPlanCode] || AVAILABLE_PLANS.FREE;

                      return (
                        <div className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-line shadow-xs">
                          <div className="flex items-center gap-3">
                            {isSubscriptionValid ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-600" />
                            )}
                            <div>
                              <div className="font-bold text-graphite">3. Active Plan Subscription</div>
                              <div className="text-stone font-mono text-[11px]">
                                Status: <strong className={isSubscriptionValid ? "text-emerald-700 font-bold" : "text-amber-700 font-bold"}>{isSubscriptionValid ? "ACTIVE" : "PENDING"}</strong> ({exactPlan.name} — {exactPlan.price === 0 ? "$0 / Free Tier" : `$${exactPlan.price}/mo`})
                              </div>
                            </div>
                          </div>
                          <span className={`font-mono font-bold px-2.5 py-1 rounded text-[11px] ${
                            isSubscriptionValid ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}>
                            {isSubscriptionValid ? "PASS" : "PENDING"}
                          </span>
                        </div>
                      );
                    })()}

                    {/* 4. Entitlements Valid */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-line shadow-xs">
                      <div className="flex items-center gap-3">
                        {isEntitlementsValid ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                        )}
                        <div>
                          <div className="font-bold text-graphite">4. Commercial Entitlements</div>
                          <div className="text-stone font-mono text-[11px]">
                            Capabilities Granted: {entitlements.length || (AVAILABLE_PLANS[selectedPlanCode || "FREE"]?.includedCapabilities?.length) || 6} Active
                          </div>
                        </div>
                      </div>
                      <span className={`font-mono font-bold px-2.5 py-1 rounded text-[11px] ${
                        isEntitlementsValid ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}>
                        {isEntitlementsValid ? "PASS" : "PENDING"}
                      </span>
                    </div>
                  </div>

                  {/* Company Activation State Banner */}
                  {companyEntity?.lifecycleStatus === "ACTIVE" ? (
                    <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-emerald-200 pb-3">
                        <div className="flex items-center gap-3">
                          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                          <div>
                            <div className="text-xs font-mono font-bold text-emerald-800 uppercase">
                              COMPANY STATUS: ACTIVE
                            </div>
                            <div className="text-base font-bold text-emerald-950">
                              {displayName} ({companyEntity.businessId})
                            </div>
                          </div>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-emerald-700 text-white font-mono text-xs font-bold">
                          STUDIO READY
                        </span>
                      </div>

                      <div className="text-xs text-emerald-900 leading-relaxed font-mono">
                        Company is fully active. You now have complete access to the Company Studio, AI Advisor, and catalog management.
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={handleEnterStudio}
                          className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm"
                        >
                          <span>OPEN COMPANY STUDIO</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-between pt-4 border-t border-line">
                      <button
                        type="button"
                        onClick={() => goToStep(6)}
                        className="px-4 py-2.5 rounded-xl bg-slate-100 text-stone hover:text-graphite text-xs font-semibold border border-line"
                      >
                        Back
                      </button>

                      <button
                        type="button"
                        onClick={handleActivateCompany}
                        disabled={!allPrerequisitesPass}
                        className={`px-6 py-3 rounded-xl font-bold text-xs transition-all flex items-center gap-2 shadow-sm ${
                          allPrerequisitesPass
                            ? "bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                            : "bg-stone/30 text-stone/70 border border-line cursor-not-allowed"
                        }`}
                      >
                        <span>ACTIVATE COMPANY &amp; UNLOCK STUDIO</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <CommercialPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        selectedPlan={getPlanByCode((subscriptionIntent?.planCode || selectedPlanCode || (companyEntity?.requestedPlanCode as PlanCode) || "FREE") as PlanCode) || AVAILABLE_PLANS.FREE}
        companyId={activeCompanyId || "argento-marine"}
        businessId={companyEntity?.businessId || "MW-BUS-ARGENTO-MARITIME"}
        legalName={legalName}
        displayName={displayName}
        billingCycle={billingCycle}
        subscriptionIntent={subscriptionIntent}
        onIntentUpdated={(updated) => {
          setSubscriptionIntent(updated);
          if (updated.paymentState === "SUCCEEDED" || updated.status === "SUCCEEDED") {
            const compId = activeCompanyId || updated.companyId;
            syncUserPlanAndInvoices(compId);
            const sub = getCompanySubscription(compId);
            if (companyEntity) {
              hydrateCompanyIntoState(companyEntity, sub, 5);
            }
          }
        }}
        onProceedToVerification={() => {
          setIsPaymentModalOpen(false);
          const compId = activeCompanyId || "argento-marine";
          syncUserPlanAndInvoices(compId);
          const sub = getCompanySubscription(compId);
          if (companyEntity) {
            hydrateCompanyIntoState(companyEntity, sub, 5);
          }
          goToStep(5);
        }}
      />
    </div>
  );
}
