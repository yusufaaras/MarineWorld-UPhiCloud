import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  Filter,
  Users,
  Building2,
  CheckCircle2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ShieldCheck,
  AlertCircle,
  Clock,
  UserPlus,
  RefreshCw,
  Trash2,
  Check,
  X,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import {
  getEcosystemMembers,
  getPendingEcosystemMembers,
  getEcosystemMembersPaginated,
  updateEcosystemMemberOrder,
  approveEcosystemMemberAsync,
  removeEcosystemMemberAsync,
  subscribeEcosystemOrganizationsRegistry,
  syncOrganizationMembersFromFirestore,
  resolveValidMarineSectorCitySlug,
  type EcosystemOrganizationSummary,
  type EcosystemMemberStatus,
  type EcosystemMemberVerificationState,
  type EcosystemMemberRecord,
} from "@/lib/services/ecosystemOrganizationService";
import { subscribeCompaniesCache } from "@/lib/repositories/companyRepository";

interface EcosystemMembersViewProps {
  organization: EcosystemOrganizationSummary;
  onNavigateUrl?: (url: string) => void;
  onInviteModalOpen: () => void;
}

export function EcosystemMembersView({
  organization,
  onNavigateUrl,
  onInviteModalOpen,
}: EcosystemMembersViewProps) {
  if (!organization) {
    return (
      <div className="p-12 text-center text-xs font-bold text-slate-500 bg-white rounded-3xl border border-slate-200">
        <Loader2 className="w-5 h-5 animate-spin mx-auto text-royal mb-2" />
        <span>Loading ecosystem members...</span>
      </div>
    );
  }

  const [searchQuery, setSearchQuery] = useState("");
  const [statusTab, setStatusTab] = useState<EcosystemMemberStatus | "ALL" | "PENDING_APPROVAL">("ALL");
  const [verificationFilter, setVerificationFilter] = useState<EcosystemMemberVerificationState | "ALL">("ALL");
  const [sectorCityFilter, setSectorCityFilter] = useState<string>("ALL");
  const [countryFilter, setCountryFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [registryTick, setRegistryTick] = useState(0);
  const [draggedCompanyId, setDraggedCompanyId] = useState<string | null>(null);
  const [dragOverCompanyId, setDragOverCompanyId] = useState<string | null>(null);
  const [orderSavedNotice, setOrderSavedNotice] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [processingCompanyId, setProcessingCompanyId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<EcosystemMemberRecord | null>(null);
  const [isRemovingMember, setIsRemovingMember] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    const unsubOrgs = subscribeEcosystemOrganizationsRegistry(() => {
      if (mounted) setRegistryTick((t) => t + 1);
    });
    const unsubCompanies = subscribeCompaniesCache(() => {
      if (mounted) setRegistryTick((t) => t + 1);
    });
    syncOrganizationMembersFromFirestore(organization.id, true).then(() => {
      if (mounted) setRegistryTick((t) => t + 1);
    });
    return () => {
      mounted = false;
      unsubOrgs();
      unsubCompanies();
    };
  }, [organization.id]);

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await syncOrganizationMembersFromFirestore(organization.id, true);
      setRegistryTick((t) => t + 1);
    } finally {
      setIsSyncing(false);
    }
  };

  const allMembers = useMemo(
    () => getEcosystemMembers(organization.id),
    [
      organization.id,
      organization.memberCompanyIds,
      organization.removedMemberCompanyIds,
      organization.enrollmentCode,
      registryTick,
    ]
  );

  const pendingMembers = useMemo(
    () => getPendingEcosystemMembers(organization.id),
    [
      organization.id,
      organization.pendingMemberCompanyIds,
      organization.memberCompanyIds,
      organization.enrollmentCode,
      registryTick,
    ]
  );

  const showFeedback = (type: "success" | "error", message: string) => {
    setActionFeedback({ type, message });
    setTimeout(() => {
      setActionFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleApprovePending = async (member: EcosystemMemberRecord) => {
    setProcessingCompanyId(member.companyId);
    try {
      const res = await approveEcosystemMemberAsync(organization.id, member.companyId);
      if (res.success) {
        setRegistryTick((t) => t + 1);
        showFeedback(
          "success",
          `${member.companyName} approved and connected to ${organization.name}.`
        );
      } else {
        showFeedback("error", res.error || "Could not approve company enrollment.");
      }
    } finally {
      setProcessingCompanyId(null);
    }
  };

  const handleRejectPending = async (member: EcosystemMemberRecord) => {
    setProcessingCompanyId(member.companyId);
    try {
      const res = await removeEcosystemMemberAsync(organization.id, member.companyId);
      if (res.success) {
        setRegistryTick((t) => t + 1);
        showFeedback(
          "success",
          `Enrollment request from ${member.companyName} was declined and unassigned.`
        );
      } else {
        showFeedback("error", res.error || "Could not reject enrollment request.");
      }
    } finally {
      setProcessingCompanyId(null);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return;
    setIsRemovingMember(true);
    try {
      const target = memberToRemove;
      const res = await removeEcosystemMemberAsync(organization.id, target.companyId);
      if (res.success) {
        setMemberToRemove(null);
        setRegistryTick((t) => t + 1);
        showFeedback(
          "success",
          `${target.companyName} removed from ${organization.name}. Its organization affiliation is now unassigned.`
        );
      } else {
        showFeedback("error", res.error || "Failed to remove member company.");
      }
    } finally {
      setIsRemovingMember(false);
    }
  };

  const availableSectorCities = useMemo(() => {
    const set = new Set<string>();
    allMembers.forEach((m) => {
      const validSlug = resolveValidMarineSectorCitySlug(m.sectorCityId);
      if (validSlug) set.add(validSlug);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allMembers]);

  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    allMembers.forEach((m) => {
      if (m.country) set.add(m.country.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allMembers]);

  const queryResult = getEcosystemMembersPaginated(organization.id, {
    query: searchQuery,
    statusFilter: statusTab === "PENDING_APPROVAL" ? "ALL" : statusTab,
    verificationFilter,
    sectorCityFilter,
    countryFilter,
    page: currentPage,
    pageSize,
  });

  const handleOpenCompanyPage = (companyId: string) => {
    const cleanId = (companyId || "").split("?")[0].split("#")[0].trim();
    if (!cleanId) return;
    const targetUrl = `/companies/${cleanId}?fromHub=true&returnTab=members&orgId=${encodeURIComponent(organization.id)}`;
    if (onNavigateUrl) {
      onNavigateUrl(targetUrl);
    } else {
      window.history.pushState({}, "", targetUrl);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusTab("ALL");
    setVerificationFilter("ALL");
    setSectorCityFilter("ALL");
    setCountryFilter("ALL");
    setCurrentPage(1);
  };

  const applyNewMemberOrder = async (newOrderedIds: string[]) => {
    setRegistryTick((t) => t + 1);
    setOrderSavedNotice(true);
    setTimeout(() => setOrderSavedNotice(false), 2000);
    await updateEcosystemMemberOrder(organization.id, newOrderedIds);
    setRegistryTick((t) => t + 1);
  };

  const handleMoveMember = (companyId: string, direction: "up" | "down") => {
    const visibleList = queryResult.members.map((m) => m.companyId);
    const currentIdx = visibleList.indexOf(companyId);
    if (currentIdx < 0) return;
    const targetIdx = direction === "up" ? currentIdx - 1 : currentIdx + 1;
    if (targetIdx < 0 || targetIdx >= visibleList.length) return;

    const targetCompanyId = visibleList[targetIdx];
    const fullIds = allMembers.map((m) => m.companyId);
    const fullFromIdx = fullIds.indexOf(companyId);
    const fullToIdx = fullIds.indexOf(targetCompanyId);
    if (fullFromIdx < 0 || fullToIdx < 0) return;

    const nextIds = [...fullIds];
    const [moved] = nextIds.splice(fullFromIdx, 1);
    nextIds.splice(fullToIdx, 0, moved);
    applyNewMemberOrder(nextIds);
  };

  const handleDropOnMember = (targetCompanyId: string) => {
    if (!draggedCompanyId || draggedCompanyId === targetCompanyId) {
      setDraggedCompanyId(null);
      setDragOverCompanyId(null);
      return;
    }
    const fullIds = allMembers.map((m) => m.companyId);
    const fromIdx = fullIds.indexOf(draggedCompanyId);
    const toIdx = fullIds.indexOf(targetCompanyId);
    setDraggedCompanyId(null);
    setDragOverCompanyId(null);
    if (fromIdx < 0 || toIdx < 0) return;

    const nextIds = [...fullIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    applyNewMemberOrder(nextIds);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-royal uppercase tracking-widest mb-1">
            <Users className="w-4 h-4 text-royal" />
            <span>Organization Roster</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            MEMBERS
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Approve incoming enrollment code requests and manage companies connected to {organization.name}.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-center">
          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            title="Sync latest member & pending requests"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-royal" : ""}`} />
            <span>Sync</span>
          </button>

          <button
            onClick={onInviteModalOpen}
            className="px-4 py-2.5 rounded-xl bg-royal hover:bg-royal-dark text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Invite New Member</span>
          </button>
        </div>
      </div>

      {/* ACTION FEEDBACK BANNER */}
      {actionFeedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold animate-in fade-in duration-150 ${
            actionFeedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {actionFeedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 text-current cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* PENDING APPROVAL REQUESTS SECTION */}
      {(pendingMembers.length > 0 || statusTab === "PENDING_APPROVAL") && (
        <div className="bg-amber-50/70 rounded-3xl border border-amber-200/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Pending Enrollment Approval Requests
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-600 text-white">
                    {pendingMembers.length} Pending
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-600 mt-0.5">
                  These companies entered enrollment code{" "}
                  <span className="font-mono font-bold text-slate-900">{organization.enrollmentCode}</span>.
                  They will only be linked to {organization.name} after you approve them here.
                </p>
              </div>
            </div>
          </div>

          {pendingMembers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-amber-200/70 p-8 text-center">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-800">
                No pending enrollment requests right now
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                When a company submits your enrollment code ({organization.enrollmentCode}), it will appear here for your approval.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingMembers.map((req) => {
                const isBusy = processingCompanyId === req.companyId;
                return (
                  <div
                    key={`pending-${req.memberId}`}
                    className="bg-white rounded-2xl border border-amber-200/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-20 h-14 sm:w-28 sm:h-16 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 flex items-center justify-center font-extrabold text-xs shrink-0 overflow-hidden p-1">
                        {req.logo && req.logo !== "/icon.png" ? (
                          <img
                            src={req.logo}
                            alt={req.companyName}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          (req.companyName || "CO").substring(0, 2).toUpperCase()
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleOpenCompanyPage(req.companyId)}
                            className="text-sm font-extrabold text-slate-900 hover:text-royal transition-colors cursor-pointer text-left truncate"
                          >
                            {req.companyName}
                          </button>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 uppercase tracking-wider">
                            Awaiting Approval
                          </span>
                          {req.sectorCityId && (
                            <span className="font-mono text-[11px] font-bold text-royal">
                              {req.sectorCityId}.city
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{req.legalName}</span>
                          <span>•</span>
                          <span>
                            {req.city}, {req.country}
                          </span>
                          <span>•</span>
                          <span className="font-mono">{req.contactEmail}</span>
                          {req.requestedAt && (
                            <>
                              <span>•</span>
                              <span>Requested {String(req.requestedAt).slice(0, 10)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenCompanyPage(req.companyId)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>View Company</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRejectPending(req)}
                        className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <X className="w-3.5 h-3.5" />
                        )}
                        <span>Reject</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprovePending(req)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>Approve &amp; Connect</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FILTER & SEARCH CONTROL BAR */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        {/* TOP STATUS TABS */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100">
          <button
            onClick={() => {
              setStatusTab("ALL");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusTab === "ALL"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
            }`}
          >
            All Members ({allMembers.length})
          </button>

          <button
            onClick={() => {
              setStatusTab("PENDING_APPROVAL");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              statusTab === "PENDING_APPROVAL"
                ? "bg-amber-600 text-white shadow-xs"
                : pendingMembers.length > 0
                ? "bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200"
                : "bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            {pendingMembers.length > 0 && (
              <span
                className={`w-2 h-2 rounded-full ${
                  statusTab === "PENDING_APPROVAL" ? "bg-white" : "bg-amber-600 animate-pulse"
                }`}
              />
            )}
            <span>Pending Approval ({pendingMembers.length})</span>
          </button>

          <button
            onClick={() => {
              setStatusTab("ACTIVE");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusTab === "ACTIVE"
                ? "bg-emerald-700 text-white shadow-xs"
                : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            Active ({queryResult.statusCounts.ACTIVE})
          </button>

          <button
            onClick={() => {
              setStatusTab("VERIFIED");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusTab === "VERIFIED"
                ? "bg-royal-dark text-white shadow-xs"
                : "bg-royal/5 text-royal-dark hover:bg-royal/10"
            }`}
          >
            Verified ({queryResult.statusCounts.VERIFIED})
          </button>

          <button
            onClick={() => {
              setStatusTab("COMPANY_CREATED");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusTab === "COMPANY_CREATED"
                ? "bg-slate-800 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Company Created ({queryResult.statusCounts.COMPANY_CREATED})
          </button>

          <button
            onClick={() => {
              setStatusTab("INVITED");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusTab === "INVITED"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            Invited ({queryResult.statusCounts.INVITED})
          </button>

          <button
            onClick={() => {
              setStatusTab("NOT_REGISTERED");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusTab === "NOT_REGISTERED"
                ? "bg-rose-700 text-white shadow-xs"
                : "bg-rose-50 text-rose-800 hover:bg-rose-100"
            }`}
          >
            Not Registered ({queryResult.statusCounts.NOT_REGISTERED})
          </button>
        </div>

        {/* SEARCH INPUT & DROPDOWN FILTERS */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          {/* SEARCH */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search members, companies, capabilities or locations..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-royal focus:bg-white transition-all font-medium"
            />
          </div>

          {/* SECTOR CITY FILTER */}
          <div className="md:col-span-3">
            <select
              value={sectorCityFilter}
              onChange={(e) => {
                setSectorCityFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-royal focus:bg-white cursor-pointer"
            >
              <option value="ALL">All Sector Cities</option>
              {availableSectorCities.map((cityId) => (
                <option key={cityId} value={cityId}>
                  {cityId.toUpperCase()}.CITY
                </option>
              ))}
            </select>
          </div>

          {/* COUNTRY FILTER */}
          <div className="md:col-span-2">
            <select
              value={countryFilter}
              onChange={(e) => {
                setCountryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-royal focus:bg-white cursor-pointer"
            >
              <option value="ALL">All Countries</option>
              {availableCountries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* RESET BUTTON */}
          <div className="md:col-span-2 flex items-center justify-end">
            <button
              onClick={handleResetFilters}
              className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* MEMBER TABLE RESULTS */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* RESULTS HEADER INFO */}
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Showing {queryResult.totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1} –{" "}
              {Math.min(currentPage * pageSize, queryResult.totalCount)} of {queryResult.totalCount}{" "}
              Member Companies
            </span>
            {orderSavedNotice && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 animate-in fade-in duration-150">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Order Saved</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500">Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 px-2 py-1 focus:outline-none cursor-pointer"
            >
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        {/* TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50/80">
                <th className="py-3.5 pl-5 pr-2 w-24">Order</th>
                <th className="py-3.5 px-4">Member Company</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">MarineWorld Status</th>
                <th className="py-3.5 px-4">Sector City</th>
                <th className="py-3.5 px-4">Verification</th>
                <th className="py-3.5 px-4">Last Activity</th>
                <th className="py-3.5 px-5 text-right sticky right-0 bg-slate-50/95 backdrop-blur-xs border-l border-slate-200/70">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queryResult.members.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-800">No member companies found</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Try adjusting your search query or filter options.
                    </p>
                  </td>
                </tr>
              ) : (
                queryResult.members.map((member, idx) => {
                  const globalRank = (currentPage - 1) * pageSize + idx + 1;
                  const isFirst = idx === 0;
                  const isLast = idx === queryResult.members.length - 1;
                  const isDragOver = dragOverCompanyId === member.companyId && draggedCompanyId !== member.companyId;
                  return (
                  <tr
                    key={member.memberId}
                    draggable
                    onDragStart={() => setDraggedCompanyId(member.companyId)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverCompanyId !== member.companyId) {
                        setDragOverCompanyId(member.companyId);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverCompanyId === member.companyId) {
                        setDragOverCompanyId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnMember(member.companyId);
                    }}
                    onDragEnd={() => {
                      setDraggedCompanyId(null);
                      setDragOverCompanyId(null);
                    }}
                    className={`transition-colors ${
                      isDragOver
                        ? "bg-royal/5 border-t-2 border-t-royal"
                        : draggedCompanyId === member.companyId
                        ? "opacity-50 bg-slate-50"
                        : "hover:bg-slate-50/80"
                    }`}
                  >
                    <td className="py-4 pl-5 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          title="Drag to reorder"
                          className="text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing p-0.5"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <span className="font-mono text-[11px] font-bold text-slate-500 w-6 text-center">
                          #{globalRank}
                        </span>
                        <div className="flex flex-col gap-0.5">
                          <button
                            type="button"
                            disabled={isFirst}
                            onClick={() => handleMoveMember(member.companyId, "up")}
                            title="Move up"
                            className="p-0.5 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isLast}
                            onClick={() => handleMoveMember(member.companyId, "down")}
                            title="Move down"
                            className="p-0.5 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 font-bold text-slate-900">
                      <button
                        type="button"
                        onClick={() => handleOpenCompanyPage(member.companyId)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <div className="w-20 h-14 sm:w-28 sm:h-16 rounded-xl bg-white border border-slate-200 text-slate-800 flex items-center justify-center font-extrabold text-xs shrink-0 shadow-2xs overflow-hidden group-hover:border-royal transition-colors p-1">
                          {member.logo && member.logo !== "/icon.png" ? (
                            <img
                              src={member.logo}
                              alt={member.companyName}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            (member.companyName || "CO").substring(0, 2).toUpperCase()
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-slate-900 group-hover:text-royal transition-colors text-xs">
                              {member.companyName}
                            </span>
                          </div>
                          <span className="block text-[10px] font-medium text-slate-500">
                            {member.legalName}
                          </span>
                        </div>
                      </button>
                    </td>

                    <td className="py-4 px-4 text-slate-700 font-semibold">
                      {member.city}, {member.country}
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          member.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : member.status === "VERIFIED"
                            ? "bg-royal/5 text-royal-dark border border-royal/20"
                            : member.status === "COMPANY_CREATED"
                            ? "bg-slate-100 text-slate-800 border border-slate-200"
                            : member.status === "INVITED"
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-rose-50 text-rose-800 border border-rose-200"
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {member.status === "NOT_REGISTERED" ? "Not Registered" : member.status.replace(/_/g, " ")}
                      </span>
                    </td>

                    <td className="py-4 px-4 font-mono text-[11px] font-extrabold text-royal">
                      {member.sectorCityId}.city
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          member.verificationStatus === "VERIFIED"
                            ? "text-emerald-700"
                            : member.verificationStatus === "PENDING"
                            ? "text-amber-700"
                            : "text-rose-700"
                        }`}
                      >
                        {member.verificationStatus === "VERIFIED" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : member.verificationStatus === "PENDING" ? (
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-rose-600" />
                        )}
                        <span>
                          {member.verificationStatus === "ACTION_REQUIRED"
                            ? "Action Required"
                            : member.verificationStatus.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}
                        </span>
                      </span>
                    </td>

                    <td className="py-4 px-4 text-slate-500 font-medium text-[11px]">
                      {member.lastActivityAt}
                    </td>

                    <td className="py-4 px-5 text-right sticky right-0 bg-white/95 backdrop-blur-xs border-l border-slate-100 whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <a
                          href={`/companies/${member.companyId}?fromHub=true&returnTab=members&orgId=${encodeURIComponent(organization.id)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            handleOpenCompanyPage(member.companyId);
                          }}
                          className="px-2.5 py-1.5 bg-slate-900 hover:bg-royal text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                        >
                          <span>VIEW</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION FOOTER */}
        {queryResult.totalPages > 1 && (
          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            <span className="text-xs font-bold text-slate-600">
              Page {queryResult.page} of {queryResult.totalPages}
            </span>

            <button
              disabled={currentPage === queryResult.totalPages}
              onClick={() => setCurrentPage((p) => Math.min(queryResult.totalPages, p + 1))}
              className="px-3.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* REMOVE MEMBER CONFIRMATION MODAL */}
      {memberToRemove && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-rose-100 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Remove Member Company?
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Disconnect organization affiliation
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove{" "}
              <strong className="text-slate-900">{memberToRemove.companyName}</strong> from{" "}
              <strong className="text-slate-900">{organization.name}</strong>? Their organization
              affiliation will become unassigned (standalone) and all organization links/badges on
              their company pages will be removed.
            </p>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3">
              <div className="w-11 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-800 shrink-0 overflow-hidden">
                {memberToRemove.logo && memberToRemove.logo !== "/icon.png" ? (
                  <img
                    src={memberToRemove.logo}
                    alt={memberToRemove.companyName}
                    className="w-full h-full object-contain p-0.5"
                  />
                ) : (
                  (memberToRemove?.companyName || "CO").substring(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 truncate">
                  {memberToRemove.companyName}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {memberToRemove.legalName} • {memberToRemove.city}, {memberToRemove.country}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isRemovingMember}
                onClick={() => setMemberToRemove(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isRemovingMember}
                onClick={handleConfirmRemoveMember}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {isRemovingMember ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Removing...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove &amp; Unassign</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
