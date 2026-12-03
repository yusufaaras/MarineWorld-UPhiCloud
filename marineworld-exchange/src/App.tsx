/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Briefcase,
  Building2,
  Database,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { api, ApiError } from './lib/api';
import {
  fetchExchangeStateFromFirestore,
  saveExchangeStateToFirestore,
  type ExchangeUploadedReport,
} from './lib/firestoreRepository';
import {
  active,
  canWriteOperations,
  ensureUniqueIds,
  initCommercial,
  isAllowedTab,
  now,
  syncAccounts,
  norm,
} from './lib/domain';
import type {
  AppState,
  ModalState,
  SessionPayload,
  TabId,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardSections } from './components/DashboardSections';
import { EditorModal } from './components/EditorModal';
import { UsersSection } from './components/UsersSection';
import { ReportsModal } from './components/ReportsModal';
import { cls, CorporateFooter } from './components/ui';

interface NavItemConfig {
  id: TabId;
  label: string;
  subtitle: string;
  group: 'network' | 'os_finance' | 'admin';
  icon: React.ComponentType<{ className?: string }>;
  count?: (db: AppState) => number;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Özet',
    subtitle: 'Ekosistem, franchise alanları ve kapsam uyarıları özeti',
    group: 'network',
    icon: LayoutDashboard,
  },
  {
    id: 'ecosystems',
    label: 'Ekosistemler',
    subtitle: 'Markaya özel ve çok markalı global ekosistem merkezleri',
    group: 'network',
    icon: Globe,
    count: (db) => active(db?.ecosystems).length,
  },
  {
    id: 'areas',
    label: 'Firma & Franchise Alanları',
    subtitle: 'Ekosistem altındaki ayrı AI-native şirket ve franchise alanları',
    group: 'network',
    icon: Building2,
    count: (db) => active(db?.areas).length,
  },
  {
    id: 'firms',
    label: 'İşletmeciler',
    subtitle: 'Hukuki işletmeci firmalar ve kişiler',
    group: 'network',
    icon: Briefcase,
    count: (db) => active(db?.firms).length,
  },
  {
    id: 'private',
    label: 'Özel Yapılar',
    subtitle: 'Özel marka ekosistemleri ve bağımsız şirket kurulumları',
    group: 'network',
    icon: Layers,
    count: (db) =>
      active(db?.ecosystems).filter((x) => x?.model === 'private').length +
      active(db?.areas).filter((x) => x?.model === 'independent').length,
  },
  {
    id: 'os',
    label: 'OS Kurulum & Devir',
    subtitle: 'MarineWorld.City OS kayıt, setup ve devir takibi',
    group: 'os_finance',
    icon: Database,
  },
  {
    id: 'stock',
    label: 'OS Hesap Stoğu',
    subtitle: 'Hazır OS kurulum hesapları ve güvenli kasa referansları',
    group: 'os_finance',
    icon: KeyRound,
    count: (db) =>
      (db?.accounts || []).filter(
        (a) => !a?.archived && a?.status === 'Kullanılabilir'
      ).length,
  },
  {
    id: 'reports',
    label: 'Excel & CSV Raporları',
    subtitle: 'Firebase’e yüklenen raporlar ve içe aktarılan hesap listeleri',
    group: 'os_finance',
    icon: FileSpreadsheet,
  },
  {
    id: 'finance',
    label: 'OS Tahsilatları & Operatör Payı',
    subtitle: 'OS müşteri tahsilatları ve %30 ARGENTO operatör payı takibi',
    group: 'os_finance',
    icon: Receipt,
    count: (db) => (db?.sales || []).filter((s) => !s?.cancelled).length,
  },
  {
    id: 'settings',
    label: 'Ayarlar & Yedekleme',
    subtitle: 'Veri yedekleme, Excel aktarımı ve teknik alt gruplar',
    group: 'admin',
    icon: Settings,
  },
  {
    id: 'archive',
    label: 'Arşiv & Geçmiş',
    subtitle: 'Arşivlenen kayıtlar ve sunucu işlem geçmişi',
    group: 'admin',
    icon: Archive,
    count: (db) =>
      db.areas.filter((x) => x.archived).length +
      db.firms.filter((x) => x.archived).length +
      db.ecosystems.filter((x) => x.archived).length,
  },
  {
    id: 'users',
    label: 'Exchange Yetki & Üyeler',
    subtitle: 'Tek kullanımlık kayıt kodları ve kayıtlı Exchange operatörleri',
    group: 'admin',
    icon: ShieldCheck,
  },
];

