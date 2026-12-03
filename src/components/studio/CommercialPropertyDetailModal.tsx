import React, { useState, useEffect, useMemo } from "react";
import {
  CommercialDigitalProperty,
  createReservationIntent,
  recordCommercialAudit,
  CommercialReservationIntent,
  getPropertyAgreementHistory,
  getCompanyCommercialHoldings,
  getCompanyReservationIntents,
  CommercialAgreement,
} from "@/lib/services/commercialPropertyService";
import { SectorConfig } from "@/lib/types";
import { CANONICAL_CITY_REGIONS, DigitalPropertySlot } from "@/lib/services/propertyService";
import { getCompanyRecordSync } from "@/lib/repositories/companyRepository";
import { SectorCityEntranceV2 } from "@/pages/SectorCityEntranceV2";
import {
  X,
  Building2,
  ShieldCheck,
  Calendar,
  DollarSign,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  ExternalLink,
  Layers,
  MapPin,
  Clock,
  AlertCircle,
  FileCheck,
  History,
  Mail,
  Phone,
  User,
  Megaphone,
  Check,
} from "lucide-react";

interface CommercialPropertyDetailModalProps {
  property: CommercialDigitalProperty;
  config: SectorConfig;
  companyId: string;
  canModify: boolean;
  onClose: () => void;
  onReservationCreated: (intent: CommercialReservationIntent) => void;
  onLaunchEditor?: (slot: DigitalPropertySlot, cityId: string, regionCode: string) => void;
}

