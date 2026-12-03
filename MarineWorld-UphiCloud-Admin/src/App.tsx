import React, { useState, useEffect } from "react";
import type {
  AdminUser,
  AdminCompanyRecord,
  OfficialOrganizationRecord,
  AdvertisementRecord,
  SupportMessageRecord,
  AuditEvent,
  TelemetryRevenueData,
  EmailStudioUser,
  EmailStudioCampaign,
  HelpRequest,
  ReservedCompany,
  ReservedCompanyCollection,
} from "./types";
import { getCurrentSession, clearSession } from "./services/authService";
import {
  initializeAdminData,
  subscribeCompanies,
  subscribeOrganizations,
  subscribeAdvertisements,
  subscribeSupportMessages,
  subscribeAuditLogs,
  subscribeAdminUsers,
  getTelemetryRevenue,
  getInitialCompanies,
  getInitialOrganizations,
  getInitialAdvertisements,
  getInitialSupportMessages,
  getInitialAuditLogs,
  getInitialAdminUsers,
  getInitialEmailStudioUsers,
  getInitialEmailStudioCampaigns,
  getInitialHelpRequests,
  getInitialReservedCompanies,
  getInitialReservedCollections,
  approveCompany,
  updateCompanyPackage,
  addOfficialOrganization,
  approveReservationIntentAndIssueOffer,
  declineReservationIntent,
  activateCommercialPropertyDirectly,
  suspendCommercialPropertyDirectly,
  releaseCommercialPropertyDirectly,
  replyToSupportMessage,
  updateSupportStatus,
  recordAuditEvent,
  addAdminUser,
  createManualAdvertisementIntent,
  subscribeEmailStudioUsers,
  addEmailStudioUser,
  updateEmailStudioUser,
  deleteEmailStudioUser,
  subscribeEmailStudioCampaigns,
  deleteEmailStudioCampaign,
  subscribeHelpRequests,
  updateHelpRequestStatus,
  deleteHelpRequest,
  subscribeReservedCompanies,
  createReservedCompany,
  deleteReservedCompany,
  subscribeReservedCollections,
  createReservedCollection,
  updateReservedCollection,
  deleteReservedCollection,
  addCompaniesToReservedCollection,
  removeCompanyFromReservedCollection,
} from "./services/firebaseService";

// Components
import { LoginScreen } from "./components/LoginScreen";
import { Sidebar, type AdminTab } from "./components/Sidebar";
import { Header } from "./components/Header";
import { CommandPaletteModal } from "./components/CommandPaletteModal";

// Pages
import { OverviewTelemetryPage } from "./pages/OverviewTelemetryPage";
import { CompaniesPackagesPage } from "./pages/CompaniesPackagesPage";
import { OfficialOrganizationsPage } from "./pages/OfficialOrganizationsPage";
import { CityAdsManagementPage } from "./pages/CityAdsManagementPage";
import { SupportDeskPage } from "./pages/SupportDeskPage";
import { AuditSecurityPage } from "./pages/AuditSecurityPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { EmailStudioUsersPage } from "./pages/EmailStudioUsersPage";
import { HelpDeskPage } from "./pages/HelpDeskPage";
import { ReservedCompaniesPage } from "./pages/ReservedCompaniesPage";
import { ReservedCompanyCollectionsPage } from "./pages/ReservedCompanyCollectionsPage";
import { MarineExchangeAccessCodesPage } from "./pages/MarineExchangeAccessCodesPage";

// Modals
import { TariffConfigModal } from "./modals/TariffConfigModal";
import { AddOrganizationModal } from "./modals/AddOrganizationModal";
import { AddAdPropertyModal } from "./modals/AddAdPropertyModal";
import { WebhookConsoleModal } from "./modals/WebhookConsoleModal";
import { CompanyDetailModal } from "./modals/CompanyDetailModal";

