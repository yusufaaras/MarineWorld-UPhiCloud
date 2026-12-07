import React, { useState, useEffect, useMemo } from "react";
import {
  FolderKanban,
  Plus,
  Search,
  FileSpreadsheet,
  Building2,
  KeyRound,
  Trash2,
  Edit2,
  ExternalLink,
  Copy,
  Check,
  Eye,
  EyeOff,
  UserPlus,
  ArrowRight,
  ArrowLeft,
  X,
  CheckCircle2,
  Layers,
  ChevronRight,
  ShieldCheck,
  Globe2,
  AlertCircle,
  FolderPlus,
  Sparkles,
  Download,
  Filter,
} from "lucide-react";
import type {
  ReservedCompany,
  ReservedCompanyCollection,
  ReservedCollectionColor,
} from "../types";
import {
  fetchSectorCities,
  generateUniqueReservationCode,
  fixDuplicateReservedCompanyCodes,
} from "../services/firebaseService";
import {
  SECTOR_CITIES as STATIC_SECTOR_CITIES,
  type SectorCityOption,
} from "../constants/sectorData";
import {
  exportCollectionToExcel,
  exportAllCollectionsToExcel,
} from "../utils/excelExport";

interface ReservedCompanyCollectionsPageProps {
  collections: ReservedCompanyCollection[];
  companies: ReservedCompany[];
  onCreateCollection: (data: {
    name: string;
    description?: string;
    color?: ReservedCollectionColor;
    companyIds?: string[];
    collectionCode?: string;
  }) => Promise<ReservedCompanyCollection>;
  onUpdateCollection: (
    id: string,
    updates: Partial<Pick<ReservedCompanyCollection, "name" | "description" | "color" | "companyIds" | "collectionCode">>
  ) => Promise<void>;
  onDeleteCollection: (id: string) => Promise<void>;
  onAddCompaniesToCollection: (collectionId: string, companyIds: string[]) => Promise<void>;
  onRemoveCompanyFromCollection: (collectionId: string, companyId: string) => Promise<void>;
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
  onNavigateToReservedCompanies?: () => void;
}

const COLOR_THEMES: Record<
  ReservedCollectionColor,
  {
    badge: string;
    cardBorder: string;
    accentBg: string;
    accentText: string;
    folderBg: string;
  }
> = {
  navy: {
    badge: "bg-[#0a2540] text-cyan-300 border-[#0a2540]",
    cardBorder: "border-slate-200 hover:border-slate-400",
    accentBg: "bg-slate-900",
    accentText: "text-slate-900",
    folderBg: "bg-[#0a2540] text-cyan-400",
  },
  cyan: {
    badge: "bg-cyan-50 text-cyan-800 border-cyan-200",
    cardBorder: "border-cyan-200 hover:border-cyan-400",
    accentBg: "bg-cyan-600",
    accentText: "text-cyan-700",
    folderBg: "bg-cyan-600 text-white",
  },
  emerald: {
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    cardBorder: "border-emerald-200 hover:border-emerald-400",
    accentBg: "bg-emerald-600",
    accentText: "text-emerald-700",
    folderBg: "bg-emerald-600 text-white",
  },
  amber: {
    badge: "bg-amber-50 text-amber-900 border-amber-200",
    cardBorder: "border-amber-200 hover:border-amber-400",
    accentBg: "bg-amber-600",
    accentText: "text-amber-800",
    folderBg: "bg-amber-600 text-white",
  },
  purple: {
    badge: "bg-purple-50 text-purple-800 border-purple-200",
    cardBorder: "border-purple-200 hover:border-purple-400",
    accentBg: "bg-purple-600",
    accentText: "text-purple-700",
    folderBg: "bg-purple-600 text-white",
  },
  rose: {
    badge: "bg-rose-50 text-rose-800 border-rose-200",
    cardBorder: "border-rose-200 hover:border-rose-400",
    accentBg: "bg-rose-600",
    accentText: "text-rose-700",
    folderBg: "bg-rose-600 text-white",
  },
};

export type DemoAccountType = "company" | "ecosystem";

export const cleanSlugForEmail = (rawSlug: string): string => {
  return (rawSlug || "company")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
};

export const buildDemoSetupEmail = (
  type: DemoAccountType,
  rawSlug: string,
  code: string
): string => {
  const clean = cleanSlugForEmail(rawSlug);
  const cleanCode = (code || "100000").trim();
  if (type === "ecosystem") {
    // E.g. setup.ecs.argento.001@marineworld.city or setup.ecs.argento.100000@marineworld.city
    return `setup.ecs.${clean}.${cleanCode}@marineworld.city`;
  }
  // Company: setup.comp.argento1000@marineworld.city or setup.comp.argento100000@marineworld.city
  return `setup.comp.${clean}${cleanCode}@marineworld.city`;
};

export const suggestNextCollectionCode = (
  existingCollections: ReservedCompanyCollection[]
): string => {
  const codes = existingCollections
    .map((c) => parseInt(c.collectionCode || "", 10))
    .filter((n) => !isNaN(n) && n >= 100000 && n <= 999999);
  if (codes.length === 0) return "100000";
  const max = Math.max(...codes);
  return String(max + 10000).padStart(6, "0");
};

export const suggestNextUniqueCompanyCode = (
  col: ReservedCompanyCollection | null,
  existingCompanies: ReservedCompany[],
  extraUsedCodes?: Set<string>
): string => {
  const usedCodes = new Set<string>();
  existingCompanies.forEach((c) => {
    const code = (c.reservationCode || "").trim().toUpperCase();
    if (code) usedCodes.add(code);
  });
  if (extraUsedCodes) {
    extraUsedCodes.forEach((c) => usedCodes.add(c.trim().toUpperCase()));
  }

  const baseRaw = (col?.collectionCode || "").trim();
  const baseNum = /^\d{6}$/.test(baseRaw) ? parseInt(baseRaw, 10) : NaN;
  if (!isNaN(baseNum) && baseNum >= 100000 && baseNum <= 990000) {
    for (let offset = 1; offset <= 9999; offset++) {
      const candidate = String(baseNum + offset).padStart(6, "0");
      if (!usedCodes.has(candidate)) {
        return candidate;
      }
    }
  }

  let randomCode = generateUniqueReservationCode();
  let guard = 0;
  while (usedCodes.has(randomCode) && guard < 100) {
    randomCode = generateUniqueReservationCode();
    guard += 1;
  }
  return randomCode;
};

