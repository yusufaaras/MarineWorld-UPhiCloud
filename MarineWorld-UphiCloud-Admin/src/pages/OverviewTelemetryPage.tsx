import React from "react";
import {
  Activity,
  Layers,
  Building2,
  Megaphone,
  CreditCard,
  Cloud,
  Landmark,
  ArrowRight,
  CheckCircle2,
  Clock,
  ChevronRight,
  ExternalLink,
  Code2,
  Sparkles,
  Zap,
} from "lucide-react";
import type {
  AdminCompanyRecord,
  AdvertisementRecord,
  SupportMessageRecord,
  TelemetryRevenueData,
} from "../types";
import type { AdminTab } from "../components/Sidebar";

interface OverviewTelemetryPageProps {
  telemetry: TelemetryRevenueData;
  companies: AdminCompanyRecord[];
  ads: AdvertisementRecord[];
  supportMessages: SupportMessageRecord[];
  onNavigate: (tab: AdminTab) => void;
  onApproveCompany: (id: string) => void;
  onApproveAd: (id: string) => void;
  onOpenWebhookModal: () => void;
  onOpenTariffModal: () => void;
}

export const OverviewTelemetryPage: React.FC<OverviewTelemetryPageProps> = ({
  telemetry,
  companies,
  ads,
  supportMessages,
  onNavigate,
  onApproveCompany,
  onApproveAd,
  onOpenWebhookModal,
  onOpenTariffModal,
}) => {
  const pendingCompanies = companies.filter((c) => c.operatingStatus === "ONAY_BEKLİYOR");
  const pendingAds = ads.filter((a) => a.status === "İNCELEMEDE" || a.status === "ONAYLANDI");
  const recentMessages = supportMessages.slice(0, 3);

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner & Quick Actions matching Screenshot 2 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Ecosystem Operasyon & Yönetim Paneli
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            MarineWorld platformu genelindeki şirket kurulumları, paket gelirleri, reklam rezervasyonları ve destek talepleri.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onOpenWebhookModal}
            className="px-4 py-2.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <CreditCard className="w-4 h-4 text-purple-600" />
            <span>Canlı Hesapları & Webhook'ları Yönet</span>
          </button>

          <button
            onClick={() => onNavigate("companies")}
            className="px-5 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm hover:shadow"
          >
            <span>Şirketleri İncele</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Triple Revenue Stream Telemetry Card matching Screenshot 2 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 lg:p-7 space-y-6 relative overflow-hidden">
        {/* Card Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight uppercase">
                ÜÇLÜ GELİR KANALI TELEMETRİSİ (3 MULTI-CHANNEL REVENUE STREAMS)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 font-normal">
              Stripe abonelikleri, Google Cloud Marketplace lisansları ve Sektörel Şehir reklam satışlarından elde edilen canlı konsolide gelirler.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold tracking-tight">
              Yıllık Koşu Hacmi (ARR): <span className="font-extrabold">${telemetry.arrTotal.toLocaleString("tr-TR")} / yıl</span>
            </div>

            <button
              onClick={onOpenWebhookModal}
              className="px-3.5 py-1.5 rounded-lg bg-[#0b1324] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <Code2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Canlı Webhook Konsolu</span>
            </button>
          </div>
        </div>

        {/* 3 Revenue Stream Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-5">
          {/* 1. Stripe Subscriptions */}
          <div className="p-5 rounded-xl border border-purple-100 bg-purple-50/20 hover:border-purple-200 transition-all flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-purple-900">
                <CreditCard className="w-4 h-4 text-purple-600" />
                <span>1. STRIPE ABONELİKLERİ</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                {telemetry.stripe.status}
              </span>
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                ${telemetry.stripe.monthly.toLocaleString("tr-TR")}
                <span className="text-xs font-normal text-slate-500 ml-1">/ ay</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-purple-100/60">
              <span className="font-medium">{telemetry.stripe.activeSubscribers} Aktif Abone</span>
              <button
                onClick={onOpenTariffModal}
                className="font-bold text-slate-800 hover:text-purple-700 flex items-center gap-1 cursor-pointer"
              >
                Yapılandır <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 2. Google Cloud Marketplace */}
          <div className="p-5 rounded-xl border border-sky-100 bg-sky-50/20 hover:border-sky-200 transition-all flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
                <Cloud className="w-4 h-4 text-sky-600" />
                <span>2. GOOGLE CLOUD MARKETPLACE</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                {telemetry.gcpMarketplace.status}
              </span>
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                ${telemetry.gcpMarketplace.monthly.toLocaleString("tr-TR")}
                <span className="text-xs font-normal text-slate-500 ml-1">/ ay</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-sky-100/60">
              <span className="font-medium">{telemetry.gcpMarketplace.enterpriseLicenses} Kurumsal Lisans</span>
              <button
                onClick={onOpenTariffModal}
                className="font-bold text-slate-800 hover:text-sky-700 flex items-center gap-1 cursor-pointer"
              >
                Yapılandır <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3. Sector City Ads */}
          <div className="p-5 rounded-xl border border-amber-100 bg-amber-50/20 hover:border-amber-200 transition-all flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Megaphone className="w-4 h-4 text-amber-600" />
                <span>3. SEKTÖREL ŞEHİR REKLAMLARI</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                {telemetry.cityAds.status}
              </span>
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                ${telemetry.cityAds.monthly.toLocaleString("tr-TR")}
                <span className="text-xs font-normal text-slate-500 ml-1">/ ay</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-amber-100/60">
              <span className="font-medium">{telemetry.cityAds.activeContracts} Aktif Mülk Sözleşmesi</span>
              <button
                onClick={() => onNavigate("ads")}
                className="font-bold text-slate-800 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
              >
                Yapılandır <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Revenue Share Distribution Bar matching Screenshot 2 */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">
              Gelir Dağılım Payı (Konsolide ${telemetry.monthlyTotal.toLocaleString("tr-TR")} / ay)
            </span>
            <span className="text-slate-500 font-semibold font-mono">
              Stripe %{telemetry.stripe.sharePercentage} · GCP %{telemetry.gcpMarketplace.sharePercentage} · Reklam %{telemetry.cityAds.sharePercentage}
            </span>
          </div>

          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex shadow-inner">
            <div
              style={{ width: `${telemetry.stripe.sharePercentage}%` }}
              className="h-full bg-purple-600 transition-all duration-500"
              title={`Stripe %${telemetry.stripe.sharePercentage}`}
            />
            <div
              style={{ width: `${telemetry.gcpMarketplace.sharePercentage}%` }}
              className="h-full bg-sky-500 transition-all duration-500"
              title={`GCP %${telemetry.gcpMarketplace.sharePercentage}`}
            />
            <div
              style={{ width: `${telemetry.cityAds.sharePercentage}%` }}
              className="h-full bg-amber-500 transition-all duration-500"
              title={`Reklam %${telemetry.cityAds.sharePercentage}`}
            />
          </div>
        </div>
      </div>

      {/* Split Bottom Widgets matching Screenshot 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Left: Onay Bekleyen Şirket Kurulumları */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Onay Bekleyen Şirket Kurulumları
              </h3>
            </div>
            <button
              onClick={() => onNavigate("companies")}
              className="text-xs font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 cursor-pointer"
            >
              Tümünü Gör ({companies.length}) ↗
            </button>
          </div>

          <div className="space-y-3">
            {pendingCompanies.length > 0 ? (
              pendingCompanies.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 flex items-center justify-between gap-3 transition-all"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {c.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        {c.packageTier}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {c.sectorCityName} · {c.legalName || c.name}
                    </p>
                  </div>

                  <button
                    onClick={() => onApproveCompany(c.id)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Onayla</span>
                  </button>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                Tüm şirket kurulumları onaylandı ve aktif.
              </div>
            )}
          </div>
        </div>

        {/* Right: Sektörel Şehir Reklam Talepleri */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Sektörel Şehir Reklam Talepleri
              </h3>
            </div>
            <button
              onClick={() => onNavigate("ads")}
              className="text-xs font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 cursor-pointer"
            >
              Reklam Yönetimi ({ads.length}) ↗
            </button>
          </div>

          <div className="space-y-3">
            {pendingAds.length > 0 ? (
              pendingAds.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 flex items-center justify-between gap-3 transition-all"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {a.sponsorCompanyName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                        {a.monthlyPriceDisplay}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {a.sectorCityName} · {a.campaignTitle}
                    </p>
                  </div>

                  <button
                    onClick={() => onApproveAd(a.id)}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-xs"
                  >
                    <span>Onayla</span>
                  </button>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                İnceleme bekleyen yeni reklam talebi yok.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Bottom Full-Width: Son Gelen Destek ve İletişim Mesajları matching Screenshot 2 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
            <h3 className="text-sm font-bold text-slate-900">
              Son Gelen Destek ve İletişim Mesajları
            </h3>
          </div>
          <button
            onClick={() => onNavigate("support")}
            className="text-xs font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 cursor-pointer"
          >
            Tüm Mesajlar ({supportMessages.length}) ↗
          </button>
        </div>

        <div className="space-y-3">
          {recentMessages.map((m) => {
            const isHigh = m.priority === "HIGH";
            const isUrgent = m.priority === "URGENT";
            return (
              <div
                key={m.id}
                onClick={() => onNavigate("support")}
                className="p-4 rounded-xl border border-slate-100 bg-slate-50/40 hover:bg-slate-50 hover:border-slate-200 flex items-center justify-between gap-4 transition-all cursor-pointer group"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-slate-900">
                      {m.senderName}
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      ({m.companyName})
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        isUrgent
                          ? "bg-rose-100 text-rose-800 border border-rose-200"
                          : isHigh
                          ? "bg-amber-100 text-amber-800 border border-amber-200"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {m.priority}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-slate-800 group-hover:text-sky-700 transition-colors">
                    {m.subject}
                  </div>

                  <p className="text-[11px] text-slate-500 line-clamp-1 leading-relaxed">
                    {m.body}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-slate-400">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{m.timestamp.replace(/Bugün, /g, "")}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