function getTabFromUrl(): AdminTab {
  if (typeof window === "undefined") return "telemetry";
  const path = window.location.pathname.toLowerCase().replace(/^\//, "");
  const hash = window.location.hash.toLowerCase().replace(/^#\/?/, "");
  const target = path || hash;

  if (target.includes("ad") || target.includes("city") || target.includes("editions")) return "ads";
  if (target.includes("compan")) return "companies";
  if (target.includes("org")) return "organizations";
  if (target.includes("supp")) return "support";
  if (target.includes("audit") || target.includes("log") || target.includes("sec")) return "audit";
  if (target.includes("email") || target.includes("mail")) return "email-users";
  if (target.includes("help") || target.includes("ticket") || target.includes("desk")) return "help-desk";
  if (target.includes("collect") || target.includes("koleksiyon")) return "reserved-collections";
  if (target.includes("reserved") || target.includes("demo") || target.includes("claim") || target.includes("rezerve")) return "reserved-companies";
  if (target.includes("exchange") || target.includes("yetki") || target.includes("kod")) return "exchange-codes";
  if (target.includes("user") || target.includes("team")) return "users";
  if (target.includes("telemet") || target.includes("overview") || target.includes("dash")) return "telemetry";

  const saved = localStorage.getItem("admin_active_tab") as AdminTab;
  if (saved && ["telemetry", "companies", "organizations", "ads", "support", "audit", "users", "email-users", "help-desk", "reserved-companies", "reserved-collections", "exchange-codes"].includes(saved)) {
    return saved;
  }
  return "telemetry";
}

function updateUrlForTab(tab: AdminTab) {
  if (typeof window === "undefined") return;
  const path = tab === "telemetry" ? "/" : `/${tab}`;
  if (window.location.pathname !== path) {
    window.history.pushState({ tab }, "", path);
  }
  localStorage.setItem("admin_active_tab", tab);
}

export function App() {
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(() => getCurrentSession());
  const [activeTab, setActiveTabState] = useState<AdminTab>(getTabFromUrl);

  // Left sidebar open/collapse toggle state with persistence
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("mw_admin_sidebar_open");
      if (saved !== null) return saved === "true";
      return typeof window !== "undefined" ? window.innerWidth >= 1024 : true;
    } catch {
      return true;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("mw_admin_sidebar_open", String(next));
      } catch { }
      return next;
    });
  };

  const setActiveTab = (tab: AdminTab) => {
    setActiveTabState(tab);
    updateUrlForTab(tab);
  };

  // Sync tab with Browser History back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const tab = getTabFromUrl();
      setActiveTabState(tab);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Live Firestore States with 0ms Instant Cache
  const [companies, setCompanies] = useState<AdminCompanyRecord[]>(getInitialCompanies);
  const [organizations, setOrganizations] = useState<OfficialOrganizationRecord[]>(getInitialOrganizations);
  const [advertisements, setAdvertisements] = useState<AdvertisementRecord[]>(getInitialAdvertisements);
  const [supportMessages, setSupportMessages] = useState<SupportMessageRecord[]>(getInitialSupportMessages);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>(getInitialAuditLogs);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>(getInitialAdminUsers);
  const [emailStudioUsers, setEmailStudioUsers] = useState<EmailStudioUser[]>(getInitialEmailStudioUsers);
  const [emailStudioCampaigns, setEmailStudioCampaigns] = useState<EmailStudioCampaign[]>(getInitialEmailStudioCampaigns);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>(getInitialHelpRequests);
  const [reservedCompanies, setReservedCompanies] = useState<ReservedCompany[]>(getInitialReservedCompanies);
  const [reservedCollections, setReservedCollections] = useState<ReservedCompanyCollection[]>(getInitialReservedCollections);
  const [telemetry, setTelemetry] = useState<TelemetryRevenueData>(getTelemetryRevenue);

  // Modal States
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTariffModalOpen, setIsTariffModalOpen] = useState(false);
  const [isAddOrgModalOpen, setIsAddOrgModalOpen] = useState(false);
  const [isAddAdModalOpen, setIsAddAdModalOpen] = useState(false);
  const [isWebhookModalOpen, setIsWebhookModalOpen] = useState(false);
  const [selectedCompanyForDetail, setSelectedCompanyForDetail] = useState<AdminCompanyRecord | null>(null);

  // Initialize Auth & Data Listeners
  useEffect(() => {
    const session = getCurrentSession();
    if (session) {
      setCurrentUser(session);
    }

    // Initialize firestore data & listeners
    initializeAdminData();

    const unsubComp = subscribeCompanies(setCompanies);
    const unsubOrgs = subscribeOrganizations(setOrganizations);
    const unsubAds = subscribeAdvertisements((ads) => {
      setAdvertisements(ads);
      setTelemetry(getTelemetryRevenue());
    });
    const unsubSupp = subscribeSupportMessages(setSupportMessages);
    const unsubAudit = subscribeAuditLogs(setAuditLogs);
    const unsubUsers = subscribeAdminUsers(setAdminUsers);
    const unsubEmailUsers = subscribeEmailStudioUsers(setEmailStudioUsers);
    const unsubEmailCampaigns = subscribeEmailStudioCampaigns(setEmailStudioCampaigns);
    const unsubHelp = subscribeHelpRequests(setHelpRequests);
    const unsubReserved = subscribeReservedCompanies(setReservedCompanies);
    const unsubCollections = subscribeReservedCollections(setReservedCollections);

    return () => {
      unsubComp();
      unsubOrgs();
      unsubAds();
      unsubSupp();
      unsubAudit();
      unsubUsers();
      unsubEmailUsers();
      unsubEmailCampaigns();
      unsubHelp();
      unsubReserved();
      unsubCollections();
    };
  }, []);

  const handleLogout = () => {
    clearSession();
    setCurrentUser(null);
  };

  // If user is not authenticated, show directly Login Screen matching Screenshot 1
  if (!currentUser) {
    return <LoginScreen onLoginSuccess={setCurrentUser} />;
  }

  // Pending items counts for badges in sidebar
  const pendingCounts = {
    companies: companies.filter((c) => c.operatingStatus === "ONAY_BEKLİYOR").length || 1,
    ads: advertisements.filter((a) => a.status === "İNCELEMEDE").length || 2,
    support: supportMessages.filter((m) => m.status === "OPEN").length || 1,
    helpRequests: helpRequests.filter((h) => h.status === "NEW").length,
    reservedCount: reservedCompanies.filter((c) => c.isReserved).length,
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex font-sans antialiased overflow-x-hidden">
      {/* Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        onLogout={handleLogout}
        pendingCounts={pendingCounts}
        isOpen={isSidebarOpen}
        onToggle={toggleSidebar}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        {/* Top Header */}
        <Header
          activeTab={activeTab}
          currentUser={currentUser}
          onOpenSearch={() => setIsSearchOpen(true)}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={toggleSidebar}
        />

        {/* Active Page View */}
        <main className="flex-1 pb-16">
          {activeTab === "telemetry" && (
            <OverviewTelemetryPage
              telemetry={telemetry}
              companies={companies}
              ads={advertisements}
              supportMessages={supportMessages}
              onNavigate={setActiveTab}
              onApproveCompany={approveCompany}
              onApproveAd={(id) => approveReservationIntentAndIssueOffer(id, currentUser.name)}
              onOpenWebhookModal={() => setIsWebhookModalOpen(true)}
              onOpenTariffModal={() => setIsTariffModalOpen(true)}
            />
          )}

          {activeTab === "companies" && (
            <CompaniesPackagesPage
              companies={companies}
              onApproveCompany={approveCompany}
              onOpenTariffModal={() => setIsTariffModalOpen(true)}
              onSelectCompany={(c) => setSelectedCompanyForDetail(c)}
            />
          )}

          {activeTab === "organizations" && (
            <OfficialOrganizationsPage
              organizations={organizations}
              onOpenAddModal={() => setIsAddOrgModalOpen(true)}
            />
          )}

          {activeTab === "ads" && (
            <CityAdsManagementPage
              ads={advertisements}
              onApproveAd={(id) => approveReservationIntentAndIssueOffer(id, currentUser.name)}
              onRejectAd={(id) => declineReservationIntent(id)}
              onPublishAd={(id) => activateCommercialPropertyDirectly(id, currentUser.name)}
              onSuspendAd={(id) => suspendCommercialPropertyDirectly(id, currentUser.name)}
              onReleaseAd={(id) => releaseCommercialPropertyDirectly(id, currentUser.name)}
              onOpenAddAdModal={() => setIsAddAdModalOpen(true)}
              onOpenTariffModal={() => setIsTariffModalOpen(true)}
            />
          )}

          {activeTab === "support" && (
            <SupportDeskPage
              messages={supportMessages}
              currentUser={currentUser}
              onReplyMessage={(id, text) => replyToSupportMessage(id, text, currentUser.name, currentUser.role)}
              onUpdateStatus={updateSupportStatus}
            />
          )}

          {activeTab === "audit" && (
            <AuditSecurityPage auditLogs={auditLogs} />
          )}

          {activeTab === "users" && (
            <AdminUsersPage
              users={adminUsers}
              onAddUser={addAdminUser}
            />
          )}

          {activeTab === "email-users" && (
            <EmailStudioUsersPage
              users={emailStudioUsers}
              campaigns={emailStudioCampaigns}
              onAddUser={addEmailStudioUser}
              onUpdateUser={updateEmailStudioUser}
              onDeleteUser={deleteEmailStudioUser}
              onDeleteCampaign={deleteEmailStudioCampaign}
            />
          )}

          {activeTab === "help-desk" && (
            <HelpDeskPage
              requests={helpRequests}
              onUpdateStatus={updateHelpRequestStatus}
              onDeleteRequest={deleteHelpRequest}
            />
          )}

          {activeTab === "reserved-companies" && (
            <ReservedCompaniesPage
              companies={reservedCompanies}
              collections={reservedCollections}
              onCreateCompany={createReservedCompany}
              onDeleteCompany={deleteReservedCompany}
              onAddToCollection={addCompaniesToReservedCollection}
              onNavigateToCollections={() => setActiveTab("reserved-collections")}
            />
          )}

          {activeTab === "reserved-collections" && (
            <ReservedCompanyCollectionsPage
              collections={reservedCollections}
              companies={reservedCompanies}
              onCreateCollection={createReservedCollection}
              onUpdateCollection={updateReservedCollection}
              onDeleteCollection={deleteReservedCollection}
              onAddCompaniesToCollection={addCompaniesToReservedCollection}
              onRemoveCompanyFromCollection={removeCompanyFromReservedCollection}
              onCreateCompany={createReservedCompany}
              onNavigateToReservedCompanies={() => setActiveTab("reserved-companies")}
            />
          )}

          {activeTab === "exchange-codes" && (
            <MarineExchangeAccessCodesPage currentUser={currentUser} />
          )}
        </main>
      </div>

      {/* Global Modals */}
      <CommandPaletteModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        companies={companies}
        organizations={organizations}
        ads={advertisements}
        onNavigate={setActiveTab}
      />

      <TariffConfigModal
        isOpen={isTariffModalOpen}
        onClose={() => setIsTariffModalOpen(false)}
        onSaveTariffs={() => {
          recordAuditEvent({
            eventType: "TARIFF_CHANGE",
            actorEmail: currentUser.email,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            actionSummary: "Sektörel Şehir Reklam ve Kurulum Paket tarifeleri güncellendi.",
            timestamp: new Date().toISOString(),
          });
        }}
      />

      <AddOrganizationModal
        isOpen={isAddOrgModalOpen}
        onClose={() => setIsAddOrgModalOpen(false)}
        onAddOrganization={addOfficialOrganization}
      />

      <AddAdPropertyModal
        isOpen={isAddAdModalOpen}
        onClose={() => setIsAddAdModalOpen(false)}
        onAddAd={async (newAd) => {
          try {
            await createManualAdvertisementIntent(newAd);
          } catch (err) {
            console.error("Failed to add ad property:", err);
          }
        }}
      />

      <WebhookConsoleModal
        isOpen={isWebhookModalOpen}
        onClose={() => setIsWebhookModalOpen(false)}
      />

      <CompanyDetailModal
        company={selectedCompanyForDetail}
        isOpen={!!selectedCompanyForDetail}
        onClose={() => setSelectedCompanyForDetail(null)}
        onUpdatePackage={updateCompanyPackage}
        onApproveCompany={approveCompany}
      />
    </div>
  );
}

export default App;
