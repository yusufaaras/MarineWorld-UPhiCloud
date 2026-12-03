import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldCheck,
  Building2,
  Globe,
  KeyRound,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  Sparkles,
  Info,
  Award,
  Layers,
  FileText,
  BadgeCheck,
  Network,
  Briefcase,
  ChevronRight,
  Zap,
  X,
  Search,
  Eye,
  Users,
  BookOpen,
  Grid,
  Clock,
} from "lucide-react";
import type { CompanyEntity, StudioNavigationModule } from "@/lib/types";
import {
  getCompanyRecordSync,
  saveCompanyRecordSync,
  saveCompanyRecord,
  subscribeCompaniesCache,
} from "@/lib/repositories/companyRepository";
import {
  validateOrganizationEnrollmentCode,
  applyOrganizationEnrollmentToCompanyAsync,
  disconnectOrganizationEnrollmentAsync,
  getCompanyEcosystemAffiliation,
  getEcosystemOrganizations,
  getEcosystemMembers,
  subscribeEcosystemOrganizationsRegistry,
  resolveEcosystemEnrollmentCode,
  CANONICAL_FALLBACK_ORGS,
  type EcosystemOrganizationSummary,
  type EcosystemMemberRecord,
} from "@/lib/services/ecosystemOrganizationService";

interface CompanyStudioEcosystemViewProps {
  companyId: string;
  onNavigateToModule?: (module: StudioNavigationModule) => void;
}

