import { useState, useEffect, useMemo } from "react";
import type { CompanyProfile, SectorCity, IndustryDomainEntity } from "@/lib/types";
import {
  X,
  Phone,
  Mail,
  MessageCircle,
  Linkedin,
  Instagram,
  Youtube,
  Facebook,
  MapPin,
  Globe,
  ExternalLink,
  Check,
  Copy,
  ShieldCheck,
  CheckCircle2,
  Share2,
  ShoppingCart,
  ArrowUpRight,
  Package,
  Store,
  Briefcase,
} from "lucide-react";
import { StaffDigitalCardModal, StaffMemberInfo } from "./StaffDigitalCardModal";
import { ShareProtocolModal, GeminiIcon } from "./ShareProtocolModal";
import {
  getCompanyContacts,
  subscribeCompanyContacts,
  type CompanyContactsPackage,
  type CompanyETradeNode,
  type CompanySocialChannel,
} from "@/lib/services/companyContactService";

function getETradeIcon(iconType?: string) {
  switch (iconType) {
    case "ShoppingCart":
    case "Store":
      return ShoppingCart;
    case "Package":
      return Package;
    case "Briefcase":
      return Briefcase;
    case "Globe":
      return Globe;
    default:
      return ExternalLink;
  }
}

function resolveSocialPlatformType(soc?: CompanySocialChannel | string): string {
  if (!soc) return "default";
  if (typeof soc === "string") return soc.toLowerCase();

  const nameLower = (soc.name || "").trim().toLowerCase();
  const urlLower = (soc.url || "").trim().toLowerCase();
  const idLower = (soc.id || "").trim().toLowerCase();
  const combined = `${nameLower} ${urlLower} ${idLower}`;

  if (combined.includes("youtube") || combined.includes("youtu.be")) return "youtube";
  if (combined.includes("instagram") || combined.includes("instagr.am")) return "instagram";
  if (
    combined.includes("twitter") ||
    combined.includes("x.com") ||
    nameLower === "x" ||
    nameLower.startsWith("x ") ||
    nameLower.endsWith(" x") ||
    nameLower.includes("(x)")
  ) {
    return "x";
  }
  if (combined.includes("facebook") || combined.includes("fb.com")) return "facebook";
  if (combined.includes("whatsapp") || combined.includes("wa.me")) return "whatsapp";
  if (combined.includes("gemini")) return "gemini";
  if (combined.includes("linkedin")) return "linkedin";

  if (soc.colorType && soc.colorType !== "linkedin") {
    return soc.colorType.toLowerCase();
  }
  return soc.colorType?.toLowerCase() || "default";
}

function getSocialStyle(socOrType?: CompanySocialChannel | string) {
  const type = resolveSocialPlatformType(socOrType);
  switch (type) {
    case "gemini":
    case "gemini-ai":
      return {
        icon: GeminiIcon,
        color: "text-indigo-600 bg-indigo-50 border-indigo-200/60 hover:bg-indigo-100",
      };
    case "linkedin":
      return {
        icon: Linkedin,
        color: "text-royal bg-royal/5 border-royal/15 hover:bg-royal/10",
      };
    case "x":
    case "twitter":
      return {
        icon: () => <span className="font-bold text-xs leading-none text-slate-900">𝕏</span>,
        color: "text-slate-900 bg-slate-100 border-slate-200 hover:bg-slate-200",
      };
    case "instagram":
      return {
        icon: Instagram,
        color: "text-pink-600 bg-pink-50 border-pink-200/60 hover:bg-pink-100",
      };
    case "youtube":
      return {
        icon: Youtube,
        color: "text-red-600 bg-red-50 border-red-200/60 hover:bg-red-100",
      };
    case "facebook":
      return {
        icon: Facebook,
        color: "text-royal-dark bg-royal/5 border-royal/15 hover:bg-royal/10",
      };
    case "whatsapp":
      return {
        icon: MessageCircle,
        color: "text-emerald-700 bg-emerald-50 border-emerald-200/60 hover:bg-emerald-100",
      };
    default:
      return {
        icon: Globe,
        color: "text-slate-800 bg-slate-50 border-slate-200 hover:bg-slate-100",
      };
  }
}

