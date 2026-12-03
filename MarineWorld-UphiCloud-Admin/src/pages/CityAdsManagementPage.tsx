import React, { useState, useMemo } from "react";
import {
  Megaphone,
  Plus,
  Tag,
  Search,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  ShieldCheck,
  Check,
  X,
  Sparkles,
  Layers,
  Globe2,
  Calendar,
  AlertCircle,
  ArrowRight,
  Eye,
  Pause,
  Trash2,
  RotateCcw,
  Building2,
  CreditCard,
} from "lucide-react";
import type { AdvertisementRecord } from "../types";

interface CityAdsManagementPageProps {
  ads: AdvertisementRecord[];
  onApproveAd: (adId: string) => void;
  onRejectAd: (adId: string) => void;
  onPublishAd: (adId: string) => void;
  onSuspendAd?: (adId: string) => void;
  onReleaseAd?: (adId: string) => void;
  onOpenAddAdModal: () => void;
  onOpenTariffModal: () => void;
}

// Live Countdown Pill with Days, Hours, Minutes, Seconds
function LiveAdminCountdown({ targetDate }: { targetDate: string }) {
  const [timeLeft, setTimeLeft] = useState<{ formatted: string; isExpired: boolean }>({
    formatted: "Hesaplanıyor...",
    isExpired: false,
  });

  React.useEffect(() => {
    const target = new Date(targetDate).getTime();
    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) {
        setTimeLeft({ formatted: "00 gün 00 sa 00 dk 00 sn (SÜRE DOLDU)", isExpired: true });
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / (24 * 3600));
      const hours = Math.floor((totalSec % (24 * 3600)) / 3600);
      const minutes = Math.floor((totalSec % 3600) / 60);
      const seconds = totalSec % 60;
      setTimeLeft({
        formatted: `${days} gün ${String(hours).padStart(2, "0")} sa ${String(minutes).padStart(2, "0")} dk ${String(seconds).padStart(2, "0")} sn`,
        isExpired: false,
      });
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  if (timeLeft.isExpired) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-rose-600 text-white shadow-xs font-mono">
        <AlertCircle className="w-3 h-3 text-white" />
        {timeLeft.formatted}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-900 border border-amber-400/40 font-mono">
      <Clock className="w-3 h-3 text-amber-700 animate-spin" />
      <span>{timeLeft.formatted} kaldı</span>
    </span>
  );
}

