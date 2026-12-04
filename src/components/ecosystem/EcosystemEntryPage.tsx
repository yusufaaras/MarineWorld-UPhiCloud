import React, { useState, useRef, useEffect } from "react";
import {
  Building2,
  ShieldCheck,
  Mail,
  KeyRound,
  ArrowRight,
  Handshake,
  Globe,
  Users,
  Layers,
  Lock,
  ChevronLeft,
  AlertCircle,
  Copy,
  Check,
  BadgeCheck,
  Upload,
  Trash2,
  Loader2,
  CheckCircle2,
  CreditCard,
  Monitor,
  Network,
  Percent,
  X,
  Info,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { LogoMark } from "@/components/digione/icons";
import {
  registerNewOrganization,
  registerAndProvisionEcosystemAccountAsync,
  activateOrganizationHub,
  signInToOrganizationHubAsync,
  validateEcosystemReservationCode,
  claimReservedEcosystemAsync,
  type EcosystemOrganizationSummary,
} from "@/lib/services/ecosystemOrganizationService";
import {
  uploadFileToStorage,
  validateStorageFile,
} from "@/lib/services/storageService";
import {
  createEcosystemStripeCheckoutSession,
  verifyEcosystemStripeSession,
} from "@/lib/services/stripeService";
import { db } from "@/lib/firebase";
import { doc, setDoc, getDoc } from "firebase/firestore";
import type { OrganizationEntityType } from "@/lib/types";

export type EntryFlowState =
  | "LANDING"
  | "SIGN_IN"
  | "CREATE_ORG"
  | "VERIFYING_PAYMENT"
  | "CHECK_EMAIL"
  | "ACTIVATE_HUB"
  | "CLAIM_HUB";

interface EcosystemEntryPageProps {
  onSuccess: (org: EcosystemOrganizationSummary) => void;
  onNavigateUrl?: (path: string) => void;
  initialFlowState?: EntryFlowState;
  targetOrganization?: EcosystemOrganizationSummary | null;
}

interface PendingEcosystemRegistrationDraft {
  draftId: string;
  organizationType: OrganizationEntityType;
  name: string;
  legalName: string;
  orgLogoUrl: string;
  country: string;
  officialEmail: string;
  orgPassword: string;
  officialWebsite: string;
  repName: string;
  repRole: string;
  primaryContact: string;
  billingCycle: "ANNUAL" | "MONTHLY";
  amountUsd: number;
  createdAt: string;
}

const ECO_PENDING_DRAFT_STORAGE_KEY = "mw_eco_pending_checkout_draft_v1";

const ECOSYSTEM_CAPABILITIES_LEFT = [
  "White-Label Hub with Your Brand & Logo",
  "Multi-Company & Multi-Dealer Management",
  "Member Onboarding & Invitations",
  "Roles & Access Control",
];

const ECOSYSTEM_CAPABILITIES_RIGHT = [
  "Connected Product & Service Showrooms",
  "Personal Showroom Sharing",
  "Direct RFQs & Commercial Inquiries",
  "Sector City & Network Connections",
];

export function EcosystemEntryPage({
  onSuccess,
  onNavigateUrl,
  initialFlowState,
  targetOrganization,
}: EcosystemEntryPageProps) {
  const [flowState, setFlowState] = useState<EntryFlowState>(
    initialFlowState || (targetOrganization ? "SIGN_IN" : "LANDING")
  );

  // Plan & Billing State
  const [billingCycle, setBillingCycle] = useState<"ANNUAL" | "MONTHLY">("ANNUAL");
  const selectedAmountUsd = billingCycle === "ANNUAL" ? 10000 : 1000;

  // Registration Form State
  const [orgType, setOrgType] = useState<OrganizationEntityType>("ASSOCIATION");
  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [orgLogoUrl, setOrgLogoUrl] = useState("");
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const formSectionRef = useRef<HTMLDivElement>(null);
  const [country, setCountry] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [orgPassword, setOrgPassword] = useState("");
  const [officialWebsite, setOfficialWebsite] = useState("");
  const [repName, setRepName] = useState("");
  const [repRole, setRepRole] = useState("");
  const [primaryContact, setPrimaryContact] = useState("");

  // Sign In State
  const [signInEmail, setSignInEmail] = useState("");
  const [signInCode, setSignInCode] = useState("");

  // Activation State
  const [actEmail, setActEmail] = useState("");
  const [actCode, setActCode] = useState("");
  const [actRepName, setActRepName] = useState("");

  // Claim / Reservation Code State
  const [claimCode, setClaimCode] = useState("");
  const [claimedEcosystem, setClaimedEcosystem] = useState<EcosystemOrganizationSummary | null>(null);
  const [isValidatingCode, setIsValidatingCode] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimRepName, setClaimRepName] = useState("");
  const [claimEmail, setClaimEmail] = useState("");
  const [claimPassword, setClaimPassword] = useState("");
  const [claimSuccessMsg, setClaimSuccessMsg] = useState<string | null>(null);

  // Active Pending Organization State
  const [pendingOrg, setPendingOrg] = useState<EcosystemOrganizationSummary | null>(null);
  const [pendingActivationCode, setPendingActivationCode] = useState<string>("");
  const [verifiedPaymentRef, setVerifiedPaymentRef] = useState<string>("");

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [redirectingOrgName, setRedirectingOrgName] = useState("");
  const [errorModal, setErrorModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    suggestion?: string;
  } | null>(null);

  const hydrateDraftIntoForm = (draft: PendingEcosystemRegistrationDraft) => {
    setOrgType(draft.organizationType || "ASSOCIATION");
    setName(draft.name || "");
    setLegalName(draft.legalName || "");
    setOrgLogoUrl(draft.orgLogoUrl || "");
    setCountry(draft.country || "");
    setOfficialEmail(draft.officialEmail || "");
    setOrgPassword(draft.orgPassword || "");
    setOfficialWebsite(draft.officialWebsite || "");
    setRepName(draft.repName || "");
    setRepRole(draft.repRole || "");
    setPrimaryContact(draft.primaryContact || "");
    if (draft.billingCycle) {
      setBillingCycle(draft.billingCycle);
    }
  };

  useEffect(() => {
    if (initialFlowState) {
      setFlowState(initialFlowState);
    } else if (targetOrganization) {
      setFlowState("SIGN_IN");
    }
  }, [initialFlowState, targetOrganization?.id]);

  // Handle URL Claim Code Parameter (?claim=... or ?code=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get("code") || params.get("claim");
    if (urlCode) {
      const clean = urlCode.toUpperCase().trim();
      setClaimCode(clean);
      setFlowState("CLAIM_HUB");
      handleValidateClaimCode(clean);
    }
  }, []);

  const handleValidateClaimCode = async (codeToValidate?: string) => {
    const targetCode = (codeToValidate || claimCode).trim().toUpperCase();
    if (!targetCode) {
      setErrorMsg("Please enter the 6-character authorization or activation code.");
      return;
    }
    setErrorMsg(null);
    setIsValidatingCode(true);
    try {
      const res = await validateEcosystemReservationCode(targetCode);
      if (!res.valid || !res.organization) {
        setErrorMsg(res.error || "Invalid or already claimed authorization code.");
        setClaimedEcosystem(null);
        return;
      }
      setClaimedEcosystem(res.organization);
      if (res.organization.principalAuthorityName && !claimRepName) {
        setClaimRepName(res.organization.principalAuthorityName);
      }
      if (res.organization.officialContactEmail && !claimEmail) {
        setClaimEmail(res.organization.officialContactEmail);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "An error occurred while validating the authorization code.");
    } finally {
      setIsValidatingCode(false);
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const targetCode = claimCode.trim().toUpperCase();
    if (!targetCode) {
      setErrorMsg("Please enter a valid authorization code.");
      return;
    }
    if (!claimRepName.trim()) {
      setErrorMsg("Please enter the representative full name.");
      return;
    }
    if (!claimEmail.trim() || !claimEmail.includes("@")) {
      setErrorMsg("Please enter a valid official representative email address.");
      return;
    }
    if (!claimPassword.trim() || claimPassword.length < 6) {
      setErrorMsg("Please enter a secure password with at least 6 characters.");
      return;
    }

    setIsClaiming(true);
    try {
      const res = await claimReservedEcosystemAsync(targetCode, {
        repName: claimRepName.trim(),
        email: claimEmail.trim().toLowerCase(),
        password: claimPassword.trim(),
      });

      if (!res.success || !res.organization) {
        setErrorMsg(res.error || "Failed to activate ecosystem.");
        setIsClaiming(false);
        return;
      }

      setClaimSuccessMsg(`${res.organization.name} has been successfully activated and bound to your official account!`);
      setIsRedirecting(true);
      setRedirectingOrgName(res.organization.name);

      setTimeout(() => {
        onSuccess(res.organization!);
        if (onNavigateUrl) {
          const targetSlug = res.organization!.slug && !res.organization!.slug.startsWith("org-") ? res.organization!.slug : res.organization!.id;
          onNavigateUrl(`/ecosystem/dashboard?tab=overview&orgId=${encodeURIComponent(targetSlug)}`);
        }
      }, 1200);
    } catch (err: any) {
      setErrorMsg(err?.message || "An unexpected error occurred while claiming the ecosystem.");
      setIsClaiming(false);
    }
  };

  // Handle Return from Stripe Checkout (?eco_stripe_status=success&session_id=cs_...&draft_id=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const stripeStatus = params.get("eco_stripe_status");
    const sessionId = params.get("session_id");
    const draftId = params.get("draft_id");

    if (!stripeStatus) return;

    // Clean URL query params so reload doesn't re-trigger
    window.history.replaceState({}, "", "/ecosystem/onboarding?mode=create");

    const loadSavedDraft = async (): Promise<PendingEcosystemRegistrationDraft | null> => {
      try {
        const localRaw = window.localStorage.getItem(ECO_PENDING_DRAFT_STORAGE_KEY);
        if (localRaw) {
          const parsed = JSON.parse(localRaw) as PendingEcosystemRegistrationDraft;
          if (!draftId || parsed.draftId === draftId) {
            return parsed;
          }
        }
      } catch {}

      if (draftId) {
        try {
          const snap = await getDoc(doc(db, "ecosystemRegistrationDrafts", draftId));
          if (snap.exists()) {
            return snap.data() as PendingEcosystemRegistrationDraft;
          }
        } catch {}
      }
      return null;
    };

    if (stripeStatus === "canceled") {
      loadSavedDraft().then((draft) => {
        if (draft) hydrateDraftIntoForm(draft);
        setFlowState("CREATE_ORG");
        setErrorMsg(
          "Stripe payment was canceled. A verified Global Business Ecosystem plan payment ($10,000/year or $1,000/month) is required to complete organization registration."
        );
      });
      return;
    }

    if (stripeStatus === "success" && sessionId) {
      setFlowState("VERIFYING_PAYMENT");
      setIsLoading(true);
      setErrorMsg(null);

      (async () => {
        try {
          const verification = await verifyEcosystemStripeSession(sessionId);
          const draft = await loadSavedDraft();

          if (!verification.verified) {
            if (draft) hydrateDraftIntoForm(draft);
            setIsLoading(false);
            setFlowState("CREATE_ORG");
            setErrorMsg(
              verification.error ||
                "Stripe payment could not be verified as paid. Organization registration cannot proceed without confirmed payment."
            );
            return;
          }

          if (!draft || !draft.name || !draft.officialEmail) {
            setIsLoading(false);
            setFlowState("CREATE_ORG");
            setErrorMsg(
              "Payment verified, but registration form details were not found in this browser. Please re-enter your organization details."
            );
            return;
          }

          hydrateDraftIntoForm(draft);

          // Provision user account, persist email + password credentials to Firebase Auth & Firestore,
          // and activate the Ecosystem Hub ONLY after Stripe payment is verified
          const regRes = await registerAndProvisionEcosystemAccountAsync({
            organizationType: draft.organizationType,
            name: draft.name,
            legalName: draft.legalName || draft.name,
            logo: draft.orgLogoUrl || undefined,
            logoUrl: draft.orgLogoUrl || undefined,
            country: draft.country || "International",
            officialEmail: draft.officialEmail,
            password: draft.orgPassword,
            officialWebsite: draft.officialWebsite,
            representativeName: draft.repName,
            representativeRole: draft.repRole || "Executive Representative",
            primaryContact: draft.primaryContact,
            billingCycle: draft.billingCycle,
            amountPaid: verification.amountPaid || draft.amountUsd,
            stripeSessionId: verification.sessionId,
            paymentVerified: true,
          });

          if (!regRes.success || !regRes.organization) {
            setIsLoading(false);
            setFlowState("CREATE_ORG");
            setErrorMsg(regRes.message || "Failed to finalize organization registration.");
            return;
          }

          // Mark draft as completed in Firestore & clear local draft
          try {
            window.localStorage.removeItem(ECO_PENDING_DRAFT_STORAGE_KEY);
            if (draft.draftId) {
              await setDoc(
                doc(db, "ecosystemRegistrationDrafts", draft.draftId),
                {
                  paymentStatus: "PAID",
                  stripeSessionId: verification.sessionId,
                  organizationId: regRes.organization.id,
                  completedAt: new Date().toISOString(),
                },
                { merge: true }
              );
            }
          } catch {}

          setVerifiedPaymentRef(verification.sessionId);
          setPendingOrg(regRes.organization);
          setPendingActivationCode(regRes.activationCode);
          setActEmail(regRes.organization.officialContactEmail);
          setActCode(regRes.activationCode);
          setActRepName(regRes.organization.principalAuthorityName);
          setIsLoading(false);

          // Enter Ecosystem Dashboard directly now that payment is verified and account is provisioned
          onSuccess(regRes.organization);
        } catch (err: any) {
          setIsLoading(false);
          setFlowState("CREATE_ORG");
          setErrorMsg(err?.message || "Error verifying Stripe payment session.");
        }
      })();
    }
  }, []);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    const validation = validateStorageFile(file, "IMAGE", 5);
    if (!validation.valid) {
      setErrorMsg(validation.error || "Invalid image file.");
      if (logoInputRef.current) logoInputRef.current.value = "";
      return;
    }

    setIsUploadingLogo(true);
    setLogoUploadProgress(15);

    const tempSlug =
      (name || "ecosystem-org")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "ecosystem-org";

    try {
      const uploaded = await uploadFileToStorage(file, {
        companyId: tempSlug,
        categoryFolder: "brand",
        fileRole: "ecosystem_logo",
        onProgress: (pct) => setLogoUploadProgress(pct),
      });
      setOrgLogoUrl(uploaded.url);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to upload organization logo.");
    } finally {
      setIsUploadingLogo(false);
      setLogoUploadProgress(0);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  // Step 1 -> Save Draft & Redirect to Mandatory Stripe Checkout
  const handleRegisterAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim() || !country.trim() || !officialEmail.trim() || !orgPassword.trim() || !repName.trim() || !repRole.trim()) {
      setErrorMsg("Please complete all required organization fields before proceeding to Stripe payment.");
      return;
    }

    setIsLoading(true);

    try {
      const draftId = `eco_draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const draft: PendingEcosystemRegistrationDraft = {
        draftId,
        organizationType: orgType,
        name: name.trim(),
        legalName: (legalName || name).trim(),
        orgLogoUrl: orgLogoUrl || "",
        country: country.trim(),
        officialEmail: officialEmail.trim().toLowerCase(),
        orgPassword,
        officialWebsite: officialWebsite.trim(),
        repName: repName.trim(),
        repRole: repRole.trim(),
        primaryContact: (primaryContact || officialEmail).trim(),
        billingCycle,
        amountUsd: selectedAmountUsd,
        createdAt: new Date().toISOString(),
      };

      // Save pending draft locally and in Firestore (not active until payment is verified)
      try {
        window.localStorage.setItem(ECO_PENDING_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {}

      try {
        await setDoc(doc(db, "ecosystemRegistrationDrafts", draftId), {
          ...draft,
          paymentStatus: "PENDING",
        });
      } catch {}

      // Create real Stripe Checkout session using the project's Stripe keys
      const checkoutRes = await createEcosystemStripeCheckoutSession({
        draftId,
        organizationName: draft.name,
        officialEmail: draft.officialEmail,
        billingCycle: draft.billingCycle,
        amountUsd: draft.amountUsd,
      });

      if (!checkoutRes.success || !checkoutRes.url) {
        setIsLoading(false);
        setErrorMsg(
          checkoutRes.error ||
            "Could not initiate Stripe Checkout session. Please verify your connection and try again."
        );
        return;
      }

      // Redirect browser to Stripe Checkout
      window.location.href = checkoutRes.url;
    } catch (err: any) {
      setIsLoading(false);
      setErrorMsg(err?.message || "Failed to initiate Stripe payment.");
    }
  };

  // Handle Activation Submit
  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const res = activateOrganizationHub({
        officialEmail: actEmail || officialEmail,
        activationCode: actCode || pendingActivationCode,
        representativeName: actRepName || repName,
        password: orgPassword,
      });

      if (res.success && res.organization) {
        setIsLoading(false);
        setIsRedirecting(true);
        setRedirectingOrgName(res.organization.name);
        onSuccess(res.organization);
        if (onNavigateUrl) {
          const targetSlug = res.organization.slug && !res.organization.slug.startsWith("org-") ? res.organization.slug : res.organization.id;
          onNavigateUrl(
            `/ecosystem/dashboard?tab=overview&orgId=${encodeURIComponent(targetSlug)}`
          );
        }
        return;
      }

      setIsLoading(false);
      const msg = res.message || "Activation failed. Please verify your activation code.";
      setErrorMsg(msg);
      setErrorModal({
        isOpen: true,
        title: "Invalid Activation Code",
        message: msg,
        suggestion: "Please ensure the 12-character authorization code received via official email is entered accurately.",
      });
    } catch (err: any) {
      setIsLoading(false);
      const msg = err?.message || "An error occurred during organization activation.";
      setErrorMsg(msg);
      setErrorModal({
        isOpen: true,
        title: "Activation Error",
        message: msg,
        suggestion: "Please verify the activation code and try again.",
      });
    }
  };

  // Handle Sign In Submit
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const res = await signInToOrganizationHubAsync({
        officialEmail: signInEmail,
        passwordOrCode: signInCode,
        targetOrganizationId: targetOrganization?.id,
      });

      if (res.success && res.organization) {
        setIsLoading(false);
        setIsRedirecting(true);
        setRedirectingOrgName(res.organization.name);
        onSuccess(res.organization);
        if (onNavigateUrl) {
          const targetSlug = res.organization.slug && !res.organization.slug.startsWith("org-") ? res.organization.slug : res.organization.id;
          onNavigateUrl(
            `/ecosystem/dashboard?tab=overview&orgId=${encodeURIComponent(targetSlug)}`
          );
        }
        return;
      }

      setIsLoading(false);

      if (res.isPendingActivation && res.organization) {
        setPendingOrg(res.organization);
        setActEmail(res.organization.officialContactEmail);
        setActCode(res.organization.activationCode || "");
        setFlowState("ACTIVATE_HUB");
        setErrorMsg("Your organization is pending activation. Please verify your activation code.");
        setErrorModal({
          isOpen: true,
          title: "Activation Code Verification Required",
          message: `${res.organization.name} is registered but its Ecosystem Hub has not been activated yet.`,
          suggestion: "Please enter the activation code sent to your official email below to finalize setup.",
        });
      } else {
        const rawMsg = res.message || "Sign-in failed. No active Ecosystem Hub was found.";
        setErrorMsg(rawMsg);

        let modalTitle = "Authentication Warning";
        let modalMsg = rawMsg;
        let modalSuggestion =
          "Please verify your email and password, or create a new Ecosystem Hub for your organization.";

        const lower = rawMsg.toLowerCase();
        if (lower.includes("incorrect") || lower.includes("password") || lower.includes("şifre")) {
          modalTitle = "Invalid Password or Access Credentials";
          modalMsg = "The password or access code you entered is incorrect. Please verify your credentials and try again.";
          modalSuggestion = "Check case-sensitivity (Caps Lock). If you forgot your password, contact your ecosystem administrator.";
        } else if (lower.includes("no ecosystem hub") || lower.includes("not found") || lower.includes("bulunamadı")) {
          modalTitle = "No Registered Ecosystem Found";
          modalMsg = `No active Ecosystem Hub organization or authorized company account was found matching '${signInEmail}'.`;
          modalSuggestion = "You can establish your organization in MarineWorld by selecting 'Create New Ecosystem'.";
        } else if (lower.includes("do not belong to")) {
          modalTitle = "Organization Authorization Mismatch";
          modalMsg = rawMsg;
          modalSuggestion = "Please sign in with the official representative email address belonging to this organization.";
        }

        setErrorModal({
          isOpen: true,
          title: modalTitle,
          message: modalMsg,
          suggestion: modalSuggestion,
        });
      }
    } catch (err: any) {
      setIsLoading(false);
      const msg = err?.message || "A connection error occurred during sign-in.";
      setErrorMsg(msg);
      setErrorModal({
        isOpen: true,
        title: "Connection Error",
        message: msg,
        suggestion: "Please check your network connection and try again in a few moments.",
      });
    }
  };

  const handleCopyCode = () => {
    if (pendingActivationCode) {
      navigator.clipboard.writeText(pendingActivationCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFC] text-slate-900 flex flex-col justify-between selection:bg-[#0D3868] selection:text-white relative overflow-hidden font-sans bg-blueprint">
      {/* TOP MARINEWORLD CORPORATE HEADER */}
      <header className="relative z-10 border-b border-slate-200/90 bg-white/90 backdrop-blur-md px-6 py-4 shadow-xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-slate-900 via-slate-950 to-slate-950 text-white flex items-center justify-center shrink-0 shadow-md border border-royal/40/30 ring-2 ring-royal/40/10"
              title="Verified Ecosystem Trust Seal"
            >
              <LogoMark className="w-5 h-5 text-slate-100" />
              <ShieldCheck className="w-4 h-4 text-emerald-400 absolute -bottom-1 -right-1 fill-slate-950 stroke-[2.5] drop-shadow-xs" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-widest text-slate-500">
                  MarineWorld.City
                </span>
                <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-mono font-bold uppercase border border-emerald-200/80 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  Verified Ecosystem Trust Seal
                </span>
              </div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 uppercase">
                Ecosystem Hub
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-semibold">
            {flowState !== "LANDING" && (
              <button
                onClick={() => {
                  setErrorMsg(null);
                  setFlowState("LANDING");
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 hover:text-slate-900 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Return to Entry</span>
              </button>
            )}

            {onNavigateUrl && (
              <button
                onClick={() => onNavigateUrl("/")}
                className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition-all cursor-pointer text-xs font-bold shadow-xs"
              >
                <span>Back to MarineWorld</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="relative z-10 flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center">
        {errorMsg && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-xs text-rose-900 font-medium animate-in fade-in slide-in-from-top-2 duration-200 shadow-sm">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-rose-950">Authentication &amp; Payment Notice</p>
              <p className="mt-0.5 text-rose-800">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 0: VERIFYING STRIPE PAYMENT */}
        {/* ============================================================ */}
        {flowState === "VERIFYING_PAYMENT" && (
          <div className="max-w-lg mx-auto w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-xl">
            <Loader2 className="w-10 h-10 text-[#0F4BB8] animate-spin mx-auto" />
            <h2 className="text-xl font-extrabold text-slate-900">
              Verifying Stripe Subscription Payment...
            </h2>
            <p className="text-xs text-slate-500">
              Confirming your Global Business Ecosystem EaaS payment with Stripe before provisioning your Organization Hub.
            </p>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 1: LANDING ENTRY SCREEN */}
        {/* ============================================================ */}
        {flowState === "LANDING" && (
          <div className="space-y-10 animate-in fade-in duration-300">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-royal/5 border border-royal/20 text-[#0D3868] text-xs font-bold uppercase tracking-wider">
                <Handshake className="w-3.5 h-3.5 text-[#0D3868]" />
                <span>Institutional Operating Environment</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
                MarineWorld Ecosystem Hub
              </h2>

              <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
                The institutional operating portal for Brands, Companies, Associations, Port Authorities, Chambers of Commerce, Federations, and Marine Institutions.
              </p>
            </div>

            {/* TWO PRIMARY PATHWAYS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {/* PATH 1: SIGN IN */}
              <div className="bg-white border border-slate-200/90 hover:border-royal/40/80 rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-200 shadow-sm hover:shadow-xl group relative overflow-hidden">
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-royal/5 border border-royal/20 text-[#0D3868] flex items-center justify-center font-bold">
                    <Lock className="w-6 h-6" />
                  </div>

                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#0D3868]">
                      Registered Representatives
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">
                      Sign In to Existing Ecosystem
                    </h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      Sign in with your official corporate email and password to manage accredited members, enrollment codes, and ecosystem publications.
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setErrorMsg(null);
                      setFlowState("SIGN_IN");
                    }}
                    className="w-full py-3.5 px-4 bg-[#0D3868] hover:bg-royal-dark text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer group-hover:gap-3"
                  >
                    <span>SIGN IN</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* PATH 2: CREATE ORGANIZATION */}
              <div className="bg-white border border-slate-200/90 hover:border-slate-400 rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-200 shadow-sm hover:shadow-xl group relative overflow-hidden">
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center font-bold">
                    <Building2 className="w-6 h-6" />
                  </div>

                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600">
                      New Organizations · EaaS
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">
                      Create New Ecosystem
                    </h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      Establish your White-Label AI-Native Global Ecosystem and onboard your member enterprises with 20% institutional advantage.
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setErrorMsg(null);
                      setFlowState("CREATE_ORG");
                    }}
                    className="w-full py-3.5 px-4 bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer group-hover:gap-3"
                  >
                    <span>CREATE NEW ECOSYSTEM</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* SUBTLE CLAIM / ACTIVATE RESERVED ECOSYSTEM TEXT BUTTON */}
            <div className="text-center pt-1">
              <p className="text-xs text-slate-500">
                Have an official authorization or demo reservation code?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setFlowState("CLAIM_HUB");
                  }}
                  className="font-bold text-emerald-700 hover:text-emerald-800 hover:underline inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Claim &amp; Activate Reserved Ecosystem &rarr;</span>
                </button>
              </p>
            </div>

            {/* INSTITUTIONAL VALUE BADGES */}
            <div className="max-w-4xl mx-auto pt-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 text-center space-y-1 shadow-2xs">
                <Users className="w-4 h-4 text-[#0D3868] mx-auto" />
                <p className="text-xs font-bold text-slate-900">Member Onboarding</p>
                <p className="text-[10px] text-slate-500 font-medium">20% Member Discount</p>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 text-center space-y-1 shadow-2xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 mx-auto" />
                <p className="text-xs font-bold text-slate-900">Verified Status</p>
                <p className="text-[10px] text-slate-500 font-medium">Accredited Credentials</p>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 text-center space-y-1 shadow-2xs">
                <Globe className="w-4 h-4 text-amber-600 mx-auto" />
                <p className="text-xs font-bold text-slate-900">Sector Cities</p>
                <p className="text-[10px] text-slate-500 font-medium">Global Network Nodes</p>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 text-center space-y-1 shadow-2xs">
                <Layers className="w-4 h-4 text-purple-600 mx-auto" />
                <p className="text-xs font-bold text-slate-900">EaaS Studio</p>
                <p className="text-[10px] text-slate-500 font-medium">White-Label AI-Native</p>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW: CLAIM / ACTIVATE RESERVED ECOSYSTEM */}
        {/* ============================================================ */}
        {flowState === "CLAIM_HUB" && (
          <div className="max-w-xl mx-auto w-full bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase">
                <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                <span>Ecosystem Authorization Code Protocol</span>
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Activate &amp; Claim Your Ecosystem
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Enter the authorization or demo code provided by the administrator or ecosystem directorate to claim ownership and bind your official representative credentials.
              </p>
            </div>

            {claimSuccessMsg && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-xs text-emerald-900 font-bold">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{claimSuccessMsg}</span>
              </div>
            )}

            {/* STEP 1: CODE INPUT & VALIDATION */}
            <div className="space-y-3 p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                1. Official Authorization / Activation Code *
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={claimCode}
                    onChange={(e) => {
                      setClaimCode(e.target.value.toUpperCase());
                      setClaimedEcosystem(null);
                    }}
                    placeholder="e.g. MW-9X4K or A7X9K2"
                    maxLength={16}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 font-mono text-sm uppercase font-bold text-slate-900 tracking-wider focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleValidateClaimCode()}
                  disabled={isValidatingCode || !claimCode.trim()}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold transition-all cursor-pointer shadow-sm flex items-center gap-1.5 shrink-0"
                >
                  {isValidatingCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Verify Code</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                Case-insensitive. Pre-authorized activation code issued in the management registry.
              </p>
            </div>

            {/* FOUND ECOSYSTEM BADGE / PREVIEW */}
            {claimedEcosystem && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/70 to-sky-50/50 border border-emerald-200/90 space-y-3 animate-in fade-in zoom-in-98 duration-150">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 overflow-hidden shrink-0 shadow-xs">
                    {claimedEcosystem.logo || claimedEcosystem.logoUrl ? (
                      <img
                        src={claimedEcosystem.logo || claimedEcosystem.logoUrl}
                        alt={claimedEcosystem.name}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Building2 className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900 truncate">
                        {claimedEcosystem.name}
                      </span>
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <Check className="w-2.5 h-2.5" /> Verified
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {claimedEcosystem.legalName || claimedEcosystem.organizationType} · {claimedEcosystem.country || "Global"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 pt-2 border-t border-emerald-100 text-[10px] text-slate-600 font-medium">
                  <div>
                    <span className="text-slate-400">Institutional Enrollment Code:</span>{" "}
                    <span className="font-mono font-bold text-slate-800">{claimedEcosystem.enrollmentCode}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Accreditation:</span>{" "}
                    <span className="font-bold text-emerald-700">{claimedEcosystem.discountPercentage || 20}% Member Discount</span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: CREDENTIALS TO BIND ACCOUNT */}
            {claimedEcosystem && (
              <form onSubmit={handleClaimSubmit} className="space-y-4 pt-2 border-t border-slate-100 animate-in fade-in duration-200">
                <div className="space-y-1">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    2. Official Representative Credentials (Bind Account)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Your administrator account will be permanently linked to these credentials. All accredited members, catalog, and properties will be transferred.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Representative Full Name *
                  </label>
                  <input
                    type="text"
                    value={claimRepName}
                    onChange={(e) => setClaimRepName(e.target.value)}
                    placeholder="e.g. Arthur Vance"
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Official Corporate Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      placeholder="executive@sirenayachts.com"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Create Secure Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    You will use this email and password for future access to your Ecosystem Hub.
                  </p>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isClaiming}
                    className="w-full py-3.5 px-5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 disabled:opacity-60 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    {isClaiming ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Activating Ecosystem Live...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>ACTIVATE ECOSYSTEM &amp; CONNECT TO MANAGEMENT</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setFlowState("LANDING");
                }}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                &larr; Return to Main Entry
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setFlowState("SIGN_IN");
                }}
                className="text-[#0D3868] hover:underline cursor-pointer"
              >
                Already have an account? Sign In &rarr;
              </button>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 2: SIGN IN TO EXISTING HUB */}
        {/* ============================================================ */}
        {flowState === "SIGN_IN" && (
          <div className="max-w-xl mx-auto w-full bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl animate-in fade-in duration-200">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#0D3868]">
                Institutional Authentication
              </span>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {targetOrganization
                  ? `Sign In to ${targetOrganization.name}`
                  : "Sign In to Ecosystem Hub"}
              </h2>
              <p className="text-xs text-slate-500">
                {targetOrganization
                  ? `Enter the registered official organization email and password for ${targetOrganization.name} to access its Ecosystem Hub.`
                  : "Enter your registered official organization email and credentials to access your Ecosystem Hub."}
              </p>
            </div>

            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Official Organization Email *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="directorate@maritime-association.org"
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Password / Access Credentials *
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={signInCode}
                    onChange={(e) => setSignInCode(e.target.value)}
                    placeholder="••••••••••••"
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-[#0D3868] hover:bg-royal-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50 mt-2"
              >
                {isLoading ? (
                  <span>Authenticating Institutional Credentials...</span>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>SIGN IN TO ECOSYSTEM HUB →</span>
                  </>
                )}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-center space-y-2">
              <p className="text-xs text-slate-500">
                Have an authorization or activation code?{" "}
                <button
                  onClick={() => {
                    setErrorMsg(null);
                    setFlowState("CLAIM_HUB");
                  }}
                  className="text-emerald-700 font-bold hover:underline cursor-pointer"
                >
                  Claim Ecosystem with Access Code &rarr;
                </button>
              </p>
              <p className="text-xs text-slate-500">
                New organization?{" "}
                <button
                  onClick={() => {
                    setErrorMsg(null);
                    setFlowState("CREATE_ORG");
                  }}
                  className="text-[#0D3868] font-bold hover:underline cursor-pointer"
                >
                  Create Your Organization
                </button>
              </p>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 3: CREATE YOUR ORGANIZATION + MANDATORY EaaS PLAN & STRIPE CHECKOUT */}
        {/* ============================================================ */}
        {flowState === "CREATE_ORG" && (
          <div className="max-w-4xl mx-auto w-full space-y-8 animate-in fade-in duration-200">
            {/* OFFICIAL GLOBAL BUSINESS ECOSYSTEM PLAN CARD */}
            <div className="bg-white border border-blue-200/90 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
              {/* Top Badges Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-blue-50 text-[#0F4BB8] text-[11px] font-extrabold uppercase tracking-wider">
                    ECOSYSTEM
                  </span>
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-[11px] font-extrabold uppercase tracking-wider">
                    WHITE-LABEL · AI-NATIVE
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-blue-200 bg-blue-50/40 text-[#0F4BB8] text-xs font-semibold">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Ecosystem-as-a-Service</span>
                </span>
              </div>

              {/* Title & Subtitle */}
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight uppercase">
                  GLOBAL BUSINESS ECOSYSTEM
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Connecting companies, dealers and partners worldwide.
                </p>
              </div>

              {/* Price & Billing Cycle Selector */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                      {billingCycle === "ANNUAL" ? "$10,000" : "$1,000"}
                    </span>
                    <span className="text-base font-semibold text-slate-600">
                      {billingCycle === "ANNUAL" ? "/ year" : "/ month"}
                    </span>
                  </div>

                  <div className="h-8 w-px bg-slate-200 hidden sm:block" />

                  <div className="flex flex-col">
                    <span className="inline-flex items-center px-3.5 py-1 rounded-full border border-blue-400 bg-blue-50/50 text-[#0F4BB8] text-xs font-bold">
                      12 months for the price of 10
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 mt-1 text-center">
                      Save $2,000 with annual billing
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-500 font-medium">
                  $1,000/month on monthly billing · Annual payment: $10,000
                </p>

                {/* Interactive Plan Billing Toggle */}
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("ANNUAL")}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                      billingCycle === "ANNUAL"
                        ? "bg-[#0F4BB8] text-white border-[#0F4BB8] shadow-sm"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Annual Plan — $10,000 / year (Save $2,000)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBillingCycle("MONTHLY")}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                      billingCycle === "MONTHLY"
                        ? "bg-[#0F4BB8] text-white border-[#0F4BB8] shadow-sm"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Monthly Plan — $1,000 / month</span>
                  </button>
                </div>
              </div>

              {/* Two Target Audience Boxes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Box 1: FOR BRANDS & COMPANIES */}
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-5 space-y-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#0F4BB8] flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                        FOR BRANDS &amp; COMPANIES
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Launch under your own brand and logo. Connect and manage dealers, distributors and service partners.
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-200/80 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-[#0F4BB8] flex items-center justify-center shrink-0">
                      <Monitor className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">EaaS Studio</p>
                      <p className="text-[11px] text-slate-500">Set up and manage your ecosystem.</p>
                    </div>
                  </div>
                </div>

                {/* Box 2: FOR INSTITUTIONS & ORGANIZATIONS */}
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-5 space-y-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#0F4BB8] flex items-center justify-center shrink-0">
                      <Network className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                        FOR INSTITUTIONS &amp; ORGANIZATIONS
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Launch under your own brand and logo. Onboard members and manage your industry commerce network.
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-200/80 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-[#0F4BB8] flex items-center justify-center shrink-0">
                      <Monitor className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">EaaS Studio</p>
                      <p className="text-[11px] text-slate-500">Set up and manage your ecosystem.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ecosystem Capabilities */}
              <div className="space-y-3">
                <h4 className="text-sm font-extrabold text-slate-900">
                  Ecosystem capabilities
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-2">
                    {ECOSYSTEM_CAPABILITIES_LEFT.map((cap) => (
                      <div key={cap} className="flex items-center gap-2.5 text-xs text-slate-700 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{cap}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {ECOSYSTEM_CAPABILITIES_RIGHT.map((cap) => (
                      <div key={cap} className="flex items-center gap-2.5 text-xs text-slate-700 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{cap}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 20% EaaS Member Discount Banner */}
              <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-white border border-emerald-300 text-emerald-600 flex items-center justify-center shrink-0">
                    <Percent className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-extrabold text-slate-900">
                    20% EaaS Member Discount
                  </span>
                </div>
                <span className="text-xs text-slate-700 font-medium sm:pl-2 sm:border-l sm:border-emerald-200">
                  Every member company receives 20% off its company subscription plan.
                </span>
              </div>

              {/* Footnote Strip */}
              <div className="rounded-xl bg-slate-100/80 py-2.5 px-4 text-center text-xs text-slate-600 font-medium">
                Ecosystem management layer. Participating company plans are selected separately.
              </div>

              <button
                type="button"
                onClick={() =>
                  formSectionRef.current?.scrollIntoView({ behavior: "smooth" })
                }
                className="w-full py-3.5 rounded-2xl bg-[#0F4BB8] hover:bg-blue-700 text-white text-xs sm:text-sm font-extrabold tracking-wide uppercase flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <span>SET UP YOUR ECOSYSTEM →</span>
              </button>
            </div>

            {/* ORGANIZATION REGISTRATION & STRIPE CHECKOUT FORM */}
            <div
              ref={formSectionRef}
              className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#0F4BB8]">
                    Step 1 · Organization Details &amp; Mandatory Stripe Checkout
                  </span>
                  <h3 className="text-xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                    Complete Your Organization Profile &amp; Subscribe
                  </h3>
                  <p className="text-xs text-slate-500">
                    Your Ecosystem Hub registration will be finalized automatically once your Stripe subscription payment is verified.
                  </p>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Selected EaaS Plan
                  </span>
                  <span className="text-sm font-black text-[#0F4BB8]">
                    {billingCycle === "ANNUAL"
                      ? "$10,000 / year"
                      : "$1,000 / month"}
                  </span>
                </div>
              </div>

              <form onSubmit={handleRegisterAndPay} className="space-y-4">
                {/* ORGANIZATION LOGO UPLOAD */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 flex items-center justify-center font-extrabold text-[#0D3868] text-lg shrink-0 overflow-hidden uppercase">
                      {orgLogoUrl ? (
                        <img
                          src={orgLogoUrl}
                          alt={name || "Organization Logo"}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <span>{(name || "OR").substring(0, 2).toUpperCase()}</span>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
                        Organization Brand Logo
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Stored in Firebase and shown on your White-Label Ecosystem Hub.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                    >
                      {isUploadingLogo ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{logoUploadProgress}%</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>{orgLogoUrl ? "Change" : "Upload Logo"}</span>
                        </>
                      )}
                    </button>
                    {orgLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setOrgLogoUrl("")}
                        className="p-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 transition cursor-pointer"
                        title="Remove Logo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Platform Model Selector: Ecosystem Organization vs Digital Marine City */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Hub Model *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (orgType === "DIGITAL_MARINE_CITY") setOrgType("ASSOCIATION");
                      }}
                      className={`text-left p-3.5 rounded-xl border-2 transition cursor-pointer ${
                        orgType !== "DIGITAL_MARINE_CITY"
                          ? "border-[#0D3868] bg-blue-50/40 shadow-2xs"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          Ecosystem Organization
                        </span>
                        <span className="text-[9.5px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          Private / Institutional
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                        For brands, dealer networks, associations, chambers &amp; public bodies. Dedicated member directory &amp; governance hub.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOrgType("DIGITAL_MARINE_CITY")}
                      className={`text-left p-3.5 rounded-xl border-2 transition cursor-pointer ${
                        orgType === "DIGITAL_MARINE_CITY"
                          ? "border-emerald-600 bg-emerald-50/40 shadow-2xs"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          Digital Marine City
                        </span>
                        <span className="text-[9.5px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          Public Regional Hub
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                        For regional maritime cities (e.g. Bodrum, Algarve). Includes Yacht ID Registry, GO·CHARTER &amp; CO·BROKERAGE modules.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Organization Type *
                    </label>
                    {orgType === "DIGITAL_MARINE_CITY" ? (
                      <div className="w-full bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-emerald-900">
                        Digital Marine City (Regional Hub · Yacht ID + GO·CHARTER + CO·BROKERAGE)
                      </div>
                    ) : (
                      <select
                        value={orgType}
                        onChange={(e) => setOrgType(e.target.value as OrganizationEntityType)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white cursor-pointer"
                      >
                        <option value="ASSOCIATION">Association</option>
                        <option value="CHAMBER">Chamber of Commerce</option>
                        <option value="FEDERATION">Federation</option>
                        <option value="PUBLIC_ORGANIZATION">Port Authority / Sovereign Body</option>
                        <option value="INSTITUTION">Research Institution / Academic</option>
                        <option value="COMPANY">Brand / Global Company Ecosystem</option>
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Country of Incorporation / HQ *
                    </label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="e.g. Türkiye, Netherlands, United Kingdom"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Organization / Ecosystem Display Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Sirena Global Ecosystem"
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Official Legal Entity Name
                  </label>
                  <input
                    type="text"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="e.g. European Community Shipowners' Associations AISBL"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Official Contact Email *
                    </label>
                    <input
                      type="email"
                      value={officialEmail}
                      onChange={(e) => setOfficialEmail(e.target.value)}
                      placeholder="secretariat@organization.org"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Password / Access Key *
                    </label>
                    <input
                      type="password"
                      value={orgPassword}
                      onChange={(e) => setOrgPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Official Website URL
                  </label>
                  <input
                    type="url"
                    value={officialWebsite}
                    onChange={(e) => setOfficialWebsite(e.target.value)}
                    placeholder="https://www.organization.org"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Authorized Representative Name *
                    </label>
                    <input
                      type="text"
                      value={repName}
                      onChange={(e) => setRepName(e.target.value)}
                      placeholder="e.g. Sotiris Raptis"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Representative Official Role *
                    </label>
                    <input
                      type="text"
                      value={repRole}
                      onChange={(e) => setRepRole(e.target.value)}
                      placeholder="e.g. Secretary General"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700">
                    <CreditCard className="w-4 h-4 text-[#0F4BB8] shrink-0" />
                    <span>
                      Secure payment via <strong>Stripe Checkout</strong>. Registration is completed only upon verified payment.
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-900 shrink-0">
                    Total Due:{" "}
                    {billingCycle === "ANNUAL"
                      ? "$10,000.00 USD / yr"
                      : "$1,000.00 USD / mo"}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || isUploadingLogo}
                  className="w-full py-4 bg-[#0F4BB8] hover:bg-blue-700 text-white rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Redirecting to Secure Stripe Checkout...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>
                        SET UP YOUR ECOSYSTEM &amp; PAY{" "}
                        {billingCycle === "ANNUAL" ? "$10,000/YEAR" : "$1,000/MONTH"} VIA STRIPE →
                      </span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 4: CHECK OFFICIAL EMAIL / ACTIVATION AFTER VERIFIED PAYMENT */}
        {/* ============================================================ */}
        {flowState === "CHECK_EMAIL" && pendingOrg && (
          <div className="max-w-xl mx-auto w-full space-y-6 animate-in fade-in duration-200">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold font-mono">
                ✓ STRIPE PAYMENT VERIFIED ({verifiedPaymentRef.slice(0, 18)}...)
              </span>

              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Payment Confirmed — Activate Your Hub
              </h2>

              <p className="text-xs text-slate-600">
                Your Global Business Ecosystem subscription is active and your Organization Activation Code has been issued to:{" "}
                <span className="text-slate-900 font-mono font-bold">{pendingOrg.officialContactEmail}</span>
              </p>
            </div>

            {/* ACTIVATION DISPATCH CARD */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 space-y-4 shadow-xl relative">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <BadgeCheck className="w-4 h-4 text-[#0D3868]" />
                  <span className="font-bold text-slate-900">MarineWorld Official Activation Dispatch</span>
                </div>
                <span className="text-[10px] font-mono text-emerald-600 font-bold">PAID &amp; VERIFIED</span>
              </div>

              <div className="space-y-3">
                <div className="text-xs text-slate-600">
                  <p className="font-bold text-slate-900">Subject: MarineWorld Ecosystem Hub Activation Code</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">To: {pendingOrg.principalAuthorityName} &lt;{pendingOrg.officialContactEmail}&gt;</p>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3">
                  <p className="text-xs text-slate-700">
                    Welcome <span className="font-bold text-slate-900">{pendingOrg.name}</span>. Your Global Business Ecosystem subscription payment has been verified. Use your Organization Activation Code below to launch your Hub:
                  </p>

                  <div className="p-3 bg-white border border-royal/20/90 rounded-xl flex items-center justify-between shadow-2xs">
                    <div>
                      <p className="text-[10px] uppercase font-mono font-bold text-slate-500">Organization Activation Code</p>
                      <p className="text-lg font-mono font-black text-[#0D3868] tracking-wider mt-0.5">{pendingActivationCode}</p>
                    </div>

                    <button
                      onClick={handleCopyCode}
                      className="px-3 py-1.5 rounded-lg bg-royal/5 hover:bg-royal/10 text-[#0D3868] border border-royal/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? "Copied" : "Copy Code"}</span>
                    </button>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setFlowState("ACTIVATE_HUB")}
                className="w-full py-3.5 bg-[#0D3868] hover:bg-royal-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <span>ACTIVATE ECOSYSTEM HUB NOW →</span>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 5: ACTIVATE ECOSYSTEM HUB */}
        {/* ============================================================ */}
        {flowState === "ACTIVATE_HUB" && (
          <div className="max-w-md mx-auto w-full bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl animate-in fade-in duration-200">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">
                Activation &amp; Tenant Creation
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Activate Your Ecosystem Hub
              </h2>
              <p className="text-xs text-slate-500">
                Enter your official activation code to launch your organization's Ecosystem Hub tenant.
              </p>
            </div>

            <form onSubmit={handleActivate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Official Email Address
                </label>
                <input
                  type="email"
                  value={actEmail}
                  onChange={(e) => setActEmail(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Organization Activation Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={actCode}
                    onChange={(e) => setActCode(e.target.value)}
                    placeholder="MW-ORG-XXXX-YYYY"
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Representative Name
                </label>
                <input
                  type="text"
                  value={actRepName}
                  onChange={(e) => setActRepName(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0D3868] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <span>Activating Ecosystem Hub...</span>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>VERIFY &amp; LAUNCH HUB →</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-slate-200/80 bg-white/80 px-6 py-4 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p>© 2026 MarineWorld.City Ecosystem Portal.</p>
            <span className="hidden sm:inline text-slate-300">|</span>
            <a
              href="https://uphi.cloud"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-600 hover:text-slate-900 transition-colors font-medium"
            >
              <span className="font-bold text-slate-800">UPhi.Cloud</span> — AI-Native Industry &amp; Enterprise Platform
            </a>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500">
            <span>Tenant State Isolation</span>
            <span>•</span>
            <span>IMO &amp; Admiralty Compliant</span>
          </div>
        </div>
      </footer>

      {/* REDIRECTING / DIRECT ENTERING OVERLAY */}
      {isRedirecting && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div className="bg-white rounded-3xl p-7 max-w-sm w-full text-center shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-200 font-sans">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
                Verified
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-1">
                Connecting to Ecosystem Studio
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Preparing {redirectingOrgName || "Ecosystem Hub"} environment...
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-royal pt-2">
              <Loader2 className="w-4 h-4 animate-spin text-royal" />
              <span>Signing in...</span>
            </div>
          </div>
        </div>
      )}

      {/* ERROR MODAL POPUP */}
      {errorModal?.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 sm:p-7 overflow-hidden animate-in zoom-in-95 duration-200 font-sans">
            {/* Top red accent line */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500" />

            {/* Close button */}
            <button
              type="button"
              onClick={() => setErrorModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0 shadow-xs">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="flex-1 pr-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                  Access Notice
                </span>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  {errorModal.title}
                </h3>
              </div>
            </div>

            <div className="mt-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
              {errorModal.message}
            </div>

            {errorModal.suggestion && (
              <div className="mt-4 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 leading-relaxed flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 font-medium">
                  {errorModal.suggestion}
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={() => setErrorModal(null)}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Try Again</span>
              </button>
              {flowState === "SIGN_IN" && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorModal(null);
                    setFlowState("CREATE_ORG");
                  }}
                  className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-royal/10 hover:bg-royal/20 text-royal text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>Create New Ecosystem</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
