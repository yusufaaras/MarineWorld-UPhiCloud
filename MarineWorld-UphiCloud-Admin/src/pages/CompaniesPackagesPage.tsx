import React, { useState, useMemo } from "react";
import {
  Search,
  Download,
  Tag,
  Building2,
  ExternalLink,
  Copy,
  Check,
  Edit2,
  CheckCircle2,
  Filter,
  Layers,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import type { AdminCompanyRecord, SetupPackageTier, CompanyOperatingStatus } from "../types";

interface CompaniesPackagesPageProps {
  companies: AdminCompanyRecord[];
  onApproveCompany: (id: string) => void;
  onOpenTariffModal: () => void;
  onSelectCompany: (company: AdminCompanyRecord) => void;
}

export const CompaniesPackagesPage: React.FC<CompaniesPackagesPageProps> = ({
  companies,
  onApproveCompany,
  onOpenTariffModal,
  onSelectCompany,
}) => {
  const [activeTab, setActiveTab] = useState<"ALL" | "DISCOUNTED" | "DIRECT">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCodeFilter, setSelectedCodeFilter] = useState<string>("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("ALL");
  const [selectedPackageFilter, setSelectedPackageFilter] = useState<string>("ALL");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const publicPortalBase = import.meta.env.VITE_PUBLIC_PORTAL_URL || "https://marineworld.city";
  const studioBase = import.meta.env.VITE_STUDIO_URL || "https://marineworld.city/studio";

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleExportCSV = () => {
    const headers = "ID,Firma,Sektörel Şehir,Ülke,Katılım Kodu,İskonto Oranı,Paket,Fiyat,Durum,Akreditasyon\n";
    const rows = companies
      .map((c) =>
        `"${c.id}","${c.name}","${c.sectorCityName}","${c.country}","${c.enrollmentCode || '-'}","%${c.discountRate || 0}","${c.packageTier}","${c.packagePriceDisplay}","${c.operatingStatus}","${c.accreditationStatus}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marineworld_companies_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  // Filtered dataset
  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      // Tab filter
      if (activeTab === "DISCOUNTED" && !c.isDiscounted) return false;
      if (activeTab === "DIRECT" && c.isDiscounted) return false;

      // Search query
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match =
          c.name.toLowerCase().includes(q) ||
          (c.legalName && c.legalName.toLowerCase().includes(q)) ||
          c.sectorCityName.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          (c.enrollmentCode && c.enrollmentCode.toLowerCase().includes(q));
        if (!match) return false;
      }

      // Code filter
      if (selectedCodeFilter !== "ALL") {
        if (selectedCodeFilter === "WITH_CODE" && !c.enrollmentCode) return false;
        if (selectedCodeFilter === "WITHOUT_CODE" && c.enrollmentCode) return false;
        if (selectedCodeFilter !== "WITH_CODE" && selectedCodeFilter !== "WITHOUT_CODE") {
          if (c.enrollmentCode !== selectedCodeFilter) return false;
        }
      }

      // Status filter
      if (selectedStatusFilter !== "ALL") {
        if (c.operatingStatus !== selectedStatusFilter) return false;
      }

      // Package filter
      if (selectedPackageFilter !== "ALL") {
        if (c.packageTier !== selectedPackageFilter) return false;
      }

      return true;
    });
  }, [
    companies,
    activeTab,
    searchQuery,
    selectedCodeFilter,
    selectedStatusFilter,
    selectedPackageFilter,
  ]);

  const totalPages = Math.ceil(filteredCompanies.length / itemsPerPage) || 1;
  const paginatedCompanies = filteredCompanies.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const discountedCount = companies.filter((c) => c.isDiscounted).length;
  const directCount = companies.length - discountedCount;

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header matching Screenshot 3 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Şirket Kurulum Paketleri & Doğrudan Firma Bağlantıları
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            Kayıtlı tüm denizcilik şirketlerini inceleyin, kuruluş kodları/özel iskontolarıyla giriş yapan firmaları yönetin.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Excel / CSV İndir</span>
          </button>

          <button
            onClick={onOpenTariffModal}
            className="px-3.5 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <Tag className="w-3.5 h-3.5 text-purple-600" />
            <span>Paket Tarifelerini Düzenle</span>
          </button>

          <div className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-extrabold">
            Süreçte: {companies.length} Firma
          </div>
        </div>
      </div>

      {/* Tabs matching Screenshot 3 */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto">
        <button
          onClick={() => {
            setActiveTab("ALL");
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "ALL"
              ? "bg-[#0a2540] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Tüm Şirketler ({companies.length})
        </button>

        <button
          onClick={() => {
            setActiveTab("DISCOUNTED");
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === "DISCOUNTED"
              ? "bg-[#0a2540] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          <span>Kuruluş Kodu & İskontolu Girişler ({discountedCount})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab("DIRECT");
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "DIRECT"
              ? "bg-[#0a2540] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Doğrudan / Standart Kayıtlar ({directCount})
        </button>
      </div>

      {/* Search & Filter Bar matching Screenshot 3 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Şirket adı, ticari unvan, katılım kodu, sektör veya ülke..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
          />
        </div>

        {/* Dropdowns */}
        <div className="flex items-center gap-2.5 w-full md:w-auto overflow-x-auto">
          <select
            value={selectedCodeFilter}
            onChange={(e) => {
              setSelectedCodeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Filtre: Tüm Katılım Kodları</option>
            <option value="WITH_CODE">Kurumsal Kodlu Olanlar</option>
            <option value="WITHOUT_CODE">Doğrudan Kayıtlar</option>
            <option value="MW-TEST-2450">MW-TEST-2450 (WMA)</option>
            <option value="MW-AUTONOMOUS-2026">MW-AUTONOMOUS-2026</option>
            <option value="MW-GREEN-2026">MW-GREEN-2026</option>
          </select>

          <select
            value={selectedStatusFilter}
            onChange={(e) => {
              setSelectedStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Tüm Durumlar ({companies.length})</option>
            <option value="AKTİF">Aktif</option>
            <option value="ONAY_BEKLİYOR">Onay Bekliyor</option>
          </select>

          <select
            value={selectedPackageFilter}
            onChange={(e) => {
              setSelectedPackageFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Tüm Paketler</option>
            <option value="SOVEREIGN">Sovereign Cluster ($14.900)</option>
            <option value="ENTERPRISE">Enterprise ($2.499)</option>
            <option value="GROWTH">Growth ($599)</option>
            <option value="STARTER">Starter ($299)</option>
          </select>
        </div>
      </div>

      {/* Main Companies Table matching Screenshot 3 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">FİRMA</th>
                <th className="py-3.5 px-4">SEKTÖREL ŞEHİR & ÜLKE</th>
                <th className="py-3.5 px-4">KATILIM KODU & İSKONTO</th>
                <th className="py-3.5 px-4">KURULUM PAKETİ</th>
                <th className="py-3.5 px-4">İŞLETİM DURUMU</th>
                <th className="py-3.5 px-4">AKREDİTASYON</th>
                <th className="py-3.5 px-4 text-right">DOĞRUDAN PORTAL ERİŞİMİ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedCompanies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Building2 className="w-8 h-8 text-slate-300" />
                      <div className="text-sm font-bold text-slate-700">Henüz Kayıtlı Şirket Bulunamadı</div>
                      <p className="text-xs text-slate-400 max-w-md">
                        Firebase `companies` koleksiyonunda kayıt bulunmamaktadır.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedCompanies.map((c) => {
                const isPending = c.operatingStatus === "ONAY_BEKLİYOR";
                const isEnterprise = c.packageTier === "ENTERPRISE" || c.packageTier === "SOVEREIGN";
                const isGrowth = c.packageTier === "GROWTH";

                return (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/80 transition-colors group"
                  >
                    {/* Firma Info */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center font-extrabold text-xs text-slate-700 shrink-0 uppercase">
                          {c.name.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {c.tagline || c.legalName}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Sektörel Şehir & Ülke */}
                    <td className="py-3.5 px-4">
                      <div>
                        <div className="font-bold text-slate-800">
                          {c.sectorCityName}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <span>{c.city}, {c.countryCode}</span>
                        </div>
                      </div>
                    </td>

                    {/* Katılım Kodu & İskonto */}
                    <td className="py-3.5 px-4">
                      {c.enrollmentCode ? (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-purple-700 font-mono text-[11px] font-bold">
                            <span>{c.enrollmentCode}</span>
                            <button
                              onClick={() => handleCopy(c.enrollmentCode!)}
                              title="Kodu Kopyala"
                              className="text-purple-400 hover:text-purple-700 cursor-pointer"
                            >
                              {copiedCode === c.enrollmentCode ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                          <div className="text-[10px] text-purple-800 font-medium">
                            %{c.discountRate} İskonto {c.enrollmentOrganizationName && `· ${c.enrollmentOrganizationName}`}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px]">
                          Doğrudan Kayıt
                        </span>
                      )}
                    </td>

                    {/* Kurulum Paketi */}
                    <td className="py-3.5 px-4">
                      <div>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            isEnterprise
                              ? "bg-purple-100 text-purple-800 border border-purple-200"
                              : isGrowth
                              ? "bg-sky-100 text-sky-800 border border-sky-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {c.packageTier}
                        </span>
                        <div className="text-[11px] font-bold text-slate-800 mt-0.5">
                          {c.packagePriceDisplay}
                        </div>
                      </div>
                    </td>

                    {/* İşletim Durumu */}
                    <td className="py-3.5 px-4">
                      {isPending ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                          ONAY BEKLİYOR
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          AKTİF
                        </span>
                      )}
                    </td>

                    {/* Akreditasyon */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        {c.accreditationStatus}
                      </span>
                    </td>

                    {/* Doğrudan Portal Erişimi & Aksiyonlar matching Screenshot 3 */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {isPending && (
                          <button
                            onClick={() => onApproveCompany(c.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0"
                          >
                            <span>Özel Fiyat & Onayla</span>
                          </button>
                        )}

                        <a
                          href={`${studioBase}?companyId=${c.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                        >
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                          <span>Studio'ya Git</span>
                        </a>

                        <a
                          href={`${publicPortalBase}/city/${c.sectorCityId}/company/${c.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                        >
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                          <span>Kamu Profili</span>
                        </a>

                        <button
                          onClick={() => onSelectCompany(c)}
                          title="Düzenle / Detay"
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer transition-all"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between text-xs text-slate-500">
          <div>
            Toplam <span className="font-bold text-slate-800">{filteredCompanies.length}</span> şirket listeleniyor (Sayfa {currentPage} / {totalPages})
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
