import React, { useState, useRef, useEffect } from "react";
import {
  Settings,
  UserCheck,
  Shield,
  Bell,
  Check,
  Building2,
  Lock,
  Mail,
  Users,
  Upload,
  Trash2,
  Loader2,
  Image as ImageIcon,
} from "lucide-react";
import {
  updateEcosystemOrganizationProfile,
  getEcosystemOrganizationByIdAsync,
  resolveValidMarineSectorCitySlug,
  type EcosystemOrganizationSummary,
} from "@/lib/services/ecosystemOrganizationService";
import { marineSector } from "@/lib/sectors/marine";
import {
  uploadFileToStorage,
  deleteFileFromStorage,
  validateStorageFile,
} from "@/lib/services/storageService";

interface EcosystemSettingsViewProps {
  organization: EcosystemOrganizationSummary;
  onOrganizationUpdated?: (org: EcosystemOrganizationSummary) => void;
}

export function EcosystemSettingsView({
  organization,
  onOrganizationUpdated,
}: EcosystemSettingsViewProps) {
  if (!organization) {
    return (
      <div className="p-12 text-center text-xs font-bold text-slate-500 bg-white rounded-3xl border border-slate-200">
        <Loader2 className="w-5 h-5 animate-spin mx-auto text-royal mb-2" />
        <span>Loading organization settings...</span>
      </div>
    );
  }

  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<"profile" | "enrollment" | "team" | "security">("profile");

  const [displayName, setDisplayName] = useState(organization?.name || "");
  const [legalName, setLegalName] = useState(organization?.legalName ?? organization?.name ?? "");
  const [principalName, setPrincipalName] = useState(organization?.principalAuthorityName || "");
  const [principalRole, setPrincipalRole] = useState(organization?.principalAuthorityRole || "Executive Director");
  const [contactEmail, setContactEmail] = useState(organization?.officialContactEmail || "");
  const [officialWebsite, setOfficialWebsite] = useState(organization?.officialWebsite || "");
  const [country, setCountry] = useState(organization?.country || "");
  const [registrationNumber, setRegistrationNumber] = useState(organization?.registrationNumber || "");
  const [primarySectorCityId, setPrimarySectorCityId] = useState(
    () =>
      resolveValidMarineSectorCitySlug(
        organization?.primarySectorCityId || organization?.sectorCityId
      ) || "shipyard"
  );
  const [tagline, setTagline] = useState(
    organization?.tagline || (organization as any)?.heroTitle || (organization as any)?.ecosystemSubtitle || ""
  );
  const [aboutDescription, setAboutDescription] = useState(organization?.aboutDescription || "");
  const [capabilitiesText, setCapabilitiesText] = useState(
    () => (Array.isArray(organization?.capabilities) ? organization.capabilities.join(", ") : "")
  );
  const [enrollmentCode, setEnrollmentCode] = useState(organization?.enrollmentCode || "");
  const [discountPercentage, setDiscountPercentage] = useState<number>(
    organization?.discountPercentage ?? 20
  );
  const [officialEmailDomain, setOfficialEmailDomain] = useState(
    organization?.officialEmailDomain || ""
  );
  const [teamRoles, setTeamRoles] = useState<Array<{ title: string; desc: string; assigned: string }>>(() => {
    const savedRoles = (organization as any)?.teamRoles;
    if (Array.isArray(savedRoles) && savedRoles.length > 0) {
      return savedRoles;
    }
    return [
      { title: "Executive Director", desc: "Full organization governance & strategic oversight", assigned: organization?.principalAuthorityName || "" },
      { title: "Compliance Commissioner", desc: "Manages member verification & registry clearance", assigned: "Elena Rostova" },
      { title: "Member Services Manager", desc: "Handles enrollment distribution & onboarding support", assigned: "Marcus Van Den Berg" },
      { title: "Ecosystem Observer", desc: "Read-only access to ecosystem metrics & performance reports", assigned: "Dr. Aris Thorne (Audit & Legal Board Chair)" },
    ];
  });
  const [logoUrl, setLogoUrl] = useState(organization?.logoUrl || organization?.logo || "");
  const [logoError, setLogoError] = useState(false);

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!organization?.id) return;
    setDisplayName(organization.name || "");
    setLegalName(organization.legalName ?? organization.name ?? "");
    setPrincipalName(organization.principalAuthorityName || "");
    setPrincipalRole(organization.principalAuthorityRole || "Executive Director");
    setContactEmail(organization.officialContactEmail || "");
    setOfficialWebsite(organization.officialWebsite || "");
    setCountry(organization.country || "");
    setRegistrationNumber(organization.registrationNumber || "");
    setPrimarySectorCityId(
      resolveValidMarineSectorCitySlug(
        organization.primarySectorCityId || organization.sectorCityId
      ) || "shipyard"
    );
    setTagline(
      organization.tagline || (organization as any)?.heroTitle || (organization as any)?.ecosystemSubtitle || ""
    );
    setAboutDescription(organization.aboutDescription || "");
    setCapabilitiesText(
      Array.isArray(organization.capabilities) ? organization.capabilities.join(", ") : ""
    );
    setEnrollmentCode(organization.enrollmentCode || organization.businessId || (organization as any)?.mwCompanyDigitalId || "");
    setDiscountPercentage(organization.discountPercentage ?? 20);
    setOfficialEmailDomain(organization.officialEmailDomain || "");
    if (Array.isArray((organization as any)?.teamRoles) && (organization as any)?.teamRoles.length > 0) {
      setTeamRoles((organization as any).teamRoles);
    }
    setLogoUrl(organization.logoUrl || organization.logo || "");
    setLogoError(false);

    let active = true;
    if (!organization.logoUrl && !organization.logo) {
      getEcosystemOrganizationByIdAsync(organization.id).then((fresh) => {
        if (!active || !fresh) return;
        const freshLogo = (fresh.logoUrl || fresh.logo || "").trim();
        if (freshLogo) {
          setLogoUrl(freshLogo);
          setLogoError(false);
          if (onOrganizationUpdated) {
            onOrganizationUpdated(fresh);
          }
        }
      });
    }
    return () => {
      active = false;
    };
  }, [organization?.id, (organization as any)?.updatedAt]);

  useEffect(() => {
    const incomingLogo = organization.logoUrl || organization.logo || "";
    if (incomingLogo && incomingLogo !== logoUrl && !isUploadingLogo) {
      setLogoUrl(incomingLogo);
      setLogoError(false);
    }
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

      // Immediately persist the uploaded logo to Firebase Firestore
      const updated = await updateEcosystemOrganizationProfile(organization.id, {
        logo: uploaded.url,
        logoUrl: uploaded.url,
        logoCleared: false,
      } as any);
      if (updated && onOrganizationUpdated) {
        onOrganizationUpdated(updated);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const effectiveLogo = (logoUrl || "").trim();
      const effectiveCode = (enrollmentCode || "").trim().toUpperCase() || organization.enrollmentCode || organization.businessId || "";
      const parsedCapabilities = capabilitiesText
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const updated = await updateEcosystemOrganizationProfile(organization.id, {
        name: displayName.trim(),
        legalName: legalName.trim(),
        principalAuthorityName: principalName.trim(),
        principalAuthorityRole: principalRole.trim(),
        officialContactEmail: contactEmail.trim(),
        officialWebsite: officialWebsite.trim(),
        country: country.trim(),
        registrationNumber: registrationNumber.trim(),
        primarySectorCityId,
        sectorCityId: primarySectorCityId,
        aboutDescription: aboutDescription.trim(),
        description: aboutDescription.trim(),
        tagline: tagline.trim(),
        heroTitle: tagline.trim(),
        ecosystemSubtitle: tagline.trim(),
        capabilities: parsedCapabilities,
        enrollmentCode: effectiveCode,
        businessId: effectiveCode,
        mwCompanyDigitalId: effectiveCode,
        discountPercentage: Number.isFinite(Number(discountPercentage))
          ? Number(discountPercentage)
          : organization.discountPercentage,
        officialEmailDomain: officialEmailDomain.trim().replace(/^@/, ""),
        logo: effectiveLogo,
        logoUrl: effectiveLogo,
        ...({
          teamRoles,
          logoCleared: !effectiveLogo,
          profileUpdatedByUser: true,
        } as any),
      });

      if (updated) {
        setDisplayName(updated.name || "");
        setLegalName(updated.legalName ?? updated.name ?? "");
        setPrincipalName(updated.principalAuthorityName || "");
        setPrincipalRole(updated.principalAuthorityRole || "Executive Director");
        setContactEmail(updated.officialContactEmail || "");
        setOfficialWebsite(updated.officialWebsite || "");
        setCountry(updated.country || "");
        setRegistrationNumber(updated.registrationNumber || "");
        setAboutDescription(updated.aboutDescription || "");
        setTagline(
          updated.tagline || (updated as any).heroTitle || (updated as any).ecosystemSubtitle || ""
        );
        setEnrollmentCode(updated.enrollmentCode || "");
        setDiscountPercentage(updated.discountPercentage ?? 20);
        setOfficialEmailDomain(updated.officialEmailDomain || "");
        if (updated.logoUrl || updated.logo) {
          setLogoUrl(updated.logoUrl || updated.logo || "");
        }
        if (onOrganizationUpdated) {
          onOrganizationUpdated(updated);
        }
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch (err) {
      console.error("[EcosystemSettingsView] Save error:", err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-royal uppercase tracking-widest mb-1">
            <Settings className="w-4 h-4 text-royal" />
            <span>Governance & Administration</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            ORGANIZATION SETTINGS
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Configure institutional profile, enrollment parameters, human team roles, and security policies.
          </p>
        </div>
      </div>

      {/* SETTINGS SUB-TABS */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveSubTab("profile")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "profile"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Organization Profile
        </button>

        <button
          onClick={() => setActiveSubTab("enrollment")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "enrollment"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Enrollment Program
        </button>

        <button
          onClick={() => setActiveSubTab("team")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "team"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Team & Roles
        </button>

        <button
          onClick={() => setActiveSubTab("security")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "security"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Security & Access
        </button>
      </div>

      {/* PROFILE FORM */}
      {activeSubTab === "profile" && (
        <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
          {/* ORGANIZATION BRAND LOGO UPLOAD SECTION */}
          <div className="p-5 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white border border-slate-200 flex items-center justify-center font-extrabold text-royal text-2xl shrink-0 overflow-hidden shadow-2xs uppercase p-1">
                {logoUrl && !logoError ? (
                  <img
                    src={logoUrl}
                    alt={displayName || organization.name}
                    className="w-full h-full object-contain"
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <span>{(displayName || organization?.name || organization?.legalName || "EC").substring(0, 2).toUpperCase()}</span>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Ecosystem Organization Logo
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-royal/10 text-royal text-[10px] font-bold">
                    Firebase Cloud Storage
                  </span>
                </div>
                <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                  Displayed next to the <strong className="font-semibold text-slate-700">VERIFIED ORGANIZATION</strong> badge on your public ecosystem page and inside your Ecosystem Hub sidebar.
                </p>
                {uploadError && (
                  <p className="text-xs font-bold text-rose-600 mt-1">{uploadError}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Organization Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Legal Entity Name
              </label>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Principal Authority Name
              </label>
              <input
                type="text"
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Principal Authority Role / Title
              </label>
              <input
                type="text"
                value={principalRole}
                onChange={(e) => setPrincipalRole(e.target.value)}
                placeholder="e.g. Executive Director"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Official Contact Email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Official Website URL
              </label>
              <input
                type="text"
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://www.organization.org"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Country / Jurisdiction
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. Netherlands, Turkey, Global"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Official Registration Number
              </label>
              <input
                type="text"
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                placeholder="e.g. TR-16-098241"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Primary Sector City (*.CITY)
              </label>
              <select
                value={primarySectorCityId}
                onChange={(e) => setPrimarySectorCityId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal cursor-pointer"
              >
                {(marineSector.explorer?.cities || []).map((city) => {
                  const slug = (city.slug || city.id).toLowerCase().replace(/\.city$/i, "");
                  return (
                    <option key={slug} value={slug}>
                      {slug.toUpperCase()}.CITY — {city.title || city.name || slug}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Core Capabilities (Comma-separated)
              </label>
              <input
                type="text"
                value={capabilitiesText}
                onChange={(e) => setCapabilitiesText(e.target.value)}
                placeholder="Motor Yacht Manufacturing, Global Dealer Network, ..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            {/* ECOSYSTEM PUBLIC HERO & BANNER IDENTITY (PUBLIC DISPLAY BLOCK) */}
            <div className="md:col-span-2 p-5 rounded-2xl bg-gradient-to-r from-slate-50 to-blue-50/40 border-2 border-dashed border-rose-300 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-200/80 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 animate-ping"></span>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    Ecosystem Hero &amp; Brand Identity (Live Public Display)
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200 self-start sm:self-auto">
                  Live Public Surface
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                These 3 fields (<strong>Primary Headline</strong>, <strong>Description / Subtitle</strong>, and <strong>MarineWorld Digital ID</strong>) are prominently featured beside your logo on your public ecosystem profile (<code>/companies/...</code>) and update immediately when saved.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                    1. Ecosystem Primary Headline / Tagline
                  </label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g. B2B Ecosystem & Digital Showroom"
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal shadow-2xs"
                  />
                  <p className="text-[10.5px] text-slate-500 mt-1">
                    Bold primary title shown beside your official logo. E.g. <em>B2B Ecosystem &amp; Digital Showroom</em>
                  </p>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                    2. Ecosystem Description / Subtitle
                  </label>
                  <textarea
                    rows={2}
                    value={aboutDescription}
                    onChange={(e) => setAboutDescription(e.target.value)}
                    placeholder={`e.g. Connecting companies, dealers, and partners across ${country || "the Mediterranean"}.`}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal shadow-2xs"
                  />
                  <p className="text-[10.5px] text-slate-500 mt-1">
                    Secondary descriptive text shown directly below the primary headline. E.g. <em>Connecting companies, dealers, and partners across the Mediterranean.</em>
                  </p>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                    3. MarineWorld Ecosystem Digital ID / Registry Code (MW Code)
                  </label>
                  <input
                    type="text"
                    value={enrollmentCode}
                    onChange={(e) => setEnrollmentCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MW-ANTA-7260"
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs font-mono font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal shadow-2xs"
                  />
                  <p className="text-[10.5px] text-slate-500 mt-1">
                    Official sovereign enrollment and registry protocol code displayed on the third line (e.g. <code>MW-ANTA-7260</code>).
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Changes are saved directly to Firebase and reflected across your Ecosystem Hub and public profile.
            </span>

            <button
              type="submit"
              disabled={isSaving || isUploadingLogo}
              className="px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : saved ? (
                <Check className="w-4 h-4" />
              ) : null}
              <span>{saved ? "Saved to Firebase!" : isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      )}

      {/* TEAM ROLES */}
      {activeSubTab === "team" && (
        <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
              HUMAN TEAM ROLES
            </h2>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              Role-based access permissions for organization executives and compliance officers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {teamRoles.map((role, idx) => (
              <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={role.title}
                    onChange={(e) => {
                      const next = [...teamRoles];
                      next[idx] = { ...next[idx], title: e.target.value };
                      setTeamRoles(next);
                    }}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-extrabold text-slate-900 w-full focus:outline-none focus:ring-2 focus:ring-royal"
                  />
                  <span className="text-[10px] font-bold text-royal bg-royal/5 px-2 py-0.5 rounded border border-royal/20 shrink-0">
                    Active
                  </span>
                </div>
                <input
                  type="text"
                  value={role.desc}
                  onChange={(e) => {
                    const next = [...teamRoles];
                    next[idx] = { ...next[idx], desc: e.target.value };
                    setTeamRoles(next);
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-600 w-full focus:outline-none focus:ring-2 focus:ring-royal"
                />
                <div className="pt-2 border-t border-slate-200/60 text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-royal shrink-0" />
                  <span className="shrink-0">Assigned:</span>
                  <input
                    type="text"
                    value={role.assigned}
                    onChange={(e) => {
                      const next = [...teamRoles];
                      next[idx] = { ...next[idx], assigned: e.target.value };
                      setTeamRoles(next);
                    }}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 w-full focus:outline-none focus:ring-2 focus:ring-royal"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Changes to team roles and assignments are persisted directly to Firebase.
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : null}
              <span>{saved ? "Saved to Firebase!" : isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      )}

      {/* ENROLLMENT CONFIG */}
      {activeSubTab === "enrollment" && (
        <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
          <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
            ENROLLMENT PROGRAM PARAMETERS
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Organization Enrollment Code
              </label>
              <input
                type="text"
                value={enrollmentCode}
                onChange={(e) => setEnrollmentCode(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Member Benefit Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={discountPercentage}
                onChange={(e) => setDiscountPercentage(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Enrollment parameters are saved directly to Firebase.
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : null}
              <span>{saved ? "Saved to Firebase!" : isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECURITY */}
      {activeSubTab === "security" && (
        <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
          <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
            INSTITUTIONAL AUTHENTICATION & SECURITY
          </h2>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Authorized Official Email Domain
            </label>
            <input
              type="text"
              value={officialEmailDomain}
              onChange={(e) => setOfficialEmailDomain(e.target.value)}
              placeholder="marineworld.city"
              className="w-full max-w-md bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
            />
            <p className="text-xs text-slate-600 font-medium leading-relaxed mt-2">
              Authentication is bound directly to your official email domain (<code className="font-mono font-bold text-royal">@{officialEmailDomain || organization.officialEmailDomain}</code>). Authorization tokens and session credentials are managed via MarineWorld verified session provider.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Security and domain settings are saved directly to Firebase.
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : null}
              <span>{saved ? "Saved to Firebase!" : isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
