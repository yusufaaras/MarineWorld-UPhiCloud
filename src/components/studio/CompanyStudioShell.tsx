import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  Users,
  Package,
  Wrench,
  FileText,
  FolderArchive,
  MessageSquare,
  Cpu,
  Bot,
  BarChart3,
  CreditCard,
  History,
  ChevronRight,
  Menu,
  X,
  Lock,
  CheckCircle2,
  ExternalLink,
  ArrowLeft,
  Building,
  Share2,
  LogOut,
  AlertCircle,
  ShieldAlert,
  User,
  Compass,
  MapPin,
  Globe,
  Radio,
  Eye,
  Receipt,
  Landmark,
  Layers,
  PhoneCall,
  KeyRound,
  Copy,
  Check,
} from "lucide-react";
import type {
  StudioNavigationModule,
  StudioNavItem,
  CompanyStudioAccessResult,
  CompanyEntity,
} from "@/lib/types";
import {
  resolveCompanyStudioAccess,
  resolveCompanyStudioAccessAsync,
  getStudioNavigation,
  getCompanyDataSpace,
  getStudioDocuments,
  getStudioFiles,
  getStudioProducts,
  getStudioServices,
  getStudioConnectInquiries,
  getStudioExternalSources,
  getStudioOverviewMetrics,
  getStudioBusinessTwinSummary,
} from "@/lib/services/studioService";
import {
  getCurrentAuthSession,
  getCompanyMember,
  signOutCurrentUser,
  subscribeAuthState,
  isAuthInitialized,
  waitForAuthReady,
  type AuthContext,
} from "@/lib/services/securityService";
import { getCompanyById, getCompanyBySlug, getActionAttributionLog, getCompanyNodes } from "@/lib/services/companyService";
import { getCompanySubscription, getCompanyEntitlements } from "@/lib/services/companyOnboardingService";
import { getCompanyVerificationStatus } from "@/lib/services/governanceService";
import { CompanyStudioDashboardView } from "./CompanyStudioDashboardView";
import { CompanyStudioPropertiesView } from "./CompanyStudioPropertiesView";
import { CompanyStudioBillingView } from "./CompanyStudioBillingView";
import { CompanyIdentityView } from "./CompanyIdentityView";
import { LoginPage } from "@/pages/LoginPage";
import { CompanyStudioIdentityView } from "./CompanyStudioIdentityView";
import { CompanyStudioPositioningView } from "./CompanyStudioPositioningView";
import { CompanyStudioPresenceView } from "./CompanyStudioPresenceView";
import { CompanyStudioOfferingsView } from "./CompanyStudioOfferingsView";
import { CompanyStudioKnowledgeView } from "./CompanyStudioKnowledgeView";
import { CompanyStudioAIView } from "./CompanyStudioAIView";
import { CompanyStudioDigitalPresenceView } from "./CompanyStudioDigitalPresenceView";
import { CompanyStudioPublishView } from "./CompanyStudioPublishView";
import { CompanyStudioConnectView } from "./CompanyStudioConnectView";
import { CompanyStudioContactsView } from "./CompanyStudioContactsView";
import { CompanyStudioTeamView } from "./CompanyStudioTeamView";
import { CompanyStudioAuditView } from "./CompanyStudioAuditView";
import { CompanyStudioEcosystemView } from "./CompanyStudioEcosystemView";
import { getCompanyInquiries, subscribeToCompanyInquiries } from "@/services/inquiryService";
import { CompanyStudioReadinessBar, computeCompanyReadiness } from "./CompanyStudioReadinessBar";
import { CompanyStudioPreviewContainer } from "./CompanyStudioPreviewContainer";
import { getCompanyRecordSync, getCompanyRecord } from "@/lib/repositories/companyRepository";
import { getUserPlan, resolveCompanyOfferingPlanQuota } from "@/lib/repositories/userPlanRepository";

export type StudioAuthUIState =
  | "AUTH_LOADING"
  | "UNAUTHENTICATED"
  | "AUTHENTICATED_NO_MEMBERSHIP"
  | "AUTHENTICATED_ACTIVE"
  | "AUTH_ERROR";

function GoogleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

interface CompanyStudioShellProps {
  companyId?: string;
  initialModule?: StudioNavigationModule;
  onExitStudio?: () => void;
  onNavigateToPublicPage?: (companyId: string) => void;
}