function buildCompanyGeminiSharePrompt(
  company: CompanyProfile,
  contactsPkg: CompanyContactsPackage,
  companyUrl: string
): string {
  const displayName = company.displayName || company.name || "Enterprise Company";
  const legalName = company.legalName && company.legalName !== displayName ? company.legalName : "";
  const location = [
    company.headquartersCity || company.city,
    company.country || company.location,
  ]
    .filter(Boolean)
    .join(", ");

  const industry = company.industry || company.sector || "";
  const website = contactsPkg.generalContacts.officialWebsite || company.website || "";
  const email = contactsPkg.generalContacts.officialEmail || company.officialEmail || "";
  const phone = contactsPkg.generalContacts.phoneHq || company.officialPhone || "";
  const desc = company.description || (company as any).shortDescription || "";

  const lines: string[] = [
    `Review and analyze the verified MarineWorld corporate profile:`,
    "",
    `🔗 Company URL: ${companyUrl}`,
    `🏢 Company Name: ${displayName}${legalName ? ` (${legalName})` : ""}`,
  ];

  if (industry) lines.push(`⚓ Industry / Sector: ${industry}`);
  if (location) lines.push(`📍 Location / Headquarters: ${location}`);
  if (desc) lines.push(`📝 Company Overview: ${desc}`);

  const contacts: string[] = [];
  if (website) contacts.push(`Web: ${website}`);
  if (email) contacts.push(`Email: ${email}`);
  if (phone) contacts.push(`Phone: ${phone}`);
  if (contacts.length > 0) {
    lines.push(`📞 Contact Channels: ${contacts.join(" | ")}`);
  }

  if (contactsPkg.teamMembers && contactsPkg.teamMembers.length > 0) {
    const keyMembers = contactsPkg.teamMembers
      .slice(0, 3)
      .map((m) => `${m.name} (${m.role || "Key Contact"}${m.email ? ` - ${m.email}` : ""})`)
      .join(", ");
    lines.push(`👥 Key Personnel: ${keyMembers}`);
  }

  if (contactsPkg.socialChannels && contactsPkg.socialChannels.length > 0) {
    const socials = contactsPkg.socialChannels
      .slice(0, 4)
      .map((s) => `${s.name}: ${s.handle || s.url}`)
      .join(", ");
    lines.push(`🌐 Official Channels: ${socials}`);
  }

  lines.push("");
  lines.push("Please evaluate and summarize this company's core strengths, enterprise capabilities, and potential commercial collaboration opportunities in maritime and international commerce.");

  return lines.join("\n");
}

