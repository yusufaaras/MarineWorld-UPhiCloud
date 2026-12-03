import React, { useState, useEffect, useMemo } from "react";
import {
  KeyRound,
  Building2,
  Plus,
  Search,
  ExternalLink,
  Copy,
  Check,
  Eye,
  EyeOff,
  Trash2,
  ShieldCheck,
  Globe2,
  Lock,
  RefreshCw,
  Sparkles,
  AlertCircle,
  X,
  CheckCircle2,
  Layers,
  ArrowRight,
  FolderKanban,
  FolderPlus,
  FileSpreadsheet,
  Download,
} from "lucide-react";
import type { ReservedCompany, ReservedCompanyCollection } from "../types";
import { generateUniqueReservationCode, fetchSectorCities } from "../services/firebaseService";
import { SECTOR_CITIES as STATIC_SECTOR_CITIES, type SectorCityOption } from "../constants/sectorData";
import { exportReservedCompaniesListToExcel } from "../utils/excelExport";

interface ReservedCompaniesPageProps {
  companies: ReservedCompany[];
  collections?: ReservedCompanyCollection[];
  onCreateCompany: (data: {
    displayName: string;
    legalName?: string;
    slug: string;
    sectorCityId: string;
    sectorCityName?: string;
    setupEmail?: string;
    setupPassword?: string;
    reservationCode?: string;
    notes?: string;
    collectionId?: string;
    collectionIds?: string[];
  }) => Promise<ReservedCompany>;
  onDeleteCompany: (id: string) => Promise<void>;
  onAddToCollection?: (collectionId: string, companyIds: string[]) => Promise<void>;
  onNavigateToCollections?: () => void;
}

