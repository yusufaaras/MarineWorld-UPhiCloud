import React, { useState, useEffect, useRef } from "react";
import { ArrowLeft, Building2, Newspaper } from "lucide-react";
import {
  getEcosystemOrganizationById,
  getEcosystemOrganizationByIdAsync,
  getOrganizationForUser,
  isUserAuthorizedForEcosystemOrg,
  getEcosystemMembers,
  getEcosystemFunnelMetrics,
  subscribeEcosystemOrganizationsRegistry,
  syncOrganizationMembersFromFirestore,
  syncOrganizationPublicationsFromFirestore,
  getEcosystemSessionToken,
  clearEcosystemSessionToken,
  saveEcosystemSessionToken,
  type EcosystemOrganizationSummary,
} from "@/lib/services/ecosystemOrganizationService";
import {
  getCurrentAuthSession,
  setCurrentAuthSession,
  signOutCurrentUser,
  subscribeAuthState,
} from "@/lib/services/securityService";
import {
  getActiveOrganizationContext,
  setActiveOrganizationContext,
  isCompanyAccount,
  isEcosystemAccount,
} from "@/lib/services/accessContextService";
import type { OrganizationEntityType } from "@/lib/types";

import { EcosystemSidebar, type EcosystemNavTab } from "@/components/ecosystem/EcosystemSidebar";
import { EcosystemHeaderMobile } from "@/components/ecosystem/EcosystemHeaderMobile";
import { EcosystemEntryPage } from "@/components/ecosystem/EcosystemEntryPage";
import { EcosystemInviteModal } from "@/components/ecosystem/EcosystemInviteModal";

import { EcosystemOverviewView } from "@/components/ecosystem/views/EcosystemOverviewView";
import { EcosystemMembersView } from "@/components/ecosystem/views/EcosystemMembersView";
import { EcosystemEnrollmentView } from "@/components/ecosystem/views/EcosystemEnrollmentView";
import { EcosystemVerificationView } from "@/components/ecosystem/views/EcosystemVerificationView";
import { EcosystemIntelligenceView } from "@/components/ecosystem/views/EcosystemIntelligenceView";
import { EcosystemInsightsView } from "@/components/ecosystem/views/EcosystemInsightsView";
import { EcosystemReportsView } from "@/components/ecosystem/views/EcosystemReportsView";
import { EcosystemNewsView } from "@/components/ecosystem/views/EcosystemNewsView";
import { EcosystemIdentityView } from "@/components/ecosystem/views/EcosystemIdentityView";
import { EcosystemSettingsView } from "@/components/ecosystem/views/EcosystemSettingsView";
import { ErrorBoundary } from "@/components/foundation/ErrorBoundary";

interface EcosystemOrganizationPageProps {
  onNavigate?: (path: string) => void;
}