const GROUP_TITLES: Record<NavItemConfig['group'], string> = {
  network: 'Ekosistem & Ağ',
  os_finance: 'OS & Finans',
  admin: 'Sistem & Yönetim',
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [activationToken, setActivationToken] = useState(() => {
    if (window.location.pathname === '/activate') {
      const hashToken = window.location.hash.slice(1);
      if (hashToken) {
        window.history.replaceState(null, '', '/activate');
        return hashToken;
      }
    }
    return '';
  });

  const [session, setSession] = useState<SessionPayload | null>(null);
  const [db, setDb] = useState<AppState | null>(null);
  const revisionRef = useRef<number>(1);
  const savingRef = useRef<boolean>(false);

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [lastSaveInfo, setLastSaveInfo] = useState(
    'Veriler güvenli sunucu oturumundan yüklendi.'
  );

  const [feedback, setFeedback] = useState<{
    text: string;
    isWarning: boolean;
  } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    message: string;
    onConfirm: () => void;
  }>({
    open: false,
    message: '',
    onConfirm: () => {},
  });

  const notify = useCallback((text: string, isWarning = false) => {
    setFeedback({ text, isWarning });
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 6000);
  }, []);

  const loadAuthenticatedWorkspace = useCallback(async () => {
    // 1. Fetch user session and database state from backend server or cloud session
    let meRes: SessionPayload | null = null;
    let stateRes: { revision: number; data: AppState } | null = null;
    try {
      [meRes, stateRes] = await Promise.all([api.getMe(), api.getState()]);
    } catch {
      // In static deployment or if backend server is not running on same origin
      const stored = localStorage.getItem('mx_cloud_session');
      if (stored) {
        try {
          meRes = JSON.parse(stored) as SessionPayload;
        } catch {}
      }
    }

    if (!meRes) {
      throw new ApiError(401, 'Oturum açmanız gerekiyor.');
    }

    revisionRef.current = stateRes?.revision || 1;
    setSession(meRes);

    // 1. Instant fallback from localStorage backup
    let activeState: AppState | null = stateRes?.data ? initCommercial(stateRes.data) : null;
    if (!activeState) {
      const localBackup = localStorage.getItem('mx_active_state_backup');
      if (localBackup) {
        try {
          const parsed = JSON.parse(localBackup);
          if (parsed && typeof parsed === 'object') {
            activeState = initCommercial(parsed);
          }
        } catch {}
      }
    }

    // 2. Safely check Cloud Firestore (primary cross-device persistence)
    try {
      const fsPromise = fetchExchangeStateFromFirestore();
      const fsState = await Promise.race([
        fsPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);
      if (fsState && fsState.data) {
        const fsTime = new Date(fsState.data.updatedAt || 0).getTime();
        const localTime = new Date(activeState?.updatedAt || 0).getTime();
        if (!activeState || fsTime >= localTime || (!activeState.accounts?.length && fsState.data.accounts?.length)) {
          activeState = initCommercial(fsState.data);
          revisionRef.current = fsState.revision || revisionRef.current;
          try {
            localStorage.setItem('mx_active_state_backup', JSON.stringify(activeState));
          } catch {}
        }
      }
    } catch (fsErr) {
      console.warn('Firestore load warning:', fsErr);
    }

    if (!activeState) {
      activeState = initCommercial(null);
    }

    setDb(activeState);
    if (activeState.ecosystems?.length >= 78) {
      void saveExchangeStateToFirestore(activeState, meRes?.user?.email || 'operator').catch(() => {});
    }
    setSetupRequired(false);
    setActivationToken('');
    if (window.location.pathname !== '/app') {
      window.history.replaceState(null, '', '/app');
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setBooting(true);
    try {
      // 3.5s timeout so booting screen can never freeze
      const statusPromise = api.getStatus();
      const status = await Promise.race([
        statusPromise,
        new Promise<{ setupRequired: boolean }>((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 3500)
        ),
      ]);

      setSetupRequired(status.setupRequired);
      if (status.setupRequired || activationToken) {
        setSession(null);
        setDb(null);
        return;
      }

      // Check if user is logged in
      await loadAuthenticatedWorkspace();
    } catch (err) {
      // 401 means not logged in -> AuthScreen is shown immediately
      setSession(null);
      setDb(null);
      if (!(err instanceof ApiError && err.status === 401)) {
        console.warn('Bootstrap note:', err instanceof Error ? err.message : String(err));
      }
    } finally {
      setBooting(false);
    }
  }, [activationToken, loadAuthenticatedWorkspace]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleSaveState = useCallback(
    async (nextDb: AppState, message: string) => {
      if (!session) return;
      if (savingRef.current) {
        notify('Önceki kayıt işlemi sürüyor. Güncel kayıt yüklenecek.', true);
        return;
      }
      savingRef.current = true;
      try {
        const prepared = structuredClone(initCommercial(nextDb));
        syncAccounts(prepared);
        ensureUniqueIds(prepared);
        prepared.updatedAt = now();

        let savedServer = false;
        try {
          const res = await api.putState(
            revisionRef.current,
            prepared,
            session.csrf
          );
          revisionRef.current = res.revision;
          savedServer = true;
        } catch (apiErr) {
          console.warn('Backend server putState bypassed/failed:', apiErr);
        }

        // Always persist to Cloud Firestore
        let savedFirestore = false;
        try {
          await saveExchangeStateToFirestore(prepared, session?.user?.email || 'operator');
          savedFirestore = true;
        } catch (fsErr) {
          console.warn('Firestore save warning:', fsErr);
        }

        setDb(prepared);
        try {
          localStorage.setItem('mx_active_state_backup', JSON.stringify(prepared));
        } catch {}
        const okMsg = savedFirestore
          ? `${message} · Cloud Firestore ve depoya kaydedildi.`
          : `${message} · Kaydedildi.`;
        setLastSaveInfo(okMsg);
        notify(okMsg, false);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setSession(null);
          setDb(null);
          window.history.replaceState(null, '', '/');
          return;
        }
        const errMsg = err instanceof Error ? err.message : 'İşlem başarısız.';
        try {
          const fresh = await api.getState();
          revisionRef.current = fresh.revision;
          setDb(initCommercial(fresh.data));
        } catch {
          // Keep current state if refresh fails
        }
        setLastSaveInfo(`Kayıt uygulanamadı: ${errMsg}`);
        notify(`Kayıt uygulanamadı: ${errMsg}`, true);
        throw err;
      } finally {
        savingRef.current = false;
      }
    },
    [session, notify]
  );

  const [reportsModalOpen, setReportsModalOpen] = useState(false);
  const [activeReportFilter, setActiveReportFilter] = useState<ExchangeUploadedReport | null>(null);

  const handleApplyReportToState = useCallback(
    async (nextDb: AppState, report: ExchangeUploadedReport) => {
      await handleSaveState(nextDb, `Rapor (${report.fileName}) başarıyla kaydedildi.`);
    },
    [handleSaveState]
  );

  const handleSelectReportFilter = useCallback(
    (report: ExchangeUploadedReport | null) => {
      setActiveReportFilter(report);
      if (report) {
        setActiveTab('stock');
        notify(`"${report.fileName}" raporundaki kayıtlar filtrelendi.`);
      }
    },
    [notify]
  );

  const displayedDb = useMemo(() => {
    if (!db) return null;
    if (!activeReportFilter) return db;

    const repAccounts = activeReportFilter.data?.accounts || [];
    const repFirms = activeReportFilter.data?.firms || [];
    const repAreas = activeReportFilter.data?.areas || [];

    const allowedEmails = new Set(
      [...(activeReportFilter.accountEmails || []), ...repAccounts.map((a) => a.email)].map((e) => norm(e))
    );
    let filteredAccounts = db.accounts.filter((a) => allowedEmails.has(norm(a.email)));

    // If active state doesn't have these accounts yet, use the snapshot accounts from the report!
    if (filteredAccounts.length === 0 && repAccounts.length > 0) {
      filteredAccounts = repAccounts;
    }

    const linkedFirmIds = new Set([
      ...filteredAccounts.map((a) => a.firmId).filter(Boolean),
      ...repFirms.map((f) => f.id),
    ]);
    const linkedAreaIds = new Set([
      ...filteredAccounts
        .map((a) => (a.target?.startsWith('area:') ? a.target.slice(5) : ''))
        .filter(Boolean),
      ...repAreas.map((ar) => ar.id),
    ]);

    let filteredFirms = db.firms.filter((f) => linkedFirmIds.has(f.id));
    if (filteredFirms.length === 0 && repFirms.length > 0) {
      filteredFirms = repFirms;
    }

    let filteredAreas = db.areas.filter(
      (ar) => linkedAreaIds.has(ar.id) || linkedFirmIds.has(ar.firmId)
    );
    if (filteredAreas.length === 0 && repAreas.length > 0) {
      filteredAreas = repAreas;
    }

    return {
      ...db,
      accounts: filteredAccounts,
      firms: filteredFirms,
      areas: filteredAreas,
    };
  }, [db, activeReportFilter]);

  const handleLogout = async () => {
    if (!session) return;
    try {
      await api.logout(session.csrf);
    } catch {
      // Clear local session regardless
    }
    localStorage.removeItem('mx_cloud_session');
    setSession(null);
    setDb(null);
    setModal(null);
    window.history.replaceState(null, '', '/');
  };

  const handleCopyText = useCallback(
    async (value: string) => {
      if (!value) {
        notify('Kopyalanacak bilgi yok.', true);
        return;
      }
      try {
        await navigator.clipboard.writeText(value);
        notify('Kopyalandı.');
      } catch {
        const ta = document.createElement('textarea');
        ta.value = value;
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        notify(
          ok
            ? 'Kopyalandı.'
            : 'Otomatik kopyalanamadı; metni seçip kopyalayın.',
          !ok
        );
      }
    },
    [notify]
  );

  const askConfirm = useCallback((message: string, onConfirm: () => void) => {
    setConfirmDialog({
      open: true,
      message,
      onConfirm: () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        onConfirm();
      },
    });
  }, []);

  const visibleNavItems = useMemo(() => {
    if (!session) return [];
    return NAV_ITEMS.filter((item) =>
      isAllowedTab(item.id, session.user.role, session.permissions)
    );
  }, [session]);

  useEffect(() => {
    if (
      session &&
      !isAllowedTab(activeTab, session.user.role, session.permissions)
    ) {
      setActiveTab('overview');
    }
  }, [session, activeTab]);

  if (booting) {
    return (
      <div className="min-h-screen bg-[#f6f8fa] text-[#182033] grid place-items-center p-6">
        <div className="bg-white border border-[#e0e5ec] border-t-[3px] border-t-[#10245f] rounded-[12px] px-7 py-5 text-[14px] text-[#657084]">
          Güvenli oturum doğrulanıyor…
        </div>
      </div>
    );
  }

  if (!session || !db || setupRequired || activationToken) {
    return (
      <AuthScreen
        setupRequired={setupRequired}
        activationToken={activationToken}
        onLoginSuccess={loadAuthenticatedWorkspace}
        onSwitchToLogin={() => {
          setSetupRequired(false);
          setActivationToken('');
          window.history.replaceState(null, '', '/');
        }}
      />
    );
  }

  const activeNavConfig =
    visibleNavItems.find((x) => x.id === activeTab) || visibleNavItems[0];
  const canOps = canWriteOperations(session.user.role);

  const navGroups: Array<NavItemConfig['group']> = [
    'network',
    'os_finance',
    'admin',
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#e0e5ec]">
      {/* Brand Lockup — locked to h-[80px] to align pixel-for-pixel with top header */}
      <div className="h-[80px] shrink-0 px-4 border-t-[3px] border-t-[#10245f] border-b border-[#e0e5ec] flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/logo.png"
            alt="ARGENTO logosu"
            className="w-11 h-11 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[9.5px] font-bold tracking-[0.13em] text-[#657084] uppercase leading-[1.2] truncate">
              ARGENTO DIGITAL MARINE CITY
            </div>
            <div className="text-[17px] font-bold tracking-[-0.03em] text-[#182033] leading-[1.2] mt-0.5 truncate">
              MARINE EXCHANGE
            </div>
            <div className="text-[11.5px] text-[#657084] leading-[1.25] truncate mt-0.5">
              Ekosistem ve dijital franchise
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Menüyü kapat"
          className="lg:hidden p-1.5 rounded-[6px] text-[#657084] hover:text-[#182033] hover:bg-[#f6f8fa] border border-transparent cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Yönetim bölümleri"
        className="flex-1 overflow-y-auto px-3 py-3.5 space-y-4"
      >
        {navGroups.map((grp) => {
          const items = visibleNavItems.filter((item) => item.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp}>
              <div className="px-2.5 mb-1.5 text-[10.5px] font-semibold tracking-[0.08em] uppercase text-[#657084]">
                {GROUP_TITLES[grp]}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isSelected = activeTab === item.id;
                  const countVal = item.count ? item.count(db) : undefined;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }}
                      aria-current={isSelected ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] text-left text-[13.5px] transition-colors cursor-pointer border ${
                        isSelected
                          ? 'bg-[#edf2f8] border-[#d5dfee] text-[#10245f] font-semibold'
                          : 'bg-transparent border-transparent text-[#182033] hover:bg-[#f6f8fa] hover:border-[#e0e5ec] font-normal'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-[#10245f]' : 'text-[#657084]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {countVal !== undefined && (
                        <span
                          className={`text-[11.5px] px-1.5 py-0.5 rounded-[5px] tabular-nums shrink-0 ${
                            isSelected
                              ? 'bg-white text-[#10245f] font-semibold'
                              : 'bg-[#edf1f6] text-[#657084]'
                          }`}
                        >
                          {countVal}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Sidebar Bottom Identity / Attribution */}
      <div className="px-4 py-3.5 border-t border-[#e0e5ec] bg-[#fafbfd] text-[11.5px] text-[#657084]">
        <div className="font-semibold text-[#10245f] tracking-[0.04em] text-[11px]">
          ARGENTO Digital Marine City
        </div>
        <div className="mt-0.5">
          Powered by{' '}
          <a
            href="https://marineworld.city"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#10245f] no-underline hover:underline"
          >
            MarineWorld.City | OS
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f8fa] text-[#182033] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[268px] shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#182033]/25"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-[276px] max-w-[86vw] h-full">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Right Column: Sticky Header + Main Content */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Header — locked to lg:h-[80px] with matching 3px top border and 1px bottom border */}
        <header className="sticky top-0 z-30 bg-white border-t-[3px] border-t-[#10245f] border-b border-[#e0e5ec] lg:h-[80px] shrink-0 px-4 sm:px-6 py-3 lg:py-0 flex items-center">
          <div className="w-full max-w-[1440px] mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
            {/* Left: Mobile Drawer Trigger + 3-tier Contextual Heading matching Sidebar Lockup */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Menüyü aç"
                className="lg:hidden p-2 rounded-[7px] border border-[#d8dfe8] bg-white text-[#182033] hover:border-[#91a1be] cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.1em] uppercase text-[#657084] leading-[1.2]">
                  <span>MARINE EXCHANGE</span>
                  <span>/</span>
                  <span className="text-[#10245f] truncate">
                    {activeNavConfig?.label}
                  </span>
                </div>
                <h1 className="text-[17.5px] font-bold tracking-[-0.02em] text-[#182033] leading-[1.2] mt-0.5 m-0 truncate">
                  {activeNavConfig?.label}
                </h1>
                <p className="hidden sm:block text-[11.5px] text-[#657084] leading-[1.25] mt-0.5 m-0 truncate">
                  {activeNavConfig?.subtitle}
                </p>
              </div>
            </div>

            {/* Right: Primary Quick Actions + User Session + Logout */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setReportsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[13px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer shadow-xs"
                title="Firebase üzerinde kayıtlı tüm Excel ve CSV raporlarını listeler"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span className="hidden sm:inline">Kayıtlı Raporlar</span>
                <span className="sm:hidden">Raporlar</span>
              </button>

              {canOps && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setModal({ kind: 'bulk' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[13px] font-semibold bg-[#10245f] text-white hover:bg-[#18307d] transition-colors cursor-pointer shadow-xs"
                    title="Yeni Excel veya CSV raporu yükle"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Rapor Yükle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal({ kind: 'firm' })}
                    className={cls.btn}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>İşletmeci firma</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal({ kind: 'area' })}
                    className={cls.btnPrimary}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Firma / franchise alanı</span>
                  </button>
                </div>
              )}

              <div className="hidden sm:block h-7 w-px bg-[#e0e5ec] mx-0.5 shrink-0" />

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="text-right hidden xl:block leading-tight">
                  <div className="text-[13px] font-semibold text-[#182033] whitespace-nowrap">
                    {session.user.name}{' '}
                    <span className="text-[11.5px] font-medium px-1.5 py-0.5 rounded-[5px] bg-[#edf1f6] text-[#10245f] ml-1">
                      {session.permissions.label}
                    </span>
                  </div>
                  <div className="text-[11.5px] text-[#657084] whitespace-nowrap">
                    {session.user.email}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title={`${session.user.name} (${session.permissions.label}) · Güvenli çıkış`}
                  className={cls.btn}
                >
                  <LogOut className="w-3.5 h-3.5 text-[#657084]" />
                  <span>Güvenli çıkış</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 py-5 sm:py-6">
          <div className="max-w-[1440px] mx-auto">
            {activeTab === 'users' ? (
              <UsersSection
                currentUser={session.user}
                csrf={session.csrf}
                onNotify={notify}
              />
            ) : (
              <DashboardSections
                tab={activeTab}
                db={displayedDb || db}
                role={session.user.role}
                permissions={session.permissions}
                lastSaveInfo={lastSaveInfo}
                operatorEmail={session.user.email}
                onOpenModal={(m) => setModal(m)}
                onSaveState={handleSaveState}
                onNotify={notify}
                onCopyText={(val) => void handleCopyText(val)}
                onAskConfirm={askConfirm}
                onOpenReportsModal={() => setReportsModalOpen(true)}
                activeReportName={activeReportFilter?.fileName}
                onClearReportFilter={() => setActiveReportFilter(null)}
                onSelectReportFilter={handleSelectReportFilter}
                selectedReportId={activeReportFilter?.id}
                onApplyReportToState={handleApplyReportToState}
              />
            )}

            <CorporateFooter />
          </div>
        </main>
      </div>

      {/* Sticky Feedback Banner */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-[440px] px-4 py-3 rounded-[9px] border text-[13.5px] shadow-[0_4px_20px_rgba(16,36,95,0.08)] flex items-start justify-between gap-3 ${
            feedback.isWarning
              ? 'bg-[#fff5df] text-[#865d15] border-[#eed7a1]'
              : 'bg-[#e8f5ee] text-[#14683d] border-[#c8e6d4]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Bildirimi kapat"
            className="text-current opacity-70 hover:opacity-100 bg-transparent border-0 p-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Entity Editor Modal */}
      <EditorModal
        modal={modal}
        db={db}
        canManageSecrets={session.permissions.secrets}
        operatorEmail={session.user.email}
        onClose={() => setModal(null)}
        onSaveState={handleSaveState}
        onCopyText={(val) => void handleCopyText(val)}
      />

      {/* Uploaded Reports Modal */}
      <ReportsModal
        open={reportsModalOpen}
        onClose={() => setReportsModalOpen(false)}
        db={db}
        operatorEmail={session.user.email}
        onApplyReportToState={handleApplyReportToState}
        onNotify={notify}
        selectedReportId={activeReportFilter?.id}
        onSelectReportFilter={handleSelectReportFilter}
      />

      {/* Confirmation Modal */}
      <ConfirmModal
        open={confirmDialog.open}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() =>
          setConfirmDialog((prev) => ({ ...prev, open: false }))
        }
      />
    </div>
  );
}