export function CommercialPropertyDetailModal({
  property,
  config,
  companyId,
  canModify,
  onClose,
  onReservationCreated,
  onLaunchEditor,
}: CommercialPropertyDetailModalProps) {
  const company = getCompanyRecordSync(companyId);

  const [selectedTermMonths, setSelectedTermMonths] = useState<number>(
    property.termOptions[0]?.termMonths || 12
  );
  const [autoRenew, setAutoRenew] = useState<boolean>(true);
  const [applicantName, setApplicantName] = useState<string>(
    company?.displayName || "Authorized Executive"
  );
  const [contactEmail, setContactEmail] = useState<string>(
    (company as any)?.contactEmail || (company as any)?.email || ""
  );
  const [contactPhone, setContactPhone] = useState<string>(
    company?.phone || ""
  );
  const [creativeHeadline, setCreativeHeadline] = useState<string>(
    (company as any)?.tagline || ""
  );
  const [reservationNotes, setReservationNotes] = useState<string>("");
  const [agreeToThreeDayTerm, setAgreeToThreeDayTerm] = useState<boolean>(true);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successIntent, setSuccessIntent] = useState<CommercialReservationIntent | null>(null);
  const [activeTab, setActiveTab] = useState<"SPECIFICATIONS" | "HISTORY" | "LIVE_CONTEXT">("SPECIFICATIONS");

  const city = config.explorer.cities.find((c) => c.id === property.cityId) || config.explorer.cities[0];
  const region =
    CANONICAL_CITY_REGIONS.find((r) => r.code === property.regionCode) || CANONICAL_CITY_REGIONS[0];

  const selectedTermOption =
    property.termOptions.find((t) => t.termMonths === selectedTermMonths) || property.termOptions[0];

  const isCurrentTenant =
    (property.tenantCompanyId === companyId || property.tenantCompanyId?.toLowerCase() === companyId.toLowerCase()) &&
    (property.commercialStatus === "ACTIVE" || property.availabilityStatus === "ACTIVE") &&
    property.commercialStatus !== "OFFERED" &&
    property.commercialStatus !== "RESERVED";
  const isOccupiedByOther =
    property.availabilityStatus !== "AVAILABLE" && !isCurrentTenant;

  const isCompanyAlreadyInCity = useMemo(() => {
    const holdings = getCompanyCommercialHoldings(companyId);
    const reservations = getCompanyReservationIntents(companyId);
    const hasHolding = holdings.some(
      (h) => h.cityId.toLowerCase() === property.cityId.toLowerCase() && h.canonicalPropertyKey !== property.canonicalPropertyKey
    );
    const hasReservation = reservations.some(
      (r) =>
        r.cityId.toLowerCase() === property.cityId.toLowerCase() &&
        r.status === "PENDING_REVIEW" &&
        r.canonicalPropertyKey !== property.canonicalPropertyKey
    );
    return hasHolding || hasReservation;
  }, [companyId, property.cityId, property.canonicalPropertyKey]);

  const historyAgreements = getPropertyAgreementHistory(property.canonicalPropertyKey);

  useEffect(() => {
    // Record commercial audit for property viewing
    recordCommercialAudit(
      "STUDIO_USER",
      companyId,
      property.canonicalPropertyKey,
      "VIEW",
      undefined,
      { slotId: property.slotId, cityId: property.cityId, regionCode: property.regionCode }
    );
  }, [property, companyId]);

  const handleReserve = async () => {
    if (!agreeToThreeDayTerm) {
      setError("You must acknowledge the 3-day payment term upon approval.");
      return;
    }
    if (!contactEmail.trim()) {
      setError("Please provide a valid contact email address.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await createReservationIntent({
        companyId,
        cityId: property.cityId,
        regionCode: property.regionCode,
        slotId: property.slotId,
        termMonths: selectedTermMonths,
        autoRenew,
        notes: reservationNotes,
        applicantName: applicantName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        creativeHeadline: creativeHeadline.trim(),
      });

      if (res.success && res.intent) {
        setSuccessIntent(res.intent);
        onReservationCreated(res.intent);
      } else {
        setError(res.error || "Failed to submit reservation intent.");
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in font-sans">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl flex flex-col">
        {/* MODAL HEADER */}
        <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-royal flex items-center justify-center text-white font-bold shadow-md">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold tracking-widest text-royal uppercase bg-royal/5 px-2 py-0.5 rounded border border-royal/20">
                  {property.canonicalPropertyKey}
                </span>
                <span
                  className={`text-[10px] font-bold tracking-wider px-2 py-0.5 rounded uppercase ${
                    property.availabilityStatus === "AVAILABLE"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : property.availabilityStatus === "ACTIVE"
                      ? "bg-royal/5 text-royal border border-royal/20"
                      : property.availabilityStatus === "HELD"
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : property.availabilityStatus === "RESERVED"
                      ? "bg-royal/5 text-royal border border-royal/20"
                      : "bg-slate-100 text-slate-600 border border-slate-200"
                  }`}
                >
                  {property.availabilityStatus}
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-1">
                {property.propertyName}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* TABS */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 gap-2">
          <button
            onClick={() => setActiveTab("SPECIFICATIONS")}
            className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${
              activeTab === "SPECIFICATIONS"
                ? "border-royal text-royal"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Property Specifications & Terms
          </button>
          <button
            onClick={() => setActiveTab("HISTORY")}
            className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === "HISTORY"
                ? "border-royal text-royal"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Historical Occupancy ({historyAgreements.length})
          </button>
          <button
            onClick={() => setActiveTab("LIVE_CONTEXT")}
            className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${
              activeTab === "LIVE_CONTEXT"
                ? "border-royal text-royal"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Live Sector City View
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="p-6 flex-1 space-y-6">
          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === "SPECIFICATIONS" ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT COLUMN: REAL ESTATE SPECS */}
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                    Frontage Description
                  </h4>
                  <p className="text-sm text-slate-700 font-light leading-relaxed">
                    {property.frontageDescription}
                  </p>
                </div>

                {/* REAL ESTATE METADATA GRID */}
                <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Sector City</span>
                    <span className="font-bold text-slate-900 uppercase">{city.domain}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Geographic Edition</span>
                    <span className="font-bold text-slate-900">{region.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Tier Classification</span>
                    <span className="font-bold text-royal">{property.tier}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] block font-semibold">Current Tenant</span>
                    <span className="font-medium text-slate-800 truncate block">
                      {property.tenantCompanyName || (property.availabilityStatus === "AVAILABLE" ? "None (Available)" : "Pending Review")}
                    </span>
                  </div>
                </div>

                {/* LOCATION SPECIFICATION */}
                <div className="flex items-center gap-2 text-xs text-slate-600 bg-royal/5 p-3 rounded-lg border border-royal/10">
                  <MapPin className="w-4 h-4 text-royal shrink-0" />
                  <span>{property.locationSpecification}</span>
                </div>

                {/* ENTITLEMENTS & FEATURES */}
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                    Entitlements & Included Frontage Features
                  </h4>
                  <ul className="space-y-2">
                    {property.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* RIGHT COLUMN: COMMERCIAL COMMITMENT & RESERVATION */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <span className="text-xs font-bold tracking-widest text-slate-400 uppercase">
                      Commercial Terms
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-royal/15 text-slate-300 font-mono">
                      ANNUAL COMMITMENT
                    </span>
                  </div>

                  <div>
                    <div className="text-2xl font-black text-white flex items-baseline gap-1">
                      ${selectedTermOption.price.toLocaleString()}
                      <span className="text-xs font-normal text-slate-400">
                        USD / {selectedTermOption.billingPeriod.toLowerCase()}
                      </span>
                    </div>
                    {selectedTermOption.discountPct && (
                      <span className="inline-block mt-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30">
                        {selectedTermOption.discountPct}% Multi-Year Term Savings Included
                      </span>
                    )}
                  </div>

                  {/* TERM SELECTOR */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Select Commitment Term
                    </label>
                    <div className="space-y-2">
                      {property.termOptions.map((opt) => (
                        <button
                          key={opt.termMonths}
                          type="button"
                          onClick={() => setSelectedTermMonths(opt.termMonths)}
                          className={`w-full p-2.5 rounded-xl border text-left text-xs font-medium transition-all flex items-center justify-between ${
                            selectedTermMonths === opt.termMonths
                              ? "bg-royal border-royal text-white shadow-md"
                              : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                          }`}
                        >
                          <div>
                            <div className="font-bold">{opt.label}</div>
                            <div className="text-[10px] opacity-80">
                              ${opt.price.toLocaleString()} USD / yr
                            </div>
                          </div>
                          {selectedTermMonths === opt.termMonths && (
                            <CheckCircle2 className="w-4 h-4 text-white" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* AUTO-RENEW TOGGLE */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                    <span className="text-slate-300">Auto-Renew at Term Expiration</span>
                    <button
                      type="button"
                      onClick={() => setAutoRenew(!autoRenew)}
                      className={`w-10 h-5 rounded-full transition-colors relative ${
                        autoRenew ? "bg-royal" : "bg-slate-700"
                      }`}
                    >
                      <div
                        className={`w-3.5 h-3.5 rounded-full bg-white transition-transform absolute top-0.5 left-0.5 ${
                          autoRenew ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {/* APPLICANT INPUTS FOR AVAILABLE PROPERTIES */}
                  {property.availabilityStatus === "AVAILABLE" && (
                    <div className="space-y-3 pt-2 border-t border-slate-800">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Authorized Applicant / Contact Person <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={applicantName}
                          onChange={(e) => setApplicantName(e.target.value)}
                          placeholder="e.g. John Doe (Chief Commercial Officer)"
                          className="w-full h-9 px-3 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-royal/40"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Business Email <span className="text-rose-400">*</span>
                          </label>
                          <input
                            type="email"
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            placeholder="executive@company.com"
                            className="w-full h-9 px-3 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-royal/40"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Direct Phone Number
                          </label>
                          <input
                            type="tel"
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                            placeholder="+1 (555) 000-0000"
                            className="w-full h-9 px-3 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-royal/40"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Campaign Headline / Ad Title Idea
                        </label>
                        <input
                          type="text"
                          value={creativeHeadline}
                          onChange={(e) => setCreativeHeadline(e.target.value)}
                          placeholder="e.g. Pioneering Next-Gen Maritime Solutions"
                          className="w-full h-9 px-3 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-royal/40"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Commercial Notes / Requirements (Optional)
                        </label>
                        <textarea
                          value={reservationNotes}
                          onChange={(e) => setReservationNotes(e.target.value)}
                          placeholder="e.g. Specific regional market objectives, showcase targets..."
                          className="w-full p-2.5 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-royal/40 leading-relaxed"
                          rows={2}
                        />
                      </div>

                      {/* 3-DAY PAYMENT WINDOW NOTICE & CHECKBOX */}
                      <div className="p-3 bg-slate-950/70 rounded-xl border border-royal/30 space-y-2">
                        <div className="flex items-start gap-2">
                          <Clock className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                          <div className="text-[11px] text-slate-300 leading-snug">
                            <strong className="text-white">3-Day Payment Term:</strong> Upon administrative approval, you will have <strong>3 days (72 hours)</strong> to complete payment. If unpaid, the placement will be released.
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer pt-1 border-t border-slate-800/80">
                          <input
                            type="checkbox"
                            checked={agreeToThreeDayTerm}
                            onChange={(e) => setAgreeToThreeDayTerm(e.target.checked)}
                            className="rounded border-slate-700 text-royal focus:ring-royal/40 w-4 h-4"
                          />
                          <span>I acknowledge and agree to the 3-day payment term.</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* ACTION CONTROLS */}
                  {successIntent ? (
                    <div className="p-3 bg-emerald-950/80 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs space-y-2">
                      <div className="flex items-center gap-2 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>Application Successfully Submitted</span>
                      </div>
                      <p className="text-[11px] font-light">
                        Application ID: <span className="font-mono">{successIntent.intentId}</span>. Status is currently <strong>Pending Review</strong>. Once approved, you will receive an offer with 3 days to complete payment.
                      </p>
                    </div>
                  ) : isCurrentTenant ? (
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-900 border border-royal/30 rounded-xl text-slate-200 text-xs flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                        <span>Your company is the active commercial tenant for this property.</span>
                      </div>
                      {onLaunchEditor && (
                        <button
                          onClick={() => {
                            const propertySlot: DigitalPropertySlot = {
                              slotId: property.slotId,
                              slotCode: property.canonicalPropertyKey,
                              tier: property.tier as any,
                              tierName: property.tierName,
                              state: "PUBLISHED",
                              locationName: property.propertyName,
                            };
                            onLaunchEditor(propertySlot, property.cityId, property.regionCode);
                          }}
                          className="w-full py-3 bg-royal hover:bg-royal-light text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-lg"
                        >
                          EDIT PROPERTY CREATIVE &rarr;
                        </button>
                      )}
                    </div>
                  ) : isOccupiedByOther ? (
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-800/80 border border-slate-700 rounded-xl text-slate-300 text-xs space-y-1">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-400" />
                          <span>City Exclusivity Limit Reached</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          This Sector City placement is currently held by{" "}
                          <strong className="text-slate-200">{property.tenantCompanyName || "another commercial partner"}</strong>. Each Sector City is restricted to 1 exclusive sponsor. If an unpaid reservation expires, this slot will automatically reopen.
                        </p>
                      </div>
                      <button
                        disabled={true}
                        className="w-full py-3 bg-slate-800 text-slate-500 rounded-xl text-xs font-bold uppercase tracking-wider cursor-not-allowed border border-slate-700"
                      >
                        Sector City Slot Occupied
                      </button>
                    </div>
                  ) : isCompanyAlreadyInCity ? (
                    <div className="space-y-3">
                      <div className="p-3 bg-amber-950/80 border border-amber-500/40 rounded-xl text-amber-200 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-amber-300">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>City Exclusivity Limitation</span>
                        </div>
                        <p className="text-[11px] font-light">
                          Your company already holds or is reserving an exclusive commercial placement in <strong>{city.domain.toUpperCase()}.CITY</strong>. Each company is limited to one exclusive slot per Sector City.
                        </p>
                      </div>
                      <button
                        disabled={true}
                        className="w-full py-3.5 bg-slate-800 text-slate-500 rounded-xl text-xs font-bold uppercase tracking-wider cursor-not-allowed border border-slate-700"
                      >
                        Placement Limit Reached for this City
                      </button>
                    </div>
                  ) : (
                    <button
                      disabled={isSubmitting || !canModify || !agreeToThreeDayTerm}
                      onClick={handleReserve}
                      className="w-full py-3.5 bg-royal hover:bg-royal-light text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-lg hover:shadow-royal/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? (
                        "SUBMITTING APPLICATION..."
                      ) : (
                        <>
                          SUBMIT OFFICIAL APPLICATION <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  )}
                  <p className="text-[10px] text-slate-500 text-center font-light">
                    No immediate payment is processed. Your application will be reviewed by administration.
                  </p>
                </div>
              </div>
            </div>
          ) : activeTab === "HISTORY" ? (
            /* Historical Occupancy Tab */
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900 uppercase">
                  Historical Commercial Occupancy Chain
                </h4>
                <p className="text-xs text-slate-500 font-light">
                  Historical record of all commercial deals and agreements for address {property.canonicalPropertyKey}.
                </p>
              </div>

              {historyAgreements.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl text-slate-500 text-xs">
                  No historical commercial occupancy records found for this slot.
                </div>
              ) : (
                <div className="space-y-3">
                  {historyAgreements.map((ag) => (
                    <div
                      key={ag.agreementId}
                      className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{ag.companyName}</span>
                          <span className="text-[10px] font-mono text-slate-400">({ag.companyId})</span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                            ag.contractStatus === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : ag.contractStatus === "EXPIRED"
                              ? "bg-slate-100 text-slate-600 border border-slate-200"
                              : ag.contractStatus === "PAYMENT_CONFIRMED"
                              ? "bg-royal/5 text-royal border border-royal/20"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {ag.contractStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Term Period</span>
                          <span>
                            {new Date(ag.startDate).getFullYear()} – {new Date(ag.endDate).getFullYear()} ({ag.termMonths}M)
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Annual Rate</span>
                          <span>${ag.annualRate.toLocaleString()} {ag.currency}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Billing Rail</span>
                          <span className="font-semibold">{ag.billingMethod === "GOOGLE_CLOUD_MARKETPLACE" ? "GCP Marketplace" : "Stripe"}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Agreement Ref</span>
                          <span className="font-mono text-[10px]">{ag.agreementId}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Live Sector City Entrance View */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 uppercase">
                    Live Sector City Entrance Preview
                  </h4>
                  <p className="text-xs text-slate-500 font-light">
                    Visualizing digital real estate placement in {city.domain.toUpperCase()} ({region.name})
                  </p>
                </div>
                <a
                  href={`/cities/${city.slug}/${region.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-royal hover:underline uppercase"
                >
                  OPEN PUBLIC CITY <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div
                className="bg-slate-100 p-2 md:p-6 rounded-2xl border border-slate-200 overflow-hidden relative shadow-inner"
                style={{ height: "650px" }}
              >
                <div className="w-full h-full overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200">
                  <SectorCityEntranceV2
                    config={config}
                    citySlug={city.slug}
                    regionSlug={region.slug}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