export const ReservedCompaniesPage: React.FC<ReservedCompaniesPageProps> = ({
  companies,
  collections = [],
  onCreateCompany,
  onDeleteCompany,
  onAddToCollection,
  onNavigateToCollections,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "RESERVED" | "CLAIMED">("ALL");

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form Fields
  const [displayName, setDisplayName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [slug, setSlug] = useState("");
  const [sectorCityId, setSectorCityId] = useState("shipyard");
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("Marine#2026!");
  const [reservationCode, setReservationCode] = useState(() => generateUniqueReservationCode());
  const [notes, setNotes] = useState("");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("");

  // Assign to Collection Mini-Modal
  const [assigningCompany, setAssigningCompany] = useState<ReservedCompany | null>(null);
  const [targetCollectionToAssign, setTargetCollectionToAssign] = useState<string>("");
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);

  // All Sector Cities (Live from Firestore & Static Fallback)
  const [availableCities, setAvailableCities] = useState<SectorCityOption[]>(STATIC_SECTOR_CITIES);
  const [citySearchQuery, setCitySearchQuery] = useState("");

  useEffect(() => {
    let isMounted = true;
    fetchSectorCities()
      .then((cities) => {
        if (isMounted && cities && cities.length > 0) {
          setAvailableCities(cities);
        }
      })
      .catch((err) => {
        console.warn("[ReservedCompaniesPage] Could not load sector cities from Firebase:", err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Filtered & Grouped Cities for the modal
  const filteredCities = useMemo(() => {
    if (!citySearchQuery.trim()) return availableCities;
    const q = citySearchQuery.toLowerCase();
    return availableCities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.domain.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.code && c.code.toLowerCase().includes(q))
    );
  }, [availableCities, citySearchQuery]);

  const groupedCities = useMemo(() => {
    const groups: Record<string, SectorCityOption[]> = {};
    filteredCities.forEach((city) => {
      const cat = city.category || "Maritime Industry";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(city);
    });
    return groups;
  }, [filteredCities]);

  const selectedCityObj = useMemo(() => {
    return availableCities.find((c) => c.id === sectorCityId) || availableCities[0];
  }, [availableCities, sectorCityId]);

  // Post-Creation Success Modal
  const [createdResult, setCreatedResult] = useState<ReservedCompany | null>(null);

  // Password visibility toggles
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleSlugify = (name: string) => {
    setDisplayName(name);
    const generatedSlug = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setSlug(generatedSlug);
    setSetupEmail(`setup.${generatedSlug || "company"}@marineworld.city`);
  };

  const openNewModal = () => {
    setDisplayName("");
    setLegalName("");
    setSlug("");
    setSectorCityId(availableCities[0]?.id || "shipyard");
    setCitySearchQuery("");
    setSetupEmail("");
    setSetupPassword("Marine#2026!");
    setReservationCode(generateUniqueReservationCode());
    setNotes("");
    setSelectedCollectionId("");
    setModalError(null);
    setIsAddModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanDisplay = displayName.trim();
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");

    if (!cleanDisplay) {
      setModalError("Lütfen firma adını giriniz.");
      return;
    }
    if (!cleanSlug) {
      setModalError("Lütfen geçerli bir slug belirleyiniz.");
      return;
    }

    const selectedCity = availableCities.find((c) => c.id === sectorCityId) || availableCities[0];

    setIsSubmitting(true);
    try {
      const result = await onCreateCompany({
        displayName: cleanDisplay,
        legalName: legalName.trim() || cleanDisplay,
        slug: cleanSlug,
        sectorCityId,
        sectorCityName: selectedCity?.name ? `${selectedCity.name} (${selectedCity.domain})` : (selectedCity?.domain || "Shipyard & Superyacht City"),
        setupEmail: setupEmail.trim().toLowerCase() || `setup.${cleanSlug}@marineworld.city`,
        setupPassword: setupPassword.trim() || "Marine#2026!",
        reservationCode: reservationCode.trim().toUpperCase(),
        notes: notes.trim(),
        collectionId: selectedCollectionId || undefined,
        collectionIds: selectedCollectionId ? [selectedCollectionId] : undefined,
      });

      setIsAddModalOpen(false);
      setCreatedResult(result);
    } catch (err: any) {
      setModalError(err?.message || "Rezerve şirket oluşturulurken hata meydana geldi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningCompany || !targetCollectionToAssign || !onAddToCollection) return;
    setIsSubmittingAssign(true);
    try {
      await onAddToCollection(targetCollectionToAssign, [assigningCompany.id]);
      setAssigningCompany(null);
    } catch (err: any) {
      alert("Koleksiyona ekleme başarısız: " + (err?.message || ""));
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  const handleDelete = async (company: ReservedCompany) => {
    if (
      window.confirm(
        `"${company.displayName}" (${company.slug}) rezerve kaydını ve demo şirketini silmek istediğinize emin misiniz?`
      )
    ) {
      try {
        await onDeleteCompany(company.id);
      } catch (err: any) {
        alert("Silme işlemi başarısız: " + (err?.message || ""));
      }
    }
  };

  // KPIs
  const totalCount = companies.length;
  const reservedCount = companies.filter((c) => c.reservationStatus === "RESERVED" || c.isReserved).length;
  const claimedCount = companies.filter((c) => c.reservationStatus === "CLAIMED" || !c.isReserved).length;

  // Filtered List
  const filteredList = useMemo(() => {
    return companies.filter((c) => {
      // Status filter
      if (statusFilter === "RESERVED" && (c.reservationStatus !== "RESERVED" && !c.isReserved)) {
        return false;
      }
      if (statusFilter === "CLAIMED" && (c.reservationStatus !== "CLAIMED" && c.isReserved)) {
        return false;
      }
      // Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.displayName?.toLowerCase().includes(q) ||
          c.legalName?.toLowerCase().includes(q) ||
          c.slug?.toLowerCase().includes(q) ||
          c.reservationCode?.toLowerCase().includes(q) ||
          c.setupEmail?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companies, statusFilter, searchQuery]);

  return (
    <div className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Rezerve Şirketler &amp; Demo Hesaplar
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-amber-100 text-amber-900 border border-amber-300">
              DEMO / CLAIM
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Firma sahiplerine özel ön kurulum yapılmış demo hesaplar oluşturun, benzersiz 6 haneli kod tanımlayın ve Studio’ya doğrudan giriş yaparak içeriklerini hazırlayın. Sahiplenilene kadar kamuya gizlidir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {companies.length > 0 && (
            <button
              type="button"
              onClick={() => exportReservedCompaniesListToExcel(filteredList, collections)}
              className="px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Tüm rezerve şirketleri CSV olarak indir"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>CSV İndir</span>
            </button>
          )}

          {onNavigateToCollections && (
            <button
              type="button"
              onClick={onNavigateToCollections}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Rezerve Şirket Koleksiyonları Yönetimine Git"
            >
              <FolderKanban className="w-4 h-4 text-[#0a2540]" />
              <span>Koleksiyonlar ({collections.length})</span>
            </button>
          )}

          <button
            onClick={openNewModal}
            className="px-4 py-2.5 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 text-cyan-400" />
            <span>Yeni Rezerve Şirket Ekle</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Toplam Rezerve Şirket
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {totalCount}
          </div>
          <div className="text-[11px] text-slate-400">
            Sistemde kayıtlı tüm demo/rezerve portföyü
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-amber-200/80 shadow-2xs space-y-1 bg-gradient-to-br from-white to-amber-50/40">
          <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span>Bekleyen / Rezerve (Demo)</span>
          </div>
          <div className="text-2xl font-black text-amber-900 font-mono">
            {reservedCount}
          </div>
          <div className="text-[11px] text-amber-700/80">
            Dizinde gizli, kurulum aşamasında
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-1 bg-gradient-to-br from-white to-emerald-50/40">
          <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Sahiplenilen &amp; Aktarılan</span>
          </div>
          <div className="text-2xl font-black text-emerald-900 font-mono">
            {claimedCount}
          </div>
          <div className="text-[11px] text-emerald-700/80">
            Firma sahibi tarafından claim edilmiş &amp; aktif
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Firma adı, slug, kod veya e-posta ile ara..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#0a2540] focus:outline-none transition"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              statusFilter === "ALL"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tümü ({totalCount})
          </button>
          <button
            onClick={() => setStatusFilter("RESERVED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              statusFilter === "RESERVED"
                ? "bg-white text-amber-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Bekleyen ({reservedCount})
          </button>
          <button
            onClick={() => setStatusFilter("CLAIMED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              statusFilter === "CLAIMED"
                ? "bg-white text-emerald-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sahiplenilen ({claimedCount})
          </button>
        </div>
      </div>

      {/* Table of Reserved Companies */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Kayıt Bulunamadı</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Aradığınız kriterlere uygun rezerve şirket kaydı bulunmamaktadır.
            </p>
            <button
              onClick={openNewModal}
              className="px-3.5 py-2 bg-[#0a2540] text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition cursor-pointer"
            >
              + İlk Rezerve Şirketi Ekle
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider font-mono text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Şirket / Slug</th>
                  <th className="py-3 px-4">Koleksiyon</th>
                  <th className="py-3 px-4">Sektör Şehri</th>
                  <th className="py-3 px-4">Benzersiz Kod</th>
                  <th className="py-3 px-4">Dahili Giriş (E-posta &amp; Şifre)</th>
                  <th className="py-3 px-4">Durum</th>
                  <th className="py-3 px-4">Erişim Linkleri</th>
                  <th className="py-3 px-4 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredList.map((c) => {
                  const isClaimed = c.reservationStatus === "CLAIMED" || !c.isReserved;
                  const isPasswordVisible = !!visiblePasswords[c.id];
                  const compCollections = (collections || []).filter((col) =>
                    (col.companyIds || []).includes(c.id) || (c.slug && (col.companyIds || []).includes(c.slug))
                  );

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Name & Slug */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-sm">
                          {c.displayName}
                        </div>
                        <div className="font-mono text-[11px] text-blue-700 flex items-center gap-1">
                          <span>/{c.slug}</span>
                        </div>
                        {c.legalName && c.legalName !== c.displayName && (
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[180px]">
                            {c.legalName}
                          </div>
                        )}
                      </td>

                      {/* Koleksiyon */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1 max-w-[170px]">
                          {compCollections.length === 0 ? (
                            <span className="text-[10px] text-slate-400 italic">Genel Havuz</span>
                          ) : (
                            compCollections.map((col) => (
                              <span
                                key={col.id}
                                className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-50 text-cyan-900 border border-cyan-200 truncate max-w-[130px]"
                                title={col.name}
                              >
                                {col.name}
                              </span>
                            ))
                          )}
                          {onAddToCollection && collections.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setAssigningCompany(c);
                                setTargetCollectionToAssign(collections[0]?.id || "");
                              }}
                              className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded transition cursor-pointer"
                              title="Bir Koleksiyona Dahil Et"
                            >
                              <FolderPlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Sector City */}
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-semibold text-[11px] border border-slate-200">
                          {c.sectorCityName || c.sectorCityId}
                        </span>
                      </td>

                      {/* Unique Code */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="px-3 py-1 bg-[#0a2540] text-cyan-300 font-mono font-black text-sm tracking-widest rounded-lg shadow-2xs">
                            {c.reservationCode || "KOD_YOK"}
                          </span>
                          {c.reservationCode && (
                            <button
                              onClick={() => handleCopy(c.reservationCode, `code-${c.id}`)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-md transition"
                              title="Kodu Kopyala"
                            >
                              {copiedKey === `code-${c.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Setup Credentials */}
                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        <div className="flex items-center gap-1 text-slate-900">
                          <span className="truncate max-w-[190px]">{c.setupEmail}</span>
                          <button
                            onClick={() => handleCopy(c.setupEmail, `mail-${c.id}`)}
                            className="p-1 text-slate-400 hover:text-slate-700"
                            title="E-postayı Kopyala"
                          >
                            {copiedKey === `mail-${c.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-500 mt-1">
                          <span>
                            Şifre:{" "}
                            <strong className="text-slate-800 font-bold">
                              {isPasswordVisible ? c.setupPassword : "••••••••••••"}
                            </strong>
                          </span>
                          <button
                            onClick={() =>
                              setVisiblePasswords((prev) => ({
                                ...prev,
                                [c.id]: !prev[c.id],
                              }))
                            }
                            className="p-0.5 text-slate-400 hover:text-slate-700"
                            title={isPasswordVisible ? "Şifreyi Gizle" : "Şifreyi Göster"}
                          >
                            {isPasswordVisible ? (
                              <EyeOff className="w-3 h-3" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            onClick={() => handleCopy(c.setupPassword, `pass-${c.id}`)}
                            className="p-0.5 text-slate-400 hover:text-slate-700"
                            title="Şifreyi Kopyala"
                          >
                            {copiedKey === `pass-${c.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        {isClaimed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>SAHİPLENİLDİ</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            <span>REZERVE / DEMO</span>
                          </span>
                        )}
                        {c.claimedByEmail && (
                          <div className="text-[10px] text-slate-400 mt-1 font-mono">
                            Sahip: {c.claimedByEmail}
                          </div>
                        )}
                      </td>

                      {/* 3 Dedicated Core Links */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 text-[11px]">
                          <a
                            href={c.businessTwinUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-700 hover:underline flex items-center gap-1 font-semibold"
                            title="Herkese Açık Adres"
                          >
                            <Globe2 className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>1. Business Twin</span>
                            <ExternalLink className="w-2.5 h-2.5 text-slate-400" />
                          </a>

                          <a
                            href={c.claimUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-amber-800 hover:underline flex items-center gap-1 font-semibold"
                            title="Sahiplenme ve Doğrulama Sayfası"
                          >
                            <ShieldCheck className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>2. Claim Linki</span>
                            <ExternalLink className="w-2.5 h-2.5 text-slate-400" />
                          </a>

                          <a
                            href={c.workspaceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-purple-700 hover:underline flex items-center gap-1 font-semibold"
                            title="Studio Giriş Sayfası"
                          >
                            <Building2 className="w-3 h-3 text-purple-600 shrink-0" />
                            <span>3. Studio Giriş</span>
                            <ExternalLink className="w-2.5 h-2.5 text-slate-400" />
                          </a>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleDelete(c)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                            title="Rezerve Kaydını Sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: Yeni Rezerve Şirket Ekle */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#0a2540] text-cyan-400 flex items-center justify-center font-bold">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Yeni Rezerve Şirket &amp; Demo Hesap
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Otomatik benzersiz kod üretilir ve demo hesap aktive edilir.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Display Name */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Firma Adı (Display Name) *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => handleSlugify(e.target.value)}
                  placeholder="Örn. Azimut Yacht"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] font-semibold"
                  autoFocus
                />
              </div>

              {/* Legal Name */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Resmi Yasal Ad (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Örn. Azimut Yacht S.p.A."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540]"
                />
              </div>

              {/* URL Slug */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  URL Slug *
                </label>
                <div className="flex items-center gap-1 font-mono text-xs">
                  <span className="text-slate-400">marineworld.city/</span>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                      setSetupEmail(`setup.${e.target.value.toLowerCase()}@marineworld.city`);
                    }}
                    placeholder="azimut-yacht"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-blue-700 focus:outline-none focus:border-[#0a2540]"
                  />
                </div>
              </div>

              {/* Sector City Selection */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                    <span>Sektörel Şehir</span>
                    <span className="text-rose-500 font-bold">*</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-slate-100 text-slate-600 border border-slate-200">
                      {availableCities.length} ŞEHİR MEVCUT
                    </span>
                  </label>
                  {selectedCityObj && (
                    <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                      {selectedCityObj.code || selectedCityObj.domain}
                    </span>
                  )}
                </div>

                {/* Quick Search Filter within Cities */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={citySearchQuery}
                    onChange={(e) => setCitySearchQuery(e.target.value)}
                    placeholder="Şehir veya domain ara (örn: shipyard, charter, ai, logistics...)"
                    className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 text-[11px] bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0a2540] transition"
                  />
                  {citySearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCitySearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* City Dropdown with Category optgroups */}
                <select
                  value={sectorCityId}
                  onChange={(e) => setSectorCityId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] bg-white font-medium shadow-2xs cursor-pointer"
                >
                  {filteredCities.length === 0 ? (
                    <option disabled value="">
                      Aramaya uygun şehir bulunamadı ("{citySearchQuery}")
                    </option>
                  ) : (
                    Object.entries(groupedCities).map(([category, citiesInCat]) => (
                      <optgroup key={category} label={`📂 ${category} (${citiesInCat.length})`}>
                        {citiesInCat.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.domain} — {c.name} {c.code ? `[${c.code}]` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  )}
                </select>

                {/* Selected City Preview Helper */}
                {selectedCityObj && (
                  <div className="flex items-center justify-between text-[10px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/60">
                    <span className="truncate">
                      Kategori: <strong className="text-slate-700">{selectedCityObj.category}</strong>
                    </span>
                    <span className="font-mono text-cyan-800 font-bold ml-2 shrink-0">
                      /{selectedCityObj.slug || selectedCityObj.id}
                    </span>
                  </div>
                )}
              </div>

              {/* Unique Reservation Code Display & Refresh */}
              <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Benzersiz 6 Haneli Rezerve Kodu</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReservationCode(generateUniqueReservationCode())}
                    className="text-[10px] text-slate-300 hover:text-white flex items-center gap-1 font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Yenile</span>
                  </button>
                </div>
                <div className="text-2xl font-mono font-black tracking-[0.25em] text-center text-cyan-300 py-1 bg-white/5 rounded-lg border border-white/10">
                  {reservationCode}
                </div>
                <p className="text-[10px] text-slate-400 text-center">
                  Bu kod müşteriye davet e-postasında iletilecektir ve tek kullanımlıktır.
                </p>
              </div>

              {/* Setup Email */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Dahili Kurulum E-postası (Admin Girişi İçin)
                </label>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] font-mono"
                />
              </div>

              {/* Setup Password */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Dahili Kurulum Şifresi (Admin Girişi İçin)
                </label>
                <input
                  type="text"
                  required
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] font-mono"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Notlar / Hazırlayan (İsteğe Bağlı)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Örn. Fuarda tanışıldı, katalog yüklendi."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540]"
                />
              </div>

              {/* Optional Collection Assignment */}
              {collections && collections.length > 0 && (
                <div className="space-y-1 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px] flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[#0a2540]">
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>Koleksiyona Dahil Et (Opsiyonel)</span>
                    </span>
                    <span className="text-slate-400 font-normal">Doğrudan grup içine kaydeder</span>
                  </label>
                  <select
                    value={selectedCollectionId}
                    onChange={(e) => setSelectedCollectionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] bg-white font-medium shadow-2xs cursor-pointer"
                  >
                    <option value="">-- Koleksiyonsuz (Genel Havuz) --</option>
                    {collections.map((col) => (
                      <option key={col.id} value={col.id}>
                        📁 {col.name} ({(col.companyIds || []).length} firma)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-50 transition cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  {isSubmitting ? (
                    <span>Kaydediliyor...</span>
                  ) : (
                    <>
                      <span>Şirketi Oluştur ve Rezerve Et</span>
                      <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUCCESS MODAL: Kayıt Başarılı Özeti */}
      {createdResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <CheckCircle2 className="w-6 h-6" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Rezerve Şirket Başarıyla Oluşturuldu!
                </h3>
                <p className="text-xs text-slate-500">
                  {createdResult.displayName} hesabı aktive edildi ve kamuya gizlendi.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="text-slate-500">BENZERSİZ KOD:</span>
                <span className="font-black text-blue-700 text-base tracking-widest bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {createdResult.reservationCode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Dahili E-posta:</span>
                <strong className="text-slate-900">{createdResult.setupEmail}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Dahili Şifre:</span>
                <strong className="text-slate-900">{createdResult.setupPassword}</strong>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-500">Claim URL:</span>
                <span className="text-amber-800 truncate max-w-[260px]">{createdResult.claimUrl}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              Şimdi <strong>{createdResult.setupEmail}</strong> ve şifresi ile <strong>Company Login</strong> üzerinden giriş yaparak Studio’da firmanın ürünlerini, dökümanlarını ve Company AI bilgilerini hazırlayabilirsiniz.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  const clip = `Şirket: ${createdResult.displayName}\nRezerve Kodu: ${createdResult.reservationCode}\nClaim Linki: ${createdResult.claimUrl}\nBusiness Twin: ${createdResult.businessTwinUrl}\nDahili Giriş E-posta: ${createdResult.setupEmail}\nŞifre: ${createdResult.setupPassword}`;
                  navigator.clipboard.writeText(clip);
                  alert("Tüm bilgiler panoya kopyalandı!");
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Bilgileri Kopyala
              </button>
              <button
                onClick={() => setCreatedResult(null)}
                className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Tamam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Şirketi Bir Koleksiyona Dahil Et */}
      {assigningCompany && collections && collections.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <FolderPlus className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Koleksiyona Ekle
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {assigningCompany.displayName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAssigningCompany(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="p-6 space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Hedef Koleksiyonu Seçin *
                </label>
                <select
                  required
                  value={targetCollectionToAssign}
                  onChange={(e) => setTargetCollectionToAssign(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] bg-white font-medium"
                >
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      📁 {col.name} ({(col.companyIds || []).length} firma)
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssigningCompany(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-50 transition cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAssign}
                  className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingAssign ? <span>Ekleniyor...</span> : <span>Koleksiyona Ekle</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
