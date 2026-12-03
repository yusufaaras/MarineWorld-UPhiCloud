import React, { useState } from "react";
import {
  X,
  Sparkles,
  Upload,
  Image as ImageIcon,
  Save,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Building2,
  Play,
  Cpu,
  RefreshCw,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { doc, setDoc, collection, getDocs, query, where, getDoc } from "firebase/firestore";
import { sanitizeDocKey, saveCommercialProperty } from "@/lib/repositories/commercialRepository";
import { setFastProperty } from "@/lib/services/fastPropertyCache";
import { useEffect } from "react";

interface LandmarkAdCreativeModalProps {
  companyId: string;
  companyName: string;
  canonicalPropertyKey: string;
  cityId: string;
  regionCode: string;
  slotId?: string;
  tier?: string;
  initialCreative?: {
    headline?: string;
    subheadline?: string;
    description?: string;
    mediaUrl?: string;
    bannerUrl?: string;
    logoUrl?: string;
    galleryImages?: string[];
    features?: string[];
    ctaLabel?: string;
    ctaHref?: string;
    featuredOfferingName?: string;
    featuredOfferingType?: string;
  };
  onClose: () => void;
  onSaved?: (updatedCreative: any) => void;
}

const MARITIME_PRESET_IMAGES = [
  {
    name: "Autonomous Mega Port",
    url: "https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=2000&q=85",
  },
  {
    name: "Deep Ocean Horizon",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2000&q=85",
  },
  {
    name: "Modern Container Terminal",
    url: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=2000&q=85",
  },
  {
    name: "High-Tech Vessel Fleet",
    url: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=2000&q=85",
  },
  {
    name: "Smart Harbor Twilight",
    url: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=2000&q=85",
  },
];

export const LandmarkAdCreativeModal: React.FC<LandmarkAdCreativeModalProps> = ({
  companyId,
  companyName,
  canonicalPropertyKey,
  cityId,
  regionCode,
  slotId,
  tier,
  initialCreative,
  onClose,
  onSaved,
}) => {
  const initialMedia =
    initialCreative?.mediaUrl ||
    (initialCreative as any)?.bannerUrl ||
    MARITIME_PRESET_IMAGES[0].url;
  const initialLogo =
    (initialCreative as any)?.logoUrl ||
    (initialCreative as any)?.companyLogo ||
    (initialCreative as any)?.logo ||
    "";
  const safeInitialLogo = initialLogo === initialMedia ? "" : initialLogo;

  const [headline, setHeadline] = useState(
    initialCreative?.headline || companyName || "Pioneering Maritime Leader"
  );
  const [subheadline, setSubheadline] = useState(
    initialCreative?.subheadline || "Premier AI-Native Commercial Anchor"
  );
  const [description, setDescription] = useState(
    initialCreative?.description ||
      "Establish your specialized maritime portfolio, certified supply chain network, and regional infrastructure solutions."
  );
  const [mediaUrl, setMediaUrl] = useState(initialMedia);
  const [logoUrl, setLogoUrl] = useState<string>(safeInitialLogo);
  const [galleryImages, setGalleryImages] = useState<string[]>(
    (initialCreative as any)?.galleryImages || []
  );
  const [features, setFeatures] = useState<string[]>(
    (initialCreative as any)?.features || [
      "Certified Maritime Operations",
      "24/7 Regional Port Access",
      "Autonomous Logistics Ready",
    ]
  );
  const [newFeatureInput, setNewFeatureInput] = useState("");
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  const [ctaLabel, setCtaLabel] = useState(
    initialCreative?.ctaLabel || "LAUNCH WORKSPACE"
  );
  const [ctaHref, setCtaHref] = useState(
    initialCreative?.ctaHref || `/companies/${companyId}`
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-fetch latest creative from Firestore if modal opened
  useEffect(() => {
    let isMounted = true;
    const fetchExistingCreative = async () => {
      try {
        const resolvedCityId = (
          cityId ||
          (canonicalPropertyKey.includes("::")
            ? canonicalPropertyKey.split("::")[0]
            : canonicalPropertyKey.includes("__")
            ? canonicalPropertyKey.split("__")[0]
            : "marinecommerce")
        ).toLowerCase().trim();

        const resolvedRegionCode = (
          regionCode ||
          (canonicalPropertyKey.includes("::")
            ? canonicalPropertyKey.split("::")[1]
            : canonicalPropertyKey.includes("__")
            ? canonicalPropertyKey.split("__")[1]
            : "GLOBAL")
        ).toUpperCase().trim();

        const normalizedSlotId = (
          slotId ||
          (canonicalPropertyKey.includes("::")
            ? canonicalPropertyKey.split("::")[2]
            : canonicalPropertyKey.includes("__")
            ? canonicalPropertyKey.split("__")[2]
            : "lm-01")
        ).toLowerCase().trim();

        const rawKey = canonicalPropertyKey || `${resolvedCityId}::${resolvedRegionCode}::${normalizedSlotId.toUpperCase()}`;
        const safeKey = sanitizeDocKey(rawKey);

        const propRef = doc(db, "properties", safeKey);
        const propSnap = await getDoc(propRef);
        let existingData = propSnap.exists() ? propSnap.data() : null;

        if (!existingData && companyId) {
          const tenantRef = doc(db, "companies", companyId, "commercialInventory", safeKey);
          const tenantSnap = await getDoc(tenantRef);
          if (tenantSnap.exists()) existingData = tenantSnap.data();
        }

        if (existingData && existingData.creative && isMounted) {
          const cr = existingData.creative;
          if (cr.headline) setHeadline(cr.headline);
          if (cr.subheadline) setSubheadline(cr.subheadline);
          if (cr.description) setDescription(cr.description);
          if (cr.mediaUrl || cr.bannerUrl) setMediaUrl(cr.mediaUrl || cr.bannerUrl);
          if (cr.logoUrl) setLogoUrl(cr.logoUrl);
          if (Array.isArray(cr.galleryImages) && cr.galleryImages.length > 0) setGalleryImages(cr.galleryImages);
          if (Array.isArray(cr.features) && cr.features.length > 0) setFeatures(cr.features);
          if (cr.ctaLabel) setCtaLabel(cr.ctaLabel);
          if (cr.ctaHref) setCtaHref(cr.ctaHref);
        }
      } catch (err) {
        console.warn("[CreativeModal] Auto-fetch creative error:", err);
      }
    };

    fetchExistingCreative();
    return () => {
      isMounted = false;
    };
  }, [canonicalPropertyKey, companyId, cityId, regionCode, slotId]);

  // File to high-performance compressed base64 / data URL
  const compressImageFile = (file: File, maxW = 1280, maxH = 720, quality = 0.8): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;

          if (width > maxW || height > maxH) {
            const ratio = Math.min(maxW / width, maxH / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, width, height);
            const isPng = file.type === "image/png" || file.type.includes("png");
            const mimeType = (isPng && width <= 256) ? "image/png" : "image/jpeg";
            const dataUrl = canvas.toDataURL(mimeType, quality);
            resolve(dataUrl);
          } else {
            resolve(event.target?.result as string);
          }
        };
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = event.target?.result as string;
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file, 1280, 720, 0.8);
      setMediaUrl(dataUrl);
      setActiveImageIndex(0);
    } catch (err: any) {
      setError("Failed to process main image file.");
    } finally {
      setIsUploading(false);
      try { e.target.value = ""; } catch {}
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingLogo(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file, 256, 256, 0.85);
      setLogoUrl(dataUrl);
    } catch (err: any) {
      setError("Failed to process logo file.");
    } finally {
      setIsUploadingLogo(false);
      try { e.target.value = ""; } catch {}
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingGallery(true);
    setError(null);
    try {
      const newUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        if (galleryImages.length + newUrls.length >= 6) break;
        const dataUrl = await compressImageFile(files[i], 1024, 576, 0.75);
        newUrls.push(dataUrl);
      }
      setGalleryImages((prev) => [...prev, ...newUrls].slice(0, 6));
    } catch (err: any) {
      setError("Failed to process gallery images.");
    } finally {
      setIsUploadingGallery(false);
      try { e.target.value = ""; } catch {}
    }
  };

  const handleAddFeature = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFeatureInput.trim();
    if (!trimmed) return;
    if (features.length >= 8) {
      setError("Maximum 8 highlights allowed.");
      return;
    }
    setFeatures((prev) => [...prev, trimmed]);
    setNewFeatureInput("");
  };

  const handleRemoveFeature = (index: number) => {
    setFeatures((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveGalleryImage = (index: number) => {
    setGalleryImages((prev) => prev.filter((_, i) => i !== index));
    if (activeImageIndex >= index && activeImageIndex > 0) {
      setActiveImageIndex((prev) => prev - 1);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);

    try {
      const creativePayload = {
        headline: headline.trim(),
        subheadline: subheadline.trim(),
        description: description.trim(),
        mediaUrl: mediaUrl.trim(),
        bannerUrl: mediaUrl.trim(),
        logoUrl: logoUrl.trim(),
        galleryImages: galleryImages.filter(Boolean),
        features: features.filter(Boolean),
        ctaLabel: ctaLabel.trim(),
        ctaHref: ctaHref.trim(),
        updatedAt: new Date().toISOString(),
        companyId,
        companyName,
      };

      const resolvedCityId = (
        cityId ||
        (canonicalPropertyKey.includes("::")
          ? canonicalPropertyKey.split("::")[0]
          : canonicalPropertyKey.includes("__")
          ? canonicalPropertyKey.split("__")[0]
          : "marinecommerce")
      ).toLowerCase().trim();

      const resolvedRegionCode = (
        regionCode ||
        (canonicalPropertyKey.includes("::")
          ? canonicalPropertyKey.split("::")[1]
          : canonicalPropertyKey.includes("__")
          ? canonicalPropertyKey.split("__")[1]
          : "GLOBAL")
      ).toUpperCase().trim();

      const normalizedSlotId = (
        slotId ||
        (canonicalPropertyKey.includes("::")
          ? canonicalPropertyKey.split("::")[2]
          : canonicalPropertyKey.includes("__")
          ? canonicalPropertyKey.split("__")[2]
          : "lm-01")
      ).toLowerCase().trim();

      const normalizedTier =
        tier ||
        (normalizedSlotId.includes("lm")
          ? "LANDMARK"
          : normalizedSlotId.includes("fs")
          ? "FLAGSHIP"
          : "PRESENCE");

      const rawKey = canonicalPropertyKey || `${resolvedCityId}::${resolvedRegionCode}::${normalizedSlotId.toUpperCase()}`;

      const propertyDataToSave = {
        canonicalPropertyKey: rawKey,
        propertyKey: rawKey,
        cityId: resolvedCityId,
        city: resolvedCityId,
        regionCode: resolvedRegionCode,
        slotId: normalizedSlotId,
        tier: normalizedTier,
        propertyName: headline.trim(),
        frontageDescription: description.trim(),
        tenantCompanyId: companyId,
        tenantCompanyName: companyName,
        companyId,
        companyName,
        availabilityStatus: "ACTIVE",
        commercialStatus: "ACTIVE",
        status: "ACTIVE",
        creative: creativePayload,
        updatedAt: new Date().toISOString(),
      };

      // 1. Save to all canonical key variants in Firestore properties collection
      const keysToSave = [
        sanitizeDocKey(rawKey),
        rawKey,
        `${resolvedCityId}__${resolvedRegionCode}__${normalizedSlotId.toUpperCase()}`,
        `${resolvedCityId}::${resolvedRegionCode}::${normalizedSlotId.toUpperCase()}`,
        `${resolvedCityId}__GLOBAL__${normalizedSlotId.toUpperCase()}`,
        `${resolvedCityId}::GLOBAL::${normalizedSlotId.toUpperCase()}`,
        `${resolvedCityId}__${normalizedSlotId.toUpperCase()}`,
        `${resolvedCityId}::${normalizedSlotId.toUpperCase()}`,
      ].filter(Boolean);

      for (const k of Array.from(new Set(keysToSave))) {
        try {
          const propRef = doc(db, "properties", sanitizeDocKey(k));
          await setDoc(propRef, propertyDataToSave, { merge: true });
        } catch (e) {}
      }

      // 2. Also save to company subcollection
      try {
        const tenantPropRef = doc(
          db,
          "companies",
          companyId,
          "commercialInventory",
          sanitizeDocKey(rawKey)
        );
        await setDoc(
          tenantPropRef,
          {
            ...propertyDataToSave,
            creative: creativePayload,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (subErr) {
        console.warn("[CreativeModal] Tenant subcollection write fallback:", subErr);
      }

      // 3. Sync creative payload to commercialAgreements collection
      try {
        const agrQuery = query(collection(db, "commercialAgreements"), where("companyId", "==", companyId));
        const agrSnap = await getDocs(agrQuery);
        agrSnap.forEach(async (d) => {
          const data = d.data();
          const matches =
            (data.cityId || "").toLowerCase() === resolvedCityId ||
            (data.canonicalPropertyKey || "").toLowerCase().includes(resolvedCityId);
          if (matches) {
            await setDoc(
              doc(db, "commercialAgreements", d.id),
              {
                creative: creativePayload,
                updatedAt: new Date().toISOString(),
              },
              { merge: true }
            );
          }
        });
      } catch (agrErr) {
        console.warn("[CreativeModal] Agreement sync fallback:", agrErr);
      }

      // 4. Update local repository memory store so city entrance & studio views reflect immediately
      try {
        saveCommercialProperty({
          ...propertyDataToSave,
          price: 18000,
          currency: "USD",
          billingPeriod: "YEAR",
        } as any);
      } catch (repoErr) {
        console.warn("[CreativeModal] Local repo sync fallback:", repoErr);
      }

      // 5. Update fast property cache for 0ms instant rendering
      try {
        setFastProperty(propertyDataToSave);
      } catch (cacheErr) {
        console.warn("[CreativeModal] Fast cache write fallback:", cacheErr);
      }

      setSaveSuccess(true);
      if (onSaved) {
        onSaved(creativePayload);
      }

      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 1200);
    } catch (err: any) {
      console.error("[CreativeModal] Error saving creative to Firestore:", err);
      setError(err?.message || "Failed to save creative to Firestore.");
    } finally {
      setIsSaving(false);
    }
  };
  const isPresenceTier = tier === "PRESENCE" || (slotId || "").toLowerCase().startsWith("pr") || (canonicalPropertyKey || "").toLowerCase().includes("pr-");
  const isDistrictsTier = tier === "FLAGSHIP" || tier === "DISTRICTS" || (slotId || "").toLowerCase().startsWith("fs") || (canonicalPropertyKey || "").toLowerCase().includes("fs-");
  const isLandmarkTier = !isPresenceTier && !isDistrictsTier;

  const previewDisplayImage = activeImageIndex === 0 ? mediaUrl : (galleryImages[activeImageIndex - 1] || mediaUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in font-sans">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white font-bold shadow-md ${
              isLandmarkTier ? "bg-amber-600" : isDistrictsTier ? "bg-sky-600" : "bg-indigo-600"
            }`}>
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold tracking-widest text-royal uppercase bg-royal/10 px-2.5 py-0.5 rounded-md border border-royal/20">
                  {canonicalPropertyKey}
                </span>
                <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-md uppercase border flex items-center gap-1 ${
                  isLandmarkTier
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : isDistrictsTier
                    ? "bg-sky-100 text-sky-900 border-sky-300"
                    : "bg-indigo-100 text-indigo-900 border-indigo-300"
                }`}>
                  <CheckCircle2 className="w-3 h-3" />
                  {isLandmarkTier ? "TIER 1: LANDMARK FRONTAGE" : isDistrictsTier ? "TIER 2: CITY DISTRICTS PAVILION" : "TIER 3: COMPANY PRESENCE (NO IMAGE)"}
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mt-1">
                {isLandmarkTier
                  ? "Landmark Frontage Mega Billboard Creative Configuration"
                  : isDistrictsTier
                  ? "City Districts Regional Pavilion Creative Configuration"
                  : "Company Presence Verified Digital Directory Configuration"}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 space-y-8 flex-1">
          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {error}
            </div>
          )}

          {saveSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg animate-fade-in">
              <CheckCircle2 className="w-5 h-5" />
              <span>Commercial creative saved and broadcast live to Sector City!</span>
            </div>
          )}

          {/* 1. LIVE PREVIEW BANNER */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-royal" />
                <span>
                  {isLandmarkTier
                    ? "Landmark Frontage Live Preview (Top Sector City Hero)"
                    : isDistrictsTier
                    ? "City Districts Live Preview (Pavilion & Hub Corridor)"
                    : "Company Presence Live Preview (Verified Directory Card - No Photo)"}
                </span>
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Broadcast live in {cityId.toUpperCase()}.CITY
              </span>
            </div>

            {/* TIER 1: LANDMARK HERO PREVIEW */}
            {isLandmarkTier && (
              <div className="relative w-full rounded-3xl overflow-hidden h-[420px] sm:h-[480px] flex flex-col justify-end shadow-2xl border border-slate-800 bg-slate-950 isolate select-none">
                <img
                  src={previewDisplayImage}
                  alt={companyName}
                  className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-slate-950/15 pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/40 to-transparent pointer-events-none" />

                <div className="relative z-10 p-6 sm:p-8 max-w-2xl sm:max-w-3xl w-full space-y-3 sm:space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {logoUrl && (
                      <img
                        src={logoUrl}
                        alt={companyName}
                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-contain bg-white/95 p-1 border border-white/20 shadow-md shrink-0"
                      />
                    )}
                    <span className="bg-white text-slate-950 text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-md shadow-xs shrink-0">
                      RESERVED
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-400 text-[10px] font-bold uppercase tracking-wider bg-emerald-950/60 border border-emerald-500/40 px-3 py-1 rounded-md backdrop-blur-md shrink-0">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                      <span>VERIFIED</span>
                    </span>
                    <span className="text-white/90 text-[10px] font-mono uppercase tracking-wider bg-slate-900/70 border border-white/10 px-2.5 py-1 rounded-md backdrop-blur-md shrink-0">
                      {regionCode} EDITION
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-[1.15] break-words line-clamp-2">
                    {headline || companyName}
                  </h3>

                  {subheadline && (
                    <div className="text-sky-300 text-xs sm:text-sm font-semibold tracking-wide line-clamp-1 break-words">
                      {subheadline}
                    </div>
                  )}

                  <p className="text-white/90 text-xs sm:text-sm font-light leading-relaxed line-clamp-2 sm:line-clamp-3 break-words">
                    {description}
                  </p>

                  {features.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5 max-w-xl">
                      {features.slice(0, 4).map((feat, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-0.5 rounded-md bg-white/10 border border-white/20 text-white/90 text-[10px] font-medium backdrop-blur-xs flex items-center gap-1 max-w-full truncate"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                          <span className="truncate">{feat}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {galleryImages.length > 0 && (
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveImageIndex(0)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${
                          activeImageIndex === 0
                            ? "bg-white text-slate-950 shadow-md scale-105"
                            : "bg-black/50 text-white/80 hover:bg-black/80 border border-white/20"
                        }`}
                      >
                        Cover Banner
                      </button>
                      {galleryImages.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveImageIndex(idx + 1)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${
                            activeImageIndex === idx + 1
                              ? "bg-white text-slate-950 shadow-md scale-105"
                              : "bg-black/50 text-white/80 hover:bg-black/80 border border-white/20"
                          }`}
                        >
                          Gallery {idx + 1}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-royal text-white font-bold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-royal/20">
                      <Play className="w-3.5 h-3.5 fill-white text-white" />
                      <span>{ctaLabel || "LAUNCH WORKSPACE"}</span>
                    </div>

                    <div className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900/80 text-white font-medium text-xs sm:text-sm uppercase tracking-wider border border-white/20 backdrop-blur-md shadow-md">
                      <Cpu className="w-4 h-4 text-sky-400" />
                      <span>AI ASSISTANT</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TIER 2: CITY DISTRICTS 16:9 CARD PREVIEW */}
            {isDistrictsTier && (
              <div className="max-w-md mx-auto bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-md flex flex-col justify-between">
                <div className="aspect-[16/9] overflow-hidden relative bg-slate-950 isolate">
                  <img
                    src={previewDisplayImage}
                    alt={companyName}
                    className="w-full h-full object-cover object-center pointer-events-none select-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent pointer-events-none" />
                  
                  <div className="absolute top-3 left-3 bg-slate-950/75 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-2 border border-white/20 shadow-xs">
                    <span className="tracking-wide uppercase text-[11px] font-semibold">{headline || "REGIONAL CORRIDOR"}</span>
                  </div>

                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-white/90 text-xs font-mono">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="truncate">{subheadline || "Commercial District Hub"}</span>
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-slate-300 font-bold bg-slate-900 px-2 py-0.5 rounded border border-royal/40/30 shrink-0">
                      District Pavilion
                    </span>
                  </div>
                </div>

                <div className="p-6 space-y-4 bg-white">
                  <div className="space-y-2">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug line-clamp-2 break-words">
                      {headline}
                    </h3>
                    <p className="text-xs text-slate-500 font-light leading-relaxed line-clamp-2 break-words">
                      {description}
                    </p>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    {features.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {features.slice(0, 3).map((cap, i) => (
                          <span
                            key={i}
                            className="text-[11px] bg-slate-50 border border-slate-200/80 text-slate-700 px-2.5 py-1 rounded-md font-medium"
                          >
                            {cap}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between">
                      <span className="text-[10.5px] font-mono text-slate-400 uppercase tracking-wider">
                        Commercial Corridor
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-royal">
                        <span>Explore District &rarr;</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TIER 3: COMPANY PRESENCE CLEAN CARD PREVIEW (NO PHOTO) */}
            {isPresenceTier && (
              <div className="max-w-md mx-auto bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 shadow-md flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-royal bg-royal/5 px-2.5 py-1 rounded-md border border-royal/20 shrink-0">
                      <Building2 className="w-3.5 h-3.5 text-royal" />
                      <span>VERIFIED COMMERCIAL PRESENCE</span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 shrink-0">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Active</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt={companyName}
                        className="w-11 h-11 rounded-xl object-contain border border-slate-100 bg-slate-50 p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-royal/5 border border-royal/20 text-royal font-bold flex items-center justify-center shrink-0 text-sm">
                        {(companyName || "MW").substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h3 className="text-base font-bold text-slate-900 leading-snug break-words line-clamp-1">
                        {companyName}
                      </h3>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        <span>{subheadline || regionCode || "Global"}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 font-light leading-relaxed line-clamp-2 break-words">
                    {description || `Specialized maritime supply chain and logistics services.`}
                  </p>

                  {features.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {features.slice(0, 3).map((cap, i) => (
                        <span
                          key={i}
                          className="text-[11px] bg-slate-50 border border-slate-200/80 text-slate-700 px-2.5 py-1 rounded-md font-medium"
                        >
                          {cap}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10.5px] font-mono uppercase tracking-wider text-slate-400">
                    COMMERCIAL PRESENCE
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-royal flex items-center gap-1">
                    <span>LAUNCH WORKSPACE &rarr;</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 2. CREATIVE CONFIGURATION FORM */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left Form: Text, Logo, Features & Navigation */}
            <div className="space-y-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-200">
                1. Copy, Brand Logo & Capability Tags
              </h4>

              {/* Logo Upload */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                  Company Brand Logo (Cloud Storage)
                </label>
                <div className="flex items-center gap-4">
                  {logoUrl ? (
                    <div className="relative w-14 h-14 rounded-2xl border border-slate-300 bg-white p-1 shadow-xs shrink-0 flex items-center justify-center overflow-hidden">
                      <img
                        src={logoUrl}
                        alt="Logo"
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setLogoUrl("")}
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] hover:bg-rose-700 cursor-pointer"
                      >
                        &times;
                      </button>
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-2xl border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0 bg-white">
                      <Building2 className="w-6 h-6 text-slate-300" />
                    </div>
                  )}

                  <div className="flex-1 space-y-1.5">
                    <label className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1.5 shadow-xs transition-colors">
                      <Upload className="w-3.5 h-3.5 text-royal" />
                      <span>{isUploadingLogo ? "Uploading..." : "Upload Logo"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-slate-400">
                      Square PNG or SVG recommended.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                  Headline / Company Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Poseidon Advanced Propulsion Systems"
                  className="w-full h-11 px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/30 focus:border-royal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                  {isPresenceTier ? "Location / Region" : "Subheadline / Tagline"}
                </label>
                <input
                  type="text"
                  value={subheadline}
                  onChange={(e) => setSubheadline(e.target.value)}
                  placeholder="e.g. Global / Monaco Hub"
                  className="w-full h-11 px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/30 focus:border-royal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                  Description / Commercial Value Statement <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Summarize your company's capabilities, maritime solutions, and commercial offering..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/30 focus:border-royal leading-relaxed"
                />
              </div>

              {/* Feature Highlights Manager */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                    Capabilities & Highlights Tags
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {features.length} / 8 tags
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {features.map((feat, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                    >
                      <span>{feat}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFeature(idx)}
                        className="text-slate-400 hover:text-rose-600 font-bold text-xs cursor-pointer"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newFeatureInput}
                    onChange={(e) => setNewFeatureInput(e.target.value)}
                    placeholder="Add tag (e.g. ISO 9001 Certified)..."
                    className="flex-1 h-9 px-3 bg-white rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-royal/30"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddFeature(e);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    className="px-3.5 h-9 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* CTA Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="LAUNCH WORKSPACE"
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/30 focus:border-royal"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                    Target URL / Route
                  </label>
                  <input
                    type="text"
                    value={ctaHref}
                    onChange={(e) => setCtaHref(e.target.value)}
                    placeholder={`/companies/${companyId}`}
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/30 focus:border-royal"
                  />
                </div>
              </div>
            </div>

            {/* Right Form: Main Banner & Multiple Gallery Images OR Presence Info */}
            <div className="space-y-5">
              {isPresenceTier ? (
                /* Company Presence Info (No Photo Needed) */
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-200">
                    2. Visual Requirements & Property Specifications
                  </h4>

                  <div className="p-6 rounded-3xl bg-indigo-50/60 border border-indigo-200/80 space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-indigo-950">
                        No Photo / Background Image Required
                      </h4>
                      <p className="text-xs text-indigo-900/80 font-light leading-relaxed mt-1">
                        <strong>COMPANY PRESENCE</strong> commercial placement is broadcast inside the Sector City "COMPANY PRESENCE" section in a verified directory card format.
                      </p>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-indigo-200/60 text-xs text-indigo-950">
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Uploaded company logo is displayed prominently.</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Strict maximum capacity of 3 approved enterprise placements.</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Responsive layout with zero overflow on all desktop and mobile devices.</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Landmark / Districts Photo Upload Section */
                <>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-200">
                    2. Commercial Media & Imagery Gallery
                  </h4>

                  {/* Main Billboard Banner Card */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                          {isDistrictsTier ? "Pavilion / Corridor Image (16:9)" : "Main Hero Billboard Image (Background)"}
                        </label>
                        <p className="text-[10px] text-slate-400">
                          {isDistrictsTier ? "High-resolution 16:9 landscape photography." : "Full-width high-resolution landscape photography."}
                        </p>
                      </div>

                      <label className="px-3.5 py-1.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-xs transition-colors shrink-0">
                        <Upload className="w-3.5 h-3.5 text-white" />
                        <span>{isUploading ? "Uploading..." : "Upload Image"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* Active Main Banner Preview Thumbnail */}
                    <div className="relative rounded-2xl overflow-hidden aspect-video bg-slate-900 border border-slate-200 shadow-sm group">
                      <img
                        src={mediaUrl}
                        alt="Main Banner"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 left-2 px-2.5 py-1 rounded-md bg-slate-950/80 text-sky-300 text-[9px] font-mono font-bold uppercase tracking-wider backdrop-blur-xs">
                        Active Selected Image
                      </div>
                    </div>
                  </div>

                  {/* Upload Additional Gallery Images (Landmark only) */}
                  {isLandmarkTier && (
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                            Additional Gallery Slides ({galleryImages.length}/6)
                          </label>
                          <p className="text-[10px] text-slate-400">
                            Upload additional slides for multi-image gallery showcase.
                          </p>
                        </div>

                        <label className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1.5 shadow-xs transition-colors shrink-0">
                          <Upload className="w-3.5 h-3.5 text-royal" />
                          <span>{isUploadingGallery ? "Uploading..." : "+ Add Image"}</span>
                          <input
                            type="file"
                            multiple
                            accept="image/*"
                            onChange={handleGalleryUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {galleryImages.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          {galleryImages.map((imgUrl, idx) => (
                            <div
                              key={idx}
                              className="relative rounded-xl overflow-hidden aspect-video border border-slate-200 group bg-slate-900 shadow-xs"
                            >
                              <img
                                src={imgUrl}
                                alt={`Gallery ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-mono">
                                #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveGalleryImage(idx)}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs hover:bg-rose-700 shadow-md cursor-pointer"
                              >
                                &times;
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-3 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl bg-white">
                          No additional gallery slides added yet.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Image URL Direct Input */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                      Or Paste Image Direct URL
                    </label>
                    <input
                      type="text"
                      value={mediaUrl}
                      onChange={(e) => {
                        setMediaUrl(e.target.value);
                        setActiveImageIndex(0);
                      }}
                      placeholder="https://..."
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/30 focus:border-royal"
                    />
                  </div>

                  {/* Curated Presets */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                      Or Select from Curated Maritime Photography
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {MARITIME_PRESET_IMAGES.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => {
                            setMediaUrl(preset.url);
                            setActiveImageIndex(0);
                          }}
                          className={`p-2 rounded-xl border text-left text-[11px] font-medium transition-all flex flex-col gap-1.5 cursor-pointer ${
                            mediaUrl === preset.url && activeImageIndex === 0
                              ? "border-royal bg-royal/10 text-royal font-bold shadow-xs ring-1 ring-royal"
                              : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.name}
                            className="w-full h-14 rounded-lg object-cover"
                          />
                          <span className="truncate">{preset.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 sticky bottom-0 z-20">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer transition-all"
          >
            Cancel
          </button>

          <button
            onClick={handleSave}
            disabled={isSaving || !headline.trim() || (!isPresenceTier && !mediaUrl.trim())}
            className="px-6 py-3 rounded-xl bg-royal hover:bg-royal-dark text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg hover:shadow-royal/20 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Creative & Broadcast Live</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
