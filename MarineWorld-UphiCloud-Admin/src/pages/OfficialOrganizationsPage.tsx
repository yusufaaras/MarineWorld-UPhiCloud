import React, { useState, useMemo } from "react";
import {
  Landmark,
  Plus,
  Search,
  Copy,
  Check,
  Mail,
  ExternalLink,
  ShieldCheck,
  Building2,
  Users,
  Award,
  Globe2,
  Sparkles,
  ChevronRight,
  KeyRound,
  Edit2,
  X,
  Loader2,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  LayoutGrid,
  List,
  ChevronLeft,
  LogIn,
} from "lucide-react";
import type { OfficialOrganizationRecord, OrganizationAccreditation } from "../types";
import {
  updateOfficialOrganizationReservationCode,
  deleteOfficialOrganization,
  deduplicateOrganizations,
  updateOfficialOrganization,
} from "../services/firebaseService";

interface OfficialOrganizationsPageProps {
  organizations: OfficialOrganizationRecord[];
  onOpenAddModal: () => void;
  onSelectOrganization?: (org: OfficialOrganizationRecord) => void;
}

export const OfficialOrganizationsPage: React.FC<OfficialOrganizationsPageProps> = ({
  organizations,
  onOpenAddModal,
  onSelectOrganization,
}) => {
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CLAIMED" | "DEMO">("ALL");
  const [viewMode, setViewMode] = useState<"TABLE" | "CARDS">("TABLE");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});

  // Reservation / Demo Code Edit State
  const [editingOrg, setEditingOrg] = useState<OfficialOrganizationRecord | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editIsReserved, setEditIsReserved] = useState(true);
  const [editSetupEmail, setEditSetupEmail] = useState("");
  const [editSetupPassword, setEditSetupPassword] = useState("");
  const [isSavingCode, setIsSavingCode] = useState(false);

  // Full Organization Edit State (Revize Et)
  const [editingFullOrg, setEditingFullOrg] = useState<OfficialOrganizationRecord | null>(null);
  const [editName, setEditName] = useState("");
  const [editLegalName, setEditLegalName] = useState("");
  const [editTagline, setEditTagline] = useState("");
  const [editAboutDesc, setEditAboutDesc] = useState("");
  const [editEnrollmentCode, setEditEnrollmentCode] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [editDiscountRate, setEditDiscountRate] = useState<number>(20);
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [isSavingFullOrg, setIsSavingFullOrg] = useState(false);

  const handleOpenFullOrgEdit = (org: OfficialOrganizationRecord) => {
    setEditingFullOrg(org);
    setEditName(org.name || "");
    setEditLegalName(org.legalName || org.name || "");
    setEditTagline(org.tagline || org.heroTitle || org.ecosystemSubtitle || "B2B Ecosystem & Digital Showroom");
    setEditAboutDesc(org.aboutDescription || org.description || `Connecting companies, dealers, and partners across ${org.country || org.city || "the Mediterranean"}.`);
    setEditEnrollmentCode(org.enrollmentCode || "");
    setEditSlug(org.slug || (org.name ? org.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") : org.id));
    setEditCity(org.city || "");
    setEditCountry(org.country || "");
    setEditDiscountRate(org.discountRate ?? 20);
    setEditLogoUrl(org.logoUrl || org.logo || "");
  };

  const handleSaveFullOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFullOrg) return;
    setIsSavingFullOrg(true);
    try {
      await updateOfficialOrganization(editingFullOrg.id, {
        name: editName.trim(),
        legalName: editLegalName.trim(),
        tagline: editTagline.trim(),
        heroTitle: editTagline.trim(),
        ecosystemSubtitle: editTagline.trim(),
        aboutDescription: editAboutDesc.trim(),
        description: editAboutDesc.trim(),
        enrollmentCode: editEnrollmentCode.trim().toUpperCase(),
        slug: editSlug.trim().toLowerCase(),
        city: editCity.trim(),
        country: editCountry.trim(),
        discountRate: Number(editDiscountRate) || 20,
        logo: editLogoUrl.trim(),
        logoUrl: editLogoUrl.trim(),
      });
      setEditingFullOrg(null);
    } catch (err) {
      console.error("[OfficialOrganizationsPage] Edit error:", err);
      alert("Kuruluş güncellenirken bir hata oluştu.");
    } finally {
      setIsSavingFullOrg(false);
    }
  };

  // Delete Organization State
  const [orgToDelete, setOrgToDelete] = useState<OfficialOrganizationRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!orgToDelete) return;
    setIsDeleting(true);
    try {
      await deleteOfficialOrganization(orgToDelete.id);
      setOrgToDelete(null);
    } catch (err) {
      console.error("[OfficialOrganizationsPage] Delete error:", err);
      alert("Kuruluş silinirken bir hata oluştu.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenCodeModal = (org: OfficialOrganizationRecord) => {
    setEditingOrg(org);
    setEditCode(org.reservationCode || "");
    setEditIsReserved(org.isReserved !== false);
    const slug = (org.name || org.id)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30);
    setEditSetupEmail(org.setupEmail || org.contactEmail || `setup.${slug || "org"}@marineworld.city`);
    setEditSetupPassword(org.setupPassword || "Marine#2026!");
  };

  const handleGenerateRandomCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setEditCode(rand);
  };

  const handleSaveCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;

    setIsSavingCode(true);
    try {
      await updateOfficialOrganizationReservationCode(
        editingOrg.id,
        editCode.trim(),
        editIsReserved,
        editSetupEmail.trim(),
        editSetupPassword.trim()
      );
      setEditingOrg(null);
    } catch (err) {
      console.error("[OfficialOrganizationsPage] Save code error:", err);
      alert("Kod kaydedilirken bir hata oluştu.");
    } finally {
      setIsSavingCode(false);
    }
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCopyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const uniqueOrganizations = useMemo(() => {
    return deduplicateOrganizations(organizations);
  }, [organizations]);

  const isDigitalMarineCityRecord = (org: OfficialOrganizationRecord): boolean => {
    const text = `${org.name || ""} ${org.legalName || ""} ${org.orgTypeDisplay || ""}`.toLowerCase();
    return text.includes("digital marine city") || text.includes("marine city");
  };

  const getOrgLoginSlug = (org: OfficialOrganizationRecord): string => {
    if (org.slug && !org.slug.startsWith("org-")) return org.slug;
    return (org.name || org.id)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || org.id;
  };

  const filteredOrgs = useMemo(() => {
    return uniqueOrganizations.filter((org) => {
      // Category
      if (activeCategory === "DMC" && !isDigitalMarineCityRecord(org)) return false;
      if (activeCategory === "DEVLET_LIMAN" && org.category !== "DEVLET_LIMAN") return false;
      if (activeCategory === "OZEL_EKOSISTEM" && org.category !== "OZEL_EKOSISTEM") return false;
      if (activeCategory === "ODA_FEDERASYON" && org.category !== "ODA_FEDERASYON") return false;
      if (activeCategory === "AKADEMI_ARASTIRMA" && org.category !== "AKADEMI_ARASTIRMA") return false;

      // Status filter
      const isClaimed = org.reservationStatus === "CLAIMED";
      if (statusFilter === "CLAIMED" && !isClaimed) return false;
      if (statusFilter === "DEMO" && isClaimed) return false;

      // Search
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match =
          org.name.toLowerCase().includes(q) ||
          org.legalName.toLowerCase().includes(q) ||
          org.id.toLowerCase().includes(q) ||
          (org.slug && org.slug.toLowerCase().includes(q)) ||
          org.enrollmentCode.toLowerCase().includes(q) ||
          org.city.toLowerCase().includes(q) ||
          org.country.toLowerCase().includes(q) ||
          (org.claimedByEmail && org.claimedByEmail.toLowerCase().includes(q)) ||
          (org.setupEmail && org.setupEmail.toLowerCase().includes(q));
        if (!match) return false;
      }

      // Region
      if (selectedRegion !== "ALL" && org.region !== selectedRegion) return false;

      // Type
      if (selectedType !== "ALL" && org.category !== selectedType) return false;

      return true;
    });
  }, [uniqueOrganizations, activeCategory, statusFilter, searchQuery, selectedRegion, selectedType]);

  const pageSize = viewMode === "CARDS" ? 36 : 50;
  const totalPages = Math.max(1, Math.ceil(filteredOrgs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrgs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredOrgs.slice(start, start + pageSize);
  }, [filteredOrgs, safePage, pageSize]);

  const dmcCount = useMemo(() => uniqueOrganizations.filter(isDigitalMarineCityRecord).length, [uniqueOrganizations]);
  const liveCount = useMemo(() => uniqueOrganizations.filter((o) => o.reservationStatus === "CLAIMED").length, [uniqueOrganizations]);
  const demoCount = uniqueOrganizations.length - liveCount;

  const categories = useMemo(
    () => [
      { id: "ALL", label: `Tümü (${uniqueOrganizations.length})` },
      { id: "DMC", label: `Digital Marine Cities (${dmcCount})` },
      { id: "OZEL_EKOSISTEM", label: "Özel Ekosistemler" },
      { id: "DEVLET_LIMAN", label: "Devlet & Liman" },
      { id: "ODA_FEDERASYON", label: "Oda & Federasyon" },
      { id: "AKADEMI_ARASTIRMA", label: "Akademi" },
    ],
    [uniqueOrganizations.length, dmcCount]
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto">
      {/* Compact Header & Quick KPI Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Resmi Ekosistem Kuruluşları
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
              {uniqueOrganizations.length} Toplam
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {liveCount} Canlı
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {demoCount} Demo / Rezerve
            </span>
          </div>
          <p className="text-xs text-slate-500 max-w-3xl">
            Digital Marine City ve özel ekosistemlerin giriş bilgileri, katılım kodları (%20 üye iskontosu) ve doğrudan yönetim bağlantıları.
          </p>
        </div>

        <button
          onClick={onOpenAddModal}
          className="px-4 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Ekosistem Ekle</span>
        </button>
      </div>

      {/* Unified Category + Status + Search + View Switcher Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {categories.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#0a2540] text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {/* Status segmented toggle */}
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
              {(["ALL", "CLAIMED", "DEMO"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {st === "ALL" ? "Hepsi" : st === "CLAIMED" ? "Canlı" : "Demo"}
                </button>
              ))}
            </div>

            {/* Table / Cards toggle */}
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setViewMode("TABLE");
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                  viewMode === "TABLE"
                    ? "bg-white text-[#0a2540] shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Kompakt Tablo Görünümü"
              >
                <List className="w-3.5 h-3.5" />
                <span>Liste</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("CARDS");
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                  viewMode === "CARDS"
                    ? "bg-white text-[#0a2540] shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Kart Görünümü"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kart</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row items-center gap-2.5">
          <div className="relative flex-1 w-full">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Kuruluş adı, e-posta, katılım kodu veya şehir ara..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <select
              value={selectedRegion}
              onChange={(e) => {
                setSelectedRegion(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer flex-1 md:flex-initial"
            >
              <option value="ALL">Tüm Bölgeler</option>
              <option value="GLOBAL">Global</option>
              <option value="WESTERN EUROPE">Western Europe</option>
              <option value="MEDITERRANEAN">Mediterranean</option>
              <option value="NORTHERN EUROPE">Northern Europe</option>
              <option value="MIDDLE EAST">Middle East</option>
              <option value="NORTH AMERICA">North America</option>
            </select>

            <select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer flex-1 md:flex-initial"
            >
              <option value="ALL">Tüm Tipler</option>
              <option value="DEVLET_LIMAN">Liman Otoriteleri</option>
              <option value="ODA_FEDERASYON">Oda & Federasyon</option>
              <option value="OZEL_EKOSISTEM">Özel Konsorsiyum</option>
              <option value="AKADEMI_ARASTIRMA">Akademi</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content: Compact 5-Column Zero-Clipping Table OR Clean 3-Col Cards */}
      {filteredOrgs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs py-12 px-4 text-center text-slate-400">
          <div className="flex flex-col items-center justify-center gap-2">
            <Landmark className="w-8 h-8 text-slate-300" />
            <div className="text-sm font-bold text-slate-700">Eşleşen Kuruluş Bulunamadı</div>
            <p className="text-xs text-slate-400 max-w-md">
              Arama veya filtre kriterlerinizi değiştirerek tekrar deneyebilirsiniz.
            </p>
          </div>
        </div>
      ) : viewMode === "TABLE" ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">KURULUŞ &amp; KONUM</th>
                  <th className="py-3 px-3">KATILIM KODU</th>
                  <th className="py-3 px-3">GİRİŞ BİLGİLERİ</th>
                  <th className="py-3 px-3">DURUM &amp; TİP</th>
                  <th className="py-3 px-4 text-right">İŞLEMLER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedOrgs.map((org) => {
                  const isClaimed = org.reservationStatus === "CLAIMED";
                  const isDmc = isDigitalMarineCityRecord(org);
                  const orgSlug = getOrgLoginSlug(org);
                  const loginUrl = `https://marineworld.city/ecosystem?orgId=${encodeURIComponent(orgSlug)}`;
                  const publicUrl = `https://marineworld.city/companies/${encodeURIComponent(orgSlug)}`;
                  const displayEmail = isClaimed
                    ? org.claimedByEmail || org.officialContactEmail || org.setupEmail || org.contactEmail || "—"
                    : org.setupEmail || org.contactEmail || `setup.${orgSlug.slice(0, 30)}@marineworld.city`;
                  const displayPass = isClaimed
                    ? org.setupPassword || org.password || ""
                    : org.setupPassword || "Marine#2026!";
                  const isPassVisible = visiblePasswords[org.id] || false;

                  return (
                    <tr key={org.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* 1. Organization & Location */}
                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="flex items-start gap-2.5">
                          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${isDmc ? "bg-sky-50 border-sky-200 text-sky-700" : "bg-slate-100 border-slate-200 text-slate-600"}`}>
                            <Landmark className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-slate-900 truncate max-w-[185px]" title={org.name}>
                                {org.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                              <span className="font-semibold text-slate-700">
                                {org.city}{org.countryCode ? `, ${org.countryCode}` : ""}
                              </span>
                              <span>•</span>
                              <span className="font-mono text-[10px] text-slate-400">{org.codeId}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Enrollment Code & Members */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-900 font-mono text-[11px] font-bold">
                          <span>{org.enrollmentCode}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(org.enrollmentCode)}
                            title="Katılım Kodunu Kopyala"
                            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
                          >
                            {copiedCode === org.enrollmentCode ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-1">
                          <span className="text-emerald-700 font-bold">%{org.discountRate}</span> · {org.memberCompanyCount} Üye
                        </div>
                      </td>

                      {/* 3. Credentials (Email, Password, Auth Code) */}
                      <td className="py-3 px-3 max-w-[260px]">
                        <div className="space-y-1 font-mono text-[11px]">
                          <div className="flex items-center gap-1.5 text-slate-900">
                            <Mail className={`w-3 h-3 shrink-0 ${isClaimed ? "text-emerald-600" : "text-slate-400"}`} />
                            <span className="truncate max-w-[175px] font-semibold" title={displayEmail}>
                              {displayEmail}
                            </span>
                            {displayEmail !== "—" && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(displayEmail, `mail-${org.id}`)}
                                className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer shrink-0"
                                title="E-postayı Kopyala"
                              >
                                {copiedKey === `mail-${org.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-slate-600">
                            <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                            {displayPass ? (
                              <>
                                <strong className="text-slate-800 font-bold">
                                  {isPassVisible ? displayPass : "••••••••"}
                                </strong>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisiblePasswords((prev) => ({ ...prev, [org.id]: !prev[org.id] }))
                                  }
                                  className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                                  title={isPassVisible ? "Gizle" : "Göster"}
                                >
                                  {isPassVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(displayPass, `pass-${org.id}`)}
                                  className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                                  title="Şifreyi Kopyala"
                                >
                                  {copiedKey === `pass-${org.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] font-sans text-slate-400">Kullanıcı şifresi</span>
                            )}
                            {!isClaimed && org.reservationCode && (
                              <button
                                type="button"
                                onClick={() => handleCopy(org.reservationCode!)}
                                className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold cursor-pointer"
                                title="Yetki Kodunu Kopyala"
                              >
                                <KeyRound className="w-2.5 h-2.5" />
                                <span>{org.reservationCode}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 4. Status & Type */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          {isClaimed ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Canlı
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Demo / Rezerve
                            </span>
                          )}
                          <span className="text-[10px] font-bold text-slate-500 uppercase truncate max-w-[140px]" title={org.orgTypeDisplay}>
                            {isDmc ? "Digital Marine City" : org.orgTypeDisplay}
                          </span>
                        </div>
                      </td>

                      {/* 5. Always-Visible Quick Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <a
                            href={loginUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Bu Ekosistemin Giriş Ekranını Aç"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0a2540] hover:bg-sky-700 text-white text-[11px] font-bold transition"
                          >
                            <LogIn className="w-3 h-3" />
                            <span>Giriş</span>
                          </a>
                          <a
                            href={publicUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Canlı Ekosistem Portalını Aç"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleOpenCodeModal(org)}
                            title="Yetki Kodu ve Giriş Bilgilerini Düzenle"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenFullOrgEdit(org)}
                            title="Kuruluş Bilgilerini Düzenle"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrgToDelete(org)}
                            title="Kuruluşu Sil"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedOrgs.map((org) => {
            const isClaimed = org.reservationStatus === "CLAIMED";
            const isDmc = isDigitalMarineCityRecord(org);
            const orgSlug = getOrgLoginSlug(org);
            const loginUrl = `https://marineworld.city/ecosystem?orgId=${encodeURIComponent(orgSlug)}`;
            const publicUrl = `https://marineworld.city/companies/${encodeURIComponent(orgSlug)}`;
            const displayEmail = isClaimed
              ? org.claimedByEmail || org.officialContactEmail || org.setupEmail || org.contactEmail || "—"
              : org.setupEmail || org.contactEmail || `setup.${orgSlug.slice(0, 30)}@marineworld.city`;
            const displayPass = isClaimed
              ? org.setupPassword || org.password || ""
              : org.setupPassword || "Marine#2026!";
            const isPassVisible = visiblePasswords[org.id] || false;

            return (
              <div
                key={org.id}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 shadow-2xs p-4 flex flex-col justify-between gap-3 transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate" title={org.name}>
                        {org.name}
                      </h3>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {org.city}{org.countryCode ? `, ${org.countryCode}` : ""} ·{" "}
                        <span className="font-mono text-[10px]">{org.enrollmentCode}</span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        isClaimed
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {isClaimed ? "Canlı" : "Demo"}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-800 font-semibold" title={displayEmail}>
                        {displayEmail}
                      </span>
                      {displayEmail !== "—" && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(displayEmail, `mail-${org.id}`)}
                          className="text-slate-400 hover:text-slate-800 cursor-pointer shrink-0"
                        >
                          {copiedKey === `mail-${org.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        </button>
                      )}
                    </div>
                    {displayPass && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                        <span className="text-slate-700 font-bold">
                          {isPassVisible ? displayPass : "••••••••"}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setVisiblePasswords((prev) => ({ ...prev, [org.id]: !prev[org.id] }))
                            }
                            className="text-slate-400 hover:text-slate-800 cursor-pointer"
                          >
                            {isPassVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyText(displayPass, `pass-${org.id}`)}
                            className="text-slate-400 hover:text-slate-800 cursor-pointer"
                          >
                            {copiedKey === `pass-${org.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={loginUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0a2540] hover:bg-sky-700 text-white text-[11px] font-bold transition"
                    >
                      <LogIn className="w-3 h-3" />
                      <span>Giriş</span>
                    </a>
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-bold transition"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Portal</span>
                    </a>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleOpenCodeModal(org)}
                      title="Yetki Kodu / Şifre"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenFullOrgEdit(org)}
                      title="Düzenle"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgToDelete(org)}
                      title="Sil"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer */}
      {filteredOrgs.length > pageSize && (
        <div className="flex items-center justify-between gap-3 px-1 text-xs text-slate-500">
          <span>
            Toplam <strong className="text-slate-800">{filteredOrgs.length}</strong> kuruluştan{" "}
            <strong className="text-slate-800">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredOrgs.length)}
            </strong>{" "}
            gösteriliyor
          </span>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono font-bold text-slate-700 px-2">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Reservation / Activation Code Modal */}
      {editingOrg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Ekosistem Yetki / Demo Kodu
                  </h3>
                  <p className="text-[11px] text-slate-500">{editingOrg.name}</p>
                </div>
              </div>
              <button
                onClick={() => setEditingOrg(null)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCode} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Yetki / Aktivasyon Kodu (Claim Code)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                    placeholder="Örn: MW-9X4K veya A7X9K2"
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-200 font-mono text-sm uppercase font-bold focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateRandomCode}
                    className="px-3 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Rastgele Üret
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Kullanıcı bu kodu `EcosystemEntryPage` sayfasında girerek ekosistemi kendi kurumsal hesabına bağlar.
                </p>
              </div>

              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  id="chkReserved"
                  checked={editIsReserved}
                  onChange={(e) => setEditIsReserved(e.target.checked)}
                  className="mt-0.5 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <label htmlFor="chkReserved" className="text-xs text-slate-700 cursor-pointer leading-tight">
                  <span className="font-bold block">Demo / Rezerve Ekosistem Olarak İşaretle</span>
                  <span className="text-[11px] text-slate-500">
                    Yetkili kullanıcı kodu girip devralana kadar ekosistem rezerve durumda kalır.
                  </span>
                </label>
              </div>

              {/* Demo Credentials Inputs in Modal */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-sky-600" />
                  <span>Demo Giriş Kimlik Bilgileri</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Demo E-posta Adresi
                  </label>
                  <input
                    type="email"
                    value={editSetupEmail}
                    onChange={(e) => setEditSetupEmail(e.target.value)}
                    placeholder="setup.kurulus@marineworld.city"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Demo Giriş Şifresi
                  </label>
                  <input
                    type="text"
                    value={editSetupPassword}
                    onChange={(e) => setEditSetupPassword(e.target.value)}
                    placeholder="Marine#2026!"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {editingOrg.reservationCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditCode("");
                      setEditIsReserved(false);
                    }}
                    className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl mr-auto cursor-pointer"
                  >
                    Kodu Temizle
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingOrg(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={isSavingCode}
                  className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  {isSavingCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Kaydet</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Organization Edit / Revize Et Modal */}
      {editingFullOrg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-blue-50/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0a2540] text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Ekosistem Kuruluşunu Düzenle / Revize Et
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">{editingFullOrg.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingFullOrg(null)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFullOrg} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Kuruluş Adı (Marka / Ekosistem Adı)
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Resmi Hukuki Unvan
                  </label>
                  <input
                    type="text"
                    value={editLegalName}
                    onChange={(e) => setEditLegalName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              {/* REVISE AREA (HEADLINE, DESCRIPTION, ENROLLMENT CODE) */}
              <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/80 space-y-3">
                <span className="text-[11px] font-extrabold text-sky-900 uppercase tracking-wider block">
                  CANLI EKOSİSTEM BAŞLIK, AÇIKLAMA &amp; PROTOKOL ALANI
                </span>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    1. Birincil Başlık / Slogan (Headline / Tagline)
                  </label>
                  <input
                    type="text"
                    value={editTagline}
                    onChange={(e) => setEditTagline(e.target.value)}
                    placeholder="Örn: B2B Ecosystem & Digital Showroom"
                    className="w-full h-10 px-3 bg-white rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-sky-600 shadow-2xs"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Ekosistem logosunun yanında kalın puntoyla görünen ana başlık.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    2. Ekosistem Açıklaması / Alt Başlık (Subtitle / Description)
                  </label>
                  <textarea
                    rows={2}
                    value={editAboutDesc}
                    onChange={(e) => setEditAboutDesc(e.target.value)}
                    placeholder="Örn: Connecting companies, dealers, and partners across Türkiye."
                    className="w-full p-2.5 bg-white rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:border-sky-600 shadow-2xs leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Birincil başlığın hemen altında yer alan açıklayıcı alt metin.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    3. Katılım / MarineWorld Protokol Kodu (MW Code)
                  </label>
                  <input
                    type="text"
                    value={editEnrollmentCode}
                    onChange={(e) => setEditEnrollmentCode(e.target.value.toUpperCase())}
                    placeholder="Örn: MW-ANTA-7260"
                    className="w-full h-10 px-3 bg-white rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-sky-600 shadow-2xs uppercase"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Üçüncü satırda ve katılım protokollerinde kullanılan resmi kod.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    value={editSlug}
                    onChange={(e) => setEditSlug(e.target.value.toLowerCase())}
                    placeholder="antalya-digital-marine-city"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono font-medium focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Şehir
                  </label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Ülke
                  </label>
                  <input
                    type="text"
                    value={editCountry}
                    onChange={(e) => setEditCountry(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Logo Görsel URL Adresi
                </label>
                <input
                  type="url"
                  value={editLogoUrl}
                  onChange={(e) => setEditLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-sky-600"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingFullOrg(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSavingFullOrg}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-[#0a2540] hover:bg-[#071c33] disabled:opacity-50 rounded-xl cursor-pointer shadow-sm flex items-center gap-1.5 transition-colors"
                >
                  {isSavingFullOrg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Değişiklikleri Kaydet</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Organization Confirmation Modal */}
      {orgToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-rose-50/50">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Kuruluşu Silmek İstediğinize Emin Misiniz?
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bu işlem geri alınamaz.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong className="text-slate-900 font-bold">{orgToDelete.name}</strong> ({orgToDelete.codeId || orgToDelete.id}) resmi ekosistem kuruluşu kaydı veritabanından kalıcı olarak silinecektir.
              </p>
              {orgToDelete.enrollmentCode && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-mono">
                  Katılım Kodu: <span className="font-bold text-slate-900">{orgToDelete.enrollmentCode}</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setOrgToDelete(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl cursor-pointer shadow-sm flex items-center gap-1.5 transition-colors"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Kuruluşu Sil</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
