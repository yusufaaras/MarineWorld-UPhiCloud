import {
  LayoutGrid,
  Building2,
  Landmark,
  Megaphone,
  Headphones,
  ShieldCheck,
  Users,
  ExternalLink,
  LogOut,
  Sparkles,
  Layers,
  ChevronRight,
  Anchor,
  Mail,
  HelpCircle,
  KeyRound,
  FolderKanban,
  PanelLeftClose,
} from "lucide-react";
import type { AdminUser } from "../types";

export type AdminTab =
  | "telemetry"
  | "companies"
  | "organizations"
  | "ads"
  | "support"
  | "audit"
  | "users"
  | "email-users"
  | "help-desk"
  | "reserved-companies"
  | "reserved-collections"
  | "exchange-codes";

interface SidebarProps {
  activeTab: AdminTab;
  setActiveTab: (tab: AdminTab) => void;
  currentUser: AdminUser;
  onLogout: () => void;
  pendingCounts?: {
    companies?: number;
    ads?: number;
    support?: number;
    helpRequests?: number;
    reservedCount?: number;
  };
  isOpen: boolean;
  onToggle: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  onLogout,
  pendingCounts = { companies: 1, ads: 2, support: 1, helpRequests: 0, reservedCount: 0 },
  isOpen,
  onToggle,
}) => {
  const publicPortalUrl = import.meta.env.VITE_PUBLIC_PORTAL_URL || "https://marineworld.city";
  const studioUrl = import.meta.env.VITE_STUDIO_URL || "https://marineworld.city/studio";

  const navigationItems = [
    {
      id: "telemetry" as AdminTab,
      label: "Genel Bakış & Telemetri",
      icon: LayoutGrid,
    },
    {
      id: "companies" as AdminTab,
      label: "Şirketler & Kurulum Paketleri",
      icon: Building2,
      badge: (pendingCounts.companies ?? 1).toString(),
      badgeColor: "bg-amber-100 text-amber-800 border-amber-300 font-bold",
    },
    {
      id: "reserved-companies" as AdminTab,
      label: "Rezerve Şirketler",
      icon: KeyRound,
      badge: (pendingCounts.reservedCount ?? 0) > 0 ? (pendingCounts.reservedCount ?? 0).toString() : "Demo",
      badgeColor: "bg-amber-100 text-amber-900 border-amber-300 font-bold",
    },
    {
      id: "reserved-collections" as AdminTab,
      label: "Rezerve Koleksiyonlar",
      icon: FolderKanban,
      badge: "Grup",
      badgeColor: "bg-cyan-100 text-cyan-900 border-cyan-300 font-bold",
    },
    {
      id: "organizations" as AdminTab,
      label: "Resmi Ekosistem Kuruluşları",
      icon: Landmark,
      badge: "Özel",
      badgeColor: "bg-purple-100 text-purple-700 border-purple-200 font-bold",
    },
    {
      id: "ads" as AdminTab,
      label: "Sektörel Şehir Reklamları",
      icon: Megaphone,
      badge: (pendingCounts.ads ?? 2).toString(),
      badgeColor: "bg-sky-100 text-sky-800 border-sky-300 font-bold",
    },
    {
      id: "support" as AdminTab,
      label: "Destek & İletişim Masası",
      icon: Headphones,
      badge: (pendingCounts.support ?? 1).toString(),
      badgeColor: "bg-rose-100 text-rose-700 border-rose-200 font-bold",
    },
    {
      id: "help-desk" as AdminTab,
      label: "Yardım Masası & Başvurular",
      icon: HelpCircle,
      badge: (pendingCounts.helpRequests ?? 0) > 0 ? (pendingCounts.helpRequests ?? 0).toString() : undefined,
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-300 font-bold",
    },
    {
      id: "audit" as AdminTab,
      label: "Denetim İzi & Güvenlik",
      icon: ShieldCheck,
      badge: "Kayıt",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200 font-bold",
    },
    {
      id: "users" as AdminTab,
      label: "Kullanıcılar & Yetkiler",
      icon: Users,
    },
    {
      id: "exchange-codes" as AdminTab,
      label: "Marine Exchange Yetki Kodları",
      icon: KeyRound,
      badge: "Exchange",
      badgeColor: "bg-indigo-100 text-indigo-900 border-indigo-300 font-bold",
    },
    {
      id: "email-users" as AdminTab,
      label: "Mail Kullanıcıları & Studio",
      icon: Mail,
      badge: "Ekip",
      badgeColor: "bg-cyan-100 text-cyan-900 border-cyan-300 font-bold",
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onToggle}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 z-40 lg:z-30 h-screen bg-white border-r border-slate-200/80 flex flex-col justify-between shrink-0 select-none transition-all duration-300 ease-in-out ${
          isOpen
            ? "w-64 translate-x-0 shadow-xl lg:shadow-none"
            : "-translate-x-full lg:translate-x-0 lg:w-0 lg:border-r-0 overflow-hidden pointer-events-none opacity-0"
        }`}
      >
        <div
          className={`w-64 flex flex-col justify-between h-full transition-opacity duration-200 ${
            isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {/* Top Brand Header */}
          <div>
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#0a2540] to-[#0070ba] flex items-center justify-center text-white shadow-sm font-black text-base shrink-0">
                  MW
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-extrabold text-slate-900 tracking-tight leading-tight truncate">
                    MarineWorld.City
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 tracking-wider flex items-center gap-1 uppercase">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    YÖNETİM KONSOLU
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggle}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 ml-2"
                title="Kenar Çubuğunu Kapat"
                aria-label="Kenar Çubuğunu Kapat"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            </div>

            {/* Modules Navigation */}
            <div className="p-3 space-y-6 overflow-y-auto max-h-[calc(100vh-170px)]">
              <div>
                <div className="px-3 mb-2 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                  YÖNETİM MODÜLLERİ
                </div>
                <nav className="space-y-1">
                  {navigationItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          if (typeof window !== "undefined" && window.innerWidth < 1024) {
                            onToggle();
                          }
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          isActive
                            ? "bg-[#0a2540] text-white shadow-sm"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? "text-white" : "text-slate-400"
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>

                        {item.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] border shrink-0 ${
                              isActive ? "bg-white/20 text-white border-white/30" : item.badgeColor
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Ecosystem Platform External Links */}
              <div>
                <div className="px-3 mb-2 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                  ECOSYSTEM PLATFORM
                </div>
                <div className="space-y-1">
                  <a
                    href={publicPortalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Anchor className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
                      <span>Public Portal</span>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600" />
                  </a>

                  <a
                    href={studioUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Building2 className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
                      <span>Company Studio</span>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom User Profile Card matching screenshot */}
          <div className="p-3 border-t border-slate-100 bg-slate-50/60">
            <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-700 shrink-0">
                  CA
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                    {currentUser.role}
                  </div>
                </div>
              </div>

              <button
                onClick={onLogout}
                title="Çıkış Yap"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