export const CityAdsManagementPage: React.FC<CityAdsManagementPageProps> = ({
  ads,
  onApproveAd,
  onRejectAd,
  onPublishAd,
  onSuspendAd,
  onReleaseAd,
  onOpenAddAdModal,
  onOpenTariffModal,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [selectedSlotType, setSelectedSlotType] = useState<string>("ALL");
  const [selectedAdForDetail, setSelectedAdForDetail] = useState<AdvertisementRecord | null>(null);

  const publishedAds = ads.filter((a) => a.status === "YAYINDA");
  const pendingReviewAds = ads.filter((a) => a.status === "İNCELEMEDE");
  const awaitingPaymentAds = ads.filter((a) => a.status === "ONAYLANDI" || a.status === "ÖDEME_BEKLİYOR");
  
  const totalMonthlyIncome = ads
    .filter((a) => a.status === "YAYINDA" || a.status === "ONAYLANDI")
    .reduce((sum, a) => sum + (a.monthlyPrice || 0), 0);

  const filteredAds = useMemo(() => {
    const list = ads.filter((a) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match =
          (a.sponsorCompanyName || "").toLowerCase().includes(q) ||
          (a.companyLegalName || "").toLowerCase().includes(q) ||
          (a.requestedBy || "").toLowerCase().includes(q) ||
          (a.companyEmail || "").toLowerCase().includes(q) ||
          (a.campaignTitle || "").toLowerCase().includes(q) ||
          (a.creativeHeadline || "").toLowerCase().includes(q) ||
          (a.sectorCityName || "").toLowerCase().includes(q) ||
          (a.country || "").toLowerCase().includes(q) ||
          (a.id || "").toLowerCase().includes(q) ||
          (a.intentId || "").toLowerCase().includes(q) ||
          (a.canonicalPropertyKey || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      if (selectedStatus !== "ALL" && a.status !== selectedStatus) return false;
      if (selectedRegion !== "ALL" && a.regionEdition !== selectedRegion) return false;
      if (selectedSlotType !== "ALL" && a.slotType !== selectedSlotType) return false;
      return true;
    });

    // En yeni yapılan başvuru her zaman en üstte (1. sırada) listelenir
    const getRecordTimestamp = (rec: AdvertisementRecord): number => {
      // 1. Try numeric timestamp extracted from intent ID (e.g. intent-1791192819329-ypwe7)
      const idMatch = (rec.id || "").match(/(?:intent|off|agr)-(\d{10,14})/) || (rec.intentId || "").match(/intent-(\d{10,14})/);
      const idTs = idMatch ? parseInt(idMatch[1], 10) : 0;

      // 2. Try parsing createdAt
      let createdTs = 0;
      if (rec.createdAt) {
        const parsed = new Date(rec.createdAt).getTime();
        if (!isNaN(parsed) && parsed > 0) createdTs = parsed;
      }

      // 3. Try parsing updatedAt
      let updatedTs = 0;
      if (rec.updatedAt) {
        const parsed = new Date(rec.updatedAt).getTime();
        if (!isNaN(parsed) && parsed > 0) updatedTs = parsed;
      }

      return Math.max(idTs, createdTs, updatedTs);
    };

    return list.sort((a, b) => {
      const timeA = getRecordTimestamp(a);
      const timeB = getRecordTimestamp(b);
      return timeB - timeA;
    });
  }, [ads, searchQuery, selectedStatus, selectedRegion, selectedSlotType]);

  const handleAdminApprove = (ad: AdvertisementRecord) => {
    const normCity = (ad.sectorCityId || "").toLowerCase();
    const normRegion = (ad.regionEdition || "GLOBAL").toUpperCase();
    const slotType = ad.slotType;
    const maxLimit = slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? 1 : 3;

    const activeCount = ads.filter((a) => {
      if (a.id === ad.id || (ad.intentId && a.intentId === ad.intentId)) return false;
      const aCity = (a.sectorCityId || "").toLowerCase();
      const aRegion = (a.regionEdition || "GLOBAL").toUpperCase();
      const aSlotType = a.slotType;
      const isOccupied = a.status === "YAYINDA" || a.status === "ONAYLANDI" || a.status === "ÖDEME_BEKLİYOR";
      return aCity === normCity && aRegion === normRegion && aSlotType === slotType && isOccupied;
    }).length;

    if (activeCount >= maxLimit) {
      const tierName =
        slotType === "DIGITAL_PROPERTY_FLAGSHIP"
          ? "LANDMARK FRONTAGE"
          : slotType === "DIGITAL_PROPERTY_DISTRICTS"
          ? "CITY DISTRICTS"
          : "COMPANY PRESENCE";
      alert(
        `⚠️ MAKSİMUM KAPASİTE KISITLAMASI:\n\n${ad.sectorCityName} (${ad.regionEdition}) için ${tierName} alanında maksimum ${maxLimit} onaylı sponsor kapasitesine ulaşılmıştır.\n\nSistem 4. kişinin onaylanmasına izin vermez. Yeni bir sponsor onaylamak için önce mevcut aktif bir sözleşmeyi silmeli veya durdurmalısınız.`
      );
      return;
    }

    onApproveAd(ad.id);
  };

  const handleAdminPublish = (ad: AdvertisementRecord) => {
    const normCity = (ad.sectorCityId || "").toLowerCase();
    const normRegion = (ad.regionEdition || "GLOBAL").toUpperCase();
    const slotType = ad.slotType;
    const maxLimit = slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? 1 : 3;

    const activeCount = ads.filter((a) => {
      if (a.id === ad.id || (ad.intentId && a.intentId === ad.intentId)) return false;
      const aCity = (a.sectorCityId || "").toLowerCase();
      const aRegion = (a.regionEdition || "GLOBAL").toUpperCase();
      const aSlotType = a.slotType;
      const isOccupied = a.status === "YAYINDA";
      return aCity === normCity && aRegion === normRegion && aSlotType === slotType && isOccupied;
    }).length;

    if (activeCount >= maxLimit) {
      const tierName =
        slotType === "DIGITAL_PROPERTY_FLAGSHIP"
          ? "LANDMARK FRONTAGE"
          : slotType === "DIGITAL_PROPERTY_DISTRICTS"
          ? "CITY DISTRICTS"
          : "COMPANY PRESENCE";
      alert(
        `⚠️ MAKSİMUM YAYIN KISITLAMASI:\n\n${ad.sectorCityName} (${ad.regionEdition}) için ${tierName} alanında maksimum ${maxLimit} yayında sponsor bulunmaktadır. 4. kişi yayına alınamaz.`
      );
      return;
    }

    onPublishAd(ad.id);
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header matching Screenshot 5 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Şehir Edisyonları & Reklam/Mülk Yönetimi (City Editions)
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal leading-relaxed max-w-4xl">
            Company Studio üzerinden yapılan mülk rezervasyon başvuruları, 3 günlük ödeme onay süreci ve 1 yıllık aktif reklam sözleşmeleri yönetim masası.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <button
            onClick={onOpenTariffModal}
            className="px-4 py-2.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <Tag className="w-4 h-4 text-purple-600" />
            <span>Mülk Fiyat Tarifelerini Düzenle</span>
          </button>

          <button
            onClick={onOpenAddAdModal}
            className="px-4 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Reklam Alanı Tanımla</span>
          </button>
        </div>
      </div>

      {/* Top 3 Metric Cards matching Screenshot 5 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Yayındaki Reklamlar (1 Yıllık Aktif) */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              YAYINDAKİ REKLAMLAR (1 YIL AKTİF)
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {publishedAds.length}
            </div>
          </div>
          <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200/80">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* İnceleme & Ödeme Bekleyenler */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              İNCELEME & 3 GÜN ÖDEME BEKLEYEN
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {pendingReviewAds.length + awaitingPaymentAds.length}
            </div>
          </div>
          <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200/80">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Aylık Aktif Reklam Geliri */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              AYLIK AKTİF REKLAM GELİRİ
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              ${totalMonthlyIncome.toLocaleString("tr-TR")}
            </div>
          </div>
          <div className="w-10 h-10 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-200/80 font-bold text-base">
            $
          </div>
        </div>
      </div>

      {/* Commercial Deals & Slots Banner matching Screenshot 5 */}
      <div className="p-6 rounded-2xl bg-[#0b1324] text-white shadow-lg border border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-white/10 text-sky-300 border border-white/20 uppercase tracking-wider">
                COMMERCIAL DEALS & SLOTS
              </span>
              <span className="text-xs font-bold text-slate-300">
                Digital Properties & Commercial Deals
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-mono">
              MARINECONNECT.CITY · Global & Regional High-Value Commercial Placements
            </p>
          </div>

          <button
            onClick={onOpenTariffModal}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition-all cursor-pointer border border-white/20 self-start sm:self-auto"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Mülk Fiyat Tarifelerini Düzenle</span>
          </button>
        </div>

        {/* 3 Dark Slots Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Flagship */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-purple-400 uppercase tracking-wider">
                DIGITAL PROPERTY FLAGSHIP
              </span>
              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                1 Yıllık Lisans
              </span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">Landmark Frontage</div>
              <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                Exclusive anchor placement for MARINECOMMERCE.CITY — Global Edition
              </p>
            </div>
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">Pricing</span>
              <span className="font-extrabold text-emerald-400">$45.000 USD / year</span>
            </div>
          </div>

          {/* Districts */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-sky-400 uppercase tracking-wider">
                DIGITAL PROPERTY DISTRICTS
              </span>
              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                1 Yıllık Lisans
              </span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">Regional Showroom 01</div>
              <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                Cluster 01 Vantage in MARINECOMMERCE.CITY — Global Edition
              </p>
            </div>
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">Pricing</span>
              <span className="font-extrabold text-emerald-400">$18.000 USD / year</span>
            </div>
          </div>

          {/* Company Presence */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-amber-400 uppercase tracking-wider">
                DIGITAL PROPERTY COMPANY PRESENCE
              </span>
              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                1 Yıllık Lisans
              </span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">Business District Slot 02</div>
              <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                District prominence in MARINECOMMERCE.CITY — Global Edition
              </p>
            </div>
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">Pricing</span>
              <span className="font-extrabold text-emerald-400">$4.800 USD / year</span>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar matching Screenshot 5 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Şirket, şehir, ülke veya reklam başlığı ara..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Tüm Durumlar ({ads.length})</option>
            <option value="YAYINDA">Yayında (1 Yıl Aktif)</option>
            <option value="İNCELEMEDE">İnceleme Bekleyen (Yeni Başvuru)</option>
            <option value="ONAYLANDI">Teklif İletildi (3 Gün Ödeme Süresi)</option>
          </select>

          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Tüm Bölge Edisyonları</option>
            <option value="MEDITERRANEAN">Mediterranean</option>
            <option value="NORTHERN_EUROPE">Northern Europe</option>
            <option value="WESTERN_EUROPE">Western Europe</option>
            <option value="NORTH_AMERICA">North America</option>
          </select>

          <select
            value={selectedSlotType}
            onChange={(e) => setSelectedSlotType(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Tüm Mülk Tipleri</option>
            <option value="DIGITAL_PROPERTY_FLAGSHIP">Flagship</option>
            <option value="DIGITAL_PROPERTY_DISTRICTS">Districts</option>
            <option value="DIGITAL_PROPERTY_COMPANY_PRESENCE">Company Presence</option>
          </select>
        </div>
      </div>

      {/* Advertisements Table matching Screenshot 5 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">SPONSOR ŞİRKET & BAŞLIK</th>
                <th className="py-3.5 px-4">SEKTÖREL ŞEHİR & ÜLKE</th>
                <th className="py-3.5 px-4">BÖLGE & MÜLK TİPİ</th>
                <th className="py-3.5 px-4">AYLIK / YILLIK TARİFE</th>
                <th className="py-3.5 px-4">DURUM / ÖDEME SÜRESİ</th>
                <th className="py-3.5 px-4 text-right">AKSİYONLAR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAds.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Megaphone className="w-8 h-8 text-slate-300" />
                      <div className="text-sm font-bold text-slate-700">Henüz Reklam / Mülk Başvurusu Bulunamadı</div>
                      <p className="text-xs text-slate-400 max-w-md">
                        Company Studio üzerinden veya doğrudan Firebase veritabanından yapılan başvurular burada listelenir.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAds.map((ad) => {
                const isPublished = ad.status === "YAYINDA";
                const isUnderReview = ad.status === "İNCELEMEDE";
                const isApproved = ad.status === "ONAYLANDI" || ad.status === "ÖDEME_BEKLİYOR";

                return (
                  <tr
                    key={ad.id}
                    className="hover:bg-slate-50/80 transition-colors group"
                  >
                    {/* Sponsor Company & Title & User Notes */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-start gap-3 min-w-0">
                        {ad.companyLogoUrl ? (
                          <img
                            src={ad.companyLogoUrl}
                            alt={ad.sponsorCompanyName}
                            className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-50 shadow-2xs"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-bold text-xs shrink-0">
                            <Building2 className="w-5 h-5 text-slate-400" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-slate-900 text-xs">
                              {ad.companyLegalName || ad.sponsorCompanyName}
                            </span>
                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                              Başvuru ID: {ad.intentId || ad.id}
                            </span>
                            {ad.sponsorCompanyId && (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                Şirket ID: {ad.sponsorCompanyId}
                              </span>
                            )}
                            {ad.canonicalPropertyKey && (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                                {ad.canonicalPropertyKey}
                              </span>
                            )}
                          </div>

                          {/* Başvuru Tarihi & Saati ve Başvuran */}
                          <div className="flex items-center gap-2 flex-wrap text-[10px]">
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-bold border border-blue-200">
                              <Calendar className="w-3 h-3 text-blue-600" />
                              <span>Başvuru: {ad.createdAt ? new Date(ad.createdAt).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Bilinmiyor"}</span>
                            </div>
                            {ad.requestedBy && (
                              <span className="text-slate-500 font-medium">
                                İleten: <strong className="text-slate-700">{ad.requestedBy}</strong>
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] font-medium text-slate-700 truncate">
                            "{ad.creativeHeadline || ad.campaignTitle}"
                          </div>

                          {ad.reservationNotes && (
                            <div className="text-[10px] text-amber-950 bg-amber-50/90 px-2 py-1 rounded-lg border border-amber-200 block max-w-md font-medium" title={ad.reservationNotes}>
                              <span className="font-bold text-amber-900">Başvuru Notu:</span> {ad.reservationNotes}
                            </div>
                          )}

                          {ad.companyEmail && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              {ad.companyEmail}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Sektörel Şehir & Ülke */}
                    <td className="py-3.5 px-4">
                      <div>
                        <div className="font-bold text-slate-800">
                          {ad.sectorCityName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {ad.companyCity ? `${ad.companyCity}, ` : ""}{ad.companyCountry || ad.country}
                        </div>
                        {ad.companyIndustry && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {ad.companyIndustry}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Bölge & Mülk Tipi */}
                    <td className="py-3.5 px-4">
                      <div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-purple-50 text-purple-700 border border-purple-200 uppercase">
                          {ad.slotTypeName || ad.slotType}
                        </span>
                        <div className="text-[10px] text-slate-400 font-semibold uppercase mt-0.5">
                          Bölge: {ad.regionEdition?.replace(/_/g, " ")}
                        </div>
                      </div>
                    </td>

                    {/* Aylık / Yıllık Tarife */}
                    <td className="py-3.5 px-4">
                      <div>
                        <div className="font-extrabold text-slate-900 text-xs">
                          {ad.monthlyPriceDisplay || `$${ad.monthlyPrice}/ay`}
                        </div>
                        {ad.annualPrice && (
                          <div className="text-[10px] text-slate-400 font-medium">
                            (${ad.annualPrice.toLocaleString()} / yıl)
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Durum / Ödeme Süresi & Ödeme Durumu */}
                    <td className="py-3.5 px-4">
                      {isPublished && (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            YAYINDA (1 YIL AKTİF)
                          </span>
                          <div className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Ödeme Alındı & Yayında (${(ad.paidAmount || ad.annualPrice || 0).toLocaleString()} USD)</span>
                          </div>
                          {ad.endDate && (
                            <div className="text-[10px] text-slate-500 flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-emerald-600" />
                              <span>{new Date(ad.endDate).toLocaleDateString()} tarihine kadar</span>
                            </div>
                          )}
                        </div>
                      )}

                      {isUnderReview && (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                            İNCELEMEDE (ONAY BEKLİYOR)
                          </span>
                          <div className="text-[10px] text-slate-500">
                            ⚪ Teklif Aşamasında (Henüz Ödeme Yok)
                          </div>
                        </div>
                      )}

                      {isApproved && (
                        <div className="space-y-1">
                          {ad.isPaid ? (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                                ÖDEME YAPILDI (ONAY BEKLİYOR)
                              </span>
                              <div className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>${(ad.paidAmount || ad.annualPrice || 0).toLocaleString()} USD Tahsil Edildi ({ad.billingMethod || "Stripe"})</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                                <Clock className="w-3 h-3 text-amber-600 animate-spin" />
                                3 GÜNLÜK ÖDEME BEKLENİYOR
                              </span>
                              {ad.paymentDueAt && (
                                <div className="mt-0.5">
                                  <LiveAdminCountdown targetDate={ad.paymentDueAt} />
                                </div>
                              )}
                              <div className="text-[10px] text-rose-700 font-bold flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                <span>Ödeme Yapılmadı (Bekleniyor)</span>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Aksiyonlar */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {/* İncele Butonu */}
                        <button
                          onClick={() => setSelectedAdForDetail(ad)}
                          title="Tüm Şirket, Başvuru ve Reklam Detaylarını Görüntüle"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition-all flex items-center gap-1 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-600" />
                          <span>Tüm Detayları Gör</span>
                        </button>

                        {isPublished && (
                          <>
                            {onSuspendAd && (
                              <button
                                onClick={() => onSuspendAd(ad.id)}
                                title="Reklamı Geçici Olarak Durdur / Pasife Al"
                                className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1"
                              >
                                <Pause className="w-3.5 h-3.5" />
                                <span>Durdur</span>
                              </button>
                            )}

                            {onReleaseAd && (
                              <button
                                onClick={() => {
                                  if (confirm("Bu reklamı silmek ve mülk alanını tekrar boş/genel başvuruya açmak istediğinize emin misiniz?")) {
                                    onReleaseAd(ad.id);
                                  }
                                }}
                                title="Mülkü Serbest Bırak / Sil"
                                className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer transition-all"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {isUnderReview && (
                          <>
                            <button
                              onClick={() => handleAdminApprove(ad)}
                              title="Başvuruyu onayla ve müşteriye 3 gün ödeme süreli teklif ilet"
                              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 active:scale-95 text-white text-[11px] font-bold cursor-pointer transition-all shadow-xs flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Onayla & 3 Gün Süre Tanı</span>
                            </button>

                            <button
                              onClick={() => onRejectAd(ad.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer transition-all"
                            >
                              Reddet
                            </button>
                          </>
                        )}

                        {isApproved && (
                          <>
                            {ad.isPaid ? (
                              <button
                                onClick={() => handleAdminPublish(ad)}
                                title="Ödeme tamamlandı! 1 yıl boyunca kesintisiz yayına al"
                                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-[11px] font-bold cursor-pointer transition-all shadow-xs flex items-center gap-1.5"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Ödemeyi Doğrula & 1 Yıllık Yayına Al</span>
                              </button>
                            ) : (
                              <>
                                <div
                                  title="Kullanıcı henüz Stripe/kart ile ödeme yapmadı. Ödeme tamamlandığında onay butonu aktifleşir."
                                  className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-500 text-[11px] font-bold flex items-center gap-1.5 cursor-not-allowed select-none"
                                >
                                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Ödeme Bekleniyor</span>
                                </div>

                                <button
                                  onClick={() => {
                                    if (confirm("Kullanıcı sistem üzerinden henüz online ödeme yapmadı. Havale/EFT ile ödeme alındıysa manuel onaylayıp 1 yıllık yayına almak istiyor musunuz?")) {
                                      handleAdminPublish(ad);
                                    }
                                  }}
                                  title="Manuel Havale/EFT Onayı ile Yayına Al"
                                  className="px-2 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[10px] font-bold cursor-pointer transition-all"
                                >
                                  Manuel Onayla
                                </button>
                              </>
                            )}

                            <button
                              onClick={() => onRejectAd(ad.id)}
                              title="Başvuruyu veya Teklifi İptal Et"
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer transition-all"
                            >
                              İptal
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      </div>

      {/* COMPREHENSIVE AD & COMPANY DETAIL MODAL */}
      {selectedAdForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in font-sans">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-3">
                {selectedAdForDetail.companyLogoUrl ? (
                  <img
                    src={selectedAdForDetail.companyLogoUrl}
                    alt={selectedAdForDetail.sponsorCompanyName}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 bg-white shadow-xs"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-sky-900 flex items-center justify-center text-white font-bold shadow-sm">
                    <Building2 className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold tracking-widest text-sky-800 uppercase bg-sky-100 px-2.5 py-0.5 rounded-md border border-sky-200">
                      {selectedAdForDetail.canonicalPropertyKey || selectedAdForDetail.id}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-md uppercase ${
                        selectedAdForDetail.status === "YAYINDA"
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : selectedAdForDetail.status === "ONAYLANDI" || selectedAdForDetail.status === "ÖDEME_BEKLİYOR"
                          ? "bg-sky-100 text-sky-800 border border-sky-300"
                          : "bg-amber-100 text-amber-800 border border-amber-300"
                      }`}
                    >
                      {selectedAdForDetail.status}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">
                    {selectedAdForDetail.companyLegalName || selectedAdForDetail.sponsorCompanyName}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedAdForDetail(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 flex-1 text-xs">
              {/* 1. BAŞVURU ZAMANI VE BAŞVURAN ŞİRKET DETAYLARI */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-50/90 to-indigo-50/90 border border-sky-200 text-sky-950 space-y-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-sky-200/60">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-sky-900 uppercase tracking-wider">
                    <Calendar className="w-4 h-4 text-sky-600" />
                    <span>Başvuru Zamanı & Başvuran Bilgileri</span>
                  </div>
                  <div className="text-[11px] font-bold px-3 py-1 rounded-lg bg-sky-700 text-white shadow-2xs">
                    📅 {selectedAdForDetail.createdAt
                      ? new Date(selectedAdForDetail.createdAt).toLocaleString("tr-TR", { dateStyle: "full", timeStyle: "medium" })
                      : "Tarih Belirtilmedi"}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-sky-800 uppercase text-[10px] block font-semibold">Başvuru ID</span>
                    <span className="font-mono font-extrabold text-indigo-950 text-xs bg-white px-2.5 py-1 rounded-md border border-indigo-200 inline-block mt-0.5 shadow-2xs">
                      {selectedAdForDetail.intentId || selectedAdForDetail.id}
                    </span>
                  </div>

                  <div>
                    <span className="text-sky-800 uppercase text-[10px] block font-semibold">Başvuran Şirket İsmi</span>
                    <span className="font-extrabold text-slate-900 text-sm block">{selectedAdForDetail.companyLegalName || selectedAdForDetail.sponsorCompanyName}</span>
                    <span className="text-[10px] font-mono text-slate-600 block mt-0.5">Şirket ID: <strong>{selectedAdForDetail.sponsorCompanyId || "Bilinmiyor"}</strong></span>
                  </div>

                  <div>
                    <span className="text-sky-800 uppercase text-[10px] block font-semibold">Başvuruyu Gönderen Yetkili</span>
                    <span className="font-bold text-slate-800 block">{selectedAdForDetail.requestedBy || selectedAdForDetail.companyEmail || "Sistem Kullanıcısı"}</span>
                    <span className="text-[10px] text-slate-600 block mt-0.5">İletişim: {selectedAdForDetail.companyEmail || "Belirtilmedi"}</span>
                  </div>
                </div>

                {selectedAdForDetail.reservationNotes && (
                  <div className="pt-2 border-t border-sky-200/60">
                    <span className="text-sky-950 uppercase text-[10px] block font-bold mb-1">Kullanıcı Başvuru Açıklaması / Özel Talebi</span>
                    <p className="text-slate-800 bg-white/90 p-3 rounded-xl border border-sky-200/80 leading-relaxed font-medium text-xs">
                      {selectedAdForDetail.reservationNotes}
                    </p>
                  </div>
                )}
              </div>

              {/* 2. SPONSOR ŞİRKET TÜM DETAYLARI */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span>Sponsor Şirket Kurumsal Profili</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Ticari / Yasal Ünvan</span>
                    <span className="font-bold text-slate-900">{selectedAdForDetail.companyLegalName || selectedAdForDetail.sponsorCompanyName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Firma Sistem ID / Slug</span>
                    <span className="font-mono text-slate-700">{selectedAdForDetail.sponsorCompanyId || "Bilinmiyor"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Sektör / Endüstri</span>
                    <span className="font-bold text-slate-900">{selectedAdForDetail.companyIndustry || "Maritime Services"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Lokasyon / Merkez</span>
                    <span className="font-bold text-slate-900">
                      {selectedAdForDetail.companyCity ? `${selectedAdForDetail.companyCity}, ` : ""}{selectedAdForDetail.companyCountry || selectedAdForDetail.country}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">İletişim E-postası</span>
                    <span className="font-mono text-slate-800">{selectedAdForDetail.companyEmail || "Belirtilmedi"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">İletişim Telefonu</span>
                    <span className="font-mono text-slate-800">{selectedAdForDetail.companyPhone || "Belirtilmedi"}</span>
                  </div>
                  {selectedAdForDetail.companyWebsite && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 uppercase text-[10px] block font-semibold">Web Sitesi</span>
                      <a
                        href={selectedAdForDetail.companyWebsite.startsWith("http") ? selectedAdForDetail.companyWebsite : `https://${selectedAdForDetail.companyWebsite}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-royal font-bold hover:underline flex items-center gap-1 mt-0.5"
                      >
                        <span>{selectedAdForDetail.companyWebsite}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                  {selectedAdForDetail.companyDescription && (
                    <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                      <span className="text-slate-400 uppercase text-[10px] block font-semibold mb-1">Şirket Hakkında Açıklama</span>
                      <p className="text-slate-700 leading-relaxed font-light">{selectedAdForDetail.companyDescription}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. REKLAM GÖRSELİ VE CREATIVE DETAYLARI */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Megaphone className="w-4 h-4 text-slate-500" />
                  <span>Yayındaki Reklam & Creative Görsel İçeriği</span>
                </h4>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                  {selectedAdForDetail.creativeMediaUrl && (
                    <div className="rounded-xl overflow-hidden border border-slate-200 max-h-52 bg-slate-900 relative">
                      <img
                        src={selectedAdForDetail.creativeMediaUrl}
                        alt="Reklam Görseli"
                        className="w-full h-full object-cover max-h-52"
                      />
                      <span className="absolute bottom-2 left-2 bg-slate-950/80 text-white text-[10px] font-bold px-2 py-0.5 rounded border border-white/20">
                        Yüklenen Reklam Banner Görseli
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-slate-400 uppercase text-[10px] block font-semibold">Reklam Başlığı (Headline)</span>
                      <span className="font-extrabold text-slate-900 text-sm">{selectedAdForDetail.creativeHeadline || selectedAdForDetail.campaignTitle}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 uppercase text-[10px] block font-semibold">Hedef Yönlendirme (CTA Link)</span>
                      <span className="font-mono text-royal font-bold truncate block">{selectedAdForDetail.creativeCtaHref || `/companies/${selectedAdForDetail.sponsorCompanyId}`}</span>
                    </div>
                    {selectedAdForDetail.creativeDescription && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-400 uppercase text-[10px] block font-semibold mb-0.5">Reklam Açıklaması / Metni</span>
                        <p className="text-slate-700 leading-relaxed">{selectedAdForDetail.creativeDescription}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. TİCARİ VE SÖZLEŞME BİLGİLERİ */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">Sektörel Şehir</span>
                  <span className="font-bold text-slate-900 text-sm">{selectedAdForDetail.sectorCityName}</span>
                  <span className="text-[10px] text-slate-500 block">{selectedAdForDetail.regionEdition}</span>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">Yıllık Tarife Bedeli</span>
                  <span className="font-extrabold text-emerald-700 text-base">
                    ${(selectedAdForDetail.annualPrice || 0).toLocaleString()} USD
                  </span>
                  <span className="text-[10px] text-slate-500 block">(${(selectedAdForDetail.monthlyPrice || 0).toLocaleString()}/ay)</span>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">Mülk Katmanı</span>
                  <span className="font-bold text-sky-900 text-sm">{selectedAdForDetail.slotTypeName}</span>
                  <span className="text-[10px] text-slate-500 block">Exclusivity: 1 Tenant / City</span>
                </div>
              </div>

              {/* 5. ÖDEME VE TAHSİLAT DETAYLARI */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-slate-500" />
                  <span>Ödeme & Tahsilat Durumu</span>
                </h4>

                <div className={`p-4 rounded-2xl border ${
                  selectedAdForDetail.isPaid
                    ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                    : selectedAdForDetail.status === "ONAYLANDI" || selectedAdForDetail.status === "ÖDEME_BEKLİYOR"
                    ? "bg-amber-50/80 border-amber-200 text-amber-950"
                    : "bg-slate-50 border-slate-200 text-slate-800"
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-black/5">
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                        selectedAdForDetail.isPaid
                          ? "bg-emerald-600 text-white"
                          : selectedAdForDetail.status === "ONAYLANDI" || selectedAdForDetail.status === "ÖDEME_BEKLİYOR"
                          ? "bg-amber-500 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}>
                        {selectedAdForDetail.isPaid ? "ÖDEME YAPILDI" : selectedAdForDetail.status === "İNCELEMEDE" ? "TEKLİF AŞAMASINDA" : "ÖDEME BEKLENİYOR"}
                      </span>
                      <span className="font-extrabold text-xs">
                        {selectedAdForDetail.isPaid
                          ? `$${(selectedAdForDetail.paidAmount || selectedAdForDetail.annualPrice || 0).toLocaleString()} USD Tahsil Edildi`
                          : `$${(selectedAdForDetail.annualPrice || 0).toLocaleString()} USD Ödeme Bekleniyor`}
                      </span>
                    </div>

                    {selectedAdForDetail.billingMethod && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-black/5">
                        Yöntem: {selectedAdForDetail.billingMethod}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 text-[11px]">
                    <div>
                      <span className="text-slate-500 text-[10px] block uppercase font-semibold">Ödeme Referansı / Oturum</span>
                      <span className="font-mono font-bold text-slate-800">
                        {selectedAdForDetail.paymentReference || "Entegrasyon Bekleniyor"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 text-[10px] block uppercase font-semibold">İşlem / Tahsilat Zamanı</span>
                      <span className="font-medium text-slate-800">
                        {selectedAdForDetail.paidAt
                          ? new Date(selectedAdForDetail.paidAt).toLocaleString()
                          : selectedAdForDetail.paymentDueAt
                          ? `Son Tarih: ${new Date(selectedAdForDetail.paymentDueAt).toLocaleDateString()}`
                          : "Henüz işlem kaydı yok"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {selectedAdForDetail.startDate && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5 text-xs text-emerald-900">
                    <Calendar className="w-4 h-4 text-emerald-700" />
                    <span>1 Yıllık Kesintisiz Aktif Yayın Süresi</span>
                  </div>
                  <p className="text-[11px] text-emerald-900/90 font-medium">
                    Başlangıç: <strong>{new Date(selectedAdForDetail.startDate).toLocaleDateString()}</strong> — Bitiş: <strong>{new Date(selectedAdForDetail.endDate || "").toLocaleDateString()}</strong>
                  </p>
                </div>
              )}

              {selectedAdForDetail.paymentDueAt && !selectedAdForDetail.isPaid && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-extrabold flex items-center gap-1.5 text-xs text-amber-900">
                      <Clock className="w-4 h-4 text-amber-700" />
                      <span>3 Günlük Ödeme Süreci Devam Ediyor</span>
                    </div>
                    <LiveAdminCountdown targetDate={selectedAdForDetail.paymentDueAt} />
                  </div>
                  <p className="text-[11px] text-amber-900/90 font-medium">
                    Müşteri Son Ödeme Tarihi: <strong>{new Date(selectedAdForDetail.paymentDueAt).toLocaleString()}</strong>
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 sticky bottom-0">
              <button
                onClick={() => setSelectedAdForDetail(null)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer transition-all"
              >
                Kapat
              </button>

              <div className="flex items-center gap-2">
                {selectedAdForDetail.status === "İNCELEMEDE" && (
                  <>
                    <button
                      onClick={() => {
                        onRejectAd(selectedAdForDetail.id);
                        setSelectedAdForDetail(null);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                    >
                      <X className="w-4 h-4 text-rose-600" />
                      <span>Başvuruyu Reddet</span>
                    </button>

                    <button
                      onClick={() => {
                        handleAdminApprove(selectedAdForDetail);
                        setSelectedAdForDetail(null);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                    >
                      <Check className="w-4 h-4" />
                      <span>Başvuruyu Onayla & 3 Gün Süre Tanı</span>
                    </button>
                  </>
                )}

                {(selectedAdForDetail.status === "ONAYLANDI" || selectedAdForDetail.status === "ÖDEME_BEKLİYOR") && (
                  <>
                    <button
                      onClick={() => {
                        if (confirm("Bu teklifi / başvuruyu iptal etmek ve mülkü tekrar genel başvuruya açmak istediğinize emin misiniz?")) {
                          onRejectAd(selectedAdForDetail.id);
                          setSelectedAdForDetail(null);
                        }
                      }}
                      className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                    >
                      <X className="w-4 h-4 text-rose-600" />
                      <span>Teklifi İptal Et</span>
                    </button>

                    {selectedAdForDetail.isPaid ? (
                      <button
                        onClick={() => {
                          handleAdminPublish(selectedAdForDetail);
                          setSelectedAdForDetail(null);
                        }}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Ödemeyi Doğrula & 1 Yıllık Yayına Al</span>
                      </button>
                    ) : (
                      <>
                        <div
                          title="Kullanıcı henüz online ödeme yapmadı."
                          className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-500 font-bold text-xs flex items-center gap-1.5 cursor-not-allowed select-none"
                        >
                          <Clock className="w-4 h-4 text-amber-600" />
                          <span>Ödeme Bekleniyor</span>
                        </div>

                        <button
                          onClick={() => {
                            if (confirm("Kullanıcı sistem üzerinden online ödeme yapmadı. Manuel havale/EFT ödemesini onaylayıp 1 yıllık yayına almak istiyor musunuz?")) {
                              handleAdminPublish(selectedAdForDetail);
                              setSelectedAdForDetail(null);
                            }
                          }}
                          className="px-3.5 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs cursor-pointer transition-all"
                        >
                          Manuel Onayla & Yayına Al
                        </button>
                      </>
                    )}
                  </>
                )}

                {selectedAdForDetail.status === "YAYINDA" && (
                  <>
                    {onSuspendAd && (
                      <button
                        onClick={() => {
                          onSuspendAd(selectedAdForDetail.id);
                          setSelectedAdForDetail(null);
                        }}
                        className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      >
                        <Pause className="w-4 h-4" />
                        <span>Reklamı Durdur / Pasife Al</span>
                      </button>
                    )}

                    {onReleaseAd && (
                      <button
                        onClick={() => {
                          if (confirm("Bu reklamı tamamen silmek ve mülk alanını tekrar genel başvuruya açmak istediğinize emin misiniz?")) {
                            onReleaseAd(selectedAdForDetail.id);
                            setSelectedAdForDetail(null);
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Mülkü Serbest Bırak / Sil</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
