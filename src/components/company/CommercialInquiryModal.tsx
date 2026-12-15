import React, { useState, useEffect, useRef } from "react";
import type { CompanyOffering, CompanyProfile, CompanyEntity, SectorCity, IndustryDomainEntity } from "@/lib/types";
import { createInquiry } from "@/services/inquiryService";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import { checkFormAbuse, sanitizeInputString, isValidEmailAddress } from "@/lib/security/abuseProtection";
import {
  X,
  ShieldCheck,
  Send,
  Building,
  CheckCircle2,
  ExternalLink,
  Handshake,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  FileText,
  Anchor,
  HelpCircle,
  MessageSquare,
  ChevronDown,
  Link2,
  Check,
} from "lucide-react";

export interface CommercialInquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  offering?: CompanyOffering;
  parentCompany: CompanyProfile | CompanyEntity;
  primaryCity?: SectorCity;
  parentDomain?: IndustryDomainEntity;
  initialMode?: "INQUIRY" | "OFFICIAL_OFFER";
  onOpenAIAdvisor?: (prefillPrompt?: string) => void;
}

export function CommercialInquiryModal({
  isOpen,
  onClose,
  offering,
  parentCompany,
  primaryCity,
  parentDomain,
  initialMode = "INQUIRY",
  onOpenAIAdvisor,
}: CommercialInquiryModalProps) {
  const [activeStage, setActiveStage] = useState<"INQUIRY" | "OFFICIAL_OFFER">(initialMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const [copiedRfqUrl, setCopiedRfqUrl] = useState(false);
  const [selectedOfferingId, setSelectedOfferingId] = useState<string>("");
  const [submittedData, setSubmittedData] = useState<{
    referenceId: string;
    stage: "INQUIRY" | "OFFICIAL_OFFER";
  } | null>(null);

  // Initial Form State
  const [fullName, setFullName] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [quantityOrScope, setQuantityOrScope] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [message, setMessage] = useState("");

  // Official Offer Stage Specific State
  const [incoterms, setIncoterms] = useState("");
  const [isIncotermsOpen, setIsIncotermsOpen] = useState(false);
  const incotermsRef = useRef<HTMLDivElement>(null);
  const [deliveryPort, setDeliveryPort] = useState("");
  const [customEngineeringReq, setCustomEngineeringReq] = useState("");
  const [commercialRequirements, setCommercialRequirements] = useState("");
  const [deliveryTimeline, setDeliveryTimeline] = useState("");
  const [warrantyRequirements, setWarrantyRequirements] = useState("Standard OEM 24-Month Marine Warranty");

  // Accessibility & Focus Trap Refs
  const modalContainerRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  // Seamless Stage Switching with state preservation
  const handleSwitchStage = (newStage: "INQUIRY" | "OFFICIAL_OFFER") => {
    if (newStage === "OFFICIAL_OFFER") {
      if (!deliveryPort && deliveryLocation) {
        setDeliveryPort(deliveryLocation);
      }
    } else {
      if (!deliveryLocation && deliveryPort) {
        setDeliveryLocation(deliveryPort);
      }
    }
    setActiveStage(newStage);
  };

  // Sync initial mode & reset on open
  useEffect(() => {
    if (isOpen) {
      setActiveStage(initialMode);
      setSubmittedData(null);
      setIsSubmitting(false);
      setSelectedOfferingId("");
      setCopiedRfqUrl(false);

      // Sync delivery location to delivery port if already present
      if (deliveryLocation && !deliveryPort) {
        setDeliveryPort(deliveryLocation);
      }
    }
  }, [isOpen, initialMode, offering]);

  // Focus trap and keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    previousActiveElementRef.current = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";

    // Focus initial input inside modal
    const focusTimeout = setTimeout(() => {
      const firstInput = modalContainerRef.current?.querySelector<HTMLElement>(
        "input:not([disabled]), textarea:not([disabled]), button:not([disabled])"
      );
      firstInput?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && modalContainerRef.current) {
        const focusableElements = modalContainerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        const focusable = Array.from(focusableElements).filter(
          (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement
        );

        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement || !modalContainerRef.current.contains(document.activeElement)) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement || !modalContainerRef.current.contains(document.activeElement)) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimeout(focusTimeout);
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
      previousActiveElementRef.current?.focus();
    };
  }, [isOpen, onClose]);

  // Close custom Incoterms dropdown on outside click
  useEffect(() => {
    if (!isIncotermsOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (incotermsRef.current && !incotermsRef.current.contains(e.target as Node)) {
        setIsIncotermsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isIncotermsOpen]);

  if (!isOpen) return null;

  const companyDisplayName =
    parentCompany.displayName || (parentCompany as any).name || parentCompany.legalName || "Verified Provider";
  const companySlug = (parentCompany as any).slug || parentCompany.id;
  const isCompanyVerified = String((parentCompany as any).verificationStatus || "VERIFIED").toLowerCase().includes("verified");
  const logoSrc = (parentCompany as any).logoUrl || (parentCompany as any).logo || null;
  const sectorCityRaw =
    primaryCity?.domain || primaryCity?.slug || (parentCompany as any).sectorCityIds?.[0] || "Global Registry";
  const sectorCityName = sectorCityRaw
    .replace(/\.city$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c: string) => c.toUpperCase());

  // Collect company offerings for optional selection when opened at company level
  const companyAvailableOfferings: CompanyOffering[] = (() => {
    if (offering) return [];
    const seen = new Set<string>();
    const list: CompanyOffering[] = [];
    const rawSources = [
      ...((parentCompany as any).offerings || []),
      ...((parentCompany as any).products || []),
      ...((parentCompany as any).services || []),
    ];
    for (const item of rawSources) {
      if (!item || !item.name) continue;
      const key = String(item.id || item.slug || item.name).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(item as CompanyOffering);
    }
    return list;
  })();

  const effectiveOffering: CompanyOffering | undefined =
    offering ||
    (selectedOfferingId
      ? companyAvailableOfferings.find((o) => String(o.id || o.slug) === selectedOfferingId)
      : undefined);

  const isCompanyLevel = !effectiveOffering;
  const canonicalSlug = effectiveOffering
    ? effectiveOffering.slug || (effectiveOffering as any).productCode || `offering-${(effectiveOffering.id || "").slice(-6)}`
    : companySlug;
  const offeringTypeLabel = effectiveOffering
    ? effectiveOffering.type
      ? effectiveOffering.type.charAt(0).toUpperCase() + effectiveOffering.type.slice(1).toLowerCase()
      : "Product"
    : "Corporate RFQ";
  const targetDisplayName = effectiveOffering ? effectiveOffering.name : companyDisplayName;

  // Derive Canonical Direct RFQ URL (supports -rfq product suffix and company /rfq)
  const origin = typeof window !== "undefined" ? window.location.origin : "https://marineworld.city";
  const offeringFolder = effectiveOffering?.type === "service" ? "services" : "products";
  const directRfqUrl = effectiveOffering
    ? `${origin}/companies/${companySlug}/${offeringFolder}/${effectiveOffering.slug || canonicalSlug}-rfq`
    : `${origin}/companies/${companySlug}/rfq`;

  const handleCopyRfqUrl = async () => {
    try {
      await navigator.clipboard.writeText(directRfqUrl);
      setCopiedRfqUrl(true);
      setTimeout(() => setCopiedRfqUrl(false), 2000);
    } catch {
      // Fallback for non-HTTPS contexts
      const ta = document.createElement("textarea");
      ta.value = directRfqUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiedRfqUrl(true);
      setTimeout(() => setCopiedRfqUrl(false), 2000);
    }
  };

  // Submit Initial Commercial Inquiry
  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = sanitizeInputString(fullName);
    const cleanEmail = sanitizeInputString(businessEmail);
    const cleanOrg = sanitizeInputString(organization);
    const cleanMsg = sanitizeInputString(message);
    const cleanQty = sanitizeInputString(quantityOrScope);
    const cleanLocation = sanitizeInputString(deliveryLocation);

    if (!cleanName || !cleanEmail || !cleanOrg || !cleanMsg) {
      setFormError("Please fill in all mandatory fields (Full Name, Business Email, Organization, Message).");
      return;
    }

    if (!isValidEmailAddress(cleanEmail)) {
      setFormError("Please provide a valid institutional or business email address.");
      return;
    }

    const abuseCheck = checkFormAbuse({
      formId: `inquiry_modal_${effectiveOffering?.id || parentCompany.id}`,
      honeypotValue: honeypot,
    });

    if (!abuseCheck.allowed) {
      setFormError(abuseCheck.reason || "Submission temporarily throttled. Please wait a moment.");
      return;
    }

    setIsSubmitting(true);

    try {
      const session = getCurrentAuthSession();
      const currentUid = session.uid || "usr-owner-001";
      const refId = `inq-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      const createdInquiry = await createInquiry({
        id: refId,
        companyId: parentCompany.id,
        companySlug,
        companyName: companyDisplayName,
        requesterId: currentUid,
        requesterName: cleanName,
        requesterEmail: cleanEmail,
        requesterCompany: cleanOrg || "Independent Maritime Buyer",
        productId: effectiveOffering?.type === "product" ? effectiveOffering.id : undefined,
        productSlug: effectiveOffering?.type === "product" ? canonicalSlug : undefined,
        productName: effectiveOffering ? effectiveOffering.name : undefined,
        serviceId: effectiveOffering?.type === "service" ? effectiveOffering.id : undefined,
        serviceSlug: effectiveOffering?.type === "service" ? canonicalSlug : undefined,
        serviceName: effectiveOffering?.type === "service" ? effectiveOffering.name : undefined,
        sectorId: "marine",
        sectorCityId: primaryCity?.slug || (parentCompany as any).sectorCityIds?.[0] || "southampton",
        subject: effectiveOffering ? `Inquiry for ${effectiveOffering.name}` : `Commercial Inquiry for ${companyDisplayName}`,
        message: cleanMsg,
        source: effectiveOffering?.type === "product" ? "PRODUCT" : effectiveOffering?.type === "service" ? "SERVICE" : "COMPANY",
        priority: "HIGH",
        inquiryKind: "INQUIRY",
        offeringReference: effectiveOffering?.id,
        quantityOrScope: cleanQty || undefined,
        deliveryLocation: cleanLocation || undefined,
      });

      setIsSubmitting(false);
      setSubmittedData({
        referenceId: createdInquiry.id,
        stage: "INQUIRY",
      });
    } catch (err: any) {
      setIsSubmitting(false);
      setFormError(err?.message || "Failed to submit inquiry. Please try again.");
    }
  };

  // Submit Official Offer Request
  const handleSubmitOfficialOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = sanitizeInputString(fullName);
    const cleanEmail = sanitizeInputString(businessEmail);
    const cleanOrg = sanitizeInputString(organization);
    const cleanMsg = sanitizeInputString(message);
    const cleanQty = sanitizeInputString(quantityOrScope);
    const cleanPort = sanitizeInputString(deliveryPort || deliveryLocation);

    if (!cleanName || !cleanEmail || !cleanOrg) {
      setFormError("Please fill in all mandatory identity fields (Full Name, Business Email, Organization).");
      return;
    }

    if (!isValidEmailAddress(cleanEmail)) {
      setFormError("Please provide a valid institutional or business email address.");
      return;
    }

    const abuseCheck = checkFormAbuse({
      formId: `offer_modal_${effectiveOffering?.id || parentCompany.id}`,
      honeypotValue: honeypot,
    });

    if (!abuseCheck.allowed) {
      setFormError(abuseCheck.reason || "Submission temporarily throttled. Please wait a moment.");
      return;
    }

    setIsSubmitting(true);

    try {
      const session = getCurrentAuthSession();
      const currentUid = session.uid || "usr-owner-001";
      const refId = `inq-offer-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      const createdOffer = await createInquiry({
        id: refId,
        companyId: parentCompany.id,
        companySlug,
        companyName: companyDisplayName,
        requesterId: currentUid,
        requesterName: cleanName,
        requesterEmail: cleanEmail,
        requesterCompany: cleanOrg,
        productId: effectiveOffering?.type === "product" ? effectiveOffering.id : undefined,
        productSlug: effectiveOffering?.type === "product" ? canonicalSlug : undefined,
        productName: effectiveOffering ? effectiveOffering.name : undefined,
        serviceId: effectiveOffering?.type === "service" ? effectiveOffering.id : undefined,
        serviceSlug: effectiveOffering?.type === "service" ? canonicalSlug : undefined,
        serviceName: effectiveOffering?.type === "service" ? effectiveOffering.name : undefined,
        sectorId: "marine",
        sectorCityId: primaryCity?.slug || (parentCompany as any).sectorCityIds?.[0] || "southampton",
        subject: effectiveOffering
          ? `Official Commercial Offer Request: ${effectiveOffering.name}`
          : `Official Commercial Offer Request (RFQ): ${companyDisplayName}`,
        message: cleanMsg,
        source: effectiveOffering?.type === "product" ? "PRODUCT" : effectiveOffering?.type === "service" ? "SERVICE" : "COMPANY",
        priority: "HIGH",
        inquiryKind: "OFFICIAL_OFFER",
        offeringReference: effectiveOffering?.id,
        quantityOrScope: cleanQty || undefined,
        deliveryLocation: cleanPort || undefined,
      });

      setIsSubmitting(false);
      setSubmittedData({
        referenceId: createdOffer.id,
        stage: "OFFICIAL_OFFER",
      });
    } catch (err: any) {
      setIsSubmitting(false);
      setFormError(err?.message || "Failed to submit request. Please try again.");
    }
  };

  return (
    <div
      id="commercial-inquiry-portal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs font-sans animate-in fade-in duration-200"
    >
      <div
        ref={modalContainerRef}
        className="relative w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="commercial-inquiry-title"
      >
        {/* TOP HEADER (Clean White REVİZE Layout) */}
        <div className="bg-white px-6 pt-5 pb-4 flex flex-col gap-3.5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h2
                id="commercial-inquiry-title"
                className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-tight"
              >
                {activeStage === "OFFICIAL_OFFER" ? "Request a Quotation" : "Send an Inquiry"}
              </h2>
              <div className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug break-words">
                {targetDisplayName}
              </div>
              <div className="text-xs text-slate-500 font-medium space-y-0.5">
                <div>
                  {offeringTypeLabel} <span className="mx-1">·</span> {sectorCityName}
                </div>
                <div>Ref: {canonicalSlug}</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                id="btn-copy-direct-rfq-url"
                aria-label="Copy direct RFQ URL"
                onClick={handleCopyRfqUrl}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[#0f356c] text-[11px] font-bold transition cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                title={`Copy direct RFQ link: ${directRfqUrl}`}
              >
                {copiedRfqUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">RFQ URL</span>
                  </>
                )}
              </button>
              <button
                type="button"
                id="btn-close-commercial-inquiry"
                aria-label="Close commercial inquiry dialog"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                title="Close (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Company Identity Card */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#0f356c]/30 p-[2px] bg-white">
                <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-50 overflow-hidden font-sans text-xs font-bold text-slate-800">
                  {logoSrc && !logoError ? (
                    <img
                      src={logoSrc}
                      alt={companyDisplayName}
                      className="h-full w-full object-contain p-0.5 rounded-full"
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <span>{(parentCompany as any).initials || companyDisplayName.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="font-bold text-slate-900 text-sm truncate">
                  {companyDisplayName}
                </span>
                {isCompanyVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Verified</span>
                  </span>
                )}
              </div>
            </div>

            <a
              href={`/companies/${companySlug}`}
              target="_blank"
              rel="noopener noreferrer"
              id="btn-view-company-from-inquiry"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 hover:text-[#0f356c] px-3 py-1.5 text-xs font-bold transition cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
              aria-label={`View ${companyDisplayName} company profile`}
            >
              <span>View company</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
            </a>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="px-6 pb-6 pt-1 overflow-y-auto space-y-4 flex-1">
          {/* Optional Offering Selector when opened at Company Level */}
          {!submittedData && !offering && companyAvailableOfferings.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <label
                htmlFor="select-company-rfq-offering"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Target Product / Service (Optional)
              </label>
              <select
                id="select-company-rfq-offering"
                value={selectedOfferingId}
                onChange={(e) => setSelectedOfferingId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0f356c]/20 focus:border-[#0f356c]"
              >
                <option value="">General Company RFQ — {companyDisplayName}</option>
                {companyAvailableOfferings.map((item) => (
                  <option key={item.id || item.slug} value={String(item.id || item.slug)}>
                    {item.name} ({item.type === "service" ? "Service" : "Product"})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* MODE SWITCH TOGGLE (Navy Active Pill) */}
          {!submittedData && (
            <div className="rounded-xl border border-slate-200 overflow-hidden grid grid-cols-2 bg-white">
              <button
                type="button"
                id="tab-inquiry-mode"
                aria-label="Switch to Quick Inquiry mode"
                onClick={() => handleSwitchStage("INQUIRY")}
                className={`py-2.5 px-4 text-xs sm:text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${
                  activeStage === "INQUIRY"
                    ? "bg-[#0f356c] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Quick Inquiry</span>
              </button>
              <button
                type="button"
                id="tab-official-offer-mode"
                aria-label="Switch to Official Offer (RFQ) mode"
                onClick={() => handleSwitchStage("OFFICIAL_OFFER")}
                className={`py-2.5 px-4 text-xs sm:text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${
                  activeStage === "OFFICIAL_OFFER"
                    ? "bg-[#0f356c] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Official Offer (RFQ)</span>
              </button>
            </div>
          )}

          {/* SUCCESS DISPATCHED SCREEN */}
          {submittedData ? (
            <div className="py-6 sm:py-8 text-center space-y-4 max-w-md mx-auto animate-in fade-in">
              <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-graphite uppercase tracking-tight">
                  {submittedData.stage === "OFFICIAL_OFFER"
                    ? "OFFICIAL OFFER REQUEST REGISTERED"
                    : "COMMERCIAL INQUIRY DISPATCHED"}
                </h3>
                <p className="text-xs text-stone mt-1 leading-relaxed">
                  Your transmission has been logged and routed directly to the verified commercial desk of{" "}
                  <strong className="text-graphite">{companyDisplayName}</strong>.
                </p>
              </div>

              <div className="p-4 bg-canvas rounded-card-xs border border-line text-left font-mono text-[11.5px] space-y-2 text-stone">
                <div className="flex justify-between border-b border-line/60 pb-1.5">
                  <span className="text-mute">Transmission Ref:</span>
                  <span className="font-bold text-royal">{submittedData.referenceId}</span>
                </div>
                <div className="flex justify-between border-b border-line/60 pb-1.5">
                  <span className="text-mute">Recipient:</span>
                  <span className="font-semibold text-graphite">{companyDisplayName}</span>
                </div>
                <div className="flex justify-between border-b border-line/60 pb-1.5">
                  <span className="text-mute">{isCompanyLevel ? "Scope:" : "Offering:"}</span>
                  <span className="font-semibold text-graphite truncate max-w-[200px]">
                    {effectiveOffering ? effectiveOffering.name : `General RFQ (${companyDisplayName})`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mute">Response SLA:</span>
                  <span className="font-bold text-emerald-700">&le; 24 Operating Hours</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <a
                  href="/workspace/inquiries"
                  onClick={(e) => {
                    e.preventDefault();
                    onClose();
                    window.history.pushState({}, "", "/workspace/inquiries");
                    window.dispatchEvent(new PopStateEvent("popstate"));
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-card-xs bg-royal hover:bg-royal-dark text-white text-xs font-bold transition shadow-xs text-center uppercase tracking-wider inline-flex items-center justify-center gap-1.5 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Track in My Inquiries</span>
                </a>
                <button
                  type="button"
                  id="btn-return-offering-view"
                  aria-label={isCompanyLevel ? "Return to company view" : "Return to offering view"}
                  onClick={onClose}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-card-xs border border-line bg-white hover:bg-canvas text-graphite text-xs font-bold transition text-center uppercase tracking-wider cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                >
                  {isCompanyLevel ? "Return to Company" : "Return to Offering"}
                </button>
              </div>
            </div>
          ) : activeStage === "INQUIRY" ? (
            /* ============================================================
               1. INITIAL COMMERCIAL INQUIRY FORM (FAST FIRST CONTACT)
               ============================================================ */
            <form onSubmit={handleSubmitInquiry} className="space-y-4">
              {/* Invisible Honeypot */}
              <input
                type="text"
                name="inquiry_bot_trap"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="sr-only"
                aria-hidden="true"
              />

              {formError && (
                <div className="p-3 rounded-card-xs bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                  {formError}
                </div>
              )}

              {/* Need Help Deciding Callout */}
              {onOpenAIAdvisor && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-100/90 text-xs">
                  <span className="font-medium text-slate-600 truncate">Not sure what to request?</span>
                  <button
                    type="button"
                    id="btn-consult-ai-advisor"
                    aria-label="Consult specialist about commercial scope"
                    onClick={() => {
                      onClose();
                      onOpenAIAdvisor(`What is the availability, lead time, and typical commercial scope for ${targetDisplayName}?`);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0f356c] hover:underline cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  >
                    <span>Consult specialist</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Section 1: Contact details (3 columns) */}
              <div className="space-y-2.5 pt-1">
                <h3 className="text-sm font-extrabold text-slate-900">Contact details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="input-inquiry-fullname" className="block text-xs font-bold text-slate-800 mb-1">
                      Full name <span className="text-slate-900">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      id="input-inquiry-fullname"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white transition placeholder:text-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="input-inquiry-email" className="block text-xs font-bold text-slate-800 mb-1">
                      Business email <span className="text-slate-900">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      id="input-inquiry-email"
                      value={businessEmail}
                      onChange={(e) => setBusinessEmail(e.target.value)}
                      placeholder="Business email"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white transition placeholder:text-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="input-inquiry-organization" className="block text-xs font-bold text-slate-800 mb-1">
                      Company or organization <span className="text-slate-900">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      id="input-inquiry-organization"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Company or organization"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white transition placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Your inquiry */}
              <div className="space-y-3 pt-1">
                <h3 className="text-sm font-extrabold text-slate-900">Your inquiry</h3>

                <div>
                  <label htmlFor="input-inquiry-message" className="block text-xs font-bold text-slate-800 mb-1">
                    Message <span className="text-slate-900">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    id="input-inquiry-message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell the company what you need or what you'd like to know."
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white transition placeholder:text-slate-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="input-inquiry-quantity" className="block text-xs font-bold text-slate-800 mb-1">
                      Quantity or scope <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      id="input-inquiry-quantity"
                      value={quantityOrScope}
                      onChange={(e) => setQuantityOrScope(e.target.value)}
                      placeholder="e.g. 5 units or annual service"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white transition placeholder:text-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="input-inquiry-location" className="block text-xs font-bold text-slate-800 mb-1">
                      Delivery or service location <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      id="input-inquiry-location"
                      value={deliveryLocation}
                      onChange={(e) => setDeliveryLocation(e.target.value)}
                      placeholder="e.g. City, facility or remote"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white transition placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Primary CTA */}
              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  id="btn-send-commercial-inquiry"
                  aria-label="Send inquiry"
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] text-white font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? "Sending..." : "Send Inquiry"}</span>
                </button>
              </div>
            </form>
          ) : (
            /* ============================================================
               2. OFFICIAL OFFER FLOW (ADVANCED COMMERCIAL REQUEST STAGE)
               ============================================================ */
            <form onSubmit={handleSubmitOfficialOffer} className="space-y-4">
              {/* Invisible Honeypot */}
              <input
                type="text"
                name="offer_bot_trap"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="sr-only"
                aria-hidden="true"
              />

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                  {formError}
                </div>
              )}

              {/* Contact details (3 columns) */}
              <div className="space-y-2.5 pt-1">
                <h3 className="text-sm font-extrabold text-slate-900">Contact details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="input-offer-fullname" className="block text-xs font-bold text-slate-800 mb-1">
                      Full name <span className="text-slate-900">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      id="input-offer-fullname"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="input-offer-email" className="block text-xs font-bold text-slate-800 mb-1">
                      Business email <span className="text-slate-900">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      id="input-offer-email"
                      value={businessEmail}
                      onChange={(e) => setBusinessEmail(e.target.value)}
                      placeholder="Business email"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="input-offer-organization" className="block text-xs font-bold text-slate-800 mb-1">
                      Organization <span className="text-slate-900">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      id="input-offer-organization"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Organization"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* Request details */}
              <div className="space-y-3 pt-1">
                <h3 className="text-sm font-extrabold text-slate-900">Request details</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="input-offer-quantity" className="block text-xs font-bold text-slate-800 mb-1">
                      Quantity or scope
                    </label>
                    <input
                      type="text"
                      id="input-offer-quantity"
                      value={quantityOrScope}
                      onChange={(e) => setQuantityOrScope(e.target.value)}
                      placeholder="e.g. 5 units or annual service"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white placeholder:text-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="input-offer-timeline" className="block text-xs font-bold text-slate-800 mb-1">
                      Target date or timeline
                    </label>
                    <input
                      type="text"
                      id="input-offer-timeline"
                      value={deliveryTimeline}
                      onChange={(e) => setDeliveryTimeline(e.target.value)}
                      placeholder="e.g. June 2027 or within 30 days"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="input-offer-port" className="block text-xs font-bold text-slate-800 mb-1">
                      Delivery or service location
                    </label>
                    <input
                      type="text"
                      id="input-offer-port"
                      value={deliveryPort}
                      onChange={(e) => setDeliveryPort(e.target.value)}
                      placeholder="e.g. City, facility or remote"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white placeholder:text-slate-400"
                    />
                  </div>

                  {/* Custom Styled Preferred Incoterms Dropdown */}
                  <div ref={incotermsRef} className="relative">
                    <label htmlFor="select-offer-incoterms" className="block text-xs font-bold text-slate-800 mb-1">
                      Preferred Incoterms <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    {(() => {
                      const incotermsOptions = [
                        { code: "FCA", label: "Free Carrier" },
                        { code: "CIF", label: "Cost, Insurance and Freight" },
                        { code: "DAP", label: "Delivered at Place" },
                        { code: "EXW", label: "Ex Works" },
                        { code: "FOB", label: "Free on Board" },
                        { code: "CIP", label: "Carriage and Insurance Paid" },
                        { code: "DDP", label: "Delivered Duty Paid" },
                      ];
                      const selectedOpt = incotermsOptions.find((o) => o.code === incoterms);
                      return (
                        <>
                          <button
                            type="button"
                            id="select-offer-incoterms"
                            onClick={() => setIsIncotermsOpen((prev) => !prev)}
                            className={`w-full px-3 py-2 text-xs sm:text-sm rounded-lg border bg-white flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                              isIncotermsOpen
                                ? "border-[#3b82f6] ring-2 ring-blue-500/15"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <span className={selectedOpt ? "text-slate-900 font-medium truncate" : "text-slate-500 truncate"}>
                              {selectedOpt ? `${selectedOpt.code} — ${selectedOpt.label}` : "Select if applicable"}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                                isIncotermsOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {isIncotermsOpen && (
                            <div className="absolute right-0 left-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-30">
                              {incotermsOptions.map((opt) => {
                                const isActive = incoterms === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    onClick={() => {
                                      setIncoterms(isActive ? "" : opt.code);
                                      setIsIncotermsOpen(false);
                                    }}
                                    className={`w-full px-3.5 py-2 text-left text-xs sm:text-[13px] transition flex items-center gap-1 cursor-pointer ${
                                      isActive
                                        ? "bg-blue-50 text-[#0f356c]"
                                        : "text-slate-800 hover:bg-slate-50"
                                    }`}
                                  >
                                    <span className="font-extrabold text-slate-900">{opt.code}</span>
                                    <span className="text-slate-400">—</span>
                                    <span className="font-medium text-slate-700">{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div>
                  <label htmlFor="textarea-offer-engineering" className="block text-xs font-bold text-slate-800 mb-1">
                    Technical or operational requirements
                  </label>
                  <textarea
                    rows={2}
                    id="textarea-offer-engineering"
                    value={customEngineeringReq}
                    onChange={(e) => setCustomEngineeringReq(e.target.value)}
                    placeholder="Describe specifications, standards or service needs"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white resize-none placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label htmlFor="textarea-offer-commercial" className="block text-xs font-bold text-slate-800 mb-1">
                    Commercial or contract requirements
                  </label>
                  <textarea
                    rows={2}
                    id="textarea-offer-commercial"
                    value={commercialRequirements}
                    onChange={(e) => setCommercialRequirements(e.target.value)}
                    placeholder="Describe payment terms, warranty or contract conditions"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f356c] bg-white resize-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  id="btn-submit-official-offer-request"
                  aria-label="Submit RFQ"
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] text-white font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? "Submitting..." : "Submit RFQ"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

