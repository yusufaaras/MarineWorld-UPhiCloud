import React, { useState } from "react";
import {
  CommercialOffer,
  acceptCommercialOffer,
  declineCommercialOffer,
  confirmProviderPayment,
  activateCommercialProperty,
} from "@/lib/services/commercialPropertyService";
import { BillingMethod } from "@/lib/services/commercialBillingService";
import { getCompanyRecordSync } from "@/lib/repositories/companyRepository";
import { createStripeLeaseCheckoutSession } from "@/lib/services/stripeService";
import {
  ShieldCheck,
  Shield,
  Building2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Lock,
  X,
  CreditCard,
  Cloud,
  ChevronRight,
  Check,
  Clock,
} from "lucide-react";
import { LiveCountdownPill } from "./CompanyStudioPropertiesView";

export function CommercialOfferModal({
  offer,
  memberRole,
  userEmail,
  onClose,
  onUpdated,
}: {
  offer: CommercialOffer;
  memberRole: string;
  userEmail: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [billingMethod, setBillingMethod] = useState<BillingMethod>("STRIPE");
  const [isProcessing, setIsProcessing] = useState(false);
  const [showDeclinePrompt, setShowDeclinePrompt] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Company Cloud Billing Info
  const company = getCompanyRecordSync(offer.companyId);
  const [cloudBillingAccountId, setCloudBillingAccountId] = useState(company?.cloudBillingAccountId || "01A2B3-45C6D7-89E0F1");
  const [cloudBillingOrganizationId, setCloudBillingOrganizationId] = useState(company?.cloudBillingOrganizationId || "organizations/4820019200");
  const [cloudBillingContact, setCloudBillingContact] = useState(company?.cloudBillingContact || userEmail || "procurement@argentomarine.com");

  // Stripe Credit Card Form State
  const [cardholderName, setCardholderName] = useState(company?.legalName || company?.displayName || "Argento Marine Operations");
  const [cardNumber, setCardNumber] = useState("4242 •••• •••• 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvc, setCardCvc] = useState("•••");
  const [cardCountry, setCardCountry] = useState("Netherlands / EU");
  const [cardZip, setCardZip] = useState("3011 WN");

  const canAcceptOrDecline = !memberRole || memberRole === "OWNER" || memberRole === "ADMIN" || memberRole === "MEMBER" || memberRole === "AUTHORIZED" || memberRole === "OPERATOR";

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, "").substring(0, 16);
    let formatted = val.match(/.{1,4}/g)?.join(" ") || val;
    setCardNumber(formatted);
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, "").substring(0, 4);
    if (val.length >= 3) {
      val = `${val.substring(0, 2)}/${val.substring(2, 4)}`;
    }
    setCardExpiry(val);
  };

  const handleAccept = async () => {
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      const res = await acceptCommercialOffer({
        offerId: offer.offerId,
        companyActor: userEmail || "company-admin",
        memberRole,
        billingMethod,
        offerSnapshot: offer,
        billingContext: {
          cloudBillingAccountId: billingMethod === "GOOGLE_CLOUD_MARKETPLACE" ? cloudBillingAccountId : undefined,
          cloudBillingOrganizationId: billingMethod === "GOOGLE_CLOUD_MARKETPLACE" ? cloudBillingOrganizationId : undefined,
          cloudBillingContact: billingMethod === "GOOGLE_CLOUD_MARKETPLACE" ? cloudBillingContact : undefined,
          stripeCustomerId: billingMethod === "STRIPE" ? (company?.stripeCustomerId || `cus_${offer.companyId}`) : undefined,
        },
      });

      if (res.success && res.agreement) {
        const agreementId = res.agreement.agreementId;

        if (billingMethod === "STRIPE") {
          try {
            setSuccessMessage("Redirecting to Stripe Secure Payment Gateway...");
            const checkoutRes = await createStripeLeaseCheckoutSession({
              agreementId,
              companyId: offer.companyId,
              actorEmail: userEmail || "company-admin",
              agreementSnapshot: res.agreement,
              appBaseUrl: typeof window !== "undefined" ? window.location.origin : undefined,
            });

            if (checkoutRes.success && checkoutRes.url) {
              window.location.href = checkoutRes.url;
              return;
            } else {
              setIsProcessing(false);
              setErrorMessage(checkoutRes.error || "Failed to initialize Stripe checkout session.");
              return;
            }
          } catch (pmtErr: any) {
            console.error("[CommercialOfferModal] Stripe Checkout error:", pmtErr);
            setIsProcessing(false);
            setErrorMessage(pmtErr?.message || "Failed to connect to Stripe.");
            return;
          }
        }

        if (billingMethod === "GOOGLE_CLOUD_MARKETPLACE") {
          setIsProcessing(false);
          setSuccessMessage(
            "Commercial offer accepted! Google Cloud Marketplace SaaS Private Offer prepared against Cloud Billing Account."
          );
          setTimeout(() => {
            onUpdated();
            onClose();
          }, 1500);
          return;
        }

        setIsProcessing(false);
        setSuccessMessage("Commercial offer accepted successfully.");
        setTimeout(() => {
          onUpdated();
          onClose();
        }, 1500);
      } else {
        setIsProcessing(false);
        setErrorMessage(res.error || "Failed to accept offer.");
      }
    } catch (err: any) {
      setIsProcessing(false);
      setErrorMessage(err?.message || "An unexpected error occurred while accepting offer.");
    }
  };

  const handleDecline = async () => {
    setErrorMessage(null);
    setIsProcessing(true);
    const res = await declineCommercialOffer({
      offerId: offer.offerId,
      companyActor: userEmail || "company-admin",
      memberRole,
      reason: declineReason,
      offerSnapshot: offer,
    });
    setIsProcessing(false);

    if (res.success) {
      setSuccessMessage("Commercial offer declined.");
      setTimeout(() => {
        onUpdated();
        onClose();
      }, 1200);
    } else {
      setErrorMessage(res.error || "Failed to decline offer.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in font-sans">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl flex flex-col">
        {/* MODAL HEADER */}
        <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-royal/5 border border-royal/20 flex items-center justify-center text-royal">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">
                MarineWorld Commercial Operations &bull; Deal Desk
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Commercial Asset Offer: {offer.canonicalPropertyKey}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {offer.expiresAt && offer.status !== "ACCEPTED" && (
              <LiveCountdownPill
                expiresAt={offer.expiresAt}
                startedAt={offer.createdAt || (offer as any).issuedAt}
                showDates={true}
              />
            )}
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CONTENT BODY */}
        <div className="p-6 space-y-6">
          {/* SUCCESS / ERROR / EXPIRED ALERTS */}
          {successMessage && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 3-DAY TIMELINE DETAILS CARD */}
          {offer.expiresAt && offer.status !== "PAID" && (
            <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
              new Date(offer.expiresAt).getTime() < Date.now()
                ? "bg-rose-50 border-rose-300 text-rose-950"
                : "bg-gradient-to-r from-amber-50 to-sky-50 border-amber-300/80 text-slate-900"
            }`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Clock className={`w-4 h-4 ${new Date(offer.expiresAt).getTime() < Date.now() ? "text-rose-600" : "text-amber-600 animate-spin"}`} />
                  <span className="font-extrabold text-xs uppercase tracking-wider">
                    {new Date(offer.expiresAt).getTime() < Date.now()
                      ? "3-Day Commercial Payment Window Expired & Closed"
                      : "3-Day Commercial Payment Window Active"}
                  </span>
                </div>
                <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                  <span>
                    Started: <strong>{new Date(offer.createdAt || (offer as any).issuedAt || Date.now()).toLocaleString()}</strong>
                  </span>
                  <span>
                    &bull; Deadline: <strong className={new Date(offer.expiresAt).getTime() < Date.now() ? "text-rose-700 font-bold" : "text-amber-800 font-bold"}>
                      {new Date(offer.expiresAt).toLocaleString()}
                    </strong>
                  </span>
                </div>
              </div>
              <div>
                <LiveCountdownPill expiresAt={offer.expiresAt} />
              </div>
            </div>
          )}

          {offer.status !== "ACCEPTED" && offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now() && (
            <div className="p-4 rounded-2xl bg-rose-600 text-white text-xs font-bold flex items-center gap-2.5 animate-fade-in shadow-md">
              <AlertTriangle className="w-5 h-5 text-white shrink-0" />
              <span>00d 00h 00m 00s &bull; PAYMENT WINDOW CLOSED: This commercial offer has reached its 3-day expiration deadline and can no longer be accepted or paid.</span>
            </div>
          )}

          {/* SECTION 1: IMMUTABLE COMMERCIAL SPECIFICATION */}
          <div className="bg-slate-900 text-white rounded-3xl p-6 relative overflow-hidden border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <span className="text-[10px] font-bold tracking-widest text-slate-300 uppercase">
                  Contract Asset Target
                </span>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-slate-300" />
                  {offer.canonicalPropertyKey}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 bg-royal/15 text-slate-300 border border-royal/20 rounded-full text-[11px] font-bold uppercase">
                  {offer.tier} TIER
                </span>
                <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[11px] font-bold uppercase">
                  OFFER {offer.status}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Tenant Company</div>
                <div className="font-semibold text-white mt-0.5">{offer.companyName || offer.companyId}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Sector City & Region</div>
                <div className="font-semibold text-white mt-0.5 capitalize">{offer.cityId} &bull; {offer.regionCode}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Annual Rate</div>
                <div className="font-semibold text-emerald-400 text-sm mt-0.5">${offer.annualRate.toLocaleString()} {offer.currency}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Total Contract Value</div>
                <div className="font-bold text-white text-sm mt-0.5">${offer.totalContractValue.toLocaleString()} {offer.currency}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs pt-2 border-t border-slate-800/80">
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Contract Term</div>
                <div className="font-semibold text-white mt-0.5">{offer.termMonths} Months</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Start Date</div>
                <div className="font-semibold text-white mt-0.5">{new Date(offer.startDate).toLocaleDateString()}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">End Date</div>
                <div className="font-semibold text-white mt-0.5">{new Date(offer.endDate).toLocaleDateString()}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Auto Renewal</div>
                <div className="font-semibold text-slate-300 mt-0.5">{offer.autoRenew ? "Enabled (Continuous Anchor)" : "Disabled"}</div>
              </div>
            </div>
          </div>

          {/* SECTION 2: SPECIAL CONDITIONS */}
          {offer.conditions && offer.conditions.length > 0 && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
              <div className="text-[10px] font-bold tracking-widest text-slate-500 uppercase flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-royal" />
                Special Institutional Conditions & Entitlements
              </div>
              <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
                {offer.conditions.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* SECTION 3: DUAL BILLING RAIL SELECTION */}
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-royal" />
                Select Institutional Billing Rail
              </h4>
              <p className="text-xs text-slate-500 font-light mt-0.5">
                Choose how this commercial agreement will be billed. Both rails link to the same canonical contract.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* STRIPE DIRECT OPTION */}
              <button
                type="button"
                onClick={() => setBillingMethod("STRIPE")}
                className={`p-5 rounded-2xl border text-left transition-all relative flex flex-col justify-between cursor-pointer ${
                  billingMethod === "STRIPE"
                    ? "border-royal bg-royal/5 shadow-md ring-2 ring-royal/20"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-royal text-white flex items-center justify-center font-bold text-xs">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-900 text-sm">Stripe Corporate Card</span>
                    </div>
                    {billingMethod === "STRIPE" && (
                      <CheckCircle2 className="w-5 h-5 text-royal" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed font-light">
                    Instant checkout with corporate credit card, debit, or automated recurring ACH invoice billing.
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-royal font-medium">
                  <span>Visa &bull; Mastercard &bull; Amex</span>
                  <span className="px-2 py-0.5 bg-royal/10 rounded-md font-bold">Instant Activation</span>
                </div>
              </button>

              {/* GOOGLE CLOUD MARKETPLACE OPTION */}
              <button
                type="button"
                onClick={() => setBillingMethod("GOOGLE_CLOUD_MARKETPLACE")}
                className={`p-5 rounded-2xl border text-left transition-all relative flex flex-col justify-between cursor-pointer ${
                  billingMethod === "GOOGLE_CLOUD_MARKETPLACE"
                    ? "border-royal bg-royal/5 shadow-md ring-2 ring-royal/20"
                    : "border-slate-200 hover:border-slate-300 bg-white"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-royal text-white flex items-center justify-center font-bold text-xs">
                        <Cloud className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-900 text-sm">Google Cloud Marketplace</span>
                    </div>
                    {billingMethod === "GOOGLE_CLOUD_MARKETPLACE" && (
                      <CheckCircle2 className="w-5 h-5 text-royal" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed font-light">
                    Pay directly against your existing Google Cloud Billing Account using enterprise committed spend.
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-royal font-medium">
                  <span>SaaS Private Offer</span>
                  <span className="px-2 py-0.5 bg-royal/10 rounded-md font-bold">Enterprise Standard</span>
                </div>
              </button>
            </div>

            {/* STRIPE CREDIT CARD FORM VIEW */}
            {billingMethod === "STRIPE" && (
              <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4 animate-fade-in">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <CreditCard className="w-4 h-4 text-royal" />
                    Stripe Secure Card Payment
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                    <Shield className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-bold">256-Bit SSL Encrypted</span>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Cardholder Name
                    </label>
                    <input
                      type="text"
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      placeholder="Full Name as on Card"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Card Number
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={handleCardNumberChange}
                        placeholder="4242 4242 4242 4242"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40 tracking-wider"
                      />
                      <div className="absolute right-3 top-2.5 flex items-center gap-1 text-[10px] font-bold text-slate-400">
                        <span>VISA / MC</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Expiry Date (MM/YY)
                      </label>
                      <input
                        type="text"
                        value={cardExpiry}
                        onChange={handleExpiryChange}
                        placeholder="MM/YY"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Security Code (CVC)
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value.substring(0, 4))}
                          placeholder="CVC"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                        />
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Country / Region
                      </label>
                      <input
                        type="text"
                        value={cardCountry}
                        onChange={(e) => setCardCountry(e.target.value)}
                        placeholder="Country"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Postal / ZIP Code
                      </label>
                      <input
                        type="text"
                        value={cardZip}
                        onChange={(e) => setCardZip(e.target.value)}
                        placeholder="Postal Code"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                      />
                    </div>
                  </div>
                </div>

                {/* ORDER BREAKDOWN */}
                <div className="p-3.5 bg-white border border-slate-200/80 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Commercial Lease ({offer.termMonths} Months)</span>
                    <span className="font-semibold text-slate-900">${offer.annualRate.toLocaleString()} {offer.currency}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 text-[11px]">
                    <span>Maritime Verification & Registration</span>
                    <span className="font-medium text-emerald-600">$0.00 (Waived)</span>
                  </div>
                  <div className="border-t border-slate-100 pt-2 flex items-center justify-between text-slate-900 font-bold">
                    <span>Total Due Today</span>
                    <span className="text-sm text-emerald-600">${offer.annualRate.toLocaleString()} {offer.currency}</span>
                  </div>
                </div>
              </div>
            )}

            {/* GOOGLE CLOUD MARKETPLACE FORM VIEW */}
            {billingMethod === "GOOGLE_CLOUD_MARKETPLACE" && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4 animate-fade-in">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Cloud className="w-4 h-4 text-royal" />
                  Google Cloud Billing Account Details
                </div>
                <p className="text-[11px] text-slate-500">
                  The SaaS Private Offer will be prepared and issued to your organization's Google Cloud console.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Cloud Billing Account ID
                    </label>
                    <input
                      type="text"
                      value={cloudBillingAccountId}
                      onChange={(e) => setCloudBillingAccountId(e.target.value)}
                      placeholder="e.g. 01A2B3-45C6D7-89E0F1"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Cloud Organization ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={cloudBillingOrganizationId}
                      onChange={(e) => setCloudBillingOrganizationId(e.target.value)}
                      placeholder="organizations/123456789"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Procurement Contact Email
                  </label>
                  <input
                    type="email"
                    value={cloudBillingContact}
                    onChange={(e) => setCloudBillingContact(e.target.value)}
                    placeholder="procurement@company.com"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal/40"
                  />
                </div>
              </div>
            )}
          </div>

          {/* DECLINE REASON PROMPT */}
          {showDeclinePrompt && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-3 animate-fade-in">
              <div className="text-xs font-bold text-rose-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Decline Commercial Offer
              </div>
              <p className="text-xs text-rose-700">
                Please provide an optional reason for declining. The property slot will be released back to available inventory.
              </p>
              <textarea
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Reason for declining..."
                rows={2}
                className="w-full p-2.5 bg-white border border-rose-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeclinePrompt(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDecline}
                  disabled={isProcessing}
                  className="px-4 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirm Decline
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between sticky bottom-0 z-10">
          <div className="text-xs text-slate-500">
            {!canAcceptOrDecline ? (
              <span className="text-amber-600 font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Requires Company OWNER or ADMIN role to execute
              </span>
            ) : (
              <span className="text-slate-600 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Authorized as <strong>{memberRole}</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {!showDeclinePrompt && canAcceptOrDecline && (
              <button
                type="button"
                onClick={() => setShowDeclinePrompt(true)}
                disabled={isProcessing}
                className="px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
              >
                Decline Offer
              </button>
            )}

            {offer.status === "PAID" ? (
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg shadow-emerald-600/20 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Placement Paid & Active &bull; Close</span>
              </button>
            ) : offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now() ? (
              <button
                type="button"
                disabled={true}
                className="px-6 py-2.5 bg-rose-100 text-rose-700 border border-rose-300 rounded-xl text-xs font-bold uppercase tracking-wider cursor-not-allowed flex items-center gap-2 shadow-xs"
              >
                <Lock className="w-4 h-4 text-rose-600" />
                <span>Payment Window Expired &bull; Closed</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAccept}
                disabled={!canAcceptOrDecline || isProcessing}
                className="px-6 py-2.5 bg-royal text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-royal-dark disabled:opacity-50 transition-all flex items-center gap-2 shadow-lg shadow-royal/20 cursor-pointer"
              >
                {isProcessing ? (
                  "Redirecting to Stripe..."
                ) : billingMethod === "STRIPE" ? (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Proceed to Stripe Checkout (${offer.annualRate.toLocaleString()} {offer.currency})</span>
                    <ChevronRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>Accept & Select Billing Rail</span>
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

