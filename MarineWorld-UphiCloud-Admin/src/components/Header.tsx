import React from "react";
import {
  Search,
  Activity,
  Globe2,
  ChevronRight,
  Command,
  Bell,
  Sparkles,
  Shield,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { AdminUser } from "../types";
import type { AdminTab } from "./Sidebar";

interface HeaderProps {
  activeTab: AdminTab;
  currentUser: AdminUser;
  onOpenSearch: () => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
}

const TAB_TITLES: Record<AdminTab, string> = {
  telemetry: "Genel Bakış & Telemetri",
  companies: "Şirketler & Kurulum Paketleri",
  organizations: "Resmi Ekosistem Kuruluşları (Official Organizations)",
  ads: "Şehir Edisyonları & Reklam/Mülk Yönetimi",
  support: "Destek & İletişim Masası",
  audit: "Denetim İzi & Güvenlik Telemetrisi",
  users: "Kullanıcılar & Yetkilendirme",
  "email-users": "Mail Kullanıcıları & Studio",
  "help-desk": "Yardım Masası & Başvurular (Help Center)",
  "reserved-companies": "Rezerve Şirketler (Reserved Demo Accounts)",
  "reserved-collections": "Rezerve Şirket Koleksiyonları (Reserved Collections)",
  "exchange-codes": "Marine Exchange Yetki Kodları & Üye Yönetimi",
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  currentUser,
  onOpenSearch,
  isSidebarOpen,
  onToggleSidebar,
}) => {
  return (
    <header className="h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 select-none">
      {/* Left: Sidebar Toggle Button + Breadcrumb */}
      <div className="flex items-center gap-3 text-xs min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 -ml-1.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/70 shadow-xs transition-all cursor-pointer flex items-center justify-center shrink-0 focus:outline-none focus:ring-2 focus:ring-[#0070ba]/20"
          title={isSidebarOpen ? "Kenar Çubuğunu Kapat" : "Kenar Çubuğunu Aç"}
          aria-label={isSidebarOpen ? "Kenar Çubuğunu Kapat" : "Kenar Çubuğunu Aç"}
        >
          {isSidebarOpen ? (
            <PanelLeftClose className="w-4.5 h-4.5 text-slate-700" />
          ) : (
            <PanelLeftOpen className="w-4.5 h-4.5 text-[#0070ba]" />
          )}
        </button>

        <div className="hidden sm:flex items-center gap-2 truncate">
          <span className="text-slate-600 font-medium shrink-0">MarineWorld Yönetim</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-slate-900 font-bold tracking-tight truncate">
            {TAB_TITLES[activeTab] || "Konsol"}
          </span>
        </div>

        <div className="sm:hidden font-bold text-slate-900 text-sm truncate">
          {TAB_TITLES[activeTab] || "Konsol"}
        </div>
      </div>

      {/* Middle & Right telemetry / status & actions */}
      <div className="flex items-center gap-4">
        {/* Telemetry Status Badges matching Screenshot 2 */}
        <div className="hidden lg:flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            SLA: 99.98%
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200/80 font-bold">
            <Globe2 className="w-3 h-3 text-sky-600" />
            82 SEKTÖREL ŞEHİR AKTİF
          </span>
        </div>

        {/* Global Search Bar (⌘K) */}
        <button
          onClick={onOpenSearch}
          type="button"
          className="flex items-center gap-3 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 hover:border-slate-300 text-slate-500 hover:text-slate-800 text-xs transition-all cursor-pointer shadow-xs min-w-[220px]"
        >
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <span className="flex-1 text-left font-medium">Komut veya Şehir Ara...</span>
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-500 shadow-2xs font-semibold">
            ⌘K
          </kbd>
        </button>

        {/* User Pill in Header */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-700">
            CA
          </div>
          <div className="hidden sm:block text-left">
            <div className="text-xs font-bold text-slate-900 leading-tight">
              {currentUser.name}
            </div>
            <div className="text-[10px] font-bold text-amber-600 tracking-wider">
              {currentUser.role}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