export function EcosystemOrganizationPage({ onNavigate }: EcosystemOrganizationPageProps) {
  const navigateTo = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  // Extract initial tab from URL search query if available (e.g. ?tab=members)
  const getTabFromUrl = (): EcosystemNavTab => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab") as EcosystemNavTab;
    const validTabs: EcosystemNavTab[] = [
      "overview",
      "members",
      "enrollment",
      "verification",
      "ecosystem",
      "insights",
      "reports",
      "news",
      "identity",
      "settings",
    ];
    return validTabs.includes(tabParam) ? tabParam : "overview";
  };

  const resolveInitialActiveOrg = (): EcosystemOrganizationSummary | null => {
    if (typeof window !== "undefined") {
      const cleanPath = window.location.pathname.replace(/\/$/, "");
      const params = new URLSearchParams(window.location.search);
      const forceCreate =
        cleanPath === "/ecosystem/onboarding" ||
        params.get("mode") === "create" ||
        params.get("flow") === "create" ||
        Boolean(params.get("eco_stripe_status"));
      if (forceCreate) return null;
    }

    const currentAuth = getCurrentAuthSession();
    const sessionToken = getEcosystemSessionToken();
    let targetOrgId: string | null = null;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      targetOrgId = params.get("orgId") || params.get("org");
    }

    if (sessionToken && sessionToken.organizationId) {
      const candidateId = targetOrgId || sessionToken.organizationId;
      const tokMatchesTarget =
        !targetOrgId ||
        sessionToken.organizationId.toLowerCase() === targetOrgId.toLowerCase() ||
        Boolean(sessionToken.organizationSlug && sessionToken.organizationSlug.toLowerCase() === targetOrgId.toLowerCase());

      if (tokMatchesTarget) {
        const tokenOrg =
          getEcosystemOrganizationById(candidateId) ||
          getEcosystemOrganizationById(sessionToken.organizationId) ||
          sessionToken.organizationSnapshot ||
          null;
        if (tokenOrg) {
          return tokenOrg;
        }
      }
    }

    if (!sessionToken?.organizationId && currentAuth.uid && isCompanyAccount(currentAuth) && !isEcosystemAccount(currentAuth)) {
      return null;
    }

    return null;
  };

  const [activeTab, setActiveTab] = useState<EcosystemNavTab>(getTabFromUrl());
  const [activeOrg, setActiveOrg] = useState<EcosystemOrganizationSummary | null>(resolveInitialActiveOrg);
  const activeOrgRef = useRef<EcosystemOrganizationSummary | null>(activeOrg);
  activeOrgRef.current = activeOrg;
  const [requestedOrg, setRequestedOrg] = useState<EcosystemOrganizationSummary | null>(null);
  const [hasExplicitTargetOrgParam, setHasExplicitTargetOrgParam] = useState<boolean>(false);
  const [isCreateOnboardingRoute, setIsCreateOnboardingRoute] = useState<boolean>(false);
  const [inviteModalOpen, setInviteModalOpen] = useState<boolean>(false);

  // Resolve active ecosystem organization context strictly by persisted token & authenticated tenant
  const refreshContext = () => {
    let currentAuth = getCurrentAuthSession();
    const sessionToken = getEcosystemSessionToken();
    if (!sessionToken?.organizationId && currentAuth.uid && isCompanyAccount(currentAuth) && !isEcosystemAccount(currentAuth)) {
      setHasExplicitTargetOrgParam(false);
      setRequestedOrg(null);
      setActiveOrg(null);
      return;
    }
    let targetOrgId: string | null = null;
    let forceCreateFlow = false;

    if (typeof window !== "undefined") {
      const cleanPath = window.location.pathname.replace(/\/$/, "");
      const params = new URLSearchParams(window.location.search);
      targetOrgId = params.get("orgId") || params.get("org");
      forceCreateFlow =
        cleanPath === "/ecosystem/onboarding" ||
        params.get("mode") === "create" ||
        params.get("flow") === "create" ||
        Boolean(params.get("eco_stripe_status"));
    }

    setIsCreateOnboardingRoute(forceCreateFlow);

    if (forceCreateFlow) {
      setHasExplicitTargetOrgParam(false);
      setRequestedOrg(null);
      setActiveOrg(null);
      return;
    }

    // 1. If an organization is ALREADY active in React state (read via ref to avoid stale closure):
    // When the user navigates between sidebar tabs, activeOrg must NEVER be wiped to null!
    const currentActiveOrg = activeOrgRef.current;
    if (currentActiveOrg) {
      const matchesTarget =
        !targetOrgId ||
        currentActiveOrg.id.toLowerCase() === targetOrgId.toLowerCase() ||
        Boolean(currentActiveOrg.slug && currentActiveOrg.slug.toLowerCase() === targetOrgId.toLowerCase());

      if (matchesTarget) {
        if (!sessionToken || sessionToken.organizationId.toLowerCase() !== currentActiveOrg.id.toLowerCase()) {
          const userId = currentAuth.uid || `usr-eco-${currentActiveOrg.slug || currentActiveOrg.id}`;
          const email =
            currentAuth.email ||
            currentActiveOrg.officialContactEmail ||
            (currentActiveOrg as any).setupEmail ||
            "ecosystem@mw.city";
          saveEcosystemSessionToken(currentActiveOrg, userId, email);
        }
        setHasExplicitTargetOrgParam(false);
        setRequestedOrg(null);
        return;
      }
    }

    // 2. Strict check: If an explicit targetOrgId is in the URL, verify access strictly for THAT org.
    // NEVER fall back to a different previously-signed-in organization!
    if (targetOrgId) {
      const explicitOrg =
        getEcosystemOrganizationById(targetOrgId) ||
        (sessionToken &&
        ((sessionToken.organizationId && sessionToken.organizationId.toLowerCase() === targetOrgId.toLowerCase()) ||
          Boolean(sessionToken.organizationSlug && sessionToken.organizationSlug.toLowerCase() === targetOrgId.toLowerCase()))
          ? sessionToken.organizationSnapshot
          : null) ||
        null;

      if (explicitOrg) {
        const isAuth = sessionToken
          ? isUserAuthorizedForEcosystemOrg(currentAuth, explicitOrg)
          : false;

        const matchesSession =
          Boolean(sessionToken && (
            (sessionToken.organizationId && sessionToken.organizationId.toLowerCase() === explicitOrg.id.toLowerCase()) ||
            (sessionToken.organizationSlug && (explicitOrg.slug || explicitOrg.id) && sessionToken.organizationSlug.toLowerCase() === (explicitOrg.slug || explicitOrg.id).toLowerCase())
          ));

        if (isAuth || matchesSession) {
          setHasExplicitTargetOrgParam(false);
          setRequestedOrg(null);
          setActiveOrg(explicitOrg);
          return;
        }
      } else {
        // Hydrate requested org from Firestore so the Sign-In card displays the exact target org name
        getEcosystemOrganizationByIdAsync(targetOrgId).then((fetchedOrg) => {
          if (fetchedOrg && !activeOrgRef.current) {
            setRequestedOrg(fetchedOrg);
          }
        }).catch(() => { });
      }

      setHasExplicitTargetOrgParam(true);
      setRequestedOrg(explicitOrg);
      setActiveOrg(null);
      return;
    }

    // Primary source of truth: Active Ecosystem Session Token (issued only after verified sign-in or paid registration)
    if (sessionToken && sessionToken.organizationId) {
      const tokenOrg =
        getEcosystemOrganizationById(sessionToken.organizationId) ||
        sessionToken.organizationSnapshot ||
        null;

      if (tokenOrg) {
        if (!currentAuth.uid || currentAuth.uid !== sessionToken.userId) {
          currentAuth = {
            uid: sessionToken.userId || `usr-eco-${tokenOrg.slug || tokenOrg.id}`,
            email: sessionToken.email || tokenOrg.officialContactEmail || (tokenOrg as any).setupEmail || "ecosystem@mw.city",
            displayName: sessionToken.displayName || tokenOrg.principalAuthorityName || tokenOrg.name,
            emailVerified: true,
            isDevelopmentSession: true,
          };
          setCurrentAuthSession(currentAuth);
          setActiveOrganizationContext(currentAuth.uid, tokenOrg.id);
        }

        setActiveOrg(tokenOrg);
        setHasExplicitTargetOrgParam(false);
        setRequestedOrg(null);
        return;
      }
    }

    setHasExplicitTargetOrgParam(false);
    setRequestedOrg(null);
    setActiveOrg(null);
  };

  useEffect(() => {
    refreshContext();

    // Sync latest organization & member records from Firestore using the active/token organizationId
    // ONLY when it matches the URL target (prevents async flash overriding a different org's Sign-In page)
    const sessionToken = getEcosystemSessionToken();
    const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const urlOrgParam = (urlParams?.get("orgId") || urlParams?.get("org") || "").trim().toLowerCase();
    const targetId = activeOrgRef.current?.id || sessionToken?.organizationId;
    const urlMatchesToken =
      !urlOrgParam ||
      (sessionToken?.organizationId && sessionToken.organizationId.toLowerCase() === urlOrgParam) ||
      (sessionToken?.organizationSlug && sessionToken.organizationSlug.toLowerCase() === urlOrgParam);

    if (targetId && urlMatchesToken) {
      getEcosystemOrganizationByIdAsync(targetId).then((freshOrg) => {
        if (freshOrg) {
          const tok = getEcosystemSessionToken();
          if (tok && tok.organizationId.toLowerCase() === freshOrg.id.toLowerCase()) {
            saveEcosystemSessionToken(freshOrg, tok.userId, tok.email);
            setActiveOrg(freshOrg);
          }
        }
      });
      syncOrganizationMembersFromFirestore(targetId).catch(() => { });
      syncOrganizationPublicationsFromFirestore(targetId).catch(() => { });
    }

    const unsubAuth = subscribeAuthState(() => {
      refreshContext();
    });
    const unsubOrgs = subscribeEcosystemOrganizationsRegistry(() => {
      refreshContext();
    });
    return () => {
      unsubAuth();
      unsubOrgs();
    };
  }, []);

  // Normalize URL orgId parameter from numeric/org-* ID to human-readable clean slug
  useEffect(() => {
    if (typeof window !== "undefined" && activeOrg?.slug && !activeOrg.slug.startsWith("org-")) {
      const params = new URLSearchParams(window.location.search);
      const currentOrgId = params.get("orgId") || params.get("org");
      if (currentOrgId && (currentOrgId.startsWith("org-") || /^\d+$/.test(currentOrgId)) && activeOrg.slug !== currentOrgId) {
        params.set("orgId", activeOrg.slug);
        window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
      }
    }
  }, [activeOrg?.slug]);

  const handleTabChange = (tab: EcosystemNavTab) => {
    setActiveTab(tab);
    const targetOrgId =
      activeOrg?.slug && !activeOrg.slug.startsWith("org-")
        ? activeOrg.slug
        : activeOrg?.id ||
          getEcosystemSessionToken()?.organizationSlug ||
          getEcosystemSessionToken()?.organizationId;
    const orgQuery = targetOrgId ? `&orgId=${encodeURIComponent(targetOrgId)}` : "";
    window.history.pushState({}, "", `/ecosystem/dashboard?tab=${tab}${orgQuery}`);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  };

  const handleSignOut = () => {
    clearEcosystemSessionToken();
    signOutCurrentUser();
    setActiveOrg(null);
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/ecosystem");
    }
  };

  const handleAuthSuccess = (org: EcosystemOrganizationSummary) => {
    const currentAuth = getCurrentAuthSession();
    const userId = currentAuth.uid || `usr-eco-${org.slug || org.id}`;
    const email = currentAuth.email || org.officialContactEmail;
    saveEcosystemSessionToken(org, userId, email);
    setHasExplicitTargetOrgParam(false);
    setRequestedOrg(null);
    setActiveOrg(org);
    const targetSlug = org.slug && !org.slug.startsWith("org-") ? org.slug : org.id;
    if (typeof window !== "undefined") {
      window.history.replaceState(
        {},
        "",
        `/ecosystem/dashboard?tab=${activeTab}&orgId=${encodeURIComponent(targetSlug)}`
      );
    }
  };

  // IF NO ACTIVE AUTHENTICATED ECOSYSTEM HUB TENANT -> RENDER ENTRY / ONBOARDING PAGE
  if (!activeOrg) {
    return (
      <EcosystemEntryPage
        onSuccess={handleAuthSuccess}
        onNavigateUrl={navigateTo}
        initialFlowState={
          isCreateOnboardingRoute
            ? "CREATE_ORG"
            : hasExplicitTargetOrgParam
              ? "SIGN_IN"
              : "LANDING"
        }
        targetOrganization={requestedOrg}
      />
    );
  }

  const members = getEcosystemMembers(activeOrg.id);
  const funnelMetrics = getEcosystemFunnelMetrics(activeOrg.id);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col lg:flex-row antialiased">
      {/* DESKTOP PERSISTENT NAVIGATION SIDEBAR */}
      <div className="hidden lg:block">
        <EcosystemSidebar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          organization={activeOrg}
          onSignOut={handleSignOut}
          onNavigate={navigateTo}
        />
      </div>

      {/* MOBILE COLLAPSIBLE NAVIGATION HEADER */}
      <EcosystemHeaderMobile
        activeTab={activeTab}
        onTabChange={handleTabChange}
        organization={activeOrg}
        onSignOut={handleSignOut}
        onNavigate={navigateTo}
      />

      {/* MAIN HUB WORKSPACE CONTENT */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-10 max-w-7xl mx-auto w-full">
        {/* STUDIO RETURN BANNER */}
        <div className="mb-6 p-3 px-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {activeOrg.logoUrl || activeOrg.logo ? (
              <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={activeOrg.logoUrl || activeOrg.logo}
                  alt={activeOrg.name}
                  className="w-full h-full object-contain p-0.5"
                />
              </div>
            ) : (
              <span className="p-1.5 rounded-lg bg-royal/10 text-royal">
                <Building2 className="w-4 h-4" />
              </span>
            )}
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                {activeOrg.name} — Official Ecosystem Hub Portal
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Center: {activeOrg.country || "Global"} • Code: {activeOrg.enrollmentCode}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleTabChange("news")}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition shadow-2xs shrink-0 cursor-pointer ${
                activeTab === "news"
                  ? "bg-slate-900 text-white"
                  : "bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200"
              }`}
            >
              <Newspaper className="w-3.5 h-3.5 text-teal-500" />
              <span>New News</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo(`/companies/${activeOrg.slug}`)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 transition shadow-2xs shrink-0 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-royal" />
              <span>View Public Profile</span>
            </button>
          </div>
        </div>

        <ErrorBoundary fallbackTitle="Ecosystem Dashboard Module Recovery" onReset={refreshContext}>
          {activeTab === "overview" && (
            <EcosystemOverviewView
              organization={activeOrg}
              funnelMetrics={funnelMetrics}
              recentMembers={members}
              onNavigateTab={handleTabChange}
              onNavigateUrl={navigateTo}
              onInviteModalOpen={() => setInviteModalOpen(true)}
            />
          )}

          {activeTab === "members" && (
            <EcosystemMembersView
              organization={activeOrg}
              onNavigateUrl={navigateTo}
              onInviteModalOpen={() => setInviteModalOpen(true)}
            />
          )}

          {activeTab === "enrollment" && (
            <EcosystemEnrollmentView
              organization={activeOrg}
              funnelMetrics={funnelMetrics}
              onInviteModalOpen={() => setInviteModalOpen(true)}
            />
          )}

          {activeTab === "verification" && (
            <EcosystemVerificationView
              organization={activeOrg}
              members={members}
              onNavigateUrl={navigateTo}
            />
          )}

          {activeTab === "ecosystem" && (
            <EcosystemIntelligenceView
              organization={activeOrg}
              members={members}
              onNavigateTab={(tab) => handleTabChange(tab)}
            />
          )}

          {activeTab === "insights" && (
            <EcosystemInsightsView
              organization={activeOrg}
              onNavigateUrl={navigateTo}
            />
          )}

          {activeTab === "reports" && (
            <EcosystemReportsView
              organization={activeOrg}
              members={members}
            />
          )}

          {activeTab === "news" && (
            <EcosystemNewsView
              organization={activeOrg}
              onOrganizationUpdated={(updated) => {
                const tok = getEcosystemSessionToken();
                if (tok) {
                  saveEcosystemSessionToken(updated, tok.userId, tok.email);
                }
                setActiveOrg({ ...updated });
              }}
            />
          )}

          {activeTab === "identity" && (
            <EcosystemIdentityView
              organization={activeOrg}
              onNavigateUrl={navigateTo}
              onOrganizationUpdated={(updated) => {
                const tok = getEcosystemSessionToken();
                if (tok) {
                  saveEcosystemSessionToken(updated, tok.userId, tok.email);
                }
                setActiveOrg({ ...updated });
              }}
            />
          )}

          {activeTab === "settings" && (
            <EcosystemSettingsView
              organization={activeOrg}
              onOrganizationUpdated={(updated) => {
                const tok = getEcosystemSessionToken();
                if (tok) {
                  saveEcosystemSessionToken(updated, tok.userId, tok.email);
                }
                setActiveOrg({ ...updated });
              }}
            />
          )}
        </ErrorBoundary>
      </main>

      {/* MODALS */}
      <EcosystemInviteModal
        isOpen={inviteModalOpen}
        organization={activeOrg}
        onClose={() => setInviteModalOpen(false)}
      />
    </div>
  );
}