export const CompanyStudioEcosystemView: React.FC<CompanyStudioEcosystemViewProps> = ({
  companyId,
  onNavigateToModule,
}) => {
  const [company, setCompany] = useState<CompanyEntity | null>(() => {
    return getCompanyRecordSync(companyId) || null;
  });

  const [affiliation, setAffiliation] = useState(() => {
    return getCompanyEcosystemAffiliation(companyId);
  });

  // Enrollment / Change code form state
  const [isChangingCode, setIsChangingCode] = useState(false);
  const [enrollmentCodeInput, setEnrollmentCodeInput] = useState("");
  const [codeValidationState, setCodeValidationState] = useState<
    "IDLE" | "VALIDATING" | "VALID" | "INVALID" | "EXPIRED"
  >("IDLE");
  const [validatedOrg, setValidatedOrg] = useState<EcosystemOrganizationSummary | null>(null);
  const [validationErrorMsg, setValidationErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Disconnect modal state
  const [showDisconnectModal, setShowDisconnectModal] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  // Ecosystem Hub / Interface Modal state
  const [selectedEcosystemOrg, setSelectedEcosystemOrg] =
    useState<EcosystemOrganizationSummary | null>(null);
  const [showEcosystemModal, setShowEcosystemModal] = useState(false);
  const [hubModalTab, setHubModalTab] = useState<
    "overview" | "members" | "corridors" | "governance"
  >("overview");
  const [memberSearchQuery, setMemberSearchQuery] = useState("");

  // Feedback notification
  const [notification, setNotification] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // Copied code feedback
  const [hasCopiedCode, setHasCopiedCode] = useState(false);
  const [copiedAllianceCode, setCopiedAllianceCode] = useState<string | null>(null);
  const [orgRegistryTick, setOrgRegistryTick] = useState(0);

  const handleCopyAllianceCode = (code: string) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedAllianceCode(code);
    setTimeout(() => setCopiedAllianceCode(null), 2000);
  };

  useEffect(() => {
    return subscribeEcosystemOrganizationsRegistry(() => {
      setOrgRegistryTick((t) => t + 1);
    });
  }, []);

  // Available accredited alliances for fast-fill
  const accreditedAlliances = useMemo(() => {
    const list = getEcosystemOrganizations();
    return list.length > 0 ? list : CANONICAL_FALLBACK_ORGS;
  }, [orgRegistryTick]);

  // Members of selected ecosystem org in modal
  const modalOrgMembers = useMemo(() => {
    if (!selectedEcosystemOrg) return [];
    return getEcosystemMembers(selectedEcosystemOrg.id);
  }, [selectedEcosystemOrg]);

  const filteredModalMembers = useMemo(() => {
    if (!memberSearchQuery.trim()) return modalOrgMembers;
    const q = memberSearchQuery.toLowerCase();
    return modalOrgMembers.filter(
      (m) =>
        m.companyName.toLowerCase().includes(q) ||
        m.legalName.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q) ||
        m.industry.toLowerCase().includes(q)
    );
  }, [modalOrgMembers, memberSearchQuery]);

  // Reload affiliation whenever companyId or registries change
  useEffect(() => {
    const refresh = () => {
      const freshComp = getCompanyRecordSync(companyId) || null;
      setCompany(freshComp);
      setAffiliation(getCompanyEcosystemAffiliation(companyId));
    };
    refresh();
    const unsubCompanies = subscribeCompaniesCache(refresh);
    return () => {
      unsubCompanies();
    };
  }, [companyId, orgRegistryTick]);

  // Clear toast after timeout
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [notification]);

  // Handle Verify Code
  const handleVerifyCode = (codeToVerify?: string) => {
    const targetCode = (codeToVerify || enrollmentCodeInput).trim().toUpperCase();
    if (!targetCode) {
      setCodeValidationState("INVALID");
      setValidationErrorMsg("Please enter an ecosystem enrollment code.");
      setValidatedOrg(null);
      return;
    }

    setCodeValidationState("VALIDATING");
    setValidationErrorMsg(null);

    // Minor debounce for realistic UX
    setTimeout(() => {
      const res = validateOrganizationEnrollmentCode(targetCode);
      if (res.valid && res.organization) {
        setValidatedOrg(res.organization);
        setCodeValidationState("VALID");
        setValidationErrorMsg(null);
      } else if (res.status === "EXPIRED") {
        setCodeValidationState("EXPIRED");
        setValidatedOrg(null);
        setValidationErrorMsg("This enrollment code has expired or is no longer active.");
      } else {
        setCodeValidationState("INVALID");
        setValidatedOrg(null);
        setValidationErrorMsg(
          res.message || "Enrollment code could not be verified in the MarineWorld registry."
        );
      }
    }, 250);
  };

  // Handle Quick Pick from Accredited Alliances
  const handleQuickPickCode = (code: string) => {
    setEnrollmentCodeInput(code);
    handleVerifyCode(code);
  };

  // Handle Confirm & Save Enrollment
  const handleConfirmEnrollment = async () => {
    if (!validatedOrg || !enrollmentCodeInput.trim()) return;

    setIsSubmitting(true);
    try {
      const result = await applyOrganizationEnrollmentToCompanyAsync(
        companyId,
        enrollmentCodeInput.trim()
      );

      if (result.success && result.organization) {
        const freshComp = getCompanyRecordSync(companyId) || null;
        setCompany(freshComp);
        setAffiliation(getCompanyEcosystemAffiliation(companyId));
        setIsChangingCode(false);
        setEnrollmentCodeInput("");
        setCodeValidationState("IDLE");
        setValidatedOrg(null);
        setNotification({
          type: "success",
          message: `Enrollment request submitted to ${result.organization.name}. Once approved by the organization owner, your pages and ecosystem privileges will be connected automatically.`,
        });
      } else {
        setNotification({
          type: "error",
          message: result.error || "Failed to complete ecosystem enrollment.",
        });
      }
    } catch (err: any) {
      console.error("Enrollment error:", err);
      setNotification({
        type: "error",
        message: err.message || "An unexpected error occurred while saving to Firebase.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Disconnect Membership
  const handleConfirmDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      const result = await disconnectOrganizationEnrollmentAsync(companyId);
      if (result.success) {
        const freshComp = getCompanyRecordSync(companyId) || null;
        setCompany(freshComp);
        setAffiliation(getCompanyEcosystemAffiliation(companyId));
        setShowDisconnectModal(false);
        setIsChangingCode(false);
        setNotification({
          type: "info",
          message:
            "Ecosystem affiliation disconnected. Company profile returned to standalone enterprise status.",
        });
      } else {
        setNotification({
          type: "error",
          message: result.error || "Failed to disconnect ecosystem membership.",
        });
      }
    } catch (err: any) {
      console.error("Disconnect error:", err);
      setNotification({
        type: "error",
        message: err.message || "An unexpected error occurred while disconnecting.",
      });
    } finally {
      setIsDisconnecting(false);
    }
  };

  // Handle Copy Code to clipboard
  const handleCopyCode = (code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setHasCopiedCode(true);
      setTimeout(() => setHasCopiedCode(false), 2000);
    }
  };

  // Handle Open Standalone Portal
  const handleOpenStandalonePortal = (orgId: string) => {
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", `/ecosystem/dashboard?orgId=${orgId}&from=studio`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  const isEnrolled = Boolean(affiliation.isEnrolled && affiliation.organization);
  const enrolledOrg = affiliation.organization;
  const isPendingApproval = Boolean(affiliation.isPendingApproval && affiliation.pendingOrganization);
  const pendingOrg = affiliation.pendingOrganization;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 shadow-lg transition-all animate-in fade-in slide-in-from-top-2 ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : notification.type === "error"
              ? "bg-rose-50 border-rose-300 text-rose-900"
              : "bg-blue-50 border-blue-300 text-blue-900"
          }`}
        >
          {notification.type === "success" && (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          )}
          {notification.type === "error" && (
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          {notification.type === "info" && (
            <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 text-sm font-medium">{notification.message}</div>
          <button
            onClick={() => setNotification(null)}
            className="text-stone hover:text-graphite text-xs font-bold uppercase tracking-wider ml-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Header */}
      <div className="bg-white border border-line rounded-2xl p-6 shadow-2xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-royal/5 via-blue-500/5 to-transparent rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-royal/10 text-royal">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-royal">
                Institutional Network &amp; Governance
              </span>
              <span className="text-stone/40">•</span>
              <span className="text-[11px] font-mono text-stone uppercase">
                Dual Rail Registry
              </span>
            </div>

            <h1 className="text-2xl font-bold text-graphite tracking-tight mt-2 flex items-center gap-3 flex-wrap">
              <span>Ecosystem Affiliation</span>
              {isEnrolled ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  VERIFIED AFFILIATION
                </span>
              ) : isPendingApproval ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  AWAITING OWNER APPROVAL
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-slate-100 text-slate-700 border border-slate-300 inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  STANDALONE ENTERPRISE
                </span>
              )}
            </h1>

            <p className="text-sm text-stone mt-1.5 max-w-2xl">
              Connect your company to accredited maritime associations, national chambers of commerce,
              port digital corridors, and institutional alliances. Enrolled enterprises receive verified
              trust badges, priority RFQ routing, and member fee discounts once approved by the organization.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(isEnrolled || isPendingApproval) && !isChangingCode && (
              <button
                type="button"
                onClick={() => {
                  setIsChangingCode(true);
                  setEnrollmentCodeInput(affiliation.enrollmentCode || "");
                  setCodeValidationState("IDLE");
                  setValidatedOrg(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-line bg-white hover:bg-mist text-graphite font-bold text-xs flex items-center gap-2 transition shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5 text-royal" />
                <span>Change Code</span>
              </button>
            )}

            {(isEnrolled || isPendingApproval) && (
              <button
                type="button"
                onClick={() => setShowDisconnectModal(true)}
                className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-2 transition shadow-2xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isPendingApproval ? "Withdraw Request" : "Disconnect"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Highlights Metrics Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6 pt-5 border-t border-line/80">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
              MEMBERSHIP STATUS
            </span>
            <div className="text-sm font-bold text-graphite mt-1 flex items-center gap-1.5">
              {isEnrolled ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-emerald-700">Active Member</span>
                </>
              ) : isPendingApproval ? (
                <>
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-amber-700">Pending Approval</span>
                </>
              ) : (
                <>
                  <Info className="w-4 h-4 text-stone shrink-0" />
                  <span className="text-stone">Not Enrolled</span>
                </>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
              ACTIVE ALLIANCE
            </span>
            <div
              className="text-sm font-bold text-graphite mt-1 truncate"
              title={enrolledOrg?.name || (pendingOrg ? `${pendingOrg.name} (Pending)` : "None")}
            >
              {enrolledOrg?.name || (pendingOrg ? `${pendingOrg.name} (Pending)` : "Standalone")}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
              COMMERCIAL BENEFIT
            </span>
            <div className="text-sm font-bold text-royal mt-1">
              {isEnrolled && affiliation.discountPercentage
                ? `${affiliation.discountPercentage}% Member Tariff Discount`
                : isEnrolled
                ? "Standard Alliance Benefits"
                : "None Applied"}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
              CORRIDOR NETWORK
            </span>
            <div className="text-sm font-bold text-graphite mt-1 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>{enrolledOrg?.country || "Global Maritime"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 1: ACTIVE ENROLLED ECOSYSTEM CARD (Shown when already affiliated) */}
      {isEnrolled && enrolledOrg && !isChangingCode && (
        <div className="bg-white border-2 border-emerald-300 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-emerald-100">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-md shrink-0">
                <Building2 className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 uppercase tracking-wider">
                    {enrolledOrg.organizationType || "ASSOCIATION"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wider flex items-center gap-1">
                    <Globe className="w-3 h-3" />
                    {enrolledOrg.country || "Global"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 uppercase tracking-wider">
                    {enrolledOrg.businessId}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-graphite mt-1.5">
                  {enrolledOrg.name}
                </h2>
                <p className="text-xs text-stone font-mono mt-0.5">
                  Legal Entity: {enrolledOrg.legalName || enrolledOrg.name}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 flex-wrap">
              <div className="px-3.5 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200">
                <span className="text-[9px] font-mono font-bold text-emerald-800 uppercase block tracking-wider">
                  ENROLLMENT CODE
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono font-bold text-sm text-graphite">
                    {affiliation.enrollmentCode || resolveEcosystemEnrollmentCode(enrolledOrg)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCode(affiliation.enrollmentCode || resolveEcosystemEnrollmentCode(enrolledOrg))
                    }
                    className="p-1 rounded text-stone hover:text-graphite transition cursor-pointer"
                    title="Copy enrollment code"
                  >
                    {hasCopiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Official Website & Interactive Interface Button */}
              <button
                type="button"
                onClick={() => {
                  setSelectedEcosystemOrg(enrolledOrg);
                  setHubModalTab("overview");
                  setShowEcosystemModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-royal hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-2xs cursor-pointer"
                title="View Official Ecosystem Website & Interactive Interface"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Official Website</span>
                <ExternalLink className="w-3.5 h-3.5 text-white/80" />
              </button>

              {/* Direct Full Portal Link */}
              <button
                type="button"
                onClick={() => handleOpenStandalonePortal(enrolledOrg.id)}
                className="px-3 py-2 rounded-xl border border-line hover:bg-mist text-graphite font-bold text-xs flex items-center gap-1.5 transition shadow-2xs"
                title="Open Full Ecosystem Portal (/ecosystem/dashboard)"
              >
                <Layers className="w-3.5 h-3.5 text-royal" />
                <span>Full Portal</span>
                <ChevronRight className="w-3 h-3 text-stone" />
              </button>
            </div>
          </div>

          {/* Description & Secretariat Details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider">
                ABOUT ISSUING ALLIANCE
              </div>
              <p className="text-xs text-graphite leading-relaxed">
                {enrolledOrg.aboutDescription ||
                  "The issuing organization represents maritime operations, technological development, and port commerce within its designated regulatory corridor."}
              </p>
              {enrolledOrg.capabilities && enrolledOrg.capabilities.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-2">
                  {enrolledOrg.capabilities.map((cap, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-stone"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
              <div className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider">
                SECRETARIAT &amp; VERIFICATION
              </div>
              <div>
                <span className="text-[10px] text-stone font-mono block">PRIMARY AUTHORITY</span>
                <span className="font-bold text-graphite">
                  {enrolledOrg.principalAuthorityName}
                </span>
                <span className="text-stone text-[11px] block">
                  {enrolledOrg.principalAuthorityRole}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-stone font-mono block">OFFICIAL EMAIL</span>
                <span className="font-mono text-graphite text-[11px]">
                  {enrolledOrg.officialContactEmail}
                </span>
              </div>
              {affiliation.enrollmentDate && (
                <div>
                  <span className="text-[10px] text-stone font-mono block">ENROLLED SINCE</span>
                  <span className="font-mono text-graphite text-[11px]">
                    {affiliation.enrollmentDate.slice(0, 10)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Exclusive Privileges Included */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Award className="w-4 h-4 text-royal" />
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-graphite">
                ACTIVE INSTITUTIONAL PRIVILEGES &amp; ENTITLEMENTS
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-graphite">Fee Discount</div>
                <p className="text-[11px] text-stone mt-0.5 leading-snug">
                  {enrolledOrg.discountPercentage
                    ? `${enrolledOrg.discountPercentage}% fee discount automatically applied across MarineWorld billing.`
                    : "Standard partner rate applied across all commercial checkout rails."}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/80">
                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-2">
                  <BadgeCheck className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-graphite">Verified Trust Badge</div>
                <p className="text-[11px] text-stone mt-0.5 leading-snug">
                  Ecosystem verified seal rendered on public presence and search directory cards.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-purple-50/50 border border-purple-200/80">
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center mb-2">
                  <Network className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-graphite">Corridor Trade Routing</div>
                <p className="text-[11px] text-stone mt-0.5 leading-snug">
                  Direct RFQ &amp; inquiry routing through the {enrolledOrg.name} trading desk.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/80">
                <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center mb-2">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-graphite">Working Groups</div>
                <p className="text-[11px] text-stone mt-0.5 leading-snug">
                  Eligibility to participate in standardization committees and IMO submissions.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 1B: PENDING APPROVAL CARD */}
      {isPendingApproval && pendingOrg && !isChangingCode && (
        <div className="bg-amber-50/70 border-2 border-amber-300 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                <Clock className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-200/80 text-amber-950 uppercase tracking-wider">
                    PENDING ORGANIZATION APPROVAL
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-white text-slate-700 border border-amber-200 uppercase tracking-wider">
                    {pendingOrg.organizationType || "ASSOCIATION"}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-graphite mt-1.5">
                  {pendingOrg.name}
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                  Your enrollment request using code{" "}
                  <strong className="font-mono text-graphite">{affiliation.enrollmentCode || resolveEcosystemEnrollmentCode(pendingOrg)}</strong> has
                  been sent to <strong>{pendingOrg.name}</strong>. Your public company profile and
                  organization roster links will automatically connect once the organization owner
                  approves your membership.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowDisconnectModal(true)}
                className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-bold text-xs flex items-center gap-1.5 transition"
              >
                <X className="w-3.5 h-3.5" />
                <span>Withdraw Request</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: ENROLLMENT CODE ENTRY / CHANGE FORM */}
      {((!isEnrolled && !isPendingApproval) || isChangingCode) && (
        <div className="bg-white border border-line rounded-2xl p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-line">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-royal uppercase tracking-wider">
                <KeyRound className="w-4 h-4 text-royal" />
                <span>
                  {isChangingCode
                    ? "UPDATE ECOSYSTEM ENROLLMENT CODE"
                    : "ENTER ECOSYSTEM ENROLLMENT CODE"}
                </span>
              </div>
              <p className="text-xs text-stone mt-1">
                Enter an authorized member code issued by your maritime association, chamber, or
                alliance coordinator.
              </p>
            </div>

            {isChangingCode && (
              <button
                type="button"
                onClick={() => {
                  setIsChangingCode(false);
                  setCodeValidationState("IDLE");
                  setValidatedOrg(null);
                }}
                className="text-xs font-bold text-stone hover:text-graphite px-3 py-1.5 rounded-lg border border-line hover:bg-mist transition"
              >
                Cancel
              </button>
            )}
          </div>

          {/* Input & Action Bar */}
          <div className="space-y-3">
            <label className="text-[11px] font-mono font-bold text-stone uppercase tracking-wider block">
              Member Enrollment Code
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={enrollmentCodeInput}
                  onChange={(e) => {
                    setEnrollmentCodeInput(e.target.value.toUpperCase());
                    if (codeValidationState !== "IDLE") {
                      setCodeValidationState("IDLE");
                      setValidatedOrg(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleVerifyCode();
                    }
                  }}
                  placeholder="e.g. MW-SIRE-3096"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-line text-graphite font-mono font-bold text-sm focus:outline-none focus:border-royal focus:bg-white uppercase tracking-wider shadow-inner"
                />
                {enrollmentCodeInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setEnrollmentCodeInput("");
                      setCodeValidationState("IDLE");
                      setValidatedOrg(null);
                    }}
                    className="absolute right-3 top-3 text-stone/50 hover:text-graphite text-xs font-mono"
                  >
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleVerifyCode()}
                disabled={!enrollmentCodeInput.trim() || codeValidationState === "VALIDATING"}
                className="px-6 py-3 rounded-xl bg-royal text-white font-bold text-xs hover:bg-blue-600 transition flex items-center justify-center gap-2 shrink-0 shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed min-w-[140px]"
              >
                {codeValidationState === "VALIDATING" ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <span>VERIFY CODE</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Validation Feedback State: VALID */}
          {codeValidationState === "VALID" && validatedOrg && (
            <div className="p-5 rounded-2xl bg-emerald-50/90 border-2 border-emerald-300 space-y-4 shadow-2xs animate-in fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-emerald-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span className="text-xs font-mono font-bold text-emerald-950 uppercase tracking-wider">
                    Ecosystem Enrollment Code Verified
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEcosystemOrg(validatedOrg);
                      setHubModalTab("overview");
                      setShowEcosystemModal(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-bold text-[11px] flex items-center gap-1 hover:bg-emerald-50 transition"
                  >
                    <Eye className="w-3 h-3 text-emerald-600" />
                    <span>Preview Interface</span>
                  </button>
                  <span className="text-xs font-bold text-emerald-800 font-mono">
                    READY TO ENROLL
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">
                    ISSUED BY
                  </span>
                  <div className="text-graphite font-bold text-xs mt-1 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate">{validatedOrg.name}</span>
                  </div>
                </div>

                <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">
                    JURISDICTION
                  </span>
                  <div className="text-graphite font-bold text-xs mt-1 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>{validatedOrg.country || "Global"}</span>
                  </div>
                </div>

                <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">
                    ORGANIZATION TYPE
                  </span>
                  <div className="text-graphite font-bold text-xs mt-1">
                    {validatedOrg.organizationType}
                  </div>
                </div>

                <div className="p-3 bg-white border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-bold text-stone uppercase tracking-wider block font-mono">
                    MEMBER BENEFIT
                  </span>
                  <div className="text-emerald-700 font-bold text-xs mt-1">
                    {validatedOrg.discountPercentage
                      ? `${validatedOrg.discountPercentage}% Fee Discount`
                      : "Standard Affiliation"}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-xs text-stone flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>
                    Submitting sends an enrollment request to <strong>{validatedOrg.name}</strong> for
                    owner approval. Once approved, your company pages will be linked automatically.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmEnrollment}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-md disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        {isChangingCode ? "SUBMIT NEW ENROLLMENT REQUEST" : "SUBMIT ENROLLMENT REQUEST"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Validation Feedback State: INVALID */}
          {codeValidationState === "INVALID" && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-900 animate-in fade-in">
              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Verification Failed</span>
                <span>
                  {validationErrorMsg ||
                    "Enrollment code could not be verified in the MarineWorld registry. Please check the code or pick from the accredited alliances below."}
                </span>
              </div>
            </div>
          )}

          {/* Validation Feedback State: EXPIRED */}
          {codeValidationState === "EXPIRED" && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900 animate-in fade-in">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Enrollment Code Expired</span>
                <span>
                  {validationErrorMsg ||
                    "This enrollment code is no longer active. Please contact the issuing organization coordinator for a renewed access code."}
                </span>
              </div>
            </div>
          )}

          {/* SECTION 3: ACCREDITED ALLIANCES DIRECTORY (Quick Pick) */}
          <div className="pt-4 border-t border-line">
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className="text-[11px] font-mono font-bold text-graphite uppercase tracking-wider block">
                  ACCREDITED MARITIME ALLIANCES &amp; OFFICIAL CODES
                </span>
                <span className="text-xs text-stone">
                  Click any accredited alliance below to populate code or explore its official ecosystem interface.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {accreditedAlliances.map((org) => {
                const isThisCurrent = enrolledOrg?.id === org.id;
                const orgCode = resolveEcosystemEnrollmentCode(org);
                const isCopied = copiedAllianceCode === orgCode;

                return (
                  <div
                    key={org.id}
                    className={`p-4 rounded-xl border transition-all text-left flex flex-col justify-between ${
                      isThisCurrent
                        ? "bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-300"
                        : "bg-slate-50/80 border-slate-200 hover:bg-slate-100/90 hover:border-slate-300"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-white border border-slate-200 text-stone uppercase tracking-wider">
                          {org.organizationType}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-blue-700">
                          {org.discountPercentage}% Discount
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-graphite mt-2.5 leading-snug">
                        {org.name}
                      </h4>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-graphite truncate" title={orgCode}>
                          {orgCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyAllianceCode(orgCode)}
                          className="p-1 rounded text-stone hover:text-graphite transition shrink-0 cursor-pointer"
                          title="Katılım Kodunu Kopyala"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEcosystemOrg(org);
                            setHubModalTab("overview");
                            setShowEcosystemModal(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
                          title="View Ecosystem Interface"
                        >
                          <Eye className="w-3 h-3 text-royal" />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickPickCode(orgCode)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                            isThisCurrent
                              ? "bg-emerald-600 text-white cursor-default"
                              : "bg-royal text-white hover:bg-blue-600 shadow-2xs"
                          }`}
                        >
                          <span>{isThisCurrent ? "Current Org" : "Use Code"}</span>
                          {!isThisCurrent && <ChevronRight className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* INTERACTIVE ECOSYSTEM INTERFACE & PORTAL MODAL */}
      {showEcosystemModal && selectedEcosystemOrg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-line animate-in fade-in zoom-in-95 overflow-hidden">
            {/* Modal Header */}
            <div className="p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-royal text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-white flex items-center justify-center font-bold text-xl shadow-inner shrink-0">
                  {selectedEcosystemOrg.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/20 text-white uppercase tracking-wider">
                      {selectedEcosystemOrg.organizationType}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 uppercase tracking-wider flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      VERIFIED INSTITUTION
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono text-white/70 uppercase">
                      {selectedEcosystemOrg.country || "Global"}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-1.5">
                    {selectedEcosystemOrg.name}
                  </h2>
                  <p className="text-xs text-white/80 font-mono">
                    {selectedEcosystemOrg.legalName || selectedEcosystemOrg.name} • {selectedEcosystemOrg.businessId || resolveEcosystemEnrollmentCode(selectedEcosystemOrg)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenStandalonePortal(selectedEcosystemOrg.id)}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition"
                  title="Open Full Screen Ecosystem Portal"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full Portal</span>
                </button>

                {selectedEcosystemOrg.officialWebsite && (
                  <a
                    href={selectedEcosystemOrg.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white transition"
                    title={`Visit external domain: ${selectedEcosystemOrg.officialWebsite}`}
                  >
                    <Globe className="w-4 h-4" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setShowEcosystemModal(false)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white transition"
                  title="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Navigation Tabs inside modal */}
            <div className="px-6 border-b border-line bg-slate-50/80 flex items-center gap-4 overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setHubModalTab("overview")}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
                  hubModalTab === "overview"
                    ? "border-royal text-royal"
                    : "border-transparent text-stone hover:text-graphite"
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Hub Overview</span>
              </button>

              <button
                type="button"
                onClick={() => setHubModalTab("members")}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
                  hubModalTab === "members"
                    ? "border-royal text-royal"
                    : "border-transparent text-stone hover:text-graphite"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Member Companies ({modalOrgMembers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setHubModalTab("corridors")}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
                  hubModalTab === "corridors"
                    ? "border-royal text-royal"
                    : "border-transparent text-stone hover:text-graphite"
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                <span>Trade Corridors &amp; Tariffs</span>
              </button>

              <button
                type="button"
                onClick={() => setHubModalTab("governance")}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
                  hubModalTab === "governance"
                    ? "border-royal text-royal"
                    : "border-transparent text-stone hover:text-graphite"
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>Secretariat &amp; Standards</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* TAB 1: OVERVIEW */}
              {hubModalTab === "overview" && (
                <div className="space-y-6 animate-in fade-in">
                  {/* Metrics grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
                        TOTAL MEMBERS
                      </span>
                      <div className="text-2xl font-bold text-graphite mt-1">
                        {selectedEcosystemOrg.totalMembersCount || modalOrgMembers.length || 1420}
                      </div>
                      <span className="text-[11px] text-emerald-700 font-semibold">
                        Accredited enterprises
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
                        DIGITALIZED RATE
                      </span>
                      <div className="text-2xl font-bold text-royal mt-1">
                        {Math.round(
                          ((selectedEcosystemOrg.activatedMembersCount || 680) /
                            (selectedEcosystemOrg.totalMembersCount || 1420)) *
                            100
                        )}%
                      </div>
                      <span className="text-[11px] text-stone">Cloud-connected</span>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
                        SECTOR CITIES
                      </span>
                      <div className="text-2xl font-bold text-graphite mt-1">
                        {selectedEcosystemOrg.activeSectorCitiesCount || 38}
                      </div>
                      <span className="text-[11px] text-stone">Active maritime hubs</span>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
                        MEMBER BENEFIT
                      </span>
                      <div className="text-2xl font-bold text-emerald-700 mt-1">
                        {selectedEcosystemOrg.discountPercentage}%
                      </div>
                      <span className="text-[11px] text-stone">Fee discount applied</span>
                    </div>
                  </div>

                  {/* Mission / Description */}
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="text-[11px] font-mono font-bold text-royal uppercase tracking-wider flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>MISSION &amp; STRATEGIC PURPOSE</span>
                    </div>
                    <p className="text-sm text-graphite leading-relaxed">
                      {selectedEcosystemOrg.aboutDescription}
                    </p>
                  </div>

                  {/* Capabilities & Working Groups */}
                  <div>
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-graphite mb-2.5">
                      INSTITUTIONAL DOMAINS &amp; WORKING GROUPS
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {Array.isArray(selectedEcosystemOrg.capabilities) && selectedEcosystemOrg.capabilities.map((cap, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-xl bg-white border border-slate-200 flex items-center gap-3 text-xs font-bold text-graphite shadow-2xs"
                        >
                          <span className="w-6 h-6 rounded-lg bg-royal/10 text-royal flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </span>
                          <span>{cap}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: MEMBERS DIRECTORY */}
              {hubModalTab === "members" && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="relative flex-1 w-full">
                      <Search className="w-4 h-4 text-stone absolute left-3 top-3" />
                      <input
                        type="text"
                        value={memberSearchQuery}
                        onChange={(e) => setMemberSearchQuery(e.target.value)}
                        placeholder="Search affiliated companies by name, country, or industry..."
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-line text-xs text-graphite focus:outline-none focus:border-royal focus:bg-white"
                      />
                    </div>
                    <span className="text-xs font-mono text-stone shrink-0">
                      Showing {filteredModalMembers.length} member enterprises
                    </span>
                  </div>

                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {filteredModalMembers.length === 0 ? (
                      <div className="p-8 text-center text-stone text-xs">
                        No affiliated member enterprises found matching your query.
                      </div>
                    ) : (
                      filteredModalMembers.map((member) => (
                        <div
                          key={member.memberId}
                          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-800 shrink-0">
                              {member.companyName.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-graphite">
                                  {member.companyName}
                                </span>
                                {member.companyId === companyId && (
                                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-royal text-white">
                                    YOUR COMPANY
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  {member.verificationStatus}
                                </span>
                              </div>
                              <span className="text-[11px] text-stone block mt-0.5">
                                {member.city}, {member.country} • {member.industry}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-mono font-bold text-slate-500 uppercase px-2 py-1 rounded bg-slate-100">
                              {member.commercialPresence}
                            </span>
                            <a
                              href={`/companies/${member.companyId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg border border-line hover:bg-mist text-graphite text-xs font-bold flex items-center gap-1 transition"
                            >
                              <span>View Profile</span>
                              <ExternalLink className="w-3 h-3 text-stone" />
                            </a>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CORRIDORS & TARIFFS */}
              {hubModalTab === "corridors" && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2">
                    <span className="text-xs font-mono font-bold text-blue-900 uppercase tracking-wider block">
                      BILATERAL CORRIDOR TRADE PROTOCOLS
                    </span>
                    <p className="text-xs text-blue-900 leading-relaxed">
                      Enterprises affiliated with {selectedEcosystemOrg.name} operate with pre-cleared
                      institutional digital identity across verified trade lanes. Commercial documents,
                      e-bills of lading, and escrow transactions benefit from streamlined settlement.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                      <div className="text-xs font-bold text-graphite flex items-center gap-2">
                        <Zap className="w-4 h-4 text-emerald-600" />
                        <span>Commercial Tariff Discount</span>
                      </div>
                      <p className="text-xs text-stone">
                        Active members enjoy a guaranteed {selectedEcosystemOrg.discountPercentage}% fee
                        discount on platform digital property slots, showroom leases, and transaction commissions.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                      <div className="text-xs font-bold text-graphite flex items-center gap-2">
                        <BadgeCheck className="w-4 h-4 text-blue-600" />
                        <span>Trust Verification Seal</span>
                      </div>
                      <p className="text-xs text-stone">
                        All affiliated entities carry the authoritative {selectedEcosystemOrg.name} seal
                        on public search results, RFQ responses, and enterprise twins.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: GOVERNANCE & SECRETARIAT */}
              {hubModalTab === "governance" && (
                <div className="space-y-4 animate-in fade-in text-xs">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <span className="text-[10px] font-mono font-bold text-stone uppercase tracking-wider block">
                      SECRETARIAT GENERAL &amp; CREDENTIALS
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-[10px] text-stone font-mono block">PRIMARY AUTHORITY</span>
                        <span className="text-sm font-bold text-graphite">
                          {selectedEcosystemOrg.principalAuthorityName}
                        </span>
                        <span className="text-stone block">{selectedEcosystemOrg.principalAuthorityRole}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone font-mono block">OFFICIAL EMAIL</span>
                        <span className="font-mono text-graphite font-bold">
                          {selectedEcosystemOrg.officialContactEmail}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone font-mono block">OFFICIAL DOMAIN</span>
                        <span className="font-mono text-royal font-bold">
                          {selectedEcosystemOrg.officialEmailDomain}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone font-mono block">ENROLLMENT CODE</span>
                        <span className="font-mono text-emerald-800 font-bold">
                          {resolveEcosystemEnrollmentCode(selectedEcosystemOrg)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 px-6 border-t border-line bg-slate-50 flex items-center justify-between shrink-0">
              <span className="text-xs text-stone font-mono">
                {selectedEcosystemOrg.name} • MarineWorld Digital Registry
              </span>

              <button
                type="button"
                onClick={() => setShowEcosystemModal(false)}
                className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-graphite font-bold text-xs transition"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DISCONNECT CONFIRMATION MODAL */}
      {showDisconnectModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-line space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-rose-600">
              <span className="p-2.5 rounded-xl bg-rose-100">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-graphite">
                  Disconnect Ecosystem Membership?
                </h3>
                <span className="text-xs text-stone font-mono">
                  Confirm Removal of Affiliation
                </span>
              </div>
            </div>

            <p className="text-xs text-stone leading-relaxed">
              {isPendingApproval ? (
                <>
                  Withdrawing will cancel your pending enrollment request to{" "}
                  <strong>{pendingOrg?.name}</strong> and return your company to standalone status.
                </>
              ) : (
                <>
                  Disconnecting will uncouple your company record from{" "}
                  <strong>{enrolledOrg?.name}</strong>. The verified ecosystem trust badge and commercial
                  tariff discounts will be removed immediately from your public profile and billing ledger.
                </>
              )}
            </p>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-stone space-y-1">
              <div>Company ID: <strong>{companyId}</strong></div>
              <div>Organization: <strong>{enrolledOrg?.name || pendingOrg?.name}</strong></div>
              <div>Code: <strong>{affiliation.enrollmentCode || resolveEcosystemEnrollmentCode(enrolledOrg || pendingOrg)}</strong></div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDisconnectModal(false)}
                disabled={isDisconnecting}
                className="px-4 py-2.5 rounded-xl border border-line bg-white hover:bg-mist text-graphite font-bold text-xs transition"
              >
                Keep Membership
              </button>

              <button
                type="button"
                onClick={handleConfirmDisconnect}
                disabled={isDisconnecting}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-2 transition shadow-md disabled:opacity-50"
              >
                {isDisconnecting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Disconnecting...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Confirm Disconnect</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