export const ReservedCompanyCollectionsPage: React.FC<ReservedCompanyCollectionsPageProps> = ({
  collections,
  companies,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onAddCompaniesToCollection,
  onRemoveCompanyFromCollection,
  onCreateCompany,
  onNavigateToReservedCompanies,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [collectionSearchQuery, setCollectionSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "RESERVED" | "CLAIMED">("ALL");
  const [isFixingDuplicateCodes, setIsFixingDuplicateCodes] = useState(false);

  // Sync selected collection with URL parameter for shareability and persistence
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const colParam = params.get("col") || params.get("collection");
      if (colParam && collections.some((c) => c.id === colParam)) {
        setSelectedCollectionId(colParam);
      }
    }
  }, [collections]);

  const handleSelectCollection = (id: string | null) => {
    setSelectedCollectionId(id);
    setCollectionSearchQuery("");
    setStatusFilter("ALL");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (id) {
        url.searchParams.set("col", id);
      } else {
        url.searchParams.delete("col");
        url.searchParams.delete("collection");
      }
      window.history.replaceState({}, "", url.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // New Collection Modal State
  const [isNewCollectionModalOpen, setIsNewCollectionModalOpen] = useState(false);
  const [collectionName, setCollectionName] = useState("");
  const [collectionDescription, setCollectionDescription] = useState("");
  const [collectionColor, setCollectionColor] = useState<ReservedCollectionColor>("navy");
  const [collectionCode, setCollectionCode] = useState("100000");
  const [isSubmittingCollection, setIsSubmittingCollection] = useState(false);
  const [collectionModalError, setCollectionModalError] = useState<string | null>(null);

  // Edit Collection Modal State
  const [editingCollection, setEditingCollection] = useState<ReservedCompanyCollection | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editColor, setEditColor] = useState<ReservedCollectionColor>("navy");
  const [editCollectionCode, setEditCollectionCode] = useState("");
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Create Company Direct In Collection Modal
  const [isNewCompanyModalOpen, setIsNewCompanyModalOpen] = useState(false);
  const [targetCollectionForCompany, setTargetCollectionForCompany] =
    useState<ReservedCompanyCollection | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [slug, setSlug] = useState("");
  const [sectorCityId, setSectorCityId] = useState("shipyard");
  const [accountEmailType, setAccountEmailType] = useState<DemoAccountType>("company");
  const [companyCode, setCompanyCode] = useState("100000");
  const [isManualEmail, setIsManualEmail] = useState(false);
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("Marine#2026!");
  const [reservationCode, setReservationCode] = useState("100000");
  const [notes, setNotes] = useState("");
  const [isSubmittingCompany, setIsSubmittingCompany] = useState(false);
  const [companyModalError, setCompanyModalError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<ReservedCompany | null>(null);

  // Attach Existing Companies Modal
  const [isAttachModalOpen, setIsAttachModalOpen] = useState(false);
  const [attachTargetCollection, setAttachTargetCollection] =
    useState<ReservedCompanyCollection | null>(null);
  const [attachSearch, setAttachSearch] = useState("");
  const [selectedCompanyIdsToAttach, setSelectedCompanyIdsToAttach] = useState<string[]>([]);
  const [isSubmittingAttach, setIsSubmittingAttach] = useState(false);

  // Sector Cities for new company modal
  const [availableCities, setAvailableCities] = useState<SectorCityOption[]>(STATIC_SECTOR_CITIES);
  const [citySearchQuery, setCitySearchQuery] = useState("");

  // Password Visibility & Copy states
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetchSectorCities()
      .then((cities) => {
        if (isMounted && cities && cities.length > 0) {
          setAvailableCities(cities);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCopy = (text: string, key: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // Companies Map for fast lookup by id or slug
  const companyMap = useMemo(() => {
    const map = new Map<string, ReservedCompany>();
    companies.forEach((c) => {
      map.set(c.id, c);
      if (c.slug) map.set(c.slug, c);
    });
    return map;
  }, [companies]);

  // Selected Active Collection
  const activeCollection = useMemo(() => {
    if (!selectedCollectionId) return null;
    return collections.find((c) => c.id === selectedCollectionId) || null;
  }, [collections, selectedCollectionId]);

  // Companies belonging to active collection
  const activeCollectionCompanies = useMemo(() => {
    if (!activeCollection) return [];
    const seen = new Set<string>();
    const list: ReservedCompany[] = [];
    (activeCollection.companyIds || []).forEach((cid) => {
      const found = companyMap.get(cid);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        list.push(found);
      }
    });
    return list;
  }, [activeCollection, companyMap]);

  // Detect duplicate or missing reservation codes inside the active collection
  const duplicateCodeCompanies = useMemo(() => {
    const counts = new Map<string, number>();
    activeCollectionCompanies.forEach((c) => {
      const code = (c.reservationCode || "").trim().toUpperCase();
      if (code) counts.set(code, (counts.get(code) || 0) + 1);
    });
    return activeCollectionCompanies.filter((c) => {
      const code = (c.reservationCode || "").trim().toUpperCase();
      return !code || (counts.get(code) || 0) > 1;
    });
  }, [activeCollectionCompanies]);

  const handleFixDuplicateCodes = async () => {
    if (!activeCollection || duplicateCodeCompanies.length === 0) return;
    if (
      !window.confirm(
        `Bu koleksiyonda aynı veya eksik koda sahip ${duplicateCodeCompanies.length} firma tespit edildi. Her birine benzersiz 6 haneli rezervasyon kodu atansın mı?`
      )
    ) {
      return;
    }
    setIsFixingDuplicateCodes(true);
    try {
      const assignedCodes = new Set<string>();
      const seenCodesInCollection = new Set<string>();
      const updates: Array<{ id: string; reservationCode: string }> = [];
      const baseColCode = (activeCollection.collectionCode || "").trim().toUpperCase();

      // Keep already-unique codes intact; assign new unique codes to duplicates/missing/base-code collisions
      activeCollectionCompanies.forEach((c) => {
        const currentCode = (c.reservationCode || "").trim().toUpperCase();
        const isDuplicate = duplicateCodeCompanies.some((d) => d.id === c.id);
        if (!isDuplicate && currentCode) {
          seenCodesInCollection.add(currentCode);
          return;
        }
        // If this is the first occurrence of a non-base duplicate code, keep it; otherwise assign fresh unique code
        if (currentCode && currentCode !== baseColCode && !seenCodesInCollection.has(currentCode)) {
          seenCodesInCollection.add(currentCode);
          return;
        }
        const nextCode = suggestNextUniqueCompanyCode(activeCollection, companies, assignedCodes);
        assignedCodes.add(nextCode);
        seenCodesInCollection.add(nextCode);
        updates.push({ id: c.id, reservationCode: nextCode });
      });

      if (updates.length > 0) {
        await fixDuplicateReservedCompanyCodes(updates);
      }
    } catch (err: any) {
      alert("Kodlar güncellenirken hata oluştu: " + (err?.message || ""));
    } finally {
      setIsFixingDuplicateCodes(false);
    }
  };

  // Filtered companies inside the active collection based on in-collection search & status filter
  const displayedCollectionCompanies = useMemo(() => {
    return activeCollectionCompanies.filter((c) => {
      const isClaimed = c.reservationStatus === "CLAIMED" || !c.isReserved;
      if (statusFilter === "RESERVED" && isClaimed) return false;
      if (statusFilter === "CLAIMED" && !isClaimed) return false;
      if (!collectionSearchQuery.trim()) return true;
      const q = collectionSearchQuery.toLowerCase();
      return (
        c.displayName?.toLowerCase().includes(q) ||
        c.slug?.toLowerCase().includes(q) ||
        c.reservationCode?.toLowerCase().includes(q) ||
        c.sectorCityName?.toLowerCase().includes(q) ||
        c.sectorCityId?.toLowerCase().includes(q) ||
        c.setupEmail?.toLowerCase().includes(q)
      );
    });
  }, [activeCollectionCompanies, collectionSearchQuery, statusFilter]);

  // Filtered collections by search query
  const filteredCollections = useMemo(() => {
    if (!searchQuery.trim()) return collections;
    const q = searchQuery.toLowerCase();
    return collections.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.description && c.description.toLowerCase().includes(q)) return true;
      // Search by company names inside
      return (c.companyIds || []).some((cid) => {
        const comp = companyMap.get(cid);
        return (
          comp?.displayName?.toLowerCase().includes(q) ||
          comp?.slug?.toLowerCase().includes(q) ||
          comp?.reservationCode?.toLowerCase().includes(q)
        );
      });
    });
  }, [collections, searchQuery, companyMap]);

  // Filtered Cities for modal
  const filteredCities = useMemo(() => {
    if (!citySearchQuery.trim()) return availableCities;
    const q = citySearchQuery.toLowerCase();
    return availableCities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.domain.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [availableCities, citySearchQuery]);

  // Slug auto generation
  const handleSlugify = (name: string) => {
    setDisplayName(name);
    const generatedSlug = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setSlug(generatedSlug);
    if (!isManualEmail) {
      setSetupEmail(buildDemoSetupEmail(accountEmailType, generatedSlug, companyCode));
    }
  };

  const handleCompanyCodeChange = (newCode: string) => {
    const cleaned = newCode.replace(/[^0-9]/g, "").slice(0, 6);
    setCompanyCode(cleaned);
    setReservationCode(cleaned);
    if (!isManualEmail) {
      setSetupEmail(buildDemoSetupEmail(accountEmailType, slug, cleaned));
    }
  };

  const handleAccountTypeChange = (newType: DemoAccountType) => {
    setAccountEmailType(newType);
    if (!isManualEmail) {
      setSetupEmail(buildDemoSetupEmail(newType, slug, companyCode));
    }
  };

  // Open Create Collection Modal
  const openCreateCollectionModal = () => {
    setCollectionName("");
    setCollectionDescription("");
    setCollectionColor("navy");
    setCollectionCode(suggestNextCollectionCode(collections));
    setCollectionModalError(null);
    setIsNewCollectionModalOpen(true);
  };

  const handleCreateCollectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCollectionModalError(null);
    const cleanName = collectionName.trim();
    if (!cleanName) {
      setCollectionModalError("Lütfen koleksiyon adını giriniz.");
      return;
    }
    setIsSubmittingCollection(true);
    try {
      const created = await onCreateCollection({
        name: cleanName,
        description: collectionDescription.trim(),
        color: collectionColor,
        companyIds: [],
        collectionCode: collectionCode.trim() || undefined,
      });
      setIsNewCollectionModalOpen(false);
      setSelectedCollectionId(created.id);
    } catch (err: any) {
      setCollectionModalError(err?.message || "Koleksiyon oluşturulamadı.");
    } finally {
      setIsSubmittingCollection(false);
    }
  };

  // Open Edit Collection Modal
  const openEditModal = (col: ReservedCompanyCollection) => {
    setEditingCollection(col);
    setEditName(col.name);
    setEditDescription(col.description || "");
    setEditColor(col.color || "navy");
    setEditCollectionCode(col.collectionCode || "");
  };

  const handleEditCollectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCollection) return;
    const cleanName = editName.trim();
    if (!cleanName) return;
    setIsSubmittingEdit(true);
    try {
      await onUpdateCollection(editingCollection.id, {
        name: cleanName,
        description: editDescription.trim(),
        color: editColor,
        collectionCode: editCollectionCode.trim(),
      });
      setEditingCollection(null);
    } catch (err: any) {
      alert("Güncelleme başarısız: " + (err?.message || ""));
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteCollection = async (col: ReservedCompanyCollection) => {
    if (
      window.confirm(
        `"${col.name}" koleksiyonunu silmek istediğinize emin misiniz? (İçindeki rezerve şirketler silinmez, sadece koleksiyon bağı kaldırılır.)`
      )
    ) {
      try {
        await onDeleteCollection(col.id);
        if (selectedCollectionId === col.id) {
          setSelectedCollectionId(null);
        }
      } catch (err: any) {
        alert("Silme işlemi başarısız: " + (err?.message || ""));
      }
    }
  };

  // Open Direct New Company in Collection Modal
  const openNewCompanyModal = (col: ReservedCompanyCollection) => {
    const code = suggestNextUniqueCompanyCode(col, companies);
    setTargetCollectionForCompany(col);
    setDisplayName("");
    setLegalName("");
    setSlug("");
    setSectorCityId(availableCities[0]?.id || "shipyard");
    setCitySearchQuery("");
    setAccountEmailType("company");
    setCompanyCode(code);
    setIsManualEmail(false);
    setSetupEmail(buildDemoSetupEmail("company", "", code));
    setSetupPassword("Marine#2026!");
    setReservationCode(code);
    setNotes(`Koleksiyon: ${col.name} [${col.collectionCode || code}]`);
    setCompanyModalError(null);
    setIsNewCompanyModalOpen(true);
  };

  const handleCreateCompanySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCollectionForCompany) return;
    setCompanyModalError(null);

    const cleanDisplay = displayName.trim();
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!cleanDisplay || !cleanSlug) {
      setCompanyModalError("Firma adı ve geçerli bir slug zorunludur.");
      return;
    }

    const selectedCity = availableCities.find((c) => c.id === sectorCityId) || availableCities[0];
    const requestedCode = (companyCode.trim() || reservationCode.trim()).toUpperCase();
    const isCodeTaken = companies.some(
      (c) => (c.reservationCode || "").trim().toUpperCase() === requestedCode
    );
    const finalCode =
      !requestedCode || requestedCode.length !== 6 || isCodeTaken
        ? suggestNextUniqueCompanyCode(targetCollectionForCompany, companies)
        : requestedCode;
    const finalEmail = setupEmail.trim().toLowerCase() || buildDemoSetupEmail(accountEmailType, cleanSlug, finalCode);
    setIsSubmittingCompany(true);
    try {
      const res = await onCreateCompany({
        displayName: cleanDisplay,
        legalName: legalName.trim() || cleanDisplay,
        slug: cleanSlug,
        sectorCityId,
        sectorCityName: selectedCity?.name ? `${selectedCity.name} (${selectedCity.domain})` : selectedCity?.domain,
        setupEmail: finalEmail,
        setupPassword: setupPassword.trim() || "Marine#2026!",
        reservationCode: finalCode,
        notes: notes.trim(),
        collectionId: targetCollectionForCompany.id,
        collectionIds: [targetCollectionForCompany.id],
      });

      setIsNewCompanyModalOpen(false);
      setCreatedResult(res);
      setSelectedCollectionId(targetCollectionForCompany.id);
    } catch (err: any) {
      setCompanyModalError(err?.message || "Şirket oluşturulamadı.");
    } finally {
      setIsSubmittingCompany(false);
    }
  };

  // Open Attach Existing Companies Modal
  const openAttachModal = (col: ReservedCompanyCollection) => {
    setAttachTargetCollection(col);
    setAttachSearch("");
    setSelectedCompanyIdsToAttach([]);
    setIsAttachModalOpen(true);
  };

  const handleAttachSubmit = async () => {
    if (!attachTargetCollection || selectedCompanyIdsToAttach.length === 0) return;
    setIsSubmittingAttach(true);
    try {
      await onAddCompaniesToCollection(attachTargetCollection.id, selectedCompanyIdsToAttach);
      setIsAttachModalOpen(false);
    } catch (err: any) {
      alert("Firmalar eklenemedi: " + (err?.message || ""));
    } finally {
      setIsSubmittingAttach(false);
    }
  };

  const handleRemoveCompanyFromCol = async (companyId: string, companyName: string) => {
    if (!activeCollection) return;
    if (
      window.confirm(
        `"${companyName}" firmasını "${activeCollection.name}" koleksiyonundan çıkarmak istediğinize emin misiniz? (Firma rezerve şirketler listesinde kalmaya devam eder.)`
      )
    ) {
      try {
        await onRemoveCompanyFromCollection(activeCollection.id, companyId);
      } catch (err: any) {
        alert("Çıkarma işlemi başarısız: " + (err?.message || ""));
      }
    }
  };

  // Available Companies for Attach (those not yet in the target collection)
  const attachableCompanies = useMemo(() => {
    if (!attachTargetCollection) return [];
    const currentIds = new Set(attachTargetCollection.companyIds || []);
    return companies.filter((c) => {
      if (currentIds.has(c.id) || (c.slug && currentIds.has(c.slug))) return false;
      if (!attachSearch.trim()) return true;
      const q = attachSearch.toLowerCase();
      return (
        c.displayName?.toLowerCase().includes(q) ||
        c.slug?.toLowerCase().includes(q) ||
        c.reservationCode?.toLowerCase().includes(q) ||
        c.sectorCityName?.toLowerCase().includes(q)
      );
    });
  }, [companies, attachTargetCollection, attachSearch]);

  const toggleSelectAttachCompany = (cid: string) => {
    setSelectedCompanyIdsToAttach((prev) =>
      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
    );
  };

  const totalAssignedCompaniesCount = useMemo(() => {
    const unique = new Set<string>();
    collections.forEach((c) => (c.companyIds || []).forEach((id) => unique.add(id)));
    return unique.size;
  }, [collections]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto font-sans min-w-0 overflow-x-hidden">
      {!activeCollection ? (
        /* ========================================================= */
        /* VIEW 1: ÖNCE KOLEKSİYONLAR LİSTELENSİN (OVERVIEW MODE)    */
        /* ========================================================= */
        <div className="space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                  <FolderKanban className="w-6 h-6 text-[#0a2540]" />
                  <span>Rezerve Şirket Koleksiyonları</span>
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-cyan-100 text-cyan-900 border border-cyan-300">
                  GRUPLAMA &amp; CSV
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                Rezerve demo şirketlerinizi tematik koleksiyonlar (örn: Fuar Katılımcıları, Lüks Su Oyuncakları, Tersaneler) halinde gruplayın, tıklayarak içine girin ve tüm bilgileri CSV listesi olarak indirin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              {collections.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportAllCollectionsToExcel(collections, companies)}
                  className="px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Tüm şirketleri ve koleksiyonları CSV olarak indir"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>Tüm Şirketleri CSV İndir</span>
                </button>
              )}

              <button
                type="button"
                onClick={openCreateCollectionModal}
                className="px-4 py-2.5 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <FolderPlus className="w-4 h-4 text-cyan-400" />
                <span>Yeni Koleksiyon Aç</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                <span>Toplam Koleksiyon</span>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono">
                {collections.length}
              </div>
              <div className="text-[11px] text-slate-400">
                Oluşturulan aktif grup ve paket sayısı
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-cyan-200/80 shadow-2xs space-y-1 bg-gradient-to-br from-white to-cyan-50/40">
              <div className="text-[11px] font-bold text-cyan-900 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-cyan-700" />
                <span>Koleksiyonlara Ekli Şirketler</span>
              </div>
              <div className="text-2xl font-black text-cyan-950 font-mono">
                {totalAssignedCompaniesCount}
              </div>
              <div className="text-[11px] text-cyan-700/80">
                Gruplanmış benzersiz demo firma sayısı
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                <span>Rezerve Şirket Havuzu</span>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono flex items-center justify-between">
                <span>{companies.length}</span>
                {onNavigateToReservedCompanies && (
                  <button
                    type="button"
                    onClick={onNavigateToReservedCompanies}
                    className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-sans"
                  >
                    <span>Rezerve Şirketler Listesi</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="text-[11px] text-slate-400">
                Sistemdeki toplam demo şirket sayısı
              </div>
            </div>
          </div>

          {/* Search & Stats Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Koleksiyon adı, açıklama veya firma ara..."
                className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#0a2540] focus:outline-none transition shadow-2xs"
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span className="font-bold text-slate-800 font-mono">{filteredCollections.length}</span> koleksiyon listeleniyor
            </div>
          </div>

          {/* Collections Grid */}
          {filteredCollections.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200/80 text-center space-y-4 shadow-2xs">
              <FolderKanban className="w-12 h-12 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">Koleksiyon Bulunamadı</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {searchQuery.trim()
                  ? `"${searchQuery}" aramasına uygun rezerve şirket koleksiyonu bulunamadı.`
                  : "Henüz bir koleksiyon açmadınız. İlk koleksiyonunuzu oluşturarak rezerve demo şirketlerinizi gruplayabilirsiniz."}
              </p>
              <button
                type="button"
                onClick={openCreateCollectionModal}
                className="px-4 py-2 rounded-xl bg-[#0a2540] text-white text-xs font-bold hover:bg-[#07192b] transition cursor-pointer shadow-sm"
              >
                + Yeni Koleksiyon Aç
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {filteredCollections.map((col) => {
                const theme = COLOR_THEMES[col.color || "navy"] || COLOR_THEMES.navy;
                const colCompanies = (col.companyIds || [])
                  .map((id) => companyMap.get(id))
                  .filter(Boolean) as ReservedCompany[];
                const companyCount = colCompanies.length;
                const claimedCount = colCompanies.filter(
                  (c) => c.reservationStatus === "CLAIMED" || !c.isReserved
                ).length;
                const pendingCount = companyCount - claimedCount;

                return (
                  <div
                    key={col.id}
                    onClick={() => handleSelectCollection(col.id)}
                    className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#0a2540]/60 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer overflow-hidden relative"
                  >
                    {/* Top color bar */}
                    <div className={`h-1.5 w-full ${theme.accentBg}`} />

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        {/* Header: Icon, Name, Badge, Actions */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold shrink-0 shadow-xs transition-transform group-hover:scale-105 ${theme.folderBg}`}
                            >
                              <FolderKanban className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-extrabold text-slate-900 tracking-tight truncate group-hover:text-blue-700 transition-colors">
                                {col.name}
                              </h3>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                {col.collectionCode && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-black bg-[#0a2540] text-cyan-300 border border-cyan-800 shadow-2xs">
                                    KOD: {col.collectionCode}
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border shrink-0 ${theme.badge}`}
                                >
                                  {companyCount} Firma
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Action icons with stopPropagation */}
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => exportCollectionToExcel(col, companies)}
                              title="CSV olarak indir"
                              className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                            >
                              <FileSpreadsheet className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(col)}
                              title="Koleksiyonu Düzenle"
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCollection(col)}
                              title="Koleksiyonu Sil"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {col.description && (
                          <p className="text-xs text-slate-500 mt-3 line-clamp-2 leading-relaxed">
                            {col.description}
                          </p>
                        )}

                        {/* Preview chips */}
                        <div className="mt-4 pt-3 border-t border-slate-100">
                          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                            <span>Önizleme Firmaları</span>
                            <span className="font-mono text-slate-500">{companyCount} Toplam</span>
                          </div>

                          {colCompanies.length === 0 ? (
                            <div className="text-[11px] text-slate-400 italic py-0.5">
                              Henüz firma eklenmedi
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {colCompanies.slice(0, 3).map((comp) => (
                                <span
                                  key={comp.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10.5px] font-medium border border-slate-200 truncate max-w-[130px]"
                                  title={comp.displayName}
                                >
                                  <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                  <span className="truncate">{comp.displayName}</span>
                                </span>
                              ))}
                              {colCompanies.length > 3 && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold">
                                  +{colCompanies.length - 3} daha
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Footer Click prompt */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                        <span className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>{pendingCount} Rezerve {claimedCount > 0 ? `/ ${claimedCount} Alındı` : ""}</span>
                        </span>
                        <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                          <span>Koleksiyonu Aç</span>
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ========================================================= */
        /* VIEW 2: TIKLAYINCA KOLEKSİYON İÇİNE GİRSİN (DETAIL MODE)  */
        /* ========================================================= */
        <div className="space-y-6">
          {/* Top Bar: Back to Collections Button & Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleSelectCollection(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200/90 shadow-2xs transition-all cursor-pointer self-start"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
              <span>← Tüm Koleksiyonlara Dön</span>
            </button>

            {/* Quick Switcher */}
            {collections.length > 1 && (
              <div className="flex items-center gap-2 self-start sm:self-auto text-xs">
                <span className="text-slate-400 text-[11px] hidden sm:inline">Koleksiyon Değiştir:</span>
                <select
                  value={activeCollection.id}
                  onChange={(e) => handleSelectCollection(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0a2540] cursor-pointer shadow-2xs"
                >
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.collectionCode ? `[${col.collectionCode}] ` : ""}{col.name} ({col.companyIds?.length || 0} Firma)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Collection Hero Header Banner */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-br from-white to-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#0a2540] text-cyan-300">
                    KOLEKSİYON
                  </span>
                  {activeCollection.collectionCode && (
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-black bg-[#0a2540] text-cyan-300 border border-cyan-500/40 shadow-xs tracking-wider">
                      KOD: {activeCollection.collectionCode}
                    </span>
                  )}
                  <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                    {activeCollection.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-cyan-100 text-cyan-900 border border-cyan-300">
                    {activeCollectionCompanies.length} FİRMA
                  </span>
                </div>

                {activeCollection.description && (
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                    {activeCollection.description}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => exportCollectionToExcel(activeCollection, companies)}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Bu koleksiyondaki firmaları CSV olarak indir"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV İndir</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAttachModal(activeCollection)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Rezerve şirketler listesinden bu koleksiyona firma ekle"
                >
                  <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                  <span>+ Mevcut Firma Ekle</span>
                </button>

                <button
                  type="button"
                  onClick={() => openNewCompanyModal(activeCollection)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Doğrudan bu koleksiyon içinde yeni rezerve şirket oluştur"
                >
                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>+ Yeni Şirket Aç</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(activeCollection)}
                  title="Koleksiyon Başlık ve Rengini Düzenle"
                  className="p-2.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl border border-slate-200 transition cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteCollection(activeCollection)}
                  title="Koleksiyonu Sil"
                  className="p-2.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-slate-200 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Duplicate Reservation Code Warning & 1-Click Fix Banner */}
            {duplicateCodeCompanies.length > 0 && (
              <div className="px-4 sm:px-6 py-3 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-amber-950">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <p className="text-xs font-semibold">
                    Bu koleksiyonda <strong>{duplicateCodeCompanies.length} firmada</strong> aynı veya eksik rezervasyon kodu tespit edildi. Her firmaya benzersiz 6 haneli kod atayabilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isFixingDuplicateCodes}
                  onClick={handleFixDuplicateCodes}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isFixingDuplicateCodes
                      ? "Kodlar Güncelleniyor..."
                      : `Tekrarlanan Kodları Benzersiz Yap (${duplicateCodeCompanies.length})`}
                  </span>
                </button>
              </div>
            )}

            {/* In-Collection Search and Filter Row */}
            <div className="p-4 sm:px-6 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={collectionSearchQuery}
                  onChange={(e) => setCollectionSearchQuery(e.target.value)}
                  placeholder="Bu koleksiyonda ara (isim, kod, mail, şehir)..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#0a2540] focus:outline-none transition"
                />
              </div>

              {/* Status Tabs */}
              <div className="flex items-center gap-1.5 text-xs overflow-x-auto pb-1 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setStatusFilter("ALL")}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
                    statusFilter === "ALL"
                      ? "bg-[#0a2540] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Tümü ({activeCollectionCompanies.length})
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter("RESERVED")}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
                    statusFilter === "RESERVED"
                      ? "bg-amber-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Rezerve ({activeCollectionCompanies.filter((c) => c.reservationStatus !== "CLAIMED" && c.isReserved).length})
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter("CLAIMED")}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
                    statusFilter === "CLAIMED"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Sahiplenildi ({activeCollectionCompanies.filter((c) => c.reservationStatus === "CLAIMED" || !c.isReserved).length})
                </button>
              </div>
            </div>

            {/* Companies List / Table Content */}
            <div className="p-4 sm:p-6">
              {displayedCollectionCompanies.length === 0 ? (
                <div className="p-10 border-2 border-dashed border-slate-200 rounded-2xl text-center space-y-3">
                  <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-xs font-bold text-slate-800">
                    {activeCollectionCompanies.length === 0
                      ? "Bu Koleksiyonda Henüz Firma Yok"
                      : "Filtrelere Uygun Firma Bulunamadı"}
                  </div>
                  <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                    {activeCollectionCompanies.length === 0
                      ? "Rezerve şirketler sayfasındaki mevcut firmaları bu koleksiyona ekleyebilir veya doğrudan yeni bir demo şirket oluşturabilirsiniz."
                      : "Arama teriminizi veya durum filtresini değiştirmeyi deneyin."}
                  </p>
                  {activeCollectionCompanies.length === 0 && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => openAttachModal(activeCollection)}
                        className="px-3.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                      >
                        + Mevcut Şirketleri Ekle
                      </button>
                      <button
                        type="button"
                        onClick={() => openNewCompanyModal(activeCollection)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0a2540] text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer"
                      >
                        + Yeni Şirket Oluştur
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* MOBILE CARDS VIEW (md altı ekranlar) */}
                  <div className="block md:hidden space-y-3">
                    {displayedCollectionCompanies.map((c) => {
                      const isClaimed = c.reservationStatus === "CLAIMED" || !c.isReserved;
                      const isPasswordVisible = !!visiblePasswords[c.id];

                      return (
                        <div
                          key={c.id}
                          className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3"
                        >
                          {/* Name, Slug, Sector & Remove */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm font-extrabold text-slate-900 tracking-tight truncate">
                                {c.displayName}
                              </h4>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-mono text-[11px] text-blue-700 font-bold truncate">
                                  /{c.slug}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200 truncate">
                                  {c.sectorCityName || c.sectorCityId}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isClaimed ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[9.5px]">
                                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                  <span>SAHİPLENİLDİ</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[9.5px]">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                  <span>REZERVE</span>
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => handleRemoveCompanyFromCol(c.id, c.displayName)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                title="Koleksiyondan Çıkar"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* 6 Digit Code Box */}
                          <div className="p-2.5 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                            <div className="text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider">
                              Rezerve Kod
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-black text-sm text-cyan-300 tracking-widest">
                                {c.reservationCode || "KOD_YOK"}
                              </span>
                              {c.reservationCode && (
                                <button
                                  type="button"
                                  onClick={() => handleCopy(c.reservationCode, `code-${c.id}`)}
                                  className="p-1 rounded bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                                  title="Kodu Kopyala"
                                >
                                  {copiedKey === `code-${c.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5 text-slate-300" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Demo Credentials Box */}
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs font-mono">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 font-sans font-medium">Demo Mail:</span>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-slate-900 font-bold truncate text-[11px]">{c.setupEmail}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(c.setupEmail, `mail-${c.id}`)}
                                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition shrink-0 cursor-pointer"
                                  title="E-postayı Kopyala"
                                >
                                  {copiedKey === `mail-${c.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60">
                              <span className="text-[11px] text-slate-500 font-sans font-medium">Şifre:</span>
                              <div className="flex items-center gap-1.5">
                                <strong className="text-slate-800 font-bold text-[11px]">
                                  {isPasswordVisible ? c.setupPassword : "••••••••••••"}
                                </strong>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisiblePasswords((prev) => ({
                                      ...prev,
                                      [c.id]: !prev[c.id],
                                    }))
                                  }
                                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition cursor-pointer"
                                  title={isPasswordVisible ? "Gizle" : "Göster"}
                                >
                                  {isPasswordVisible ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(c.setupPassword, `pass-${c.id}`)}
                                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition cursor-pointer"
                                  title="Şifreyi Kopyala"
                                >
                                  {copiedKey === `pass-${c.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Quick Link Buttons */}
                          <div className="flex items-center gap-2 pt-1">
                            <a
                              href={c.businessTwinUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-center font-bold text-xs flex items-center justify-center gap-1.5 transition"
                            >
                              <Globe2 className="w-3.5 h-3.5 text-blue-600" />
                              <span>Twin</span>
                            </a>

                            <a
                              href={c.claimUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 py-1.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-center font-bold text-xs flex items-center justify-center gap-1.5 transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Sahiplen</span>
                            </a>

                            <a
                              href={c.workspaceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="py-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-bold text-xs flex items-center justify-center gap-1 transition"
                              title="Studio Giriş"
                            >
                              <Building2 className="w-3.5 h-3.5 text-slate-500" />
                              <span>Studio</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* DESKTOP TABLE VIEW (md ve üzeri ekranlar) */}
                  <div className="hidden md:block border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider font-mono text-[10px] border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">Firma / Slug</th>
                            <th className="py-2.5 px-3">Sektör Şehri</th>
                            <th className="py-2.5 px-3">Benzersiz Kod</th>
                            <th className="py-2.5 px-3">Demo Mail &amp; Şifre</th>
                            <th className="py-2.5 px-3">Durum</th>
                            <th className="py-2.5 px-3">Hızlı Linkler</th>
                            <th className="py-2.5 px-3 text-right">İşlem</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {displayedCollectionCompanies.map((c) => {
                            const isClaimed = c.reservationStatus === "CLAIMED" || !c.isReserved;
                            const isPasswordVisible = !!visiblePasswords[c.id];

                            return (
                              <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-3 px-3">
                                  <div className="font-bold text-slate-900 text-xs">
                                    {c.displayName}
                                  </div>
                                  <div className="font-mono text-[10.5px] text-blue-700 flex items-center gap-1">
                                    <span>/{c.slug}</span>
                                  </div>
                                </td>

                                <td className="py-3 px-3">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10.5px] border border-slate-200 whitespace-nowrap">
                                    {c.sectorCityName || c.sectorCityId}
                                  </span>
                                </td>

                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-1">
                                    <span className="px-2.5 py-0.5 bg-[#0a2540] text-cyan-300 font-mono font-black text-xs tracking-wider rounded-md">
                                      {c.reservationCode || "KOD_YOK"}
                                    </span>
                                    {c.reservationCode && (
                                      <button
                                        type="button"
                                        onClick={() => handleCopy(c.reservationCode, `code-${c.id}`)}
                                        className="p-1 text-slate-400 hover:text-slate-700 rounded transition cursor-pointer"
                                        title="Kodu Kopyala"
                                      >
                                        {copiedKey === `code-${c.id}` ? (
                                          <Check className="w-3 h-3 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </td>

                                <td className="py-3 px-3 font-mono text-[10.5px]">
                                  <div className="flex items-center gap-1 text-slate-900">
                                    <span className="truncate max-w-[170px]">{c.setupEmail}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(c.setupEmail, `mail-${c.id}`)}
                                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                                      title="E-postayı Kopyala"
                                    >
                                      {copiedKey === `mail-${c.id}` ? (
                                        <Check className="w-3 h-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1 text-slate-500 mt-0.5">
                                    <span>
                                      Şifre:{" "}
                                      <strong className="text-slate-800 font-bold">
                                        {isPasswordVisible ? c.setupPassword : "••••••••••••"}
                                      </strong>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setVisiblePasswords((prev) => ({
                                          ...prev,
                                          [c.id]: !prev[c.id],
                                        }))
                                      }
                                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                                      title={isPasswordVisible ? "Gizle" : "Göster"}
                                    >
                                      {isPasswordVisible ? (
                                        <EyeOff className="w-3 h-3" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(c.setupPassword, `pass-${c.id}`)}
                                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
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

                                <td className="py-3 px-3 whitespace-nowrap">
                                  {isClaimed ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[9.5px]">
                                      <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                      <span>SAHİPLENİLDİ</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[9.5px]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                      <span>REZERVE</span>
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-2 text-[10.5px]">
                                    <a
                                      href={c.businessTwinUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-blue-700 hover:underline flex items-center gap-0.5 font-semibold"
                                      title="Business Twin Sayfası"
                                    >
                                      <Globe2 className="w-3 h-3" />
                                      <span>Twin</span>
                                    </a>

                                    <a
                                      href={c.claimUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-blue-700 hover:underline flex items-center gap-0.5 font-semibold"
                                      title="Hak Sahiplenme Sayfası"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Claim</span>
                                    </a>

                                    <a
                                      href={c.workspaceUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-slate-600 hover:text-slate-900 flex items-center gap-0.5"
                                      title="Studio Giriş Sayfası"
                                    >
                                      <Building2 className="w-3 h-3" />
                                      <span>Studio</span>
                                    </a>
                                  </div>
                                </td>

                                <td className="py-3 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveCompanyFromCol(c.id, c.displayName)}
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition cursor-pointer"
                                    title="Bu koleksiyondan çıkar (şirket silinmez)"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Bottom Back Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleSelectCollection(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200/90 shadow-2xs transition-all cursor-pointer self-start"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
              <span>← Tüm Koleksiyonlara Dön</span>
            </button>

            <button
              type="button"
              onClick={() => exportCollectionToExcel(activeCollection, companies)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer self-start sm:self-auto"
            >
              <Download className="w-4 h-4" />
              <span>Bu Koleksiyonu CSV İndir</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Yeni Koleksiyon Aç */}
      {isNewCollectionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#0a2540] text-cyan-400 flex items-center justify-center font-bold">
                  <FolderPlus className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Yeni Rezerve Şirket Koleksiyonu
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Demo şirketleri gruplamak için yeni bir paket/koleksiyon açın.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsNewCollectionModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCollectionSubmit} className="p-6 space-y-4 text-xs">
              {collectionModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{collectionModalError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Koleksiyon Adı *
                </label>
                <input
                  type="text"
                  required
                  value={collectionName}
                  onChange={(e) => setCollectionName(e.target.value)}
                  placeholder="Örn: CNR Avrasya Fuarı Katılımcıları"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] font-semibold"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    6 Haneli Koleksiyon Kodu (Örn: 100000, 110000) *
                  </label>
                  <span className="text-[10px] font-mono text-cyan-700 font-bold">Demo Maillerini Belirler</span>
                </div>
                <input
                  type="text"
                  required
                  value={collectionCode}
                  onChange={(e) => setCollectionCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                  placeholder="100000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-black text-blue-900 tracking-widest focus:outline-none focus:border-[#0a2540]"
                />
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] text-slate-400 font-medium">Hızlı Seç:</span>
                  {["100000", "110000", "120000", "130000", "140000", "200000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCollectionCode(preset)}
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-md border transition cursor-pointer ${
                        collectionCode === preset
                          ? "bg-[#0a2540] text-cyan-300 border-[#0a2540]"
                          : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Bu koleksiyonda açılacak demo şirketlerin e-postaları bu koda göre otomatik üretilir (Örn: <code className="text-blue-700 font-mono font-bold">setup.comp.firma{collectionCode || "100000"}@marineworld.city</code>).
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Açıklama / Not (Opsiyonel)
                </label>
                <textarea
                  rows={2}
                  value={collectionDescription}
                  onChange={(e) => setCollectionDescription(e.target.value)}
                  placeholder="Örn: 2026 fuar standı için hazırlanan 10 adet demo şirket paketi."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Tema Rengi
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {(["navy", "cyan", "emerald", "amber", "purple", "rose"] as ReservedCollectionColor[]).map(
                    (colorKey) => {
                      const isSel = collectionColor === colorKey;
                      const th = COLOR_THEMES[colorKey];
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => setCollectionColor(colorKey)}
                          className={`h-9 rounded-xl border-2 flex items-center justify-center transition cursor-pointer ${
                            isSel ? "border-[#0a2540] scale-105 shadow-xs" : "border-transparent opacity-80 hover:opacity-100"
                          } ${th.accentBg}`}
                          title={colorKey.toUpperCase()}
                        >
                          {isSel && <Check className="w-4 h-4 text-white" />}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewCollectionModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-50 transition cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCollection}
                  className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingCollection ? <span>Oluşturuluyor...</span> : <span>Koleksiyonu Aç</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Koleksiyonu Düzenle */}
      {editingCollection && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <h3 className="text-sm font-bold text-slate-900">
                Koleksiyonu Düzenle
              </h3>
              <button
                onClick={() => setEditingCollection(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditCollectionSubmit} className="p-6 space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Koleksiyon Adı *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] font-semibold"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    6 Haneli Koleksiyon Kodu (Örn: 100000, 110000)
                  </label>
                  <span className="text-[10px] font-mono text-cyan-700 font-bold">Demo Maillerine Yansır</span>
                </div>
                <input
                  type="text"
                  value={editCollectionCode}
                  onChange={(e) => setEditCollectionCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                  placeholder="100000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-black text-blue-900 tracking-widest focus:outline-none focus:border-[#0a2540]"
                />
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] text-slate-400 font-medium">Hızlı Seç:</span>
                  {["100000", "110000", "120000", "130000", "140000", "200000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditCollectionCode(preset)}
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-md border transition cursor-pointer ${
                        editCollectionCode === preset
                          ? "bg-[#0a2540] text-cyan-300 border-[#0a2540]"
                          : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Açıklama / Not
                </label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Tema Rengi
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {(["navy", "cyan", "emerald", "amber", "purple", "rose"] as ReservedCollectionColor[]).map(
                    (colorKey) => {
                      const isSel = editColor === colorKey;
                      const th = COLOR_THEMES[colorKey];
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => setEditColor(colorKey)}
                          className={`h-9 rounded-xl border-2 flex items-center justify-center transition cursor-pointer ${
                            isSel ? "border-[#0a2540] scale-105 shadow-xs" : "border-transparent opacity-80 hover:opacity-100"
                          } ${th.accentBg}`}
                        >
                          {isSel && <Check className="w-4 h-4 text-white" />}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCollection(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-50 transition cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEdit ? <span>Kaydediliyor...</span> : <span>Güncelle</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Mevcut Rezerve Şirketleri Koleksiyona Bağla */}
      {isAttachModalOpen && attachTargetCollection && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <UserPlus className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    "{attachTargetCollection.name}" Koleksiyonuna Firma Ekle
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Rezerve şirketler havuzundaki firmaları seçip bu koleksiyona dahil edin.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAttachModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 bg-white">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={attachSearch}
                  onChange={(e) => setAttachSearch(e.target.value)}
                  placeholder="Firma adı, slug, kod veya şehir ile ara..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#0a2540] focus:outline-none transition"
                  autoFocus
                />
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-1 text-xs max-h-[380px]">
              {attachableCompanies.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  {companies.length === 0
                    ? "Sistemde kayıtlı rezerve şirket bulunmamaktadır."
                    : "Bu koleksiyona eklenebilecek uygun şirket bulunamadı (tümü zaten ekli veya aramayla eşleşmiyor)."}
                </div>
              ) : (
                attachableCompanies.map((c) => {
                  const isChecked = selectedCompanyIdsToAttach.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      onClick={() => toggleSelectAttachCompany(c.id)}
                      className={`p-2.5 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                        isChecked
                          ? "bg-blue-50/80 border-blue-300 shadow-2xs"
                          : "hover:bg-slate-50 border-slate-100"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {c.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2">
                            <span className="font-mono text-blue-700">/{c.slug}</span>
                            <span>•</span>
                            <span>{c.sectorCityName || c.sectorCityId}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-slate-900 text-cyan-300">
                          {c.reservationCode}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">
                {selectedCompanyIdsToAttach.length} firma seçildi
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAttachModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-100 transition cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="button"
                  disabled={selectedCompanyIdsToAttach.length === 0 || isSubmittingAttach}
                  onClick={handleAttachSubmit}
                  className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  {isSubmittingAttach ? (
                    <span>Ekleniyor...</span>
                  ) : (
                    <span>Seçilenleri Koleksiyona Ekle</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Koleksiyon İçinde Doğrudan Yeni Rezerve Şirket Aç */}
      {isNewCompanyModalOpen && targetCollectionForCompany && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#0a2540] text-cyan-400 flex items-center justify-center font-bold">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Koleksiyon İçinde Rezerve Şirket Aç
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Hedef Koleksiyon: <strong className="text-blue-700">{targetCollectionForCompany.name}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsNewCompanyModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCompanySubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              {companyModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{companyModalError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Firma Adı (Display Name) *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => handleSlugify(e.target.value)}
                  placeholder="Örn: Sanlorenzo Yachts"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] font-semibold"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Resmi Yasal Ad (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Örn: Sanlorenzo S.p.A."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540]"
                />
              </div>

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
                      const newSlug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-");
                      setSlug(newSlug);
                      if (!isManualEmail) {
                        setSetupEmail(buildDemoSetupEmail(accountEmailType, newSlug, companyCode));
                      }
                    }}
                    placeholder="sanlorenzo-yachts"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-blue-700 focus:outline-none focus:border-[#0a2540]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Sektörel Şehir *
                </label>
                <select
                  value={sectorCityId}
                  onChange={(e) => setSectorCityId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0a2540] bg-white font-medium shadow-2xs cursor-pointer"
                >
                  {availableCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.domain} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Demo Mail Formatı / Hesap Türü */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Hesap Türü & E-posta Formatı *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAccountTypeChange("company")}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-0.5 ${
                      accountEmailType === "company"
                        ? "border-[#0a2540] bg-blue-50/70 text-slate-900 shadow-2xs"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-blue-700" /> Şirket Hesabı
                      </span>
                      {accountEmailType === "company" && <Check className="w-3.5 h-3.5 text-blue-700" />}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 truncate">
                      setup.comp.{cleanSlugForEmail(slug) || "firma"}{companyCode}@marineworld.city
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAccountTypeChange("ecosystem")}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-0.5 ${
                      accountEmailType === "ecosystem"
                        ? "border-[#0a2540] bg-blue-50/70 text-slate-900 shadow-2xs"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs flex items-center gap-1.5">
                        <Globe2 className="w-3.5 h-3.5 text-emerald-700" /> Ekosistem Hesabı
                      </span>
                      {accountEmailType === "ecosystem" && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 truncate">
                      setup.ecs.{cleanSlugForEmail(slug) || "firma"}.{companyCode}@marineworld.city
                    </span>
                  </button>
                </div>
              </div>

              {/* 6 Haneli Kod Girişi ve Hızlı Seçim */}
              <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider">
                  <span>6 Haneli Kullanıcı / Koleksiyon Kodu</span>
                  <span className="text-slate-400 font-normal">Mail Bu Koda Göre Oluşur</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={companyCode}
                    onChange={(e) => handleCompanyCodeChange(e.target.value)}
                    placeholder="100000"
                    maxLength={6}
                    className="w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-center font-mono font-black text-xl text-cyan-300 tracking-widest focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] text-slate-400 font-medium">Hızlı Seç:</span>
                  {targetCollectionForCompany.collectionCode && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCompanyCodeChange(
                          suggestNextUniqueCompanyCode(targetCollectionForCompany, companies)
                        )
                      }
                      className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-md border bg-cyan-500/20 text-cyan-300 border-cyan-400/40 hover:bg-cyan-500/30 transition cursor-pointer"
                    >
                      Sıradaki Benzersiz Kod ({suggestNextUniqueCompanyCode(targetCollectionForCompany, companies)})
                    </button>
                  )}
                  {["100000", "110000", "120000", "130000", "200000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleCompanyCodeChange(preset)}
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-md border transition cursor-pointer ${
                        companyCode === preset
                          ? "bg-cyan-500 text-slate-950 border-cyan-400"
                          : "bg-white/10 text-slate-300 border-white/20 hover:bg-white/20"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Demo Giriş E-postası (Otomatik Kodlu) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    Demo Giriş E-postası (Koda Göre Otomatik) *
                  </label>
                  {isManualEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualEmail(false);
                        setSetupEmail(buildDemoSetupEmail(accountEmailType, slug, companyCode));
                      }}
                      className="text-[10px] text-blue-700 hover:underline font-bold cursor-pointer"
                    >
                      🔄 Formüle Sıfırla
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => {
                    setIsManualEmail(true);
                    setSetupEmail(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-semibold text-blue-900 bg-slate-50/60 focus:outline-none focus:border-[#0a2540]"
                />
                <p className="text-[10px] text-slate-500 leading-tight">
                  💡 E-posta adresinde yer alan <code className="font-bold font-mono text-blue-700">{companyCode}</code> kodu sayesinde, bu hesabın hangi koleksiyona ait olduğu demo e-postasından hemen anlaşılır.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Demo Giriş Şifresi
                </label>
                <input
                  type="text"
                  required
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewCompanyModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-50 transition cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCompany}
                  className="px-5 py-2 bg-[#0a2540] hover:bg-[#07192b] text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingCompany ? (
                    <span>Oluşturuluyor...</span>
                  ) : (
                    <span>Şirketi Oluştur ve Koleksiyona Bağla</span>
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
                  Şirket Başarıyla Oluşturuldu &amp; Koleksiyona Eklendi!
                </h3>
                <p className="text-xs text-slate-500">
                  {createdResult.displayName} hesabı rezerve edildi ve koleksiyona kaydedildi.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                <span className="text-slate-500">REZERVE KODU:</span>
                <span className="font-black text-blue-700 text-sm tracking-widest bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {createdResult.reservationCode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Giriş E-postası:</span>
                <strong className="text-slate-900">{createdResult.setupEmail}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Giriş Şifresi:</span>
                <strong className="text-slate-900">{createdResult.setupPassword}</strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  const clip = `Şirket: ${createdResult.displayName}\nKod: ${createdResult.reservationCode}\nMail: ${createdResult.setupEmail}\nŞifre: ${createdResult.setupPassword}\nClaim: ${createdResult.claimUrl}`;
                  navigator.clipboard.writeText(clip);
                  alert("Bilgiler panoya kopyalandı!");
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
    </div>
  );
};