export function CompanyConnectPortalModal({
  isOpen,
  onClose,
  company,
  primaryCity,
  parentDomain,
  previewContacts,
}: {
  isOpen: boolean;
  onClose: () => void;
  company: CompanyProfile;
  primaryCity?: SectorCity;
  parentDomain?: IndustryDomainEntity;
  previewContacts?: CompanyContactsPackage;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<StaffMemberInfo | null>(null);
  const [isShareCompanyOpen, setIsShareCompanyOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Dynamic contacts package synced with Studio (uses live previewContacts when provided)
  const [contactsPkg, setContactsPkg] = useState<CompanyContactsPackage>(() =>
    previewContacts || getCompanyContacts(company)
  );

  useEffect(() => {
    if (previewContacts) {
      setContactsPkg(previewContacts);
      return;
    }
    setContactsPkg(getCompanyContacts(company));
    const unsubscribe = subscribeCompanyContacts(company.id || "company", (updated) => {
      setContactsPkg(updated);
    });
    return () => unsubscribe();
  }, [company.id, company, previewContacts]);

  useEffect(() => {
    setSelectedStaff(null);
    setIsShareCompanyOpen(false);
    setLogoError(false);
  }, [company.id, isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !selectedStaff && !isShareCompanyOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, selectedStaff, isShareCompanyOpen, onClose]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const displayName = company.displayName || company.name || "Enterprise Company";
  const legalName = company.legalName || displayName;
  const hqCity = String(company.headquartersCity || company.city || "Headquarters");
  const country = String(company.country || company.location || "Global");

  const officialEmail = contactsPkg.generalContacts.officialEmail || company.officialEmail || `info@${company.slug || "company"}.com`;
  const officialWebsite = contactsPkg.generalContacts.officialWebsite || company.website || `https://${company.slug || "company"}.com`;
  const phoneHq = contactsPkg.generalContacts.phoneHq || company.officialPhone || "+1 (212) 555-0199";
  const phoneOperations = contactsPkg.generalContacts.phoneOperations || "+1 (305) 555-0182";
  const phoneStrategic = contactsPkg.generalContacts.phoneStrategic || "+1 (800) 555-0144";
  const cleanPhone = (phone: string) => phone.replace(/[^\d+]/g, "");

  const staffMembers = contactsPkg.teamMembers;
  const eTradeNodes = contactsPkg.eTradeNodes;
  const socialChannels = contactsPkg.socialChannels;

  const companyUrl = `https://marineworld.city/companies/${company.slug || company.id}`;
  const richGeminiPrompt = buildCompanyGeminiSharePrompt(company, contactsPkg, companyUrl);

  return (
    <>
      <div className="fixed inset-0 z-50 overflow-hidden font-sans">
        {/* Backdrop with smooth fade */}
        <div
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity duration-300 animate-in fade-in"
          onClick={onClose}
        />

        {/* Slide-over Drawer Container */}
        <div className="fixed inset-y-0 right-0 flex max-w-full pl-6 sm:pl-10">
          <div className="w-screen max-w-2xl bg-white shadow-2xl border-l border-line flex flex-col transform transition-transform duration-300 ease-out animate-in slide-in-from-right">
            
            {/* Header: Medallion Logo, Dominant Name, Inline Verified Badge */}
            <div className="border-b border-line bg-canvas/80 p-6 sm:p-7 flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-4">
                {/* Rounded Square Logo Frame matching Corporate Header */}
                <div className="relative flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-card-md border border-line bg-white overflow-hidden shadow-xs font-sans text-sm sm:text-base font-bold text-graphite">
                  {company.logoUrl && !logoError ? (
                    <img
                      src={company.logoUrl}
                      alt={displayName}
                      className="h-full w-full object-contain p-1.5"
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <span>{company.initials || displayName.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 font-sans text-[11px] font-bold uppercase tracking-[0.14em] text-royal">
                    <span>Company Contacts</span>
                    <span className="text-slate-300">•</span>
                    <span>Direct Reach</span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-graphite font-sans">
                      {displayName}
                    </h2>
                    <span className="inline-flex items-center gap-1 font-sans text-xs font-medium text-emerald-700 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Verified</span>
                    </span>
                  </div>
                  <p className="text-xs text-stone leading-relaxed font-sans">
                    Get in touch with {displayName} directly — sales, support, and commercial channels.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Gemini AI Share / Analysis Action */}
                <button
                  type="button"
                  id="btn-gemini-share-company-node"
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(richGeminiPrompt);
                    } catch {
                      // ignore
                    }
                    window.open(`https://gemini.google.com/app?prompt=${encodeURIComponent(richGeminiPrompt)}`, "_blank", "noopener,noreferrer");
                  }}
                  className="w-9 h-9 rounded-card-xs border border-indigo-200/80 bg-indigo-50/60 p-1.5 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-100/70 hover:border-indigo-300 transition flex items-center justify-center cursor-pointer shadow-2xs group"
                  title="Share & Analyze with Gemini"
                  aria-label="Share with Gemini"
                >
                  <GeminiIcon className="w-5 h-5 transition-transform group-hover:scale-110" />
                </button>

                {/* Share Action */}
                <button
                  type="button"
                  id="btn-share-company-node"
                  onClick={() => setIsShareCompanyOpen(true)}
                  className="w-9 h-9 rounded-card-xs border border-line bg-canvas p-2 text-stone hover:text-graphite hover:bg-soft transition flex items-center justify-center cursor-pointer shadow-2xs"
                  title="Share Contacts"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  id="btn-close-connect-portal"
                  onClick={onClose}
                  className="w-9 h-9 rounded-card-xs border border-line bg-canvas p-2 text-stone hover:text-graphite hover:bg-soft transition flex items-center justify-center cursor-pointer shadow-2xs"
                  aria-label="Close contacts"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-7 bg-canvas/30">
              
              {/* Team Contacts */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-royal font-sans">
                    Team Contacts
                  </h3>
                  <span className="text-[11px] font-medium text-stone font-sans">
                    Key Representatives
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {staffMembers.map((staff) => (
                    <div
                      key={staff.id}
                      className="group rounded-card-md border border-line bg-white p-4 shadow-2xs hover:border-slate-300 hover:shadow-xs transition-all space-y-3 relative"
                    >
                      {/* Top profile card header */}
                      <div
                        onClick={() => setSelectedStaff(staff)}
                        className="flex items-center gap-3 cursor-pointer"
                        title={staff.isExecutive ? "View executive desk" : "View digital business card"}
                      >
                        <div className="relative shrink-0">
                          {staff.avatar ? (
                            <img
                              src={staff.avatar}
                              alt={staff.name}
                              className="w-12 h-12 rounded-card-sm object-cover border border-line shadow-2xs transition-transform group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-xs font-bold text-graphite font-sans">
                              {staff.name.slice(0, 2)}
                            </div>
                          )}
                          {staff.isOnline && (
                            <span
                              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white shadow-2xs"
                              title="Available"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-graphite tracking-tight truncate group-hover:text-royal transition-colors font-sans">
                              {staff.name}
                            </span>
                            <span className="text-[10px] font-medium text-stone bg-canvas px-1.5 py-0.5 rounded border border-line font-sans">
                              {staff.isExecutive ? "Executive" : "Direct"}
                            </span>
                          </div>
                          <div className="text-[11px] font-medium text-stone truncate font-sans mt-0.5">
                            {staff.role}
                          </div>
                        </div>
                      </div>

                      {/* Card Action */}
                      {staff.isExecutive ? (
                        /* Executive: Single action routed to Executive / Strategic Relations channel */
                        <div className="pt-2 border-t border-line">
                          <a
                            href={`mailto:${officialEmail}?subject=${encodeURIComponent(`Strategic Inquiry: ${displayName}`)}`}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-card-xs bg-canvas hover:bg-soft text-graphite border border-line text-xs font-semibold font-sans transition shadow-2xs"
                          >
                            <span>Contact Executive &amp; Strategic Relations</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-stone" />
                          </a>
                        </div>
                      ) : (
                        /* Commercial & Operational Staff: Quick action buttons */
                        <div className="flex items-center gap-1.5 pt-2 border-t border-line text-[11px] font-medium font-sans">
                          <a
                            href={`mailto:${staff.email}`}
                            className="flex-1 text-center py-1.5 rounded-card-xs bg-canvas hover:bg-soft text-graphite border border-line transition"
                          >
                            Email
                          </a>
                          <a
                            href={`tel:${cleanPhone(staff.phone)}`}
                            className="flex-1 text-center py-1.5 rounded-card-xs bg-canvas hover:bg-soft text-graphite border border-line transition"
                          >
                            Call
                          </a>
                          {staff.whatsapp && (
                            <a
                              href={`https://wa.me/${cleanPhone(staff.whatsapp)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 text-center py-1.5 rounded-card-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/60 transition"
                            >
                              WhatsApp
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedStaff(staff)}
                            className="flex-1 text-center py-1.5 rounded-card-xs bg-royal/10 hover:bg-royal/20 text-royal border border-royal/20 transition font-medium cursor-pointer"
                          >
                            Card
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Shop & Procurement */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-royal font-sans">
                    Shop &amp; Procurement
                  </h3>
                  <span className="text-[11px] font-medium text-stone font-sans">
                    Direct Access
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {eTradeNodes.map((node) => {
                    const Icon = getETradeIcon(node.iconType);
                    return (
                      <div
                        key={node.id}
                        className="rounded-card-md border border-line bg-white p-4 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="w-8 h-8 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal">
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-medium text-stone bg-canvas px-2 py-0.5 rounded border border-line font-sans">
                              {node.badge}
                            </span>
                          </div>

                          <div>
                            <h4 className="text-xs font-bold text-graphite tracking-tight font-sans">
                              {node.title}
                            </h4>
                            <p className="text-[11px] text-stone leading-relaxed mt-1 font-sans">
                              {node.description}
                            </p>
                          </div>
                        </div>

                        <a
                          href={node.url}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-card-sm bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold tracking-wider uppercase transition shadow-2xs font-sans"
                        >
                          <span>{node.buttonText}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Social Channels */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-royal font-sans">
                    Social Channels
                  </h3>
                  <span className="text-[11px] font-medium text-stone font-sans">
                    Official Profiles
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {socialChannels.map((soc) => {
                    const resolvedType = resolveSocialPlatformType(soc);
                    const style = getSocialStyle(soc);
                    const Icon = style.icon;
                    return (
                      <a
                        key={soc.id}
                        href={soc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2.5 rounded-card-md border border-line bg-white p-3 shadow-2xs hover:border-slate-300 hover:bg-slate-50/70 transition group"
                      >
                        <div className={`w-8 h-8 rounded-card-sm border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${style.color}`}>
                          <Icon className={resolvedType === "gemini" ? "w-5 h-5" : "w-4 h-4"} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-graphite truncate font-sans">
                            {soc.name}
                          </div>
                          <div className="text-[10px] text-stone truncate font-sans">
                            {soc.handle}
                          </div>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </section>

              {/* Phone, Address & Email */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-royal font-sans">
                    Phone, Address &amp; Email
                  </h3>
                  <span className="text-[11px] font-medium text-stone font-sans">
                    Official Registry
                  </span>
                </div>

                <div className="space-y-2.5">
                  
                  {/* Headquarters Line */}
                  <div className="rounded-card-md border border-line bg-white p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal shrink-0">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute font-sans">
                          Head Office Phone
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-graphite font-sans">
                          {phoneHq}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-medium font-sans self-end sm:self-center">
                      <a
                        href={`tel:${cleanPhone(phoneHq)}`}
                        className="px-3 py-1.5 rounded-card-xs bg-canvas border border-line hover:bg-soft text-graphite transition shadow-2xs"
                      >
                        Call
                      </a>
                      <a
                        href={`https://wa.me/${cleanPhone(phoneHq)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-card-xs bg-emerald-50 border border-emerald-200/60 hover:bg-emerald-100 text-emerald-700 transition shadow-2xs"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>

                  {/* Operations / Technical Desk */}
                  <div className="rounded-card-md border border-line bg-white p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal shrink-0">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute font-sans">
                          Operations &amp; Technical Desk
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-graphite font-sans">
                          {phoneOperations}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-medium font-sans self-end sm:self-center">
                      <a
                        href={`tel:${cleanPhone(phoneOperations)}`}
                        className="px-3 py-1.5 rounded-card-xs bg-canvas border border-line hover:bg-soft text-graphite transition shadow-2xs"
                      >
                        Call
                      </a>
                      <a
                        href={`https://wa.me/${cleanPhone(phoneOperations)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-card-xs bg-emerald-50 border border-emerald-200/60 hover:bg-emerald-100 text-emerald-700 transition shadow-2xs"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>

                  {/* Strategic Desk */}
                  <div className="rounded-card-md border border-line bg-white p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal shrink-0">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute font-sans">
                          Strategic &amp; Commercial Relations
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-graphite font-sans">
                          {phoneStrategic}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-medium font-sans self-end sm:self-center">
                      <a
                        href={`tel:${cleanPhone(phoneStrategic)}`}
                        className="px-3 py-1.5 rounded-card-xs bg-canvas border border-line hover:bg-soft text-graphite transition shadow-2xs"
                      >
                        Call
                      </a>
                      <a
                        href={`mailto:${officialEmail}?subject=${encodeURIComponent(`Strategic Inquiry: ${displayName}`)}`}
                        className="px-3 py-1.5 rounded-card-xs bg-canvas border border-line hover:bg-soft text-graphite transition shadow-2xs"
                      >
                        Email
                      </a>
                    </div>
                  </div>

                  {/* Registered Head Office Address */}
                  <div className="rounded-card-md border border-line bg-white p-3 sm:p-3.5 flex items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal shrink-0 mt-0.5">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute font-sans">
                          Registered Head Office Address
                        </div>
                        <div className="text-xs font-semibold text-graphite font-sans">
                          {hqCity} Corporate Campus, {hqCity}, {country}
                        </div>
                      </div>
                    </div>

                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(`${displayName} ${hqCity} ${country}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-card-xs border border-line bg-canvas hover:bg-soft text-stone hover:text-graphite transition shrink-0 shadow-2xs"
                      title="Open in Google Maps"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                </div>
              </section>

              {/* Direct Mail & Official Domain */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                
                {/* Official Mail */}
                <div className="rounded-card-md border border-line bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute font-sans">
                        Official Contact Email
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-graphite truncate font-sans">
                        {officialEmail}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-line font-sans">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(officialEmail, "email")}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-card-xs border border-line bg-canvas hover:bg-soft text-xs font-semibold text-graphite transition shadow-2xs cursor-pointer"
                    >
                      {copiedKey === "email" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600 text-xs">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-stone" />
                          <span>Copy Email</span>
                        </>
                      )}
                    </button>

                    <a
                      href={`mailto:${officialEmail}`}
                      className="p-2 rounded-card-xs border border-line bg-canvas hover:bg-soft text-stone hover:text-graphite transition shadow-2xs shrink-0"
                      title="Send Direct Email"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Primary Web Domain */}
                <div className="rounded-card-md border border-line bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-card-sm bg-canvas border border-line flex items-center justify-center text-royal shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute font-sans">
                        Primary Web Domain
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-graphite truncate font-sans">
                        {officialWebsite}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-line font-sans">
                    <a
                      href={officialWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-card-xs border border-line bg-canvas hover:bg-soft text-xs font-semibold text-graphite transition shadow-2xs"
                    >
                      <span>Visit Website</span>
                      <ExternalLink className="w-3.5 h-3.5 text-stone" />
                    </a>
                  </div>
                </div>

              </section>

            </div>

            {/* Footer Attribution */}
            <div className="border-t border-line bg-canvas px-6 py-3.5 flex items-center justify-between text-xs shrink-0 font-sans">
              <span className="text-stone font-medium">{displayName} Direct Reach</span>
              <span className="text-slate-500 font-medium">Powered by UPhi™</span>
            </div>

          </div>
        </div>
      </div>

      {/* Staff Digital Business Card Modal */}
      <StaffDigitalCardModal
        isOpen={Boolean(selectedStaff)}
        onClose={() => setSelectedStaff(null)}
        staff={selectedStaff}
        company={company}
      />

      {/* Share Modal */}
      <ShareProtocolModal
        isOpen={isShareCompanyOpen}
        onClose={() => setIsShareCompanyOpen(false)}
        title={`Share ${displayName} Direct Reach & Contacts`}
        url={`${typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/companies/${company.slug || company.id}/contacts`}
        description="Anyone with this link opens the company's Direct Reach & Contacts drawer directly."
        geminiPrompt={richGeminiPrompt}
      />
    </>
  );
}