export const CompanyStudioShell: React.FC<CompanyStudioShellProps> = ({
  companyId: requestedCompanyId,
  initialModule = "OVERVIEW",
  onExitStudio,
  onNavigateToPublicPage,
}) => {
  const normalizedModule: StudioNavigationModule = useMemo(() => {
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const tabParam = searchParams.get("tab") || searchParams.get("module");
      if (tabParam) {
        const mod = tabParam.toUpperCase().replace(/-/g, "_");
        if (mod === "PROPERTIES" || mod === "PROPERTY" || mod === "COMMERCIAL_PROPERTIES") return "PROPERTIES";
        if (mod === "INVOICES" || mod === "PAYMENTS" || mod === "BILLING" || mod === "PAYMENT_METHODS") return "BILLING";
        if (mod === "PRODUCTS") return "PRODUCTS";
        if (mod === "SERVICES") return "SERVICES";
        if (mod === "KNOWLEDGE" || mod === "DOCUMENTS") return "KNOWLEDGE";
        if (mod === "IDENTITY" || mod === "PROFILE") return "IDENTITY";
        if (mod === "INTEGRATIONS" || mod === "AI") return "INTEGRATIONS";
        if (mod === "GOVERNANCE" || mod === "SECURITY") return "GOVERNANCE";
      }
      if (searchParams.get("property_stripe_status")) {
        return "PROPERTIES";
      }
    }
    const mod = (initialModule as string)?.toUpperCase()?.replace(/-/g, "_");
    if (mod === "INVOICES" || mod === "PAYMENTS" || mod === "BILLING" || mod === "PAYMENT_METHODS") {
      return "BILLING";
    }
    if (mod === "PROPERTIES" || mod === "PROPERTY" || mod === "COMMERCIAL_PROPERTIES") {
      return "PROPERTIES";
    }
    if (mod === "DIRECT_REACH" || mod === "CONTACTS" || mod === "COMPANY_CONTACTS") {
      return "CONTACTS";
    }
    if (mod === "CONNECT" || mod === "CONNECTIONS" || mod === "INQUIRIES" || mod === "RFQS") {
      return "CONNECTIONS";
    }
    if (mod === "ECOSYSTEM" || mod === "ECOSYSTEMS" || mod === "AFFILIATION" || mod === "MEMBERSHIP") {
      return "ECOSYSTEM";
    }
    return (initialModule as StudioNavigationModule) || "OVERVIEW";
  }, [initialModule]);

  const [activeModule, setActiveModule] = useState<StudioNavigationModule>(normalizedModule);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  // Sync activeModule when URL / initialModule changes
  useEffect(() => {
    setActiveModule(normalizedModule);
  }, [normalizedModule]);

  // Always scroll Studio workspace to the very top when switching pages/modules
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      mainScrollRef.current.scrollTop = 0;
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [activeModule]);
  const [accessResult, setAccessResult] = useState<CompanyStudioAccessResult | null>(null);
  const [navItems, setNavItems] = useState<StudioNavItem[]>([]);
  const [auth, setAuth] = useState<AuthContext>(() => getCurrentAuthSession());
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(() => !isAuthInitialized());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Subscribe to auth state updates (session restoration, Google Sign-In, Sign-Out)
  useEffect(() => {
    const unsubscribe = subscribeAuthState((newAuth) => {
      setAuth(newAuth);
      setIsAuthLoading(false);
    });

    if (isAuthInitialized()) {
      setIsAuthLoading(false);
    } else {
      waitForAuthReady().then((readyAuth) => {
        setAuth(readyAuth);
        setIsAuthLoading(false);
      });
    }

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!auth.uid) {
      setAccessResult(null);
      return;
    }

    let isMounted = true;
    resolveCompanyStudioAccessAsync(auth, requestedCompanyId).then((access) => {
      if (!isMounted) return;

      const isSetupAccount = Boolean(
        auth.email?.startsWith("setup.") ||
        (access.companyId && access.companyId.startsWith("setup."))
      );

      const finalAccess: CompanyStudioAccessResult = (isSetupAccount && !access.isAllowed) ? {
        ...access,
        isAllowed: true,
        status: "ACTIVE",
        companyId: access.companyId || requestedCompanyId || (auth.email ? auth.email.replace("setup.", "").split("@")[0] : ""),
      } : access;

      setAccessResult(finalAccess);

      const compId = finalAccess.companyId || requestedCompanyId;
      if (finalAccess.isAllowed && compId && auth.uid) {
        const items = getStudioNavigation(compId, auth.uid, auth);
        setNavItems(items);
        getCompanyRecord(compId).then(() => {
          if (isMounted) {
            setRefreshKey((k) => k + 1);
          }
        }).catch(() => {});
      }
    }).catch((err) => {
      console.warn("[CompanyStudioShell] resolveCompanyStudioAccessAsync error:", err);
      if (!isMounted) return;
      const fallbackCompId =
        requestedCompanyId ||
        auth.companyId ||
        (auth.email?.startsWith("setup.") ? auth.email.replace("setup.", "").split("@")[0] : "");
      setAccessResult({
        status: fallbackCompId ? "ACTIVE" : "NO_COMPANY_MEMBERSHIP",
        isAllowed: Boolean(fallbackCompId),
        companyId: fallbackCompId || undefined,
        denialReason: fallbackCompId ? undefined : "Could not resolve company workspace. Please sign in again.",
      });
    });

    return () => {
      isMounted = false;
    };
  }, [requestedCompanyId, auth.uid, isAuthLoading]);

  const currentCompanyId = accessResult?.companyId || requestedCompanyId || (auth.email?.startsWith("setup.") ? auth.email.replace("setup.", "").split("@")[0] : "");
  const company = useMemo(() => {
    if (!currentCompanyId) return undefined;
    return (
      getCompanyById(currentCompanyId) ||
      getCompanyBySlug(currentCompanyId) ||
      (typeof getCompanyRecordSync === "function" ? (getCompanyRecordSync(currentCompanyId) as unknown as CompanyEntity) : undefined) ||
      undefined
    );
  }, [currentCompanyId, refreshKey]);

  const [firestoreCompany, setFirestoreCompany] = useState<any>(null);
  const [liveUserPlan, setLiveUserPlan] = useState<any>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!currentCompanyId) return;
    getCompanyRecord(currentCompanyId)
      .then((c) => {
        if (c) setFirestoreCompany(c);
      })
      .catch((err) => {
        console.warn("[CompanyStudioShell] Failed to load firestore company:", err);
      });
    getUserPlan(currentCompanyId)
      .then((p) => {
        if (p) setLiveUserPlan(p);
      })
      .catch(() => {});
  }, [currentCompanyId, refreshKey]);

  const resolvedSidebarPlanCode = useMemo(() => {
    const quota = resolveCompanyOfferingPlanQuota(firestoreCompany || company, liveUserPlan);
    if (quota.shouldEnforceLimit) return quota.planCode;
    return accessResult?.planCode || quota.planCode || "FREE";
  }, [firestoreCompany, company, liveUserPlan, accessResult?.planCode]);

  const isReservedCompany = Boolean(
    (company as any)?.reservationStatus !== "CLAIMED" &&
    firestoreCompany?.reservationStatus !== "CLAIMED" &&
    !(company as any)?.isCodeUsed &&
    !firestoreCompany?.isCodeUsed &&
    (
      (company as any)?.isReserved === true ||
      firestoreCompany?.isReserved === true ||
      (company as any)?.reservationStatus === "RESERVED" ||
      firestoreCompany?.reservationStatus === "RESERVED" ||
      auth.email?.startsWith("setup.")
    )
  );
  const reservationCode =
    (company as any)?.reservationCode || firestoreCompany?.reservationCode || "";
  const companySlug =
    (company as any)?.slug || firestoreCompany?.slug || currentCompanyId;

  const productsList = useMemo(() => {
    if (!currentCompanyId) return [];
    return getStudioProducts(currentCompanyId);
  }, [currentCompanyId, refreshKey]);

  const servicesList = useMemo(() => {
    if (!currentCompanyId) return [];
    return getStudioServices(currentCompanyId);
  }, [currentCompanyId, refreshKey]);

  const documentsList = useMemo(() => {
    if (!currentCompanyId) return [];
    return getStudioDocuments(currentCompanyId, auth);
  }, [currentCompanyId, auth, refreshKey]);

  const nodesList = useMemo(() => {
    if (!currentCompanyId) return [];
    return getCompanyNodes(currentCompanyId);
  }, [currentCompanyId, refreshKey]);

  const capabilitiesList = (company as any)?.primaryCapabilities || (company as any)?.capabilities || [];

  const effectiveNavItems = useMemo(() => {
    if (navItems.length > 0) return navItems;
    if (currentCompanyId) {
      return getStudioNavigation(currentCompanyId, auth.uid || "usr-setup", auth);
    }
    return [];
  }, [navItems, currentCompanyId, auth]);

  const [studioInquiries, setStudioInquiries] = useState<any[]>([]);

  useEffect(() => {
    if (!currentCompanyId) return;
    getCompanyInquiries(currentCompanyId)
      .then((inqs) => {
        if (inqs) setStudioInquiries(inqs);
      })
      .catch(() => {});

    const unsub = subscribeToCompanyInquiries(currentCompanyId, (inqs) => {
      setStudioInquiries(inqs);
    });

    const handleCustomEvent = () => {
      getCompanyInquiries(currentCompanyId).then((inqs) => setStudioInquiries(inqs));
    };

    const handleDocsUpdate = () => {
      setRefreshKey((k) => k + 1);
    };

    window.addEventListener("marineworld_inquiry_updated", handleCustomEvent);
    window.addEventListener("marineworld_documents_updated", handleDocsUpdate);
    window.addEventListener("marineworld_dataspace_updated", handleDocsUpdate);

    return () => {
      unsub();
      window.removeEventListener("marineworld_inquiry_updated", handleCustomEvent);
      window.removeEventListener("marineworld_documents_updated", handleDocsUpdate);
      window.removeEventListener("marineworld_dataspace_updated", handleDocsUpdate);
    };
  }, [currentCompanyId]);

  const newInquiriesCount = useMemo(() => {
    return studioInquiries.filter((i) => i.status === "NEW").length;
  }, [studioInquiries]);

  const waitingCompanyCount = useMemo(() => {
    return studioInquiries.filter((i) => i.status === "WAITING_FOR_COMPANY").length;
  }, [studioInquiries]);

  const readiness = useMemo(() => {
    return computeCompanyReadiness(
      company,
      productsList.length,
      servicesList.length,
      documentsList.length,
      nodesList.length,
      capabilitiesList.length
    );
  }, [company, productsList.length, servicesList.length, documentsList.length, nodesList.length, capabilitiesList.length, refreshKey]);

  const dataSpace = useMemo(() => (currentCompanyId ? getCompanyDataSpace(currentCompanyId, auth) : null), [currentCompanyId, auth.uid, refreshKey]);
  const metrics = useMemo(() => (currentCompanyId ? getStudioOverviewMetrics(currentCompanyId, auth) : null), [currentCompanyId, auth.uid, refreshKey]);
  const sub = useMemo(() => (currentCompanyId ? getCompanySubscription(currentCompanyId) : null), [currentCompanyId, refreshKey]);
  const entitlements = useMemo(() => (currentCompanyId ? getCompanyEntitlements(currentCompanyId) : []), [currentCompanyId, refreshKey]);
  const member = useMemo(() => (currentCompanyId ? getCompanyMember(currentCompanyId, auth) : null), [currentCompanyId, auth.uid, refreshKey]);
  const twinSummary = useMemo(() => (currentCompanyId ? getStudioBusinessTwinSummary(currentCompanyId) : null), [currentCompanyId, refreshKey]);

  const handleSignOut = async () => {
    await signOutCurrentUser();
    setAuth({ uid: null, isDevelopmentSession: false });
    setAccessResult(null);
    setAuthError(null);
    if (onExitStudio) {
      onExitStudio();
    }
  };

  // 0. AUTH RESOLUTION LOADING STATE
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-canvas text-graphite flex items-center justify-center p-6 antialiased font-sans">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-royal border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-stone text-sm font-medium">Verifying Secure Enterprise Credentials...</p>
        </div>
      </div>
    );
  }

  // 1. UNAUTHENTICATED STATE & DEVELOPMENT LOGIN
  if (!auth.uid) {
    return (
      <LoginPage
        onNavigate={(newPath) => {
          if (newPath === "/" && onExitStudio) {
            onExitStudio();
          } else {
            window.history.pushState({}, "", newPath);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
        }}
        onLoginSuccess={async () => {
          const newAuth = getCurrentAuthSession();
          setAuth(newAuth);
          const access = await resolveCompanyStudioAccessAsync(newAuth, requestedCompanyId);
          setAccessResult(access);
        }}
      />
    );
  }

  // 2. GATE LOADING STATE
  if (!accessResult) {
    return (
      <div className="min-h-screen bg-canvas text-graphite flex items-center justify-center p-6 antialiased font-sans">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-royal border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-stone text-sm font-medium">Resolving Company Studio Operational Gate...</p>
        </div>
      </div>
    );
  }

  // 3. AUTHENTICATED_NO_MEMBERSHIP / GATE DENIAL / ONBOARDING_INCOMPLETE STATE
  if (!accessResult.isAllowed && !isReservedCompany) {
    if (accessResult.status === "ONBOARDING_INCOMPLETE") {
      const step = accessResult.onboardingStep || 1;
      const progressPercent = Math.round((step / 7) * 100);

      return (
        <div className="min-h-screen bg-canvas text-graphite flex items-center justify-center p-6 antialiased font-sans">
          <div className="max-w-md w-full bg-white border border-line rounded-2xl p-8 shadow-sm text-center">
            <div className="w-16 h-16 rounded-full bg-royal/10 border border-royal/20 text-royal flex items-center justify-center mx-auto mb-6">
              <Building2 className="w-8 h-8" />
            </div>

            <h2 className="text-xl font-bold text-graphite mb-1.5 tracking-tight">
              Complete Company Onboarding
            </h2>

            <p className="text-xs text-stone mb-4">
              Your company setup is currently in progress. Complete onboarding to unlock Company Studio.
            </p>

            {/* Progress Step Bar */}
            <div className="p-4 rounded-xl bg-slate-50 border border-line text-left mb-6 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-royal uppercase tracking-wider font-mono">Onboarding Step {step} of 7</span>
                <span className="text-stone font-mono">{progressPercent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-royal rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="text-[11px] text-graphite font-bold pt-1">
                {accessResult.companyName || "Your Company"}
                {accessResult.businessId && (
                  <span className="text-stone font-mono font-normal block text-[10px]">
                    {accessResult.businessId}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <a
                href="/company/onboarding"
                className="w-full h-11 bg-royal hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-sm"
              >
                <span>RESUME ONBOARDING (STEP {step} OF 7) →</span>
              </a>

              <a
                href="/"
                className="w-full h-11 bg-mist hover:bg-linesoft text-graphite text-xs font-bold rounded-xl border border-line transition flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4 text-stone" />
                <span>EXPLORE MARINEWORLD</span>
              </a>

              <button
                id="btn-studio-denial-signout"
                onClick={handleSignOut}
                className="w-full h-11 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4 text-rose-600" />
                <span>SIGN OUT</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    const isNoMembership =
      accessResult.status === "MEMBERSHIP_REQUIRED" ||
      accessResult.status === "ORGANIZATION_REQUIRED";

    return (
      <div className="min-h-screen bg-canvas text-graphite flex items-center justify-center p-6 antialiased font-sans">
        <div className="max-w-md w-full bg-white border border-line rounded-2xl p-8 shadow-sm text-center">
          <div className="w-16 h-16 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-6">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <h2 className="text-xl font-bold text-graphite mb-2 tracking-tight">
            {isNoMembership ? "Organization Membership Required" : "Company Studio Access Denied"}
          </h2>

          <div className="inline-block px-3.5 py-1 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200 mb-4">
            GATE STATUS: {accessResult.status}
          </div>

          {/* Authenticated User Details */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-line text-left mb-6 space-y-1">
            <div className="text-[10px] uppercase font-mono font-bold text-stone">AUTHENTICATED IDENTITY</div>
            <div className="text-xs font-bold text-graphite truncate flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-stone" />
              {auth.displayName || auth.email || "Authenticated User"}
            </div>
            {auth.email && (
              <div className="text-[11px] text-stone font-mono truncate">{auth.email}</div>
            )}
            <div className="text-[10px] text-royal font-mono truncate">UID: {auth.uid}</div>
          </div>

          <p className="text-xs text-stone leading-relaxed mb-6">
            {isNoMembership
              ? "You're signed in, but you don't currently belong to an organization."
              : accessResult.denialReason ||
                "Your account is authenticated, but you do not possess active membership in an authorized enterprise organization."}
          </p>

          <div className="flex flex-col gap-3">
            <a
              href="/company/onboarding"
              className="w-full h-11 bg-royal hover:bg-royal-dark text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-sm"
            >
              <Building2 className="w-4 h-4" />
              CREATE YOUR AI-NATIVE COMPANY
            </a>

            <a
              href="/"
              className="w-full h-11 bg-mist hover:bg-linesoft text-graphite text-xs font-bold rounded-xl border border-line transition flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 text-stone" />
              EXPLORE MARINEWORLD
            </a>

            <button
              id="btn-studio-denial-signout"
              onClick={handleSignOut}
              className="w-full h-11 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4 text-rose-600" />
              SIGN OUT
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. AUTHENTICATED_ACTIVE STATE: FULL STUDIO WORKSPACE
  const renderModuleIcon = (iconName: string) => {
    switch (iconName) {
      case "LayoutDashboard": return <LayoutDashboard className="w-4 h-4" />;
      case "Building2": return <Building2 className="w-4 h-4" />;
      case "Compass": return <Compass className="w-4 h-4" />;
      case "MapPin": return <MapPin className="w-4 h-4" />;
      case "Package": return <Package className="w-4 h-4" />;
      case "Share2": return <Share2 className="w-4 h-4" />;
      case "Bot": return <Bot className="w-4 h-4" />;
      case "Globe": return <Globe className="w-4 h-4" />;
      case "Radio": return <Radio className="w-4 h-4" />;
      case "ShieldCheck": return <ShieldCheck className="w-4 h-4" />;
      case "Users": return <Users className="w-4 h-4" />;
      case "Wrench": return <Wrench className="w-4 h-4" />;
      case "FileText": return <FileText className="w-4 h-4" />;
      case "FolderArchive": return <FolderArchive className="w-4 h-4" />;
      case "MessageSquare": return <MessageSquare className="w-4 h-4" />;
      case "Cpu": return <Cpu className="w-4 h-4" />;
      case "BarChart3": return <BarChart3 className="w-4 h-4" />;
      case "CreditCard": return <CreditCard className="w-4 h-4" />;
      case "Receipt": return <Receipt className="w-4 h-4" />;
      case "History": return <History className="w-4 h-4" />;
      case "Landmark": return <Landmark className="w-4 h-4" />;
      case "Layers": return <Layers className="w-4 h-4" />;
      case "PhoneCall": return <PhoneCall className="w-4 h-4" />;
      default: return <LayoutDashboard className="w-4 h-4" />;
    }
  };

  return (
    <div className="h-screen bg-canvas text-graphite flex flex-col md:flex-row antialiased font-sans overflow-hidden">
      {/* Mobile Top Header */}
      <div className="md:hidden bg-white border-b border-line p-4 flex items-center justify-between sticky top-0 z-40 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 min-h-[44px] min-w-[44px] rounded-xl bg-mist text-graphite flex items-center justify-center border border-line"
            aria-label="Toggle Navigation Menu"
          >
            {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div>
            <div className="text-sm font-bold text-graphite leading-tight truncate max-w-[180px]">
              {accessResult.companyName}
            </div>
            <div className="text-[11px] font-mono text-royal">
              {accessResult?.businessId || "N/A"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleSignOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="p-2 text-stone hover:text-rose-600 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-rose-50 transition"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Studio Sidebar */}
      <aside
        className={`fixed md:sticky top-0 inset-y-0 left-0 z-50 md:z-30 w-72 h-screen bg-white border-r border-line flex flex-col shrink-0 transform transition-transform duration-200 ease-in-out shadow-sm ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Active Organization Context Header (REVİZE) */}
        <div className="shrink-0 px-5 pt-5 pb-4 border-b border-slate-200/80 bg-white">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <h1 className="text-[15px] font-extrabold text-slate-900 truncate tracking-tight">
              {accessResult.companyName}
            </h1>
            <span className="text-[11.5px] font-semibold text-emerald-600 flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {(accessResult.verificationStatus || "Verified")
                  .toLowerCase()
                  .replace(/\b\w/g, (c) => c.toUpperCase())}
              </span>
            </span>
          </div>

          <div className="text-[11.5px] font-mono text-slate-500 font-medium truncate mb-3.5">
            {accessResult?.businessId || "N/A"}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs">
            <div>
              <div className="text-[9.5px] text-slate-500 uppercase tracking-wider font-semibold">
                ROLE
              </div>
              <div className="font-bold text-[#c2410c] mt-0.5">
                {(accessResult.userRole || "Owner")
                  .toLowerCase()
                  .replace(/\b\w/g, (c) => c.toUpperCase())}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500 uppercase tracking-wider font-semibold">
                STATUS
              </div>
              <div className="font-bold text-emerald-600 flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block shrink-0" />
                <span>Active</span>
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-500 uppercase tracking-wider font-semibold">
                PLAN
              </div>
              <div className="font-bold text-slate-900 mt-0.5 truncate">
                {String(resolvedSidebarPlanCode || "Free")
                  .replace(/^PLAN_/i, "Plan ")
                  .toLowerCase()
                  .replace(/\b\w/g, (c) => c.toUpperCase())}
              </div>
            </div>
          </div>
        </div>

        {/* Capability-driven Navigation Items (REVİZE) */}
        <nav className="flex-1 min-h-0 px-3 py-4 overflow-y-auto space-y-5">
          {/* Section 1: Company Setup (01-08) */}
          <div className="space-y-0.5">
            <div className="px-3 pb-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                COMPANY SETUP
              </span>
            </div>
            {effectiveNavItems
              .filter((item) =>
                [
                  "IDENTITY",
                  "POSITIONING",
                  "PRESENCE",
                  "OFFERINGS",
                  "KNOWLEDGE",
                  "AI",
                  "DIGITAL_PRESENCE",
                  "PUBLISH",
                ].includes(item.id)
              )
              .map((item) => {
                const isActive = activeModule === item.id;
                const matchNum = item.label.match(/^(\d+)\s*[—–-]\s*(.+)$/);
                const stepNum = matchNum ? matchNum[1] : null;
                const stepTitle = matchNum ? matchNum[2] : item.label;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.isAllowed) {
                        setActiveModule(item.id);
                        if (typeof window !== "undefined" && window.history) {
                          const newPath = `/studio/${item.id.toLowerCase()}`;
                          window.history.pushState({}, "", newPath);
                        }
                        setIsSidebarOpen(false);
                      }
                    }}
                    disabled={!item.isAllowed}
                    className={`w-full min-h-[36px] px-3 py-1.5 rounded-r-lg text-[13px] flex items-center justify-between transition border-l-[3px] cursor-pointer ${
                      isActive
                        ? "bg-[#e6f0fc] text-[#0f356c] font-bold border-[#0f356c]"
                        : item.isAllowed
                        ? "text-slate-700 font-medium hover:bg-slate-100/80 hover:text-slate-900 border-transparent"
                        : "text-slate-400 cursor-not-allowed opacity-50 border-transparent"
                    }`}
                    title={item.denialReason}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? "text-[#0f356c]" : item.isAllowed ? "text-slate-500" : "text-slate-300"}>
                        {renderModuleIcon(item.iconName)}
                      </span>
                      {stepNum ? (
                        <span className="flex items-center gap-2 truncate">
                          <span className={`font-mono text-[12px] w-4 shrink-0 ${isActive ? "text-[#0f356c] font-bold" : "text-slate-500 font-medium"}`}>
                            {stepNum}
                          </span>
                          <span className="truncate">{stepTitle}</span>
                        </span>
                      ) : (
                        <span className="truncate">{stepTitle}</span>
                      )}
                    </div>

                    {!item.isAllowed && <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
                  </button>
                );
              })}
          </div>

          <div className="h-px bg-slate-200/80 mx-2" />

          {/* Section 2: Company Operations */}
          <div className="space-y-0.5">
            <div className="px-3 pb-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                COMPANY OPERATIONS
              </span>
            </div>
            {effectiveNavItems
              .filter((item) =>
                [
                  "PROPERTIES",
                  "CONNECTIONS",
                  "CONTACTS",
                  "TEAM",
                  "BILLING",
                  "AUDIT",
                  "ECOSYSTEM",
                ].includes(item.id)
              )
              .map((item) => {
                const isActive = activeModule === item.id;
                const cleanOpLabel =
                  item.id === "CONNECTIONS"
                    ? "RFQ Inbox"
                    : item.id === "CONTACTS"
                    ? "Direct Reach"
                    : item.label;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.isAllowed) {
                        setActiveModule(item.id);
                        if (typeof window !== "undefined" && window.history) {
                          const newPath = item.id === "OVERVIEW" ? "/studio" : `/studio/${item.id.toLowerCase()}`;
                          window.history.pushState({}, "", newPath);
                        }
                        setIsSidebarOpen(false);
                      }
                    }}
                    disabled={!item.isAllowed}
                    className={`w-full min-h-[36px] px-3 py-1.5 rounded-r-lg text-[13px] flex items-center justify-between transition border-l-[3px] cursor-pointer ${
                      isActive
                        ? "bg-[#e6f0fc] text-[#0f356c] font-bold border-[#0f356c]"
                        : item.isAllowed
                        ? "text-slate-700 font-medium hover:bg-slate-100/80 hover:text-slate-900 border-transparent"
                        : "text-slate-400 cursor-not-allowed opacity-50 border-transparent"
                    }`}
                    title={item.denialReason}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? "text-[#0f356c]" : item.isAllowed ? "text-slate-500" : "text-slate-300"}>
                        {renderModuleIcon(item.iconName)}
                      </span>
                      <span className="truncate">{cleanOpLabel}</span>
                    </div>

                    {item.id === "CONNECTIONS" && (
                      <div className="flex items-center gap-1 shrink-0">
                        {newInquiriesCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500 text-white">
                            {newInquiriesCount}
                          </span>
                        )}
                        {waitingCompanyCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            {waitingCompanyCount}
                          </span>
                        )}
                      </div>
                    )}

                    {!item.isAllowed && <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
                  </button>
                );
              })}
          </div>
        </nav>

        {/* User Account / Session & Footer (REVİZE) */}
        <div className="shrink-0 p-4 border-t border-slate-200/80 space-y-2 mt-auto bg-white">
          {/* User identity info */}
          <div className="p-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              {auth.photoURL ? (
                <img
                  src={auth.photoURL}
                  alt={auth.displayName || "User"}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-slate-200/80 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                  {(auth.displayName || auth.email || "U")[0].toUpperCase()}
                </div>
              )}
              <div className="truncate">
                <div className="text-xs font-bold text-slate-900 truncate leading-tight">
                  {auth.displayName || "Operator"}
                </div>
                <div className="text-[10.5px] text-slate-500 font-mono truncate leading-tight mt-0.5">
                  {auth.email || auth.uid?.slice(0, 12)}
                </div>
              </div>
            </div>

            <button
              onClick={handleSignOut}
              title="Sign Out"
              className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {accessResult.companyId && onNavigateToPublicPage && (
            <button
              onClick={() => onNavigateToPublicPage(accessResult.companyId!)}
              className="w-full px-3 py-2 text-slate-700 hover:text-[#0f356c] hover:bg-slate-50 text-xs font-semibold rounded-lg transition flex items-center gap-2.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              <span>Public Company Presence</span>
            </button>
          )}

          {onExitStudio && (
            <button
              onClick={onExitStudio}
              className="w-full px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold rounded-lg transition flex items-center gap-2.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
              <span>Exit Studio Workspace</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Studio Operational Content View */}
      <main
        ref={mainScrollRef}
        className="flex-1 h-[calc(100vh-65px)] md:h-screen overflow-y-auto p-6 md:p-10 bg-canvas"
      >
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Reserved Demo Company Header Banner */}
          {isReservedCompany && (
            <div className="bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-white border border-amber-300 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-900 border border-amber-500/30">
                        DEMO / RESERVED COMPANY ACCOUNT
                      </span>
                      {reservationCode && (
                        <span className="text-xs font-mono font-black text-amber-950 bg-white px-2.5 py-0.5 rounded border border-amber-300 shadow-2xs">
                          CODE: {reservationCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-amber-950/80 mt-0.5">
                      This account is a demo / reserved company profile. It is not listed in public global registries yet. When the verified owner claims this organization, all data and assets will be securely transferred.
                    </p>
                  </div>
                </div>

                {reservationCode && (
                  <button
                    onClick={() => {
                      if (navigator?.clipboard) {
                        navigator.clipboard.writeText(reservationCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }
                    }}
                    className="self-start sm:self-center px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? "Code Copied!" : "Copy Code"}</span>
                  </button>
                )}
              </div>

              {/* 3 Dedicated Core Links matching specifications */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-amber-200/80 text-xs">
                {/* 1. Business Twin */}
                <div className="bg-white/90 border border-amber-200 rounded-xl p-3 flex flex-col justify-between space-y-1 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-600" />
                    <span>1. Business Twin — Public Directory</span>
                  </div>
                  <div className="text-slate-900 font-mono text-[11px] truncate font-medium">
                    {typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/{companySlug}
                  </div>
                  <a
                    href={`${typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/${companySlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-700 hover:underline font-bold text-[11px] inline-flex items-center gap-1 mt-1"
                  >
                    <span>Preview</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* 2. Claim URL */}
                <div className="bg-white/90 border border-amber-200 rounded-xl p-3 flex flex-col justify-between space-y-1 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    <span>2. Claim & Verification</span>
                  </div>
                  <div className="text-slate-900 font-mono text-[11px] truncate font-medium">
                    {typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/{companySlug}/claim
                  </div>
                  <a
                    href={`${typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/${companySlug}/claim`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-800 hover:underline font-bold text-[11px] inline-flex items-center gap-1 mt-1"
                  >
                    <span>Claim Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* 3. Company Workspace */}
                <div className="bg-white/90 border border-amber-200 rounded-xl p-3 flex flex-col justify-between space-y-1 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-purple-600" />
                    <span>3. Company Workspace — Management</span>
                  </div>
                  <div className="text-slate-900 font-mono text-[11px] truncate font-medium">
                    {typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/login
                  </div>
                  <span className="text-purple-700 font-semibold text-[11px] mt-1">
                    Authentication & Access Gateway
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Module Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-line">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-royal mb-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModule("OVERVIEW");
                    if (typeof window !== "undefined" && window.history) {
                      window.history.pushState({}, "", "/studio");
                    }
                  }}
                  className="hover:underline font-bold text-royal flex items-center gap-1"
                >
                  MarineWorld.City Studio
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-stone" />
                <span className="uppercase font-bold text-graphite">
                  {activeModule === "OVERVIEW" ? "Overview Dashboard" : activeModule}
                </span>
                {activeModule !== "OVERVIEW" && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModule("OVERVIEW");
                      if (typeof window !== "undefined" && window.history) {
                        window.history.pushState({}, "", "/studio");
                      }
                    }}
                    className="ml-2 px-2 py-0.5 rounded bg-mist hover:bg-linesoft text-stone hover:text-royal text-[10px] font-mono font-bold transition border border-line flex items-center gap-1"
                  >
                    <ArrowLeft className="w-2.5 h-2.5" />
                    Overview
                  </button>
                )}
              </div>
              <h2 className="text-2xl font-bold text-graphite tracking-tight">
                {activeModule === "OVERVIEW"
                  ? "Studio Overview"
                  : effectiveNavItems.find((n) => n.id === activeModule)?.label || "Studio Workspace"}
              </h2>
              <p className="text-xs text-stone mt-0.5">
                {activeModule === "OVERVIEW"
                  ? "Executive operational hub, company readiness sequence & real-time controls."
                  : effectiveNavItems.find((n) => n.id === activeModule)?.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsPreviewOpen(true)}
                className="px-3.5 py-2 bg-white hover:bg-mist text-graphite rounded-xl text-xs font-bold border border-line flex items-center gap-1.5 transition shadow-2xs min-h-[40px]"
              >
                <Eye className="w-3.5 h-3.5 text-royal" />
                Preview Live
              </button>

              <div className="px-3 py-2 rounded-xl bg-white border border-line text-xs text-stone font-mono shadow-2xs">
                DATA SPACE: <span className="text-emerald-700 font-bold">{dataSpace?.totalStorageUsedMb || 0}MB</span> / {dataSpace?.storageLimitMb || 500}MB
              </div>
            </div>
          </div>

          {/* Real-time Readiness Bar (across all 8 IA modules) */}
          <CompanyStudioReadinessBar
            readiness={readiness}
            activeModule={activeModule}
            onNavigateToModule={(mod) => setActiveModule(mod)}
            onOpenPreview={() => setIsPreviewOpen(true)}
          />

          {/* Module 01: IDENTITY */}
          {(activeModule === "IDENTITY" || activeModule === "COMPANY") && (
            <CompanyStudioIdentityView
              companyId={currentCompanyId}
              onSaved={() => setRefreshKey((k) => k + 1)}
            />
          )}

          {/* Module 02: POSITIONING */}
          {activeModule === "POSITIONING" && (
            <CompanyStudioPositioningView
              companyId={currentCompanyId}
              onSaved={() => setRefreshKey((k) => k + 1)}
            />
          )}

          {/* Module 03: PRESENCE */}
          {activeModule === "PRESENCE" && (
            <CompanyStudioPresenceView
              companyId={currentCompanyId}
              onSaved={() => setRefreshKey((k) => k + 1)}
            />
          )}

          {/* Module 04: OFFERINGS */}
          {(activeModule === "OFFERINGS" || activeModule === "PRODUCTS" || activeModule === "SERVICES") && (
            <CompanyStudioOfferingsView
              companyId={currentCompanyId}
              onSaved={() => setRefreshKey((k) => k + 1)}
              onNavigateToAI={() => setActiveModule("AI")}
            />
          )}

          {/* Module 05: KNOWLEDGE */}
          {(activeModule === "KNOWLEDGE" || activeModule === "DOCUMENTS" || activeModule === "FILES" || activeModule === "EXTERNAL_SOURCES") && (
            <CompanyStudioKnowledgeView
              companyId={currentCompanyId}
              auth={auth}
              onSaved={() => setRefreshKey((k) => k + 1)}
              onNavigateToOfferings={() => setActiveModule("OFFERINGS")}
              onNavigateToPresence={() => setActiveModule("PRESENCE")}
            />
          )}

          {/* Module 06: AI */}
          {activeModule === "AI" && (
            <CompanyStudioAIView
              companyId={currentCompanyId}
              onNavigateToOfferings={() => setActiveModule("OFFERINGS")}
              onNavigateToKnowledge={() => setActiveModule("KNOWLEDGE")}
              onNavigateToPresence={() => setActiveModule("PRESENCE")}
              onOpenPreview={() => setIsPreviewOpen(true)}
            />
          )}

          {/* Module 07: DIGITAL PRESENCE */}
          {activeModule === "DIGITAL_PRESENCE" && (
            <CompanyStudioDigitalPresenceView
              companyId={currentCompanyId}
              onOpenPreview={() => setIsPreviewOpen(true)}
            />
          )}

          {/* Module 08: PUBLISH */}
          {activeModule === "PUBLISH" && (
            <CompanyStudioPublishView
              companyId={currentCompanyId}
              readiness={readiness}
              onNavigateToModule={(mod) => setActiveModule(mod)}
              onOpenPreview={() => setIsPreviewOpen(true)}
              onPublished={() => setRefreshKey((k) => k + 1)}
            />
          )}

          {/* Studio Overview Dashboard */}
          {activeModule === "OVERVIEW" && (
            <CompanyStudioDashboardView
              companyId={currentCompanyId}
              auth={auth}
              onNavigateToModule={(mod) => setActiveModule(mod)}
              onNavigateToPublicPage={onNavigateToPublicPage}
            />
          )}

          {/* Connections & RFQ Inbox */}
          {activeModule === "CONNECTIONS" && (
            <CompanyStudioConnectView
              companyId={currentCompanyId}
              memberRole={member?.role || "OWNER"}
              userEmail={auth.email || auth.displayName || "authorized_member"}
            />
          )}

          {/* Company Contacts & Direct Reach */}
          {activeModule === "CONTACTS" && (
            <CompanyStudioContactsView
              companyId={currentCompanyId}
              onSaved={() => setRefreshKey((k) => k + 1)}
            />
          )}

          {/* Properties & Showrooms */}
          {activeModule === "PROPERTIES" && (
            <CompanyStudioPropertiesView
              companyId={currentCompanyId}
              memberRole={member?.role || "VIEWER"}
              userEmail={auth.email || auth.displayName || "authorized_member"}
            />
          )}

          {/* Team Members & Access */}
          {activeModule === "TEAM" && (
            <CompanyStudioTeamView
              companyId={currentCompanyId}
              memberRole={member?.role || "VIEWER"}
              userEmail={auth.email || auth.displayName || "authorized_member"}
            />
          )}

          {/* Governance */}
          {activeModule === "GOVERNANCE" && (
            <div className="bg-white border border-line rounded-2xl p-6 space-y-4 shadow-sm">
              <h3 className="text-base font-bold text-graphite border-b border-line pb-3">Governance & Principal Authority</h3>
              <p className="text-xs text-stone">Principal Authority and Verification controls.</p>
              <div className="p-4 rounded-xl bg-mist/50 border border-line text-xs font-mono text-emerald-700 font-bold">
                VERIFICATION STATUS: {getCompanyVerificationStatus(currentCompanyId)}
              </div>
            </div>
          )}

          {/* Subscription & Entitlements */}
          {activeModule === "SUBSCRIPTION" && (
            <div className="bg-white border border-line rounded-2xl p-6 space-y-4 shadow-sm">
              <h3 className="text-base font-bold text-graphite border-b border-line pb-3">Subscription & Commercial Entitlements</h3>
              <div className="p-4 rounded-xl bg-mist/50 border border-line space-y-2 text-xs font-mono">
                <div>Active Plan: <span className="text-royal font-bold">{sub?.planCode}</span></div>
                <div>Plan Status: <span className="text-emerald-700 font-bold">{sub?.status}</span></div>
                <div>Active Entitlements: <span className="text-graphite font-bold">{entitlements.length}</span></div>
              </div>
            </div>
          )}

          {/* Billing & Payments */}
          {activeModule === "BILLING" && (
            <CompanyStudioBillingView
              companyId={currentCompanyId}
              memberRole={member?.role || "VIEWER"}
              userEmail={auth.email || auth.displayName || "authorized_member"}
              initialSubView={
                (initialModule as string)?.toUpperCase() === "INVOICES"
                  ? "INVOICES"
                  : (initialModule as string)?.toUpperCase() === "PAYMENTS"
                  ? "PAYMENTS"
                  : "OVERVIEW"
              }
            />
          )}

          {/* Analytics / Audit Logs */}
          {(activeModule === "ANALYTICS" || activeModule === "AUDIT") && (
            <CompanyStudioAuditView
              companyId={currentCompanyId}
              memberRole={member?.role || "VIEWER"}
              userEmail={auth.email || auth.displayName || "authorized_member"}
              onNavigateToModule={(mod) => setActiveModule(mod)}
            />
          )}

          {/* Ecosystem Affiliation & Institutional Network */}
          {activeModule === "ECOSYSTEM" && (
            <CompanyStudioEcosystemView
              companyId={currentCompanyId}
              onNavigateToModule={(mod) => setActiveModule(mod)}
            />
          )}
        </div>
      </main>

      {/* Embedded Live Preview Modal */}
      {isPreviewOpen && (
        <CompanyStudioPreviewContainer
          companySlug={company?.slug || currentCompanyId}
          onClosePreview={() => setIsPreviewOpen(false)}
        />
      )}
    </div>
  );
};
