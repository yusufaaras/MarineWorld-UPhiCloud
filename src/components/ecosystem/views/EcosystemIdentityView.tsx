import React, { useState, useRef, useEffect } from "react";
import {
  Layers,
  ExternalLink,
  ShieldCheck,
  Upload,
  Trash2,
  Loader2,
  Check,
} from "lucide-react";
import {
  updateEcosystemOrganizationProfile,
  type EcosystemOrganizationSummary,
} from "@/lib/services/ecosystemOrganizationService";
import {
  uploadFileToStorage,
  deleteFileFromStorage,
  validateStorageFile,
} from "@/lib/services/storageService";
import { PublicOrganizationProfile } from "@/components/organization/PublicOrganizationProfile";

interface EcosystemIdentityViewProps {
  organization: EcosystemOrganizationSummary;
  onNavigateUrl?: (url: string) => void;
  onOrganizationUpdated?: (org: EcosystemOrganizationSummary) => void;
}

export function EcosystemIdentityView({
  organization,
  onNavigateUrl,
  onOrganizationUpdated,
}: EcosystemIdentityViewProps) {
  const [logoUrl, setLogoUrl] = useState(organization.logoUrl || organization.logo || "");
  const [logoError, setLogoError] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLogoUrl(organization.logoUrl || organization.logo || "");
    setLogoError(false);
  }, [organization.logoUrl, organization.logo]);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    const validation = validateStorageFile(file, "IMAGE", 5 * 1024 * 1024);
    if (!validation.valid) {
      setUploadError(validation.error || "Invalid image file.");
      if (logoInputRef.current) logoInputRef.current.value = "";
      return;
    }

    setIsUploadingLogo(true);
    setLogoUploadProgress(15);

    try {
      const uploaded = await uploadFileToStorage(file, {
        companyId: organization.id,
        categoryFolder: "brand",
        fileRole: "ecosystem_logo",
        onProgress: (pct) => setLogoUploadProgress(pct),
      });

      setLogoUrl(uploaded.url);
      setLogoError(false);

      const updated = await updateEcosystemOrganizationProfile(organization.id, {
        logo: uploaded.url,
        logoUrl: uploaded.url,
        logoCleared: false,
      } as any);
      if (updated && onOrganizationUpdated) {
        onOrganizationUpdated(updated);
      }
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload logo.");
    } finally {
      setIsUploadingLogo(false);
      setLogoUploadProgress(0);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    const prevLogo = logoUrl;
    setLogoUrl("");
    setLogoError(false);
    if (prevLogo) {
      await deleteFileFromStorage(prevLogo).catch(() => {});
    }
    const updated = await updateEcosystemOrganizationProfile(organization.id, {
      logo: "",
      logoUrl: "",
      logoCleared: true,
    } as any);
    if (updated && onOrganizationUpdated) {
      onOrganizationUpdated(updated);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-royal uppercase tracking-widest mb-1">
            <Layers className="w-4 h-4 text-royal" />
            <span>AI-Native Organization Identity</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            PUBLIC ORGANIZATION PROFILE
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Your organization maintains its own public AI-Native presence inside MarineWorld.
          </p>
        </div>

        <button
          onClick={() => {
            if (onNavigateUrl) onNavigateUrl(`/companies/${organization.slug}`);
          }}
          className="px-4 py-2.5 rounded-xl bg-royal hover:bg-royal-dark text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-center"
        >
          <span>Open Public Organization Page</span>
          <ExternalLink className="w-4 h-4" />
        </button>
      </div>

      {/* BRAND LOGO & IDENTITY MANAGEMENT BAR */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-[76px] h-[76px] sm:w-[90px] sm:h-[90px] rounded-2xl bg-white border border-slate-200 flex items-center justify-center font-extrabold text-[#154686] text-xl shrink-0 overflow-hidden shadow-2xs uppercase p-1">
            {logoUrl && !logoError ? (
              <img
                src={logoUrl}
                alt={organization.name}
                className="w-full h-full object-contain"
                onError={() => setLogoError(true)}
              />
            ) : (
              <span>{(organization?.name || organization?.legalName || "EC").substring(0, 2).toUpperCase()}</span>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-tight">
                {organization.name} — Brand Logo
              </h3>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                  <Check className="w-3 h-3" />
                  Saved to Firebase
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Upload your ecosystem logo to display next to the <strong className="font-semibold text-slate-700">VERIFIED ORGANIZATION</strong> badge on all public pages.
            </p>
            {uploadError && (
              <p className="text-xs font-bold text-rose-600">{uploadError}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleLogoFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploadingLogo}
            onClick={() => logoInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-2xs disabled:opacity-60"
          >
            {isUploadingLogo ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Uploading ({logoUploadProgress}%)...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>{logoUrl ? "Change Logo" : "Upload Logo"}</span>
              </>
            )}
          </button>

          {logoUrl && (
            <button
              type="button"
              onClick={handleRemoveLogo}
              className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>
      </div>

      {/* PRIVATE VS PUBLIC CLARIFICATION CARD */}
      <div className="p-4 bg-royal/5 border border-royal/20 rounded-2xl flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-royal shrink-0 mt-0.5" />
        <p className="text-xs font-medium text-royal-dark leading-relaxed">
          <strong className="font-extrabold">Ecosystem Hub vs Public Profile:</strong> You are currently inside your private <span className="font-extrabold uppercase">MarineWorld Ecosystem Hub</span> (operating environment for managing member onboarding and accreditation). Public users view your AI-Native Organization page at <code className="font-mono bg-royal/10 px-1.5 py-0.5 rounded text-royal-dark">/companies/{organization.slug}</code>.
        </p>
      </div>

      {/* CANONICAL PUBLIC ORGANIZATION PROFILE PREVIEW */}
      <PublicOrganizationProfile
        organization={{ ...organization, logo: logoUrl, logoUrl }}
        isEmbeddedPreview={true}
        onNavigateUrl={onNavigateUrl}
      />
    </div>
  );
}

