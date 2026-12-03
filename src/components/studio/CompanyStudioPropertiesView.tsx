import React, { useState, useMemo, useEffect } from "react";
import { marineSector } from "@/lib/sectors/marine";
import {
  CANONICAL_CITY_REGIONS,
  DigitalPropertySlot,
} from "@/lib/services/propertyService";
import {
  getAllCommercialInventory,
  confirmProviderPayment,
  activateCommercialProperty,
  cancelOrWithdrawReservationIntent,
  deleteCommercialOffer,
  deleteReservationIntent,
  CommercialDigitalProperty,
  CommercialReservationIntent,
  CommercialAgreement,
  CommercialOffer,
  CommercialPropertyTier,
  CommercialStatus,
  calculateTermDates,
  getCompanyCommercialOffers,
  getCompanyReservationIntents,
  getCompanyCommercialAgreements,
  getCompanyCommercialHoldings,
  PricingModel,
  BillingPeriod,
} from "@/lib/services/commercialPropertyService";
import {
  getCompanyRecordSync,
  updateCompanyBillingConfig,
} from "@/lib/repositories/companyRepository";
import { db } from "@/lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import {
  Building2,
  ArrowRight,
  Eye,
  CheckCircle2,
  ShieldCheck,
  Check,
  MapPin,
  Tag,
  DollarSign,
  Calendar,
  Layers,
  Filter,
  Search,
  Lock,
  Sparkles,
  ExternalLink,
  FileText,
  Clock,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  Trash2,
  XCircle,
  History,
  Cloud,
  CreditCard,
  Settings,
  ChevronRight,
  Receipt,
  Radio,
  Megaphone,
  Globe,
  Compass,
  Send,
  ArrowLeft,
  Loader2,
} from "lucide-react";
import { CommercialPropertyDetailModal } from "./CommercialPropertyDetailModal";
import { CommercialOfferModal } from "./CommercialOfferModal";
import { CompanyStudioPropertyEditor } from "./CompanyStudioPropertyEditor";
import { CompanyStudioBillingView } from "./CompanyStudioBillingView";
import { AnchorRegistryVisibilityCard } from "./AnchorRegistryVisibilityCard";
import { LandmarkAdCreativeModal } from "./LandmarkAdCreativeModal";

export function evaluateLeaseTermStatus(item: {
  endDate?: string;
  startDate?: string;
  termDetails?: { endDate?: string; startDate?: string; termLengthMonths?: number };
  contractStatus?: string;
  commercialStatus?: string;
}) {
  const endDateStr = item.termDetails?.endDate || item.endDate;
  if (!endDateStr) {
    return {
      isTermActive: true,
      isInGracePeriod: false,
      isFullyExpired: false,
      remainingMs: 365 * 24 * 3600 * 1000,
      graceRemainingMs: 0,
      graceExpiresAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
      formattedExpiration: "1-Year Continuous",
    };
  }

  const now = Date.now();
  const endMs = new Date(endDateStr).getTime();
  const graceEndMs = endMs + (3 * 24 * 3600 * 1000); // 3-day renewal grace period

  if (now <= endMs) {
    return {
      isTermActive: true,
      isInGracePeriod: false,
      isFullyExpired: false,
      remainingMs: endMs - now,
      graceRemainingMs: 0,
      graceExpiresAt: new Date(graceEndMs).toISOString(),
      formattedExpiration: new Date(endDateStr).toLocaleDateString(),
    };
  } else if (now <= graceEndMs) {
    return {
      isTermActive: false,
      isInGracePeriod: true,
      isFullyExpired: false,
      remainingMs: 0,
      graceRemainingMs: graceEndMs - now,
      graceExpiresAt: new Date(graceEndMs).toISOString(),
      formattedExpiration: "Term Expired (3-Day Renewal Window Active)",
    };
  } else {
    return {
      isTermActive: false,
      isInGracePeriod: false,
      isFullyExpired: true,
      remainingMs: 0,
      graceRemainingMs: 0,
      graceExpiresAt: new Date(graceEndMs).toISOString(),
      formattedExpiration: "Expired (Slot Released to Public)",
    };
  }
}

export function getNormalizedSlotKey(p?: {
  cityId?: string;
  regionCode?: string;
  slotId?: string;
  canonicalPropertyKey?: string;
  propertyKey?: string;
  id?: string;
  tier?: string;
} | null): string {
  if (!p) return "";
  const raw = (p.canonicalPropertyKey || p.propertyKey || p.id || "").toUpperCase().trim();
  let city = (p.cityId || "").toUpperCase().trim();
  let slot = (p.slotId || "").toUpperCase().trim();
  const tier = ((p as any)?.tier || "").toUpperCase().trim();

  if (raw && (raw.includes("::") || raw.includes("__"))) {
    const delimiter = raw.includes("::") ? "::" : "__";
    const parts = raw.split(delimiter);
    if (parts.length >= 3) {
      if (!city) city = parts[0];
      if (!slot) slot = parts[2];
    } else if (parts.length === 2) {
      if (!city) city = parts[0];
      if (!slot) slot = parts[1];
    }
  }

  if (!city && raw) {
    city = raw.split(/[:_/-]/)[0] || "";
  }
  city = city.replace(/[^A-Z0-9]/g, "").replace(/CITY$/i, "");

  // Normalize slot / tier to LM01, FS01..04, BP01..08
  let normalizedSlot = "";
  const searchString = `${slot} ${raw} ${tier}`;
  if (searchString.includes("LM") || searchString.includes("LANDMARK")) {
    normalizedSlot = "LM01";
  } else if (searchString.includes("FS") || searchString.includes("FLAGSHIP")) {
    const match = searchString.match(/FS[^\d]*(\d+)/i) || searchString.match(/(\d+)$/);
    const num = match ? match[1].padStart(2, "0") : "01";
    normalizedSlot = `FS${num}`;
  } else if (searchString.includes("BP") || searchString.includes("PRESENCE")) {
    const match = searchString.match(/BP[^\d]*(\d+)/i) || searchString.match(/(\d+)$/);
    const num = match ? match[1].padStart(2, "0") : "01";
    normalizedSlot = `BP${num}`;
  } else {
    normalizedSlot = slot.replace(/[^A-Z0-9]/g, "") || raw.replace(/[^A-Z0-9]/g, "");
  }

  if (city && normalizedSlot) {
    return `${city}::${normalizedSlot}`.toLowerCase();
  }
  return (raw || city || slot).toLowerCase().trim();
}

export function LiveCountdownPill({
  expiresAt,
  startedAt,
  label,
  showDates = false,
  className = "",
}: {
  expiresAt: string;
  startedAt?: string;
  label?: string;
  showDates?: boolean;
  className?: string;
}) {
  const [timeLeft, setTimeLeft] = useState<{
    formatted: string;
    isExpired: boolean;
    isUrgent: boolean;
  }>({
    formatted: "Calculating...",
    isExpired: false,
    isUrgent: false,
  });

  useEffect(() => {
    const target = new Date(expiresAt).getTime();
    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) {
        setTimeLeft({
          formatted: "00d 00h 00m 00s",
          isExpired: true,
          isUrgent: true,
        });
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / (24 * 3600));
      const hours = Math.floor((totalSec % (24 * 3600)) / 3600);
      const minutes = Math.floor((totalSec % 3600) / 60);
      const seconds = totalSec % 60;
      const formatted = `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
      setTimeLeft({
        formatted,
        isExpired: false,
        isUrgent: diff < 24 * 3600 * 1000,
      });
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  const startDateText = startedAt
    ? new Date(startedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;
  const endDateText = expiresAt
    ? new Date(expiresAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;

  if (showDates) {
    return (
      <div className={`flex flex-col gap-1.5 ${className}`}>
        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-700">
          {startDateText && (
            <span>
              Started: <strong className="text-black font-bold">{startDateText}</strong>
            </span>
          )}
          {endDateText && (
            <span>
              &bull; Deadline: <strong className={timeLeft.isExpired ? "text-rose-600 font-bold" : "text-black font-bold"}>{endDateText}</strong>
            </span>
          )}
        </div>
        <div>
          {timeLeft.isExpired ? (
            <span className="text-sm sm:text-base font-extrabold font-mono tracking-wide inline-flex items-center gap-1.5 text-rose-600">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{timeLeft.formatted} &bull; EXPIRED (WINDOW CLOSED)</span>
            </span>
          ) : (
            <span className="text-sm sm:text-base font-extrabold font-mono tracking-wide inline-flex items-center gap-1.5 shrink-0 text-black">
              <Clock className="w-4 h-4 text-black shrink-0 animate-pulse" />
              <span className="font-black text-black text-sm sm:text-base">{timeLeft.formatted}</span>
              <span className="text-xs font-bold text-slate-800 uppercase ml-1">
                {label || "REMAINING"}
              </span>
            </span>
          )}
        </div>
      </div>
    );
  }

  if (timeLeft.isExpired) {
    return (
      <span className={`text-sm sm:text-base font-extrabold font-mono tracking-wide inline-flex items-center gap-1.5 text-rose-600 shrink-0 ${className}`}>
        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
        <span className="font-extrabold text-rose-600">00d 00h 00m 00s &bull; EXPIRED</span>
      </span>
    );
  }

  return (
    <span className={`text-sm sm:text-base font-extrabold font-mono tracking-wide inline-flex items-center gap-1.5 text-black shrink-0 ${className}`}>
      <Clock className="w-4 h-4 text-black shrink-0 animate-pulse" />
      <span className="font-black text-black text-sm sm:text-base">{timeLeft.formatted}</span>
      {label ? (
        <span className="text-xs font-bold text-slate-800 uppercase ml-1">{label}</span>
      ) : (
        <span className="text-xs font-bold text-slate-800 uppercase ml-1">LEFT</span>
      )}
    </span>
  );
}

// Instant Local Cache Helpers for Sub-Millisecond Studio UI Loading
function getStudioCache<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(`mw_studio_cache_${key}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return fallback;
}

function setStudioCache<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`mw_studio_cache_${key}`, JSON.stringify(data));
  } catch {}
}

export function CompanyStudioPropertiesView({
  companyId,
  memberRole,
  userEmail = "authorized_member",
}: {
  companyId: string;
  memberRole: string;
  userEmail?: string;
}) {
  const [activeTab, setActiveTab] = useState<
    "MY_PROPERTIES" | "VISIBILITY" | "INVENTORY" | "OFFERS" | "AGREEMENTS" | "RESERVATIONS" | "BILLING" | "RENEWALS"
  >("MY_PROPERTIES");

  const [selectedCityId, setSelectedCityId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("city");
      if (p) return p.toLowerCase().replace(/\.city$/i, "");
    }
    return "ALL";
  });
  const [selectedRegionCode, setSelectedRegionCode] = useState<string>("ALL");
  const [selectedTier, setSelectedTier] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tier");
      if (t) return t.toUpperCase();
    }
    return "ALL";
  });
  const [selectedAvailability, setSelectedAvailability] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [detailModalProperty, setDetailModalProperty] = useState<CommercialDigitalProperty | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<CommercialOffer | null>(null);
  const [creativeModalProperty, setCreativeModalProperty] = useState<CommercialDigitalProperty | null>(null);

  const [editingSlot, setEditingSlot] = useState<{
    slot: DigitalPropertySlot;
    cityId: string;
    regionCode: string;
  } | null>(null);

  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  // Live Firestore State Synced with Admin Actions (Instant Hydration via Cache + Memory)
  const [remoteOffers, setRemoteOffers] = useState<CommercialOffer[]>(() => {
    const cached = getStudioCache<CommercialOffer[]>(`offers_${companyId}`, []);
    if (cached.length > 0) return cached;
    return getCompanyCommercialOffers(companyId);
  });
  const [allRemoteOffers, setAllRemoteOffers] = useState<CommercialOffer[]>(() => {
    return getStudioCache<CommercialOffer[]>("all_offers", []);
  });
  const [remoteIntents, setRemoteIntents] = useState<CommercialReservationIntent[]>(() => {
    const cached = getStudioCache<CommercialReservationIntent[]>(`intents_${companyId}`, []);
    if (cached.length > 0) return cached;
    return getCompanyReservationIntents(companyId);
  });
  const [allRemoteIntents, setAllRemoteIntents] = useState<CommercialReservationIntent[]>(() => {
    return getStudioCache<CommercialReservationIntent[]>("all_intents", []);
  });
  const [remoteAgreements, setRemoteAgreements] = useState<CommercialAgreement[]>(() => {
    const cached = getStudioCache<CommercialAgreement[]>(`agrs_${companyId}`, []);
    if (cached.length > 0) return cached;
    return getCompanyCommercialAgreements(companyId);
  });
  const [remoteHoldings, setRemoteHoldings] = useState<CommercialDigitalProperty[]>(() => {
    const cached = getStudioCache<CommercialDigitalProperty[]>(`holdings_${companyId}`, []);
    if (cached.length > 0) return cached;
    return getCompanyCommercialHoldings(companyId);
  });
  const [allLiveProperties, setAllLiveProperties] = useState<CommercialDigitalProperty[]>(() => {
    return getStudioCache<CommercialDigitalProperty[]>("all_properties", []);
  });
  const [isFirestoreSynced, setIsFirestoreSynced] = useState(true);

  useEffect(() => {
    try {
      const unsubs: (() => void)[] = [];

      let globalOffersList: CommercialOffer[] = [];
      let companyOffersList: CommercialOffer[] = [];
      const syncOffers = () => {
        const map = new Map<string, CommercialOffer>();
        globalOffersList.forEach((o) => map.set(o.offerId, o));
        companyOffersList.forEach((o) => map.set(o.offerId, o));
        const allOffers = Array.from(map.values());
        setAllRemoteOffers(allOffers);
        const myOffers = allOffers.filter(
          (o) =>
            o.companyId === companyId ||
            o.companyId?.toLowerCase() === companyId.toLowerCase()
        );
        setRemoteOffers(myOffers);
      };

      // 1. Live Commercial Offers Listener
      const offersRef = collection(db, "commercialOffers");
      unsubs.push(
        onSnapshot(
          offersRef,
          (snap) => {
            globalOffersList = snap.docs.map((d) => ({ ...d.data(), offerId: d.id } as CommercialOffer));
            syncOffers();
            setIsFirestoreSynced(true);
          },
          (err) => console.warn("[CompanyStudio] Offers listener:", err)
        )
      );

      try {
        const companyOffersRef = collection(db, "companies", companyId, "commercialOffers");
        unsubs.push(
          onSnapshot(
            companyOffersRef,
            (snap) => {
              companyOffersList = snap.docs.map((d) => ({ ...d.data(), offerId: d.id } as CommercialOffer));
              syncOffers();
            },
            () => {}
          )
        );
      } catch {}

      // 2. Live Reservation Intents Listener
      let globalIntentsList: CommercialReservationIntent[] = [];
      let companyIntentsList: CommercialReservationIntent[] = [];
      const syncIntents = () => {
        const map = new Map<string, CommercialReservationIntent>();
        globalIntentsList.forEach((i) => map.set(i.intentId, i));
        companyIntentsList.forEach((i) => map.set(i.intentId, i));
        const allIntents = Array.from(map.values());
        setAllRemoteIntents(allIntents);
        const myIntents = allIntents.filter(
          (i) =>
            i.companyId === companyId ||
            i.companyId?.toLowerCase() === companyId.toLowerCase()
        );
        setRemoteIntents(myIntents);
      };

      const intentsRef = collection(db, "reservationIntents");
      unsubs.push(
        onSnapshot(
          intentsRef,
          (snap) => {
            globalIntentsList = snap.docs.map((d) => ({ ...d.data(), intentId: d.id } as CommercialReservationIntent));
            syncIntents();
            setIsFirestoreSynced(true);
          },
          (err) => console.warn("[CompanyStudio] Intents listener:", err)
        )
      );

      try {
        const companyIntentsRef = collection(db, "companies", companyId, "reservationIntents");
        unsubs.push(
          onSnapshot(
            companyIntentsRef,
            (snap) => {
              companyIntentsList = snap.docs.map((d) => ({ ...d.data(), intentId: d.id } as CommercialReservationIntent));
              syncIntents();
            },
            () => {}
          )
        );
      } catch {}

      // 3. Live Commercial Agreements Listener
      let globalAgreementsList: CommercialAgreement[] = [];
      let companyAgreementsList: CommercialAgreement[] = [];
      const syncAgreements = () => {
        const map = new Map<string, CommercialAgreement>();
        globalAgreementsList.forEach((a) => map.set(a.agreementId, a));
        companyAgreementsList.forEach((a) => map.set(a.agreementId, a));
        const allAgrs = Array.from(map.values());
        const myAgrs = allAgrs.filter(
          (a) =>
            a.companyId === companyId ||
            a.companyId?.toLowerCase() === companyId.toLowerCase()
        );
        setRemoteAgreements(myAgrs);
      };

      const agreementsRef = collection(db, "commercialAgreements");
      unsubs.push(
        onSnapshot(
          agreementsRef,
          (snap) => {
            globalAgreementsList = snap.docs.map((d) => ({ ...d.data(), agreementId: d.id } as CommercialAgreement));
            syncAgreements();
            setIsFirestoreSynced(true);
          },
          (err) => console.warn("[CompanyStudio] Agreements listener:", err)
        )
      );

      try {
        const companyAgrsRef = collection(db, "companies", companyId, "commercialAgreements");
        unsubs.push(
          onSnapshot(
            companyAgrsRef,
            (snap) => {
              companyAgreementsList = snap.docs.map((d) => ({ ...d.data(), agreementId: d.id } as CommercialAgreement));
              syncAgreements();
            },
            () => {}
          )
        );
      } catch {}

      // 4. Live Commercial Digital Properties Listener
      let globalPropsList: CommercialDigitalProperty[] = [];
      let companyPropsList: CommercialDigitalProperty[] = [];
      const syncProperties = () => {
        const map = new Map<string, CommercialDigitalProperty>();
        globalPropsList.forEach((p) => {
          const k = getNormalizedSlotKey(p) || p.canonicalPropertyKey || p.id || "";
          if (k) map.set(k, p);
        });
        companyPropsList.forEach((p) => {
          const k = getNormalizedSlotKey(p) || p.canonicalPropertyKey || p.id || "";
          if (k) {
            const ex = map.get(k);
            const mergedCreative = (p.creative && (p.creative.mediaUrl || p.creative.headline || p.creative.logoUrl))
              ? { ...(ex?.creative || {}), ...p.creative }
              : (ex?.creative || p.creative);
            map.set(k, { ...(ex || {}), ...p, creative: mergedCreative });
          }
        });
        const allProps = Array.from(map.values());
        setAllLiveProperties(allProps);
        const myHoldings = allProps.filter((p) => {
          const isPaidActive = (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE") && p.commercialStatus !== "OFFERED" && p.commercialStatus !== "RESERVED";
          if (!isPaidActive) return false;

          const matchesTenant =
            p.tenantCompanyId === companyId ||
            p.tenantCompanyId?.toLowerCase() === companyId.toLowerCase() ||
            (p.creative as any)?.companyId === companyId ||
            (p.creative as any)?.companyId?.toLowerCase() === companyId.toLowerCase() ||
            (p as any)?.companyId === companyId ||
            (p as any)?.companyId?.toLowerCase() === companyId.toLowerCase();

          return matchesTenant;
        });
        setRemoteHoldings(myHoldings);
      };

      const propsRef = collection(db, "properties");
      unsubs.push(
        onSnapshot(
          propsRef,
          (snap) => {
            globalPropsList = snap.docs.map((d) => ({ ...d.data(), id: d.id } as unknown as CommercialDigitalProperty));
            syncProperties();
            setIsFirestoreSynced(true);
          },
          (err) => console.warn("[CompanyStudio] Properties listener:", err)
        )
      );

      try {
        const companyInventoryRef = collection(db, "companies", companyId, "commercialInventory");
        unsubs.push(
          onSnapshot(
            companyInventoryRef,
            (snap) => {
              companyPropsList = snap.docs
                .map((d) => ({ ...d.data(), id: d.id } as unknown as CommercialDigitalProperty))
                .filter((p) => (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE") && p.commercialStatus !== "OFFERED" && p.commercialStatus !== "RESERVED");
              syncProperties();
            },
            () => {}
          )
        );
      } catch {}

      return () => {
        unsubs.forEach((u) => u());
      };
    } catch (err) {
      console.warn("[CompanyStudio] Firestore sync fallback:", err);
    }
  }, [companyId]);

  // Handle Stripe Payment Redirect Return
  useEffect(() => {
    if (typeof window === "undefined") return;
    const searchParams = new URLSearchParams(window.location.search);
    const stripeStatus = searchParams.get("property_stripe_status");
    const agreementId = searchParams.get("agreement_id");
    const sessionId = searchParams.get("session_id");

    if (stripeStatus === "success" && agreementId) {
      (async () => {
        try {
          const pmtRes = await confirmProviderPayment(agreementId, userEmail || "company-admin", sessionId || "stripe-checkout");
          const actRes = await activateCommercialProperty(agreementId, userEmail || "commercial-ops");

          // Optimistically and authoritatively reflect ACTIVE / PAID status in state immediately
          setRemoteAgreements((prev) =>
            prev.map((a) =>
              a.agreementId === agreementId
                ? { ...a, contractStatus: "ACTIVE", billingStatus: "ACTIVE", paymentStatus: "PAID" as any }
                : a
            )
          );

          if (pmtRes.agreement || actRes.agreement) {
            const agr = pmtRes.agreement || actRes.agreement!;
            setRemoteOffers((prev) =>
              prev.map((o) =>
                o.offerId === agr.offerId ||
                getNormalizedSlotKey(o) === getNormalizedSlotKey(agr) ||
                o.canonicalPropertyKey?.toLowerCase() === agr.canonicalPropertyKey?.toLowerCase()
                  ? { ...o, status: "PAID" }
                  : o
              )
            );
            setAllRemoteOffers((prev) =>
              prev.map((o) =>
                o.offerId === agr.offerId ||
                getNormalizedSlotKey(o) === getNormalizedSlotKey(agr) ||
                o.canonicalPropertyKey?.toLowerCase() === agr.canonicalPropertyKey?.toLowerCase()
                  ? { ...o, status: "PAID" }
                  : o
              )
            );
            setRemoteIntents((prev) =>
              prev.map((i) =>
                i.intentId === agr.reservationIntentId ||
                getNormalizedSlotKey(i) === getNormalizedSlotKey(agr) ||
                i.canonicalPropertyKey?.toLowerCase() === agr.canonicalPropertyKey?.toLowerCase()
                  ? { ...i, status: "PAID" }
                  : i
              )
            );
            setAllRemoteIntents((prev) =>
              prev.map((i) =>
                i.intentId === agr.reservationIntentId ||
                getNormalizedSlotKey(i) === getNormalizedSlotKey(agr) ||
                i.canonicalPropertyKey?.toLowerCase() === agr.canonicalPropertyKey?.toLowerCase()
                  ? { ...i, status: "PAID" }
                  : i
              )
            );
          }

          setActiveTab("MY_PROPERTIES");
          setActionMessage({
            type: "success",
            text: "Payment successfully confirmed! Your 1-Year commercial placement and spatial billboard are now LIVE & ACTIVE.",
          });
          setRefreshTrigger((prev) => prev + 1);
          // Clean URL params to prevent duplicate activation calls
          const cleanUrl = window.location.pathname + window.location.hash;
          window.history.replaceState({}, document.title, cleanUrl);
        } catch (err) {
          console.warn("[CompanyStudio] Error auto-activating paid lease:", err);
        }
      })();
    }
  }, [userEmail]);

  // Company Billing Config Form State
  const companyRecord = getCompanyRecordSync(companyId);
  const [cloudBillingAccount, setCloudBillingAccount] = useState(
    companyRecord?.cloudBillingAccountId || "01A2B3-45C6D7-89E0F1"
  );
  const [cloudOrgId, setCloudOrgId] = useState(
    companyRecord?.cloudBillingOrganizationId || "organizations/4820019200"
  );
  const [procurementEmail, setProcurementEmail] = useState(
    companyRecord?.cloudBillingContact || userEmail || "procurement@argentomarine.com"
  );
  const [saveBillingMsg, setSaveBillingMsg] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modern Confirmation Popup Modal State
  const [confirmActionModal, setConfirmActionModal] = useState<{
    type: "WITHDRAW_INTENT" | "DELETE_EXPIRED_INTENT" | "DELETE_EXPIRED_OFFER";
    id: string;
    associatedOfferId?: string;
    title: string;
    propertyKey: string;
    cityName?: string;
    description: string;
  } | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  const executeConfirmedAction = async () => {
    if (!confirmActionModal) return;
    setIsProcessingAction(true);
    try {
      if (confirmActionModal.type === "WITHDRAW_INTENT") {
        await cancelOrWithdrawReservationIntent({
          intentId: confirmActionModal.id,
          companyActor: userEmail || "company-admin",
          memberRole,
          companyId,
        });
        setRemoteIntents((prev) => {
          const next = prev.filter((i) => i.intentId !== confirmActionModal.id);
          setStudioCache(`intents_${companyId}`, next);
          return next;
        });
        setAllRemoteIntents((prev) => {
          const next = prev.filter((i) => i.intentId !== confirmActionModal.id);
          setStudioCache("all_intents", next);
          return next;
        });
        setActionMessage({ type: "success", text: "Reservation application withdrawn and removed from database." });
      } else if (confirmActionModal.type === "DELETE_EXPIRED_INTENT") {
        await deleteReservationIntent({
          intentId: confirmActionModal.id,
          companyActor: userEmail || "company-admin",
          companyId,
        });
        if (confirmActionModal.associatedOfferId) {
          await deleteCommercialOffer({
            offerId: confirmActionModal.associatedOfferId,
            companyActor: userEmail || "company-admin",
            companyId,
          });
          setRemoteOffers((prev) => {
            const next = prev.filter((o) => o.offerId !== confirmActionModal.associatedOfferId);
            setStudioCache(`offers_${companyId}`, next);
            return next;
          });
          setAllRemoteOffers((prev) => {
            const next = prev.filter((o) => o.offerId !== confirmActionModal.associatedOfferId);
            setStudioCache("all_offers", next);
            return next;
          });
        }
        setRemoteIntents((prev) => {
          const next = prev.filter((i) => i.intentId !== confirmActionModal.id);
          setStudioCache(`intents_${companyId}`, next);
          return next;
        });
        setAllRemoteIntents((prev) => {
          const next = prev.filter((i) => i.intentId !== confirmActionModal.id);
          setStudioCache("all_intents", next);
          return next;
        });
        setActionMessage({ type: "success", text: "Expired application permanently deleted from database." });
      } else if (confirmActionModal.type === "DELETE_EXPIRED_OFFER") {
        await deleteCommercialOffer({
          offerId: confirmActionModal.id,
          companyActor: userEmail || "company-admin",
          companyId,
        });
        setRemoteOffers((prev) => {
          const next = prev.filter((o) => o.offerId !== confirmActionModal.id);
          setStudioCache(`offers_${companyId}`, next);
          return next;
        });
        setAllRemoteOffers((prev) => {
          const next = prev.filter((o) => o.offerId !== confirmActionModal.id);
          setStudioCache("all_offers", next);
          return next;
        });
        setActionMessage({ type: "success", text: "Expired offer permanently deleted from database." });
      }
      setRefreshTrigger((prev) => prev + 1);
      setConfirmActionModal(null);
      setTimeout(() => setActionMessage(null), 4000);
    } catch (err: any) {
      setActionMessage({ type: "error", text: err?.message || "Failed to complete operation." });
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleWithdrawIntent = (intentId: string, propertyKey?: string, cityName?: string) => {
    setConfirmActionModal({
      type: "WITHDRAW_INTENT",
      id: intentId,
      title: "Withdraw Application",
      propertyKey: propertyKey || "Application",
      cityName: cityName || "",
      description: "Are you sure you want to withdraw this application? It will be permanently cancelled and removed from your studio and the Deal Desk review queue in the database.",
    });
  };

  const handleDeleteExpiredApplication = (intentId: string, associatedOfferId?: string, propertyKey?: string, cityName?: string) => {
    setConfirmActionModal({
      type: "DELETE_EXPIRED_INTENT",
      id: intentId,
      associatedOfferId,
      title: "Delete Expired Application",
      propertyKey: propertyKey || "Application",
      cityName: cityName || "",
      description: "Are you sure you want to permanently delete this expired application? The record will be permanently purged from the database and will no longer appear in your studio or admin desk.",
    });
  };

  const handleDismissOffer = (offerId: string, propertyKey?: string, cityName?: string) => {
    setConfirmActionModal({
      type: "DELETE_EXPIRED_OFFER",
      id: offerId,
      title: "Delete Expired Offer",
      propertyKey: propertyKey || "Offer",
      cityName: cityName || "",
      description: "Are you sure you want to permanently delete this expired 3-day payment offer? The slot reservation will be cleared from the database.",
    });
  };

  const handleDeleteIntent = (intentId: string, propertyKey?: string, cityName?: string) => {
    setConfirmActionModal({
      type: "DELETE_EXPIRED_INTENT",
      id: intentId,
      title: "Delete Application Record",
      propertyKey: propertyKey || "Record",
      cityName: cityName || "",
      description: "Are you sure you want to permanently remove this application record from the database?",
    });
  };

  const config = marineSector;
  const cities = config.explorer.cities;
  const canModify = !memberRole || memberRole === "OWNER" || memberRole === "ADMIN" || memberRole === "MEMBER" || memberRole === "OPERATOR" || memberRole === "AUTHORIZED";

  // Load datasets (Merged Live Firestore + Local Cache)
  const allInventory = useMemo(() => {
    return getAllCommercialInventory();
  }, [refreshTrigger]);

  const companyAgreements = useMemo(() => {
    return remoteAgreements;
  }, [remoteAgreements]);

  const companyHoldings = useMemo(() => {
    const mergedMap = new Map<string, CommercialDigitalProperty>();

    // 1. Identify slots that are strictly CONFIRMED PAID from agreements or paid intents
    const paidSlotKeys = new Set<string>();
    remoteAgreements.forEach((agr) => {
      const isPaid =
        agr.contractStatus === "ACTIVE" ||
        agr.contractStatus === "PAYMENT_CONFIRMED" ||
        agr.billingStatus === "ACTIVE" ||
        (agr.billingStatus as any) === "PAID" ||
        (agr as any).paymentStatus === "PAID" ||
        (agr as any).paymentStatus === "CONFIRMED";
      if (isPaid) {
        const k = getNormalizedSlotKey(agr);
        if (k) paidSlotKeys.add(k);
        if (agr.canonicalPropertyKey) paidSlotKeys.add(agr.canonicalPropertyKey.toLowerCase());
      }
    });

    remoteIntents.forEach((i) => {
      if (i.status === "PAID" || (i.status as any) === "ACTIVE" || (i.status as any) === "PAYMENT_CONFIRMED") {
        const k = getNormalizedSlotKey(i);
        if (k) paidSlotKeys.add(k);
        if (i.canonicalPropertyKey) paidSlotKeys.add(i.canonicalPropertyKey.toLowerCase());
      }
    });

    // 2. Identify slots that have pending unpaid 3-day offers or are under review (excluding paid slots)
    const pendingUnpaidSlotKeys = new Set<string>();
    [...remoteOffers, ...allRemoteOffers].forEach((o) => {
      if (
        (o.status === "ISSUED" || o.status === "DRAFT" || !o.status) &&
        (o.companyId === companyId || o.companyId?.toLowerCase() === companyId.toLowerCase())
      ) {
        const k = getNormalizedSlotKey(o);
        const canonKey = (o.canonicalPropertyKey || "").toLowerCase();
        if (!paidSlotKeys.has(k) && !paidSlotKeys.has(canonKey)) {
          if (k) pendingUnpaidSlotKeys.add(k);
          if (canonKey) pendingUnpaidSlotKeys.add(canonKey);
        }
      }
    });

    [...remoteIntents, ...allRemoteIntents].forEach((i) => {
      if (
        (i.status === "PENDING_REVIEW" || i.status === "UNDER_COMMERCIAL_REVIEW" || i.status === "OFFER_CREATED") &&
        (i.companyId === companyId || i.companyId?.toLowerCase() === companyId.toLowerCase())
      ) {
        const k = getNormalizedSlotKey(i);
        const canonKey = (i.canonicalPropertyKey || "").toLowerCase();
        if (!paidSlotKeys.has(k) && !paidSlotKeys.has(canonKey)) {
          if (k) pendingUnpaidSlotKeys.add(k);
          if (canonKey) pendingUnpaidSlotKeys.add(canonKey);
        }
      }
    });

    // 3. Synthesize holdings ONLY for verified active/paid agreements from Firestore
    remoteAgreements.forEach((agr) => {
      const isPaid =
        agr.contractStatus === "ACTIVE" ||
        agr.contractStatus === "PAYMENT_CONFIRMED" ||
        agr.billingStatus === "ACTIVE" ||
        (agr.billingStatus as any) === "PAID" ||
        (agr as any).paymentStatus === "PAID" ||
        (agr as any).paymentStatus === "CONFIRMED";

      if (isPaid) {
        const slotKey = getNormalizedSlotKey(agr);
        if (!slotKey) return;
        // Strictly exclude if in pending unpaid offers
        if (pendingUnpaidSlotKeys.has(slotKey) || (agr.canonicalPropertyKey && pendingUnpaidSlotKeys.has(agr.canonicalPropertyKey.toLowerCase()))) {
          return;
        }

        const termEval = evaluateLeaseTermStatus(agr);
        // If fully expired past 3-day grace period, release from holdings
        if (termEval.isFullyExpired) return;

        const existing = allInventory.find((p) => getNormalizedSlotKey(p) === slotKey);
        const rawKey = agr.canonicalPropertyKey || slotKey || "";
        const parts = rawKey.includes("::") ? rawKey.split("::") : rawKey.includes("__") ? rawKey.split("__") : [];
        const cityName = (agr.cityId || existing?.cityId || parts[0] || "marseille").toLowerCase();
        const regCode = (agr.regionCode || existing?.regionCode || parts[1] || "MED").toUpperCase();
        const slotCode = agr.slotId || existing?.slotId || parts[2] || "lm-01";
        const tierCode = agr.tier || existing?.tier || (slotCode.toLowerCase().includes("lm") ? "LANDMARK" : "FLAGSHIP");

        const existingCreative = (agr as any)?.creative || (existing as any)?.creative;
        const propertyName =
          existingCreative?.headline ||
          (existing?.propertyName && !existing.propertyName.includes("Landmark Frontage") ? existing.propertyName : null) ||
          `${tierCode} Showroom & Billboard — ${cityName.toUpperCase()}`;
        const frontageDescription =
          existingCreative?.description ||
          existing?.frontageDescription ||
          `Prime commercial placement in ${cityName.toUpperCase()} (${regCode}) with 1-Year continuous active broadcast.`;

        mergedMap.set(slotKey, {
          ...(existing || {}),
          ...agr,
          ...(existing || {}),
          canonicalPropertyKey: agr.canonicalPropertyKey || existing?.canonicalPropertyKey || slotKey,
          cityId: cityName,
          regionCode: regCode,
          slotId: slotCode,
          tier: tierCode,
          tierName: existing?.tierName || `${tierCode} Digital Real Estate`,
          propertyName,
          frontageDescription,
          pricingModel: existing?.pricingModel || "ANNUAL",
          price: agr.annualRate || agr.totalContractValue || existing?.price || 18000,
          currency: agr.currency || existing?.currency || "USD",
          billingPeriod: "YEAR",
          termOptions: existing?.termOptions || [],
          features: existingCreative?.features || existing?.features || [],
          locationSpecification: existing?.locationSpecification || `Sector City ${cityName.toUpperCase()}`,
          availabilityStatus: termEval.isTermActive ? "ACTIVE" : "EXPIRED",
          commercialStatus: termEval.isTermActive ? "ACTIVE" : "PAUSED",
          tenantCompanyId: agr.companyId,
          tenantCompanyName: agr.companyName || companyId,
          termDetails: {
            startDate: agr.startDate || agr.createdAt,
            endDate: agr.endDate || new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
            termLengthMonths: agr.termMonths || 12,
            autoRenew: agr.autoRenew ?? true,
          },
          creative: existingCreative,
        } as CommercialDigitalProperty);
      }
    });

    // 4. Merge direct remote holdings from Firestore ONLY if verified paid
    remoteHoldings.forEach((p) => {
      const isPaidActive = (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE") && p.commercialStatus !== "OFFERED" && p.commercialStatus !== "RESERVED";
      if (!isPaidActive) return;
      const termEval = evaluateLeaseTermStatus(p);
      const k = getNormalizedSlotKey(p);
      const canonKey = (p.canonicalPropertyKey || "").toLowerCase();
      // CRITICAL: Slot MUST be in paidSlotKeys and MUST NOT be in pendingUnpaidSlotKeys
      if (
        !termEval.isFullyExpired &&
        k &&
        (paidSlotKeys.has(k) || paidSlotKeys.has(canonKey)) &&
        !pendingUnpaidSlotKeys.has(k) &&
        !pendingUnpaidSlotKeys.has(canonKey)
      ) {
        if (!mergedMap.has(k)) {
          mergedMap.set(k, p);
        } else {
          const ex = mergedMap.get(k)!;
          mergedMap.set(k, {
            ...ex,
            ...p,
            creative: p.creative || ex.creative,
          });
        }
      }
    });

    return Array.from(mergedMap.values());
  }, [
    companyId,
    refreshTrigger,
    remoteHoldings,
    remoteOffers,
    allRemoteOffers,
    remoteIntents,
    allRemoteIntents,
    remoteAgreements,
    allInventory,
  ]);

  const companyReservations = useMemo(() => {
    // Pure Firestore reservation intents
    const rawList: CommercialReservationIntent[] = [...remoteIntents];

    // Deduplicate strictly by normalized slot key
    const slotMap = new Map<string, CommercialReservationIntent>();

    const statusPriority: Record<string, number> = {
      PAID: 6,
      ACTIVE: 6,
      OFFER_CREATED: 5,
      UNDER_COMMERCIAL_REVIEW: 4,
      PENDING_REVIEW: 3,
      DECLINED: 2,
      EXPIRED: 1,
      CANCELLED: 1,
    };

    rawList.forEach((intent) => {
      const slotKey = getNormalizedSlotKey(intent) || intent.intentId;
      const existing = slotMap.get(slotKey);
      if (!existing) {
        slotMap.set(slotKey, intent);
      } else {
        const currentScore = statusPriority[existing.status] ?? 2;
        const newScore = statusPriority[intent.status] ?? 2;
        if (
          newScore > currentScore ||
          (newScore === currentScore &&
            new Date(intent.requestedAt || 0).getTime() > new Date(existing.requestedAt || 0).getTime())
        ) {
          slotMap.set(slotKey, intent);
        }
      }
    });

    return Array.from(slotMap.values()).sort(
      (a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime()
    );
  }, [companyId, refreshTrigger, remoteIntents]);

  const companyOffers = useMemo(() => {
    const mergedMap = new Map<string, CommercialOffer>();
    remoteOffers.forEach((o) => mergedMap.set(o.offerId, o));
    const myIntentIds = new Set(remoteIntents.map((i) => i.intentId));
    allRemoteOffers.forEach((o) => {
      if (
        (o.status === "ISSUED" || !o.status) &&
        (o.companyId === companyId ||
          o.companyId?.toLowerCase() === companyId.toLowerCase() ||
          (o.reservationIntentId && myIntentIds.has(o.reservationIntentId)))
      ) {
        mergedMap.set(o.offerId, o);
      }
    });
    return Array.from(mergedMap.values()).filter((o) => o.status === "ISSUED" || !o.status);
  }, [companyId, refreshTrigger, remoteOffers, allRemoteOffers, remoteIntents]);

  // Pending 3-Day Payment Offer approved by Admin (excluding already paid/active active-term holdings)
  const pendingPaymentOffer = useMemo(() => {
    const activePaidKeys = new Set<string>();

    companyAgreements.forEach((a) => {
      const isPaid =
        a.contractStatus === "ACTIVE" ||
        a.contractStatus === "PAYMENT_CONFIRMED" ||
        a.billingStatus === "ACTIVE" ||
        (a.billingStatus as any) === "PAID" ||
        (a as any).paymentStatus === "PAID" ||
        (a as any).paymentStatus === "CONFIRMED";
      const termEval = evaluateLeaseTermStatus(a);
      if (isPaid && termEval.isTermActive) {
        const norm = getNormalizedSlotKey(a);
        if (norm) activePaidKeys.add(norm);
        if (a.canonicalPropertyKey) activePaidKeys.add(a.canonicalPropertyKey.toLowerCase());
      }
    });

    companyHoldings.forEach((h) => {
      const termEval = evaluateLeaseTermStatus(h);
      if (termEval.isTermActive) {
        const norm = getNormalizedSlotKey(h);
        if (norm) activePaidKeys.add(norm);
        if (h.canonicalPropertyKey) activePaidKeys.add(h.canonicalPropertyKey.toLowerCase());
      }
    });

    allLiveProperties.forEach((p) => {
      if (
        (p.tenantCompanyId === companyId || p.tenantCompanyId?.toLowerCase() === companyId?.toLowerCase()) &&
        (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE")
      ) {
        const termEval = evaluateLeaseTermStatus(p);
        if (termEval.isTermActive) {
          const norm = getNormalizedSlotKey(p);
          if (norm) activePaidKeys.add(norm);
          if (p.canonicalPropertyKey) activePaidKeys.add(p.canonicalPropertyKey.toLowerCase());
        }
      }
    });

    return companyOffers.find((o) => {
      if (o.status !== "ISSUED" && o.status) return false;
      const key = (o.canonicalPropertyKey || "").toLowerCase();
      const norm = getNormalizedSlotKey(o);
      if (activePaidKeys.has(key) || (norm && activePaidKeys.has(norm))) return false;
      const isOfferExpired = o.expiresAt && new Date(o.expiresAt).getTime() < Date.now();
      return !isOfferExpired;
    });
  }, [companyOffers, companyAgreements, companyHoldings, allLiveProperties, companyId]);

  const renewalApproachingAgreements = useMemo(() => {
    return companyAgreements.filter((ag) => {
      if (ag.contractStatus !== "ACTIVE") return false;
      const end = new Date(ag.endDate).getTime();
      const now = Date.now();
      const daysUntilEnd = (end - now) / (1000 * 3600 * 24);
      return daysUntilEnd <= 180; // Within 6 months
    });
  }, [companyAgreements]);

  const [inventoryPage, setInventoryPage] = useState<number>(1);
  const INVENTORY_PAGE_SIZE = 24;

  const handleCityChange = (val: string) => {
    setSelectedCityId(val);
    setInventoryPage(1);
  };

  const handleRegionChange = (val: string) => {
    setSelectedRegionCode(val);
    setInventoryPage(1);
  };

  const handleTierChange = (val: string) => {
    setSelectedTier(val);
    setInventoryPage(1);
  };

  const handleAvailabilityChange = (val: string) => {
    setSelectedAvailability(val);
    setInventoryPage(1);
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setInventoryPage(1);
  };

  // Filtered inventory list
  const filteredInventory = useMemo(() => {
    if (activeTab !== "INVENTORY") return [];
    return allInventory.filter((prop) => {
      if (selectedCityId !== "ALL" && (prop.cityId || "").toLowerCase() !== selectedCityId.toLowerCase()) {
        return false;
      }
      if (selectedRegionCode !== "ALL" && (prop.regionCode || "").toUpperCase() !== selectedRegionCode.toUpperCase()) {
        return false;
      }
      if (selectedTier !== "ALL" && prop.tier !== selectedTier) {
        return false;
      }
      if (selectedAvailability !== "ALL" && prop.availabilityStatus !== selectedAvailability) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (prop.propertyName || "").toLowerCase().includes(q);
        const matchKey = (prop.canonicalPropertyKey || "").toLowerCase().includes(q);
        const matchDesc = (prop.frontageDescription || "").toLowerCase().includes(q);
        if (!matchName && !matchKey && !matchDesc) return false;
      }
      return true;
    });
  }, [allInventory, activeTab, selectedCityId, selectedRegionCode, selectedTier, selectedAvailability, searchQuery]);

  // Unique Sector Cities List for City-First Exploration
  const sectorCitiesList = useMemo(() => {
    const cityMap = new Map<string, {
      id: string;
      domain: string;
      name: string;
      description: string;
      category?: string;
      slots: CommercialDigitalProperty[];
      totalSlots: number;
      availableSlotsCount: number;
      activeHolding?: CommercialDigitalProperty;
      pendingApplication?: CommercialReservationIntent;
      issuedOffer?: CommercialOffer;
    }>();

    // 1. Initialize from config explorer cities
    cities.forEach((c) => {
      cityMap.set(c.id.toLowerCase(), {
        id: c.id,
        domain: c.domain || `${c.id.toUpperCase()}.CITY`,
        name: c.domain ? c.domain.replace(/\.city$/i, "") : c.id.toUpperCase(),
        description: c.shortDescription || c.description || "Operational sector commercial zone.",
        category: c.category,
        slots: [],
        totalSlots: 0,
        availableSlotsCount: 0,
      });
    });

    // 2. Attach inventory slots
    allInventory.forEach((prop) => {
      const cityKey = (prop.cityId || "marseille").toLowerCase();
      let cityEntry = cityMap.get(cityKey);
      if (!cityEntry) {
        cityEntry = {
          id: cityKey,
          domain: `${cityKey.toUpperCase()}.CITY`,
          name: cityKey.toUpperCase(),
          description: `Sector city for ${cityKey.toUpperCase()}.`,
          slots: [],
          totalSlots: 0,
          availableSlotsCount: 0,
        };
        cityMap.set(cityKey, cityEntry);
      }
      cityEntry.slots.push(prop);
      cityEntry.totalSlots++;
    });

    // 3. Attach company holding & intent info per city
    cityMap.forEach((entry, cKey) => {
      const holding = companyHoldings.find((h) => (h.cityId || "").toLowerCase() === cKey);
      const intent = companyReservations.find(
        (r) =>
          (r.cityId || "").toLowerCase() === cKey &&
          (r.status === "PENDING_REVIEW" || r.status === "UNDER_COMMERCIAL_REVIEW")
      );
      const offer = remoteOffers.find(
        (o) =>
          (o.cityId || "").toLowerCase() === cKey &&
          o.status === "ISSUED" &&
          new Date(o.expiresAt).getTime() > Date.now()
      );

      entry.activeHolding = holding;
      entry.pendingApplication = intent;
      entry.issuedOffer = offer;

      const occupiedInCity = allLiveProperties.filter(
        (p) =>
          (p.cityId || "").toLowerCase() === cKey &&
          (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE")
      ).length;
      entry.availableSlotsCount = Math.max(0, entry.totalSlots - occupiedInCity);
    });

    return Array.from(cityMap.values());
  }, [cities, allInventory, companyHoldings, companyReservations, remoteOffers, allLiveProperties]);

  const filteredSectorCities = useMemo(() => {
    return sectorCitiesList.filter((c) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = c.name.toLowerCase().includes(q);
        const matchDomain = c.domain.toLowerCase().includes(q);
        const matchDesc = c.description.toLowerCase().includes(q);
        const matchCat = (c.category || "").toLowerCase().includes(q);
        if (!matchName && !matchDomain && !matchDesc && !matchCat) return false;
      }
      return true;
    });
  }, [sectorCitiesList, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredInventory.length / INVENTORY_PAGE_SIZE));
  const paginatedInventory = useMemo(() => {
    const start = (inventoryPage - 1) * INVENTORY_PAGE_SIZE;
    return filteredInventory.slice(start, start + INVENTORY_PAGE_SIZE);
  }, [filteredInventory, inventoryPage]);

  const handleLaunchEditor = (slot: DigitalPropertySlot, cityId: string, regionCode: string) => {
    setEditingSlot({ slot, cityId, regionCode });
  };

  const handleDataRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleSaveBillingConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateCompanyBillingConfig(companyId, {
      cloudBillingAccountId: cloudBillingAccount,
      cloudBillingOrganizationId: cloudOrgId,
      cloudBillingContact: procurementEmail,
      googleMarketplaceEnabled: true,
    });
    setSaveBillingMsg("Google Cloud Billing Account configuration saved successfully.");
    setTimeout(() => setSaveBillingMsg(null), 3000);
  };

  if (editingSlot) {
    return (
      <CompanyStudioPropertyEditor
        slot={editingSlot.slot}
        config={config}
        companyId={companyId}
        cityId={editingSlot.cityId}
        regionCode={editingSlot.regionCode}
        onClose={() => setEditingSlot(null)}
      />
    );
  }

  return (
    <div className="space-y-8 font-sans animate-fade-in pb-16">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
            <span>Corporate Asset Portfolio</span>
            <span>&bull;</span>
            <span className="text-royal">Digital Real Estate Inventory</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1 flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-royal" />
            Digital Properties & Commercial Deals
          </h1>
          <p className="text-xs text-slate-500 font-light mt-1 max-w-3xl">
            Apply for high-visibility Landmark, Flagship, and Presence digital real estate in sector city editions. Once approved by administration, complete payment within 3 days to launch your 1-year verified digital property placement.
          </p>
        </div>
      </div>

      {/* INTERACTIVE 3-STEP REAL ESTATE & ADVERTISING LIFECYCLE GUIDE */}
      <div className="p-6 rounded-3xl bg-slate-900 text-white border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-extrabold bg-sky-500/20 text-sky-300 border border-sky-400/30 uppercase tracking-widest">
              COMMERCIAL DEAL WORKFLOW
            </span>
            <span className="text-xs font-bold text-slate-300">
              How Sector City Digital Placements & Advertising Work
            </span>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            Guaranteed 1-Year Spatial Placement (365 Days)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Step 1 */}
          <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="w-6 h-6 rounded-full bg-sky-500/20 text-sky-400 font-bold text-xs flex items-center justify-center border border-sky-400/30">
                1
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 bg-slate-900/60 px-2 py-0.5 rounded">
                APPLICATION
              </span>
            </div>
            <h4 className="text-sm font-extrabold text-white">Select Slot & Apply</h4>
            <p className="text-[11px] text-slate-300/90 leading-relaxed font-light">
              Choose Landmark, District, or Presence digital real estate across global sector cities and submit your reservation with custom requirements.
            </p>
          </div>

          {/* Step 2 */}
          <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 font-bold text-xs flex items-center justify-center border border-amber-400/30">
                2
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800/50">
                ADMIN REVIEW &bull; 3 DAYS
              </span>
            </div>
            <h4 className="text-sm font-extrabold text-white">3-Day Payment Window</h4>
            <p className="text-[11px] text-slate-300/90 leading-relaxed font-light">
              Administration reviews your corporate identity and grants a 3-day exclusive payment lock via Stripe or Google Cloud Marketplace.
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs flex items-center justify-center border border-emerald-400/30">
                3
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/50">
                365 DAYS LIVE
              </span>
            </div>
            <h4 className="text-sm font-extrabold text-white">Live Broadcast & Showroom</h4>
            <p className="text-[11px] text-slate-300/90 leading-relaxed font-light">
              Upon payment confirmation, your verified billboard and interactive digital showroom go live across the sector city entrance for 1 full year.
            </p>
          </div>
        </div>
      </div>

      {/* ACTION MESSAGE NOTIFICATION */}
      {actionMessage && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between gap-3 shadow-md animate-fade-in ${
            actionMessage.type === "success"
              ? "bg-emerald-50 text-emerald-900 border border-emerald-300"
              : "bg-rose-50 text-rose-900 border border-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {/* DYNAMIC ADMIN APPROVAL & 3-DAY PAYMENT DEADLINE BANNER */}
      {pendingPaymentOffer && (
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#0a2540] via-[#0f3460] to-[#0a2540] text-white border border-sky-400/40 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-fade-in">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500 text-white uppercase tracking-wider flex items-center gap-1 shadow-sm animate-pulse">
                <Sparkles className="w-3.5 h-3.5" />
                ADMIN APPROVED &bull; ACTION REQUIRED
              </span>
              <div className="bg-white px-3.5 py-1 rounded-xl shadow-xs inline-flex items-center">
                <LiveCountdownPill expiresAt={pendingPaymentOffer.expiresAt} />
              </div>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              🎉 Commercial Property Reservation Approved: {pendingPaymentOffer.canonicalPropertyKey}
            </h3>
            <p className="text-xs text-sky-100/90 leading-relaxed font-normal">
              Your reservation has been formally approved by administration. Please complete your billing (Stripe or Google Cloud Marketplace) within <strong>3 days</strong> to activate your <strong>1-Year (365 days continuous)</strong> spatial digital placement.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
            <button
              onClick={() => {
                setSelectedOffer(pendingPaymentOffer);
                setActiveTab("OFFERS");
              }}
              className="w-full md:w-auto px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Complete Payment & Launch 1-Year Placement</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* NAVIGATION TABS */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab("MY_PROPERTIES")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "MY_PROPERTIES"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Megaphone className="w-4 h-4" />
          My Properties & Live Ads ({companyHoldings.length})
        </button>

        <button
          onClick={() => setActiveTab("RESERVATIONS")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "RESERVATIONS"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Clock className="w-4 h-4" />
          Application Tracker ({companyReservations.length})
        </button>

        <button
          onClick={() => setActiveTab("INVENTORY")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "INVENTORY"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Layers className="w-4 h-4" />
          Sector City Inventory ({allInventory.length})
        </button>

        <button
          onClick={() => setActiveTab("OFFERS")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 relative ${
            activeTab === "OFFERS"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <FileText className="w-4 h-4" />
          Commercial Offers ({companyOffers.length})
          {companyOffers.length > 0 && (
            <span className="w-2 h-2 rounded-full bg-royal animate-pulse" />
          )}
        </button>

        <button
          onClick={() => setActiveTab("AGREEMENTS")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "AGREEMENTS"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <History className="w-4 h-4" />
          Agreements ({companyAgreements.length})
        </button>

        <button
          id="tab-btn-registry-visibility"
          onClick={() => setActiveTab("VISIBILITY")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "VISIBILITY"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Radio className="w-4 h-4 text-emerald-600" />
          Registry Visibility
        </button>

        <button
          onClick={() => setActiveTab("BILLING")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "BILLING"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Receipt className="w-4 h-4" />
          Billing & Payments
        </button>

        <button
          onClick={() => setActiveTab("RENEWALS")}
          className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "RENEWALS"
              ? "border-royal text-royal"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <RefreshCw className="w-4 h-4" />
          Renewals ({renewalApproachingAgreements.length})
        </button>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 1. MY PROPERTIES TAB (ACTIVE HOLDINGS ONLY) */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "MY_PROPERTIES" && (
        <div className="space-y-6">
          {/* Surface Live Registry Visibility Telemetry for Anchor / Property holders */}
          <AnchorRegistryVisibilityCard companyId={companyId} config={marineSector} className="mb-6" />

          {companyHoldings.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-3xl space-y-4 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-royal/10 text-royal flex items-center justify-center mx-auto">
                <Megaphone className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">No Active Digital Real Estate Holdings</h3>
              <p className="text-xs text-slate-500 font-light leading-relaxed">
                Your company does not currently hold active commercial digital real estate in MarineWorld Sector Cities. Explore available inventory to reserve Landmark, District, and Showroom slots.
              </p>
              <button
                onClick={() => setActiveTab("INVENTORY")}
                className="px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-md inline-flex items-center gap-2 cursor-pointer"
              >
                EXPLORE SECTOR CITY INVENTORY <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {companyHoldings.map((prop, idx) => {
                const creative = (prop as any)?.creative;
                const bannerUrl = creative?.mediaUrl || creative?.bannerUrl;
                const logoUrl = creative?.logoUrl || (prop as any)?.companyLogo || (prop as any)?.logo;
                const featureList = (Array.isArray(creative?.features) && creative.features.length > 0)
                  ? creative.features
                  : (Array.isArray(prop.features) && prop.features.length > 0)
                  ? prop.features
                  : [];
                const headline = creative?.headline || prop.propertyName || "Commercial Placement";
                const subheadline = creative?.subheadline;
                const description = creative?.description || prop.frontageDescription || "";
                const termEval = evaluateLeaseTermStatus(prop);

                const rawKey = prop.canonicalPropertyKey || (prop as any)?.id || "";
                const parts = rawKey.includes("::") ? rawKey.split("::") : rawKey.includes("__") ? rawKey.split("__") : [];
                const propCity = (prop.cityId || parts[0] || "marseille").toLowerCase();
                const propRegion = (prop.regionCode || parts[1] || "MED").toUpperCase();
                const propSlot = prop.slotId || parts[2] || `slot-${idx}`;
                const propTier = prop.tier || (propSlot.toLowerCase().includes("lm") ? "LANDMARK" : "FLAGSHIP");

                return (
                  <div
                    key={`${propCity}-${propRegion}-${propSlot}`}
                    className={`bg-white rounded-3xl border shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group ${
                      termEval.isInGracePeriod
                        ? "border-amber-300 ring-2 ring-amber-400/20"
                        : "border-slate-200"
                    }`}
                  >
                    {/* Creative / Banner Showcase Preview */}
                    <div className="relative aspect-video w-full bg-slate-900 overflow-hidden border-b border-slate-100 flex items-center justify-center">
                      {bannerUrl ? (
                        <img
                          src={bannerUrl}
                          alt={headline}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="p-6 text-center space-y-2">
                          <Building2 className="w-8 h-8 text-slate-600 mx-auto" />
                          <div className="text-[11px] font-bold text-slate-400">
                            Spatial Billboard Ready
                          </div>
                          <p className="text-[10px] text-slate-500 max-w-xs">
                            Upload your billboard media & logo in Studio Builder to display live in the sector city entrance.
                          </p>
                        </div>
                      )}

                      {/* Brand Logo Overlay Badge */}
                      {logoUrl && logoUrl !== "/test" && logoUrl !== "test" && (
                        <div className="absolute bottom-3 left-3 z-10">
                          <img
                            src={logoUrl}
                            alt={headline}
                            className="w-9 h-9 rounded-xl object-contain bg-white/95 p-1 border border-white/20 shadow-md backdrop-blur-md"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = "none";
                            }}
                          />
                        </div>
                      )}

                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-lg text-[9px] font-mono font-bold tracking-wider bg-slate-950/80 text-sky-300 border border-white/20 uppercase shadow-xs">
                          {prop.canonicalPropertyKey || `${propCity}::${propRegion}::${propSlot}`}
                        </span>
                      </div>

                      <div className="absolute top-3 right-3">
                        {termEval.isTermActive ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-500 text-white shadow-sm flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
                            1-YEAR LIVE
                          </span>
                        ) : termEval.isInGracePeriod ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-amber-500 text-white shadow-sm flex items-center gap-1 animate-pulse">
                            <Clock className="w-3 h-3" />
                            3-DAY RENEWAL WINDOW
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-rose-500 text-white shadow-sm">
                            EXPIRED
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-6 space-y-4 flex-1">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400 mb-1">
                          <span>{propTier} &bull; {propRegion}</span>
                          <span className="text-emerald-700 font-extrabold">{propCity.toUpperCase()}.CITY</span>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 line-clamp-1">{headline}</h3>
                        {subheadline && (
                          <p className="text-xs font-semibold text-royal line-clamp-1 mt-0.5">{subheadline}</p>
                        )}
                        <p className="text-xs text-slate-500 font-light mt-1 line-clamp-2">
                          {description}
                        </p>
                      </div>

                      {/* Feature Tags / Highlights */}
                      {featureList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {featureList.slice(0, 4).map((f: string, i: number) => (
                            <span
                              key={i}
                              className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-medium border border-slate-200 flex items-center gap-1"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              <span>{f}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Grace Period Warning Notice */}
                      {termEval.isInGracePeriod && (
                        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                              <AlertCircle className="w-4 h-4 text-amber-600" />
                              Term Expired • Broadcast Paused
                            </span>
                            <LiveCountdownPill expiresAt={termEval.graceExpiresAt} label="RENEWAL WINDOW" />
                          </div>
                          <p className="text-[11px] text-amber-900/90 leading-relaxed font-light">
                            Your 1-year ad campaign term has completed. To maintain exclusive placement for this slot, please renew your subscription within <strong>3 days</strong>. After 3 days, this slot will be released to the public market.
                          </p>
                        </div>
                      )}

                      {prop.termDetails && (
                        <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs space-y-1.5">
                          <div className="flex items-center justify-between text-slate-500 text-[11px]">
                            <span>Term Duration:</span>
                            <span className="font-semibold text-slate-800">
                              {prop.termDetails.termLengthMonths} Months (1-Year Continuous Broadcast)
                            </span>
                          </div>
                          {prop.termDetails.endDate && (
                            <div className="flex items-center justify-between text-slate-500 text-[11px]">
                              <span>Expiration Date:</span>
                              <span className={`font-mono font-bold ${termEval.isTermActive ? "text-emerald-800" : "text-amber-800"}`}>
                                {new Date(prop.termDetails.endDate).toLocaleDateString()}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between text-slate-500 text-[11px] pt-1 border-t border-slate-200/60">
                            <span>Exclusivity:</span>
                            <span className="text-royal font-semibold">
                              1 Verified Enterprise / City
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2">
                      <a
                        href={`/cities/${propCity}`}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full sm:w-auto px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Globe className="w-3.5 h-3.5 text-sky-600" />
                        <span>View Live in City</span>
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>

                      {termEval.isInGracePeriod ? (
                        <button
                          onClick={() => {
                            const matchedOffer = companyOffers.find((o) => getNormalizedSlotKey(o) === getNormalizedSlotKey(prop));
                            if (matchedOffer) {
                              setSelectedOffer(matchedOffer);
                            } else {
                              setSelectedOffer({
                                offerId: `renew-${prop.canonicalPropertyKey || `${propCity}::${propRegion}::${propSlot}`}-${Date.now()}`,
                                reservationIntentId: `renew-${propSlot}`,
                                companyId: companyId,
                                companyName: companyRecord?.displayName || companyId,
                                propertyKey: prop.canonicalPropertyKey || `${propCity}::${propRegion}::${propSlot}`,
                                canonicalPropertyKey: prop.canonicalPropertyKey || `${propCity}::${propRegion}::${propSlot}`,
                                cityId: propCity,
                                regionCode: propRegion,
                                slotId: propSlot,
                                tier: propTier,
                                price: prop.price || 18000,
                                currency: prop.currency || "USD",
                                billingPeriod: "YEAR",
                                termMonths: 12,
                                annualRate: prop.price || 18000,
                                totalContractValue: prop.price || 18000,
                                status: "ISSUED",
                                expiresAt: termEval.graceExpiresAt,
                                startDate: new Date().toISOString(),
                                endDate: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
                                autoRenew: true,
                                createdBy: "system-renewal",
                                createdAt: new Date().toISOString(),
                                isImmutable: false,
                              });
                            }
                          }}
                          className="w-full sm:w-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors shadow-md flex items-center justify-center gap-1.5 cursor-pointer animate-pulse"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>Renew & Pay Within 3 Days &rarr;</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setCreativeModalProperty({
                            ...prop,
                            cityId: propCity,
                            regionCode: propRegion,
                            slotId: propSlot,
                            tier: propTier,
                          })}
                          className="w-full sm:w-auto px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Megaphone className="w-4 h-4" />
                          <span>CUSTOMIZE AD CREATIVE &rarr;</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* REGISTRY VISIBILITY TELEMETRY TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "VISIBILITY" && (
        <div className="space-y-6">
          <AnchorRegistryVisibilityCard companyId={companyId} config={marineSector} />
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. INVENTORY EXPLORER TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "INVENTORY" && (
        <div className="space-y-6">
          {selectedCityId === "ALL" ? (
            /* ========================================================= */
            /* 1. SECTOR CITIES OVERVIEW (1 CARD PER CITY)              */
            /* ========================================================= */
            <div className="space-y-6">
              {/* CITY EXPLORER FILTER BAR */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-2 flex-1 min-w-[220px] bg-white px-3 py-2 rounded-xl border border-slate-200">
                  <Search className="w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search Sector Cities by name, domain, or keyword..."
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    className="w-full bg-transparent text-xs text-slate-900 focus:outline-none"
                  />
                </div>

                <select
                  value={selectedCityId}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="ALL">All Sector Cities ({sectorCitiesList.length} Cities)</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.domain}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedRegionCode}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  className="bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">All Geographic Editions</option>
                  {CANONICAL_CITY_REGIONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* RESULTS SUMMARY BAR */}
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <div>
                  Showing <strong className="text-slate-900 font-bold">{filteredSectorCities.length}</strong> unique Sector Cities across the Maritime Economy
                </div>
                <div className="text-[11px] text-slate-400">
                  Click on any city to browse available Landmark, Flagship, and Presence slots.
                </div>
              </div>

              {/* UNIQUE CITY CARDS GRID */}
              {filteredSectorCities.length === 0 ? (
                <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-3xl space-y-2">
                  <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900">No sector cities found matching "{searchQuery}"</h4>
                  <p className="text-xs text-slate-500">Try clearing your search query or choosing another region.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredSectorCities.map((cityItem) => {
                    const isHeldByMe = Boolean(cityItem.activeHolding);
                    const hasOffer = Boolean(cityItem.issuedOffer);
                    const hasPending = Boolean(cityItem.pendingApplication);

                    return (
                      <div
                        key={cityItem.id}
                        className={`bg-white rounded-3xl border transition-all flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-md group ${
                          isHeldByMe
                            ? "border-emerald-300 ring-2 ring-emerald-500/20"
                            : hasOffer
                            ? "border-sky-300 ring-2 ring-sky-500/20"
                            : hasPending
                            ? "border-amber-300 ring-2 ring-amber-500/20 bg-amber-50/10"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="p-6 space-y-4 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono font-bold tracking-widest text-slate-600 uppercase bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                              SECTOR CITY
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                                isHeldByMe
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-300 font-extrabold"
                                  : hasOffer
                                  ? "bg-sky-50 text-sky-800 border border-sky-300 animate-pulse font-extrabold"
                                  : hasPending
                                  ? "bg-amber-100 text-amber-900 border border-amber-300 font-extrabold"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold"
                              }`}
                            >
                              {isHeldByMe
                                ? "CAMPAIGN LIVE (1-YEAR LIVE)"
                                : hasOffer
                                ? "3-DAY PAYMENT WINDOW ACTIVE"
                                : hasPending
                                ? "APPLICATION UNDER REVIEW"
                                : `${cityItem.totalSlots || 6} SLOTS AVAILABLE`}
                            </span>
                          </div>

                          <div>
                            {cityItem.category && (
                              <div className="text-[10px] font-bold uppercase text-slate-400">
                                {cityItem.category}
                              </div>
                            )}
                            <h3 className="text-lg font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
                              <span>{cityItem.domain}</span>
                            </h3>
                            <p className="text-xs text-slate-500 font-light mt-1 line-clamp-2">
                              {cityItem.description}
                            </p>
                          </div>

                          {/* SLOTS PILLS */}
                          <div className="pt-3 border-t border-slate-100 space-y-2">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                              Digital Placement Tiers:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 text-[10px] font-medium border border-slate-200">
                                Landmark (LM-01)
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 text-[10px] font-medium border border-slate-200">
                                Flagships (FS-01 to FS-04)
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 text-[10px] font-medium border border-slate-200">
                                Presences (PR-01+)
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                          <a
                            href={`/cities/${cityItem.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                          >
                            <Globe className="w-3.5 h-3.5 text-sky-600" />
                            <span>View City</span>
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>

                          <button
                            onClick={() => handleCityChange(cityItem.id)}
                            className="px-4 py-2 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>EXPLORE SLOTS & APPLY</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ========================================================= */
            /* 2. SPECIFIC CITY 3-TIER COMMERCIAL PLACEMENT VIEW        */
            /* ========================================================= */
            (() => {
              const selectedCityObj =
                cities.find((c) => c.id.toLowerCase() === selectedCityId.toLowerCase()) || {
                  id: selectedCityId,
                  domain: `${selectedCityId.toUpperCase()}.CITY`,
                  name: selectedCityId.toUpperCase(),
                  description: `Operational commercial sector for ${selectedCityId.toUpperCase()}.`,
                  category: "Maritime Operations",
                };

              const regionDisplay =
                selectedRegionCode === "ALL"
                  ? "Global Edition"
                  : CANONICAL_CITY_REGIONS.find((r) => r.code === selectedRegionCode)?.name ||
                    selectedRegionCode;

              const cityInventory = allInventory.filter(
                (p) => (p.cityId || "").toLowerCase() === selectedCityId.toLowerCase()
              );

              // 1. Landmark Frontage Slot (Tier 1: LM-01)
              const rawLandmark =
                cityInventory.find((p) => p.tier === "LANDMARK" || (p.slotId || "").toLowerCase().includes("lm")) || {
                  cityId: selectedCityId,
                  regionCode: selectedRegionCode === "ALL" ? "GLOBAL" : selectedRegionCode,
                  slotId: `slot-lm-${selectedCityId}`,
                  canonicalPropertyKey: `${selectedCityId.toUpperCase()}::${selectedRegionCode === "ALL" ? "GLO" : selectedRegionCode.slice(0, 3).toUpperCase()}::LM-01`,
                  propertyName: `${selectedCityObj.domain} Landmark Frontage`,
                  frontageDescription: `Exclusive anchor placement for ${selectedCityObj.domain} — ${regionDisplay}.`,
                  tier: "LANDMARK" as CommercialPropertyTier,
                  tierName: "Tier 1 — Sector Landmark Frontage",
                  availabilityStatus: "AVAILABLE" as CommercialStatus,
                  commercialStatus: "AVAILABLE" as CommercialStatus,
                  pricingModel: "ANNUAL" as PricingModel,
                  price: 45000,
                  currency: "USD",
                  billingPeriod: "YEAR" as BillingPeriod,
                  termOptions: [
                    { termMonths: 12, label: "12 Months (Standard)", billingPeriod: "YEAR" as BillingPeriod, price: 45000, currency: "USD" },
                  ],
                  features: [
                    "Full-width hero spatial billboard canvas",
                    "Prime top-tier sector city visibility",
                    "Direct interactive digital showroom launch",
                  ],
                  locationSpecification: `Sector City ${selectedCityObj.domain} • Tier 1 Landmark Anchor`,
                };

              // 2. City Districts Slots (Tier 2: Max 3 Slots - FS-01, FS-02, FS-03)
              const existingDistricts = cityInventory.filter(
                (p) => p.tier === "FLAGSHIP" || (p.slotId || "").toLowerCase().includes("fs")
              );
              const districtPavilionThemes = [
                {
                  country: "Monaco",
                  flag: "🇲🇨",
                  pavilion: "MONACO PAVILION",
                  location: "Port Hercules, Monaco",
                  title: "Riviera Yachting Capital & Superyacht Registry",
                  desc: `Dedicated regional maritime corridor and sovereign enterprise cluster for MONACO PAVILION inside ${selectedCityObj.domain}.`,
                  tags: ["Diesel-Electric Drives", "Shaft Alignment", "Rotor Sail Assist"],
                },
                {
                  country: "USA",
                  flag: "🇺🇸",
                  pavilion: "USA PAVILION",
                  location: "Fort Lauderdale, FL",
                  title: "Atlantic Superyacht Corridor & Gulf Fleet Logistics",
                  desc: `Dedicated regional maritime corridor and sovereign enterprise cluster for USA PAVILION inside ${selectedCityObj.domain}.`,
                  tags: ["Diesel-Electric Drives", "Shaft Alignment", "Rotor Sail Assist"],
                },
                {
                  country: "Italy",
                  flag: "🇮🇹",
                  pavilion: "ITALY PAVILION",
                  location: "Viareggio & Genoa",
                  title: "Tyrrhenian Refit Hubs & Superyacht Design Excellence",
                  desc: `Dedicated regional maritime corridor and sovereign enterprise cluster for ITALY PAVILION inside ${selectedCityObj.domain}.`,
                  tags: ["Diesel-Electric Drives", "Shaft Alignment", "Rotor Sail Assist"],
                },
              ];

              const districtSlots: CommercialDigitalProperty[] = [0, 1, 2].map((idx) => {
                const ex = existingDistricts[idx];
                const theme = districtPavilionThemes[idx];
                const slotCode = `FS-0${idx + 1}`;
                if (ex) return ex;
                return {
                  cityId: selectedCityId,
                  regionCode: selectedRegionCode === "ALL" ? "GLOBAL" : selectedRegionCode,
                  slotId: `slot-fs-${selectedCityId}-${idx + 1}`,
                  canonicalPropertyKey: `${selectedCityId.toUpperCase()}::${selectedRegionCode === "ALL" ? "GLO" : selectedRegionCode.slice(0, 3).toUpperCase()}::${slotCode}`,
                  propertyName: `${theme.pavilion} · ${theme.title}`,
                  frontageDescription: theme.desc,
                  tier: "FLAGSHIP" as CommercialPropertyTier,
                  tierName: "Tier 2 — Regional District Showroom",
                  availabilityStatus: "AVAILABLE" as CommercialStatus,
                  commercialStatus: "AVAILABLE" as CommercialStatus,
                  pricingModel: "ANNUAL" as PricingModel,
                  price: 18000,
                  currency: "USD",
                  billingPeriod: "YEAR" as BillingPeriod,
                  termOptions: [
                    { termMonths: 12, label: "12 Months (Standard Regional Tier)", billingPeriod: "YEAR" as BillingPeriod, price: 18000, currency: "USD" },
                  ],
                  features: theme.tags,
                  locationSpecification: `${theme.location} • Tier 2 Showroom #${idx + 1}`,
                };
              });

              // 3. Company Presence Slots (Tier 3: Max 3 Slots - PR-01, PR-02, PR-03 - NO PHOTO)
              const existingPresence = cityInventory.filter(
                (p) =>
                  p.tier === "PRESENCE" ||
                  (p.slotId || "").toLowerCase().includes("pr") ||
                  (p.slotId || "").toLowerCase().includes("bp")
              );
              const presenceSlots: CommercialDigitalProperty[] = [0, 1, 2].map((idx) => {
                const ex = existingPresence[idx];
                const slotCode = `PR-0${idx + 1}`;
                if (ex) return ex;
                return {
                  cityId: selectedCityId,
                  regionCode: selectedRegionCode === "ALL" ? "GLOBAL" : selectedRegionCode,
                  slotId: `slot-pr-${selectedCityId}-${idx + 1}`,
                  canonicalPropertyKey: `${selectedCityId.toUpperCase()}::${selectedRegionCode === "ALL" ? "GLO" : selectedRegionCode.slice(0, 3).toUpperCase()}::${slotCode}`,
                  propertyName: `${selectedCityObj.domain} Verified Company Presence 0${idx + 1}`,
                  frontageDescription: `Premium digital company presence for verified businesses operating within ${selectedCityObj.domain}.`,
                  tier: "PRESENCE" as CommercialPropertyTier,
                  tierName: "Tier 3 — Business District Slot",
                  availabilityStatus: "AVAILABLE" as CommercialStatus,
                  commercialStatus: "AVAILABLE" as CommercialStatus,
                  pricingModel: "ANNUAL" as PricingModel,
                  price: 4800,
                  currency: "USD",
                  billingPeriod: "YEAR" as BillingPeriod,
                  termOptions: [
                    { termMonths: 12, label: "12 Months (Annual Standard)", billingPeriod: "YEAR" as BillingPeriod, price: 4800, currency: "USD" },
                  ],
                  features: ["Verified Corporate Badge", "Direct RFQ Routing", "Ecosystem Profile Listing"],
                  locationSpecification: `Sector City ${selectedCityObj.domain} • Tier 3 Company Presence #${idx + 1}`,
                };
              });

              const renderSlotCard = (
                prop: CommercialDigitalProperty,
                customTheme?: { flag?: string; pavilion?: string; location?: string; tags?: string[] },
                isNoPhoto: boolean = false
              ) => {
                const propNormKey = getNormalizedSlotKey(prop);
                const propCanonical = (prop.canonicalPropertyKey || "").toLowerCase();
                const propCity = (prop.cityId || "").toLowerCase();
                const propSlot = (prop.slotId || "").toLowerCase();

                const isExactPropMatch = (item?: { canonicalPropertyKey?: string; propertyKey?: string; cityId?: string; slotId?: string; id?: string } | null) => {
                  if (!item) return false;
                  const iCanonical = (item.canonicalPropertyKey || item.propertyKey || "").toLowerCase();
                  if (iCanonical && propCanonical && iCanonical === propCanonical) return true;
                  const iNorm = getNormalizedSlotKey(item);
                  if (iNorm && propNormKey && iNorm === propNormKey) return true;
                  const iCity = (item.cityId || "").toLowerCase();
                  const iSlot = (item.slotId || "").toLowerCase();
                  if (iCity && propCity && iSlot && propSlot && iCity === propCity && iSlot === propSlot) return true;
                  return false;
                };

                const liveProp = allLiveProperties.find((p) => isExactPropMatch(p));

                const activeTenant = liveProp?.tenantCompanyId || prop.tenantCompanyId;
                const isHeldByMe =
                  activeTenant === companyId ||
                  activeTenant?.toLowerCase() === companyId.toLowerCase();

                const myPendingIntent = companyReservations.find(
                  (r) =>
                    isExactPropMatch(r) &&
                    (r.status === "PENDING_REVIEW" || r.status === "UNDER_COMMERCIAL_REVIEW")
                );

                const matchedOffer = allRemoteOffers.find(
                  (o) =>
                    isExactPropMatch(o) &&
                    (o.status === "ISSUED" || o.status === "DRAFT" || o.status === "ACCEPTED")
                );

                const isOfferExpired =
                  matchedOffer?.status === "ISSUED" &&
                  matchedOffer?.expiresAt &&
                  new Date(matchedOffer.expiresAt).getTime() < Date.now();

                const myOffer = remoteOffers.find(
                  (o) =>
                    isExactPropMatch(o) &&
                    o.status === "ISSUED" &&
                    new Date(o.expiresAt).getTime() > Date.now()
                );

                const matchedActiveAgreement = companyAgreements.find((agr) => {
                  if (!isExactPropMatch(agr)) return false;
                  const isPaid =
                    agr.contractStatus === "ACTIVE" ||
                    agr.contractStatus === "PAYMENT_CONFIRMED" ||
                    agr.billingStatus === "ACTIVE" ||
                    (agr.billingStatus as any) === "PAID" ||
                    (agr as any).paymentStatus === "PAID" ||
                    (agr as any).paymentStatus === "CONFIRMED";
                  const termEval = evaluateLeaseTermStatus(agr);
                  return isPaid && termEval.isTermActive;
                });

                const matchedHolding = companyHoldings.find((h) => isExactPropMatch(h));

                const livePropTermEval = liveProp ? evaluateLeaseTermStatus(liveProp) : null;
                const isLivePropPaidByMe = Boolean(
                  liveProp &&
                  (liveProp.tenantCompanyId === companyId || liveProp.tenantCompanyId?.toLowerCase() === companyId.toLowerCase()) &&
                  (liveProp.commercialStatus === "ACTIVE" || liveProp.availabilityStatus === "ACTIVE") &&
                  !livePropTermEval?.isFullyExpired
                );

                // STRICT: User can ONLY customize ad creative if this specific slot has an active paid agreement
                const isMyActivePlacement = Boolean(
                  matchedActiveAgreement || (isLivePropPaidByMe && matchedHolding)
                );

                const isLivePropOccupied =
                  liveProp &&
                  (liveProp.commercialStatus === "ACTIVE" || liveProp.availabilityStatus === "ACTIVE") &&
                  !livePropTermEval?.isFullyExpired;

                const isActivelyHeldByOther =
                  !isMyActivePlacement &&
                  !myOffer &&
                  !myPendingIntent &&
                  ((isLivePropOccupied && liveProp?.tenantCompanyId !== companyId) ||
                    (matchedOffer && !isOfferExpired && matchedOffer.companyId !== companyId && matchedOffer.status === "ISSUED"));

                const invCreative = (liveProp as any)?.creative || (prop as any)?.creative;
                const invBanner = invCreative?.mediaUrl || invCreative?.bannerUrl;
                const invLogo = invCreative?.logoUrl || (liveProp as any)?.companyLogo || (prop as any)?.companyLogo;
                const invHeadline = invCreative?.headline || prop.propertyName;
                const invDescription = invCreative?.description || prop.frontageDescription;
                const invTags = (Array.isArray(invCreative?.features) && invCreative.features.length > 0)
                  ? invCreative.features
                  : customTheme?.tags || prop.features || [];

                return (
                  <div
                    key={`${prop.cityId || "city"}-${prop.regionCode || "reg"}-${prop.slotId || "slot"}`}
                    className={`bg-white rounded-3xl border transition-all flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-md group ${
                      isMyActivePlacement
                        ? "border-emerald-300 ring-2 ring-emerald-500/20"
                        : myOffer
                        ? "border-sky-300 ring-2 ring-sky-500/20"
                        : myPendingIntent
                        ? "border-amber-300 ring-2 ring-amber-500/20 bg-amber-50/10"
                        : isHeldByMe
                        ? "border-royal/30 ring-1 ring-royal/15"
                        : "border-slate-200"
                    }`}
                  >
                    {/* Media / Header: If isNoPhoto is true, strictly render clean corporate badge without photo */}
                    {!isNoPhoto ? (
                      <div className="relative aspect-video w-full bg-slate-900 overflow-hidden border-b border-slate-100 flex items-center justify-center">
                        {invBanner ? (
                          <img
                            src={invBanner}
                            alt={invHeadline}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="p-5 text-center space-y-1.5">
                            <Building2 className="w-7 h-7 text-slate-500 mx-auto" />
                            <div className="text-[11px] font-bold text-slate-300">
                              {customTheme?.pavilion || "District Showcase Ready"}
                            </div>
                            <p className="text-[10px] text-slate-400 max-w-xs line-clamp-1">
                              {customTheme?.location || "Prime regional pavilion placement"}
                            </p>
                          </div>
                        )}

                        {/* Badges on preview */}
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                          {customTheme?.flag && (
                            <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-white text-[9px] font-bold border border-white/20 uppercase tracking-wider flex items-center gap-1">
                              <span>{customTheme.flag}</span>
                              <span>{customTheme.pavilion}</span>
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-2.5 left-2.5 flex items-center gap-2">
                          {invLogo && invLogo !== "/test" && invLogo !== "test" ? (
                            <img
                              src={invLogo}
                              alt={invHeadline}
                              className="w-7 h-7 rounded-lg object-contain bg-white/95 p-1 border border-white/20 shadow-md backdrop-blur-md"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : null}
                          {customTheme?.location && (
                            <span className="px-2 py-0.5 rounded bg-black/60 text-slate-200 text-[9px] font-medium backdrop-blur-xs flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-sky-400" />
                              <span className="truncate max-w-[120px]">{customTheme.location}</span>
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-2.5 right-2.5">
                          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-extrabold uppercase bg-sky-500/80 text-white shadow-2xs">
                            DISTRICT PAVILION
                          </span>
                        </div>
                      </div>
                    ) : (
                      /* Area 3: Clean Corporate Card Header (NO PHOTO) */
                      <div className="p-4 bg-gradient-to-r from-slate-50 to-sky-50/40 border-b border-slate-100 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {invLogo && invLogo !== "/test" && invLogo !== "test" ? (
                            <img
                              src={invLogo}
                              alt={invHeadline}
                              className="w-9 h-9 rounded-xl object-contain bg-white p-1 border border-slate-200 shadow-2xs shrink-0"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-royal/10 text-royal flex items-center justify-center shrink-0 border border-royal/20 font-extrabold text-xs">
                              <Building2 className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 border border-sky-200 uppercase">
                                {prop.canonicalPropertyKey.split("::").pop() || "PR-01"}
                              </span>
                              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200 uppercase flex items-center gap-0.5">
                                <CheckCircle2 className="w-2.5 h-2.5" /> VERIFIED
                              </span>
                            </div>
                            <div className="text-xs font-bold text-slate-800 truncate mt-0.5">
                              {invHeadline}
                            </div>
                          </div>
                        </div>

                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 uppercase shrink-0">
                          3/3 MAX LIMIT
                        </span>
                      </div>
                    )}

                    <div className="p-5 space-y-3.5 flex-1 min-w-0 overflow-hidden">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold tracking-widest text-slate-600 uppercase bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 truncate">
                          {prop.canonicalPropertyKey}
                        </span>
                        <span
                          className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                            isMyActivePlacement
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                              : myOffer
                              ? "bg-sky-50 text-sky-800 border border-sky-300 animate-pulse"
                              : myPendingIntent
                              ? "bg-amber-100 text-amber-900 border border-amber-300"
                              : isActivelyHeldByOther
                              ? "bg-slate-100 text-slate-500 border border-slate-200"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {isMyActivePlacement
                            ? "CAMPAIGN LIVE"
                            : myOffer
                            ? "3-DAY PAYMENT"
                            : myPendingIntent
                            ? "IN REVIEW"
                            : isActivelyHeldByOther
                            ? "OCCUPIED"
                            : "AVAILABLE"}
                        </span>
                      </div>

                      <div className="space-y-1 min-w-0">
                        <h4 className="text-sm font-extrabold text-slate-900 line-clamp-2 break-words leading-tight">
                          {invHeadline}
                        </h4>
                        <p className="text-xs text-slate-500 font-light line-clamp-2 break-words leading-relaxed">
                          {invDescription}
                        </p>
                      </div>

                      {/* Tag list with strict wrapping */}
                      {invTags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1 overflow-hidden">
                          {invTags.slice(0, 3).map((tag: string, tIdx: number) => (
                            <span
                              key={tIdx}
                              className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 text-[9px] font-medium border border-slate-200 truncate max-w-[150px]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Application stage alerts */}
                      {myPendingIntent && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[10px] space-y-0.5">
                          <span className="font-bold flex items-center gap-1 text-amber-900">
                            <Clock className="w-3 h-3 text-amber-600 animate-spin" /> Application Under Review
                          </span>
                          <p className="text-amber-900/90 leading-tight">
                            Your reservation intent is currently under commercial evaluation.
                          </p>
                        </div>
                      )}

                      {myOffer && (
                        (() => {
                          const isMyOfferExpired = myOffer.expiresAt && new Date(myOffer.expiresAt).getTime() < Date.now();
                          if (isMyOfferExpired) {
                            return (
                              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-950 flex items-center justify-between text-[10px]">
                                <span className="font-extrabold text-rose-800 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                  EXPIRED &bull; PAYMENT WINDOW CLOSED
                                </span>
                                <span className="text-rose-700 font-bold">Offer Closed</span>
                              </div>
                            );
                          }
                          return (
                            <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 text-sky-950 flex items-center justify-between text-[10px]">
                              <span className="font-bold text-sky-900">Payment Deadline:</span>
                              <LiveCountdownPill expiresAt={myOffer.expiresAt} />
                            </div>
                          );
                        })()
                      )}

                      <div className="pt-2.5 border-t border-slate-100 flex items-baseline justify-between text-xs">
                        <div>
                          <span className="text-[9px] text-slate-400 uppercase block font-semibold">Pricing</span>
                          <span className="font-extrabold text-slate-900">
                            ${prop.price.toLocaleString()} {prop.currency}
                          </span>{" "}
                          <span className="text-slate-400 text-[10px]">/ year</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-400 uppercase block font-semibold">Commitment</span>
                          <span className="text-slate-700 font-medium text-[11px]">1-Year (365 Days)</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                      {isMyActivePlacement ? (
                        <button
                          onClick={() => setCreativeModalProperty(prop)}
                          className="w-full py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer bg-royal hover:bg-royal-dark text-white"
                        >
                          <Megaphone className="w-3.5 h-3.5" />
                          <span>CUSTOMIZE AD CREATIVE &rarr;</span>
                        </button>
                      ) : myOffer ? (
                        (() => {
                          const isMyOfferExpired = myOffer.expiresAt && new Date(myOffer.expiresAt).getTime() < Date.now();
                          if (isMyOfferExpired) {
                            return (
                              <button
                                onClick={() => handleDismissOffer(myOffer.offerId, myOffer.canonicalPropertyKey, myOffer.cityId)}
                                className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                <span>Dismiss Expired Offer</span>
                              </button>
                            );
                          }
                          return (
                            <button
                              onClick={() => setSelectedOffer(myOffer)}
                              className="w-full py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors shadow-md flex items-center justify-center gap-1.5 cursor-pointer bg-royal hover:bg-royal-dark text-white animate-pulse"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Complete 3-Day Payment (${myOffer.annualRate.toLocaleString()})</span>
                            </button>
                          );
                        })()
                      ) : myPendingIntent ? (
                        <div className="flex items-center gap-1.5 w-full">
                          <button
                            onClick={() => setActiveTab("RESERVATIONS")}
                            className="flex-1 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer bg-amber-600 hover:bg-amber-700 text-white"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>In Review</span>
                          </button>
                          <button
                            onClick={() => handleWithdrawIntent(myPendingIntent.intentId, myPendingIntent.canonicalPropertyKey, myPendingIntent.cityId)}
                            title="Withdraw Application"
                            className="p-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      ) : isActivelyHeldByOther ? (
                        <button
                          disabled={true}
                          className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200 flex items-center justify-center gap-1.5"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Occupied & Exclusive</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setDetailModalProperty(prop)}
                          className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer bg-slate-900 hover:bg-slate-800 text-white"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details & Apply</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              };

              return (
                <div className="space-y-10">
                  {/* SELECTED CITY HEADER BANNER */}
                  <div className="p-6 bg-gradient-to-r from-royal/10 via-sky-50/60 to-white rounded-3xl border border-royal/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleCityChange("ALL")}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-royal font-bold text-xs rounded-xl border border-royal/20 shadow-2xs transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Back to All Sector Cities</span>
                        </button>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs font-mono font-extrabold uppercase text-royal">
                          {selectedCityObj.domain}
                        </span>
                      </div>
                      <h3 className="text-xl font-extrabold text-slate-900">
                        {selectedCityObj.domain} Digital Advertising & Real Estate Hub
                      </h3>
                      <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
                        Explore and sponsor 3 distinct commercial areas inside {selectedCityObj.domain}. Each commercial section operates independently with dedicated visibility, strict exclusivity, and 1-year broadcast rights.
                      </p>
                    </div>

                    <a
                      href={`/cities/${selectedCityId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs transition-colors inline-flex items-center gap-2 self-start sm:self-center shrink-0"
                    >
                      <Globe className="w-4 h-4 text-sky-600" />
                      <span>Open {selectedCityObj.domain} Live</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  </div>

                  {/* ========================================================= */}
                  {/* 1. AREA: DIGITAL PROPERTY: FLAGSHIP / LANDMARK FRONTAGE   */}
                  {/* ========================================================= */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <div>
                        <div className="text-[10px] font-mono font-bold tracking-widest text-royal uppercase">
                          — AREA 1 · DIGITAL PROPERTY: FLAGSHIP
                        </div>
                        <h3 className="text-lg font-black text-slate-900 tracking-tight">
                          LANDMARK FRONTAGE
                        </h3>
                        <p className="text-xs text-slate-500 font-normal">
                          Sector Landmark Frontage · Full-width exclusive hero spatial billboard inside {selectedCityObj.domain} ({regionDisplay}).
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-[10px] font-extrabold bg-royal/10 text-royal border border-royal/20 uppercase tracking-wider self-start sm:self-auto shrink-0">
                        1 EXCLUSIVE ANCHOR (1/1 Slot)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {renderSlotCard(rawLandmark as CommercialDigitalProperty, {
                        flag: "🌐",
                        pavilion: `${selectedCityObj.domain} ANCHOR`,
                        location: `Public Sector Entrance · ${regionDisplay}`,
                        tags: ["Spatial Billboard", "Cinematic Video", "Verified Seal"],
                      })}
                    </div>
                  </div>

                  {/* ========================================================= */}
                  {/* 2. AREA: DIGITAL PROPERTY: DISTRICTS / CITY DISTRICTS     */}
                  {/* ========================================================= */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <div>
                        <div className="text-[10px] font-mono font-bold tracking-widest text-sky-600 uppercase">
                          — AREA 2 · DIGITAL PROPERTY: DISTRICTS
                        </div>
                        <h3 className="text-lg font-black text-slate-900 tracking-tight">
                          CITY DISTRICTS
                        </h3>
                        <p className="text-xs text-slate-500 font-normal">
                          Geographic and market-specific commercial pavilions inside {selectedCityObj.domain} ({regionDisplay}).
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-[10px] font-extrabold bg-sky-50 text-sky-800 border border-sky-300 uppercase tracking-wider self-start sm:self-auto shrink-0">
                        3 REGIONAL PAVILIONS (MAX 3 SPONSORS)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {districtSlots.map((prop, idx) =>
                        renderSlotCard(prop, districtPavilionThemes[idx])
                      )}
                    </div>
                  </div>

                  {/* ========================================================= */}
                  {/* 3. AREA: DIGITAL PROPERTY: COMPANY PRESENCE               */}
                  {/* ========================================================= */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <div>
                        <div className="text-[10px] font-mono font-bold tracking-widest text-amber-600 uppercase">
                          — AREA 3 · DIGITAL PROPERTY: COMPANY PRESENCE
                        </div>
                        <h3 className="text-lg font-black text-slate-900 tracking-tight">
                          COMPANY PRESENCE
                        </h3>
                        <p className="text-xs text-slate-500 font-normal">
                          Premium digital company presence for verified businesses operating within {selectedCityObj.domain} (Verified Corporate Directory Card · No Background Imagery).
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-900 border border-amber-300 uppercase tracking-wider self-start sm:self-auto shrink-0">
                        3 ENTERPRISE SLOTS (MAX 3 SPONSORS)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {presenceSlots.map((prop) =>
                        renderSlotCard(prop, undefined, true)
                      )}
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* ------------------------------------------------------------- */}
      {/* 3. COMMERCIAL OFFERS TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "OFFERS" && (
        <div className="space-y-6">
          {companyOffers.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-3xl space-y-3 max-w-xl mx-auto">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">No Pending Commercial Offers</h3>
              <p className="text-xs text-slate-500 font-light leading-relaxed">
                When you submit a digital property reservation via Company Studio and administration approves it, your 3-day payment offer will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {companyOffers.map((offer) => {
                const normOfferKey = (offer.canonicalPropertyKey || "").toLowerCase();
                const offerNorm = getNormalizedSlotKey(offer);
                const offerCity = (offer.cityId || "").toLowerCase();
                const offerSlot = (offer.slotId || "").toLowerCase();

                const isExactOfferMatch = (item?: { canonicalPropertyKey?: string; propertyKey?: string; cityId?: string; slotId?: string; id?: string } | null) => {
                  if (!item) return false;
                  const iCanonical = (item.canonicalPropertyKey || item.propertyKey || "").toLowerCase();
                  if (iCanonical && normOfferKey && iCanonical === normOfferKey) return true;
                  const iNorm = getNormalizedSlotKey(item);
                  if (iNorm && offerNorm && iNorm === offerNorm) return true;
                  const iCity = (item.cityId || "").toLowerCase();
                  const iSlot = (item.slotId || "").toLowerCase();
                  if (iCity && offerCity && iSlot && offerSlot && iCity === offerCity && iSlot === offerSlot) return true;
                  return false;
                };

                const matchingAgr = companyAgreements.find(
                  (a) =>
                    isExactOfferMatch(a) ||
                    a.offerId === offer.offerId ||
                    (offer.reservationIntentId && a.reservationIntentId === offer.reservationIntentId)
                );

                const matchingLiveProp = allLiveProperties.find(
                  (p) =>
                    (p.tenantCompanyId === companyId || p.tenantCompanyId?.toLowerCase() === companyId?.toLowerCase()) &&
                    isExactOfferMatch(p) &&
                    (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE")
                );

                const matchingHolding = companyHoldings.find(
                  (h) => isExactOfferMatch(h)
                );

                const isAgrPaid =
                  matchingAgr &&
                  (matchingAgr.contractStatus === "ACTIVE" ||
                    matchingAgr.contractStatus === "PAYMENT_CONFIRMED" ||
                    matchingAgr.billingStatus === "ACTIVE" ||
                    (matchingAgr.billingStatus as any) === "PAID" ||
                    (matchingAgr as any).paymentStatus === "PAID" ||
                    (matchingAgr as any).paymentStatus === "CONFIRMED");

                // Strictly verify payment for this exact offer/slot
                const isOfferPaid = Boolean(
                  offer.status === "PAID" ||
                  (offer.status as any) === "ACTIVE" ||
                  isAgrPaid ||
                  (matchingHolding && ((matchingHolding.commercialStatus === "ACTIVE" || matchingHolding.availabilityStatus === "ACTIVE") && matchingHolding.commercialStatus !== "OFFERED" && matchingHolding.commercialStatus !== "RESERVED")) ||
                  (matchingLiveProp && ((matchingLiveProp.commercialStatus === "ACTIVE" || matchingLiveProp.availabilityStatus === "ACTIVE") && matchingLiveProp.commercialStatus !== "OFFERED" && matchingLiveProp.commercialStatus !== "RESERVED"))
                );
                const isOfferExpired = !isOfferPaid && Boolean(offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now());

                return (
                  <div
                    key={offer.offerId}
                    className={`p-6 rounded-3xl bg-white shadow-md hover:shadow-lg transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden border ${
                      isOfferPaid
                        ? "border-emerald-200"
                        : isOfferExpired
                        ? "border-rose-300 bg-rose-50/10"
                        : "border-royal/20"
                    }`}
                  >
                    <div className="space-y-3 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold tracking-widest text-royal bg-royal/5 px-2.5 py-1 rounded-lg border border-royal/20">
                          {offer.canonicalPropertyKey}
                        </span>
                        {isOfferPaid ? (
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-full bg-emerald-600 text-white uppercase tracking-widest flex items-center gap-1 shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                            PAID & ACTIVE &bull; 1-YEAR DEPLOYED
                          </span>
                        ) : isOfferExpired ? (
                          <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-full bg-rose-600 text-white uppercase tracking-widest flex items-center gap-1 shadow-xs">
                            <AlertTriangle className="w-3 h-3" />
                            EXPIRED &bull; 3-DAY PAYMENT WINDOW CLOSED
                          </span>
                        ) : (
                          <>
                            <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-full bg-emerald-600 text-white uppercase tracking-widest flex items-center gap-1 shadow-xs">
                              <CheckCircle2 className="w-3 h-3" />
                              ADMIN APPROVED
                            </span>
                            <LiveCountdownPill expiresAt={offer.expiresAt} />
                          </>
                        )}
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          {offer.tier} TIER &bull; {(offer.cityId || "").toUpperCase()} ({offer.regionCode || ""})
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {isOfferPaid
                            ? "Commercial lease payment confirmed. Spatial billboard and digital showroom are deployed live."
                            : isOfferExpired
                            ? "The 3-day payment window for this commercial offer has lapsed. This offer is closed and cannot be paid."
                            : "Upon payment completion, your digital placement will remain active for 1 FULL YEAR (365 Days continuous)."}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs text-slate-600 pt-1">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block font-semibold">Annual Rate</span>
                          <span className="font-bold text-emerald-600 text-sm">
                            ${offer.annualRate.toLocaleString()} {offer.currency}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block font-semibold">Contract Term</span>
                          <span className="font-extrabold text-slate-900 text-sm">
                            12 Months (1 Year Full Active)
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block font-semibold">Status</span>
                          <span className={`font-extrabold text-xs ${
                            isOfferPaid
                              ? "text-emerald-700"
                              : isOfferExpired
                              ? "text-rose-700"
                              : "text-amber-700"
                          }`}>
                            {isOfferPaid
                              ? "Active Placement"
                              : isOfferExpired
                              ? "Expired & Closed"
                              : "Payment Window Active"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block font-semibold">Billing Rail</span>
                          <span className="text-slate-800 font-medium">{matchingAgr?.billingMethod || "Stripe / Google Cloud Marketplace"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                      {isOfferPaid ? (
                        <button
                          onClick={() => {
                            const matchedHolding = companyHoldings.find((h) => getNormalizedSlotKey(h) === getNormalizedSlotKey(offer));
                            setCreativeModalProperty({
                              ...(matchedHolding || {}),
                              canonicalPropertyKey: offer.canonicalPropertyKey,
                              cityId: offer.cityId,
                              regionCode: offer.regionCode,
                              slotId: offer.slotId,
                              tier: offer.tier,
                              propertyName: matchedHolding?.propertyName || `${offer.tier} Showroom & Billboard`,
                              frontageDescription: matchedHolding?.frontageDescription || `Exclusive ${offer.tier} placement in ${(offer.cityId || "").toUpperCase()}.`,
                              creative: (matchedHolding as any)?.creative,
                            } as any);
                          }}
                          className="w-full md:w-auto px-6 py-3.5 bg-royal hover:bg-royal-dark active:scale-95 text-white rounded-2xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Megaphone className="w-4 h-4" />
                          <span>CUSTOMIZE AD CREATIVE &rarr;</span>
                        </button>
                      ) : isOfferExpired ? (
                        <button
                          onClick={() => handleDismissOffer(offer.offerId, offer.canonicalPropertyKey, offer.cityId)}
                          className="w-full md:w-auto px-6 py-3.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-2xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Delete Expired Offer</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setSelectedOffer(offer)}
                          className="w-full md:w-auto px-6 py-3.5 bg-royal hover:bg-royal-dark active:scale-95 text-white rounded-2xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>Review Offer & Pay Within 3 Days &rarr;</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 4. AGREEMENTS PORTFOLIO TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "AGREEMENTS" && (
        <div className="space-y-6">
          {companyAgreements.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-3xl text-slate-500 text-xs">
              No active commercial agreements recorded for this company.
            </div>
          ) : (
            <div className="space-y-4">
              {companyAgreements.map((ag) => (
                <div
                  key={ag.agreementId}
                  className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm hover:border-slate-300 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
                >
                  <div className="space-y-3 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono font-bold tracking-widest text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                        {ag.canonicalPropertyKey}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          ag.contractStatus === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : ag.contractStatus === "PAYMENT_CONFIRMED"
                            ? "bg-royal/5 text-royal border border-royal/20"
                            : ag.contractStatus === "PAYMENT_PENDING"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : ag.contractStatus === "EXPIRED"
                            ? "bg-slate-100 text-slate-600 border border-slate-200"
                            : "bg-purple-50 text-purple-700 border border-purple-200"
                        }`}
                      >
                        AGREEMENT: {ag.contractStatus === "ACTIVE" ? "1-YEAR ACTIVE LIVE" : ag.contractStatus}
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 uppercase flex items-center gap-1">
                        {ag.billingMethod === "GOOGLE_CLOUD_MARKETPLACE" ? (
                          <>
                            <Cloud className="w-3 h-3 text-royal" />
                            GOOGLE CLOUD MARKETPLACE
                          </>
                        ) : (
                          <>
                            <CreditCard className="w-3 h-3 text-royal" />
                            STRIPE BILLING
                          </>
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs text-slate-600 pt-1">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase block font-semibold">Agreement Ref</span>
                        <span className="font-mono text-[10px]">{ag.agreementId}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase block font-semibold">Annual Rate</span>
                        <span className="font-semibold text-slate-900">${ag.annualRate.toLocaleString()} {ag.currency}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase block font-semibold">1-Year Active Period</span>
                        <span className="font-semibold text-emerald-700">{new Date(ag.startDate).toLocaleDateString("en-US")} – {new Date(ag.endDate).toLocaleDateString("en-US")} (1 Year)</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase block font-semibold">Billing Ref</span>
                        <span className="font-mono text-[10px] text-slate-700 truncate block">
                          {ag.billingSubscriptionRef || ag.billingAgreementRef || ag.billingCustomerRef || "VERIFIED"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="text-[10px] text-slate-400 uppercase block font-semibold">Total Value</span>
                    <span className="text-base font-bold text-slate-900">
                      ${ag.totalContractValue.toLocaleString()} {ag.currency}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 5. APPLICATION TRACKER & RESERVATIONS TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "RESERVATIONS" && (
        <div className="space-y-6">
          {companyReservations.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-3xl text-slate-500 text-xs space-y-3 max-w-xl mx-auto">
              <Clock className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">No Applications in Progress</h3>
              <p className="text-xs text-slate-500 leading-relaxed font-light">
                Select an exclusive Landmark or District showroom from the Sector City Inventory to submit your commercial placement application.
              </p>
              <button
                onClick={() => setActiveTab("INVENTORY")}
                className="px-5 py-2.5 bg-royal hover:bg-royal-dark text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-md inline-flex items-center gap-2 cursor-pointer"
              >
                BROWSE SECTOR CITY INVENTORY <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {companyReservations.map((intent) => {
                const normIntentKey = (intent.canonicalPropertyKey || "").toLowerCase();
                const intentNorm = getNormalizedSlotKey(intent);
                const intentCity = (intent.cityId || "").toLowerCase();
                const intentSlot = (intent.slotId || "").toLowerCase();

                const isExactIntentMatch = (item?: { canonicalPropertyKey?: string; propertyKey?: string; cityId?: string; slotId?: string; id?: string } | null) => {
                  if (!item) return false;
                  const iCanonical = (item.canonicalPropertyKey || item.propertyKey || "").toLowerCase();
                  if (iCanonical && normIntentKey && iCanonical === normIntentKey) return true;
                  const iNorm = getNormalizedSlotKey(item);
                  if (iNorm && intentNorm && iNorm === intentNorm) return true;
                  const iCity = (item.cityId || "").toLowerCase();
                  const iSlot = (item.slotId || "").toLowerCase();
                  if (iCity && intentCity && iSlot && intentSlot && iCity === intentCity && iSlot === intentSlot) return true;
                  return false;
                };

                const matchedOffer =
                  allRemoteOffers.find(
                    (o) =>
                      (intent.offerId && o.offerId === intent.offerId) ||
                      (o.reservationIntentId && o.reservationIntentId === intent.intentId) ||
                      isExactIntentMatch(o)
                  ) || companyOffers.find((o) => isExactIntentMatch(o));

                const matchingAgreement = companyAgreements.find((a) => {
                  return (
                    isExactIntentMatch(a) ||
                    (intent.offerId && a.offerId === intent.offerId) ||
                    (a.reservationIntentId && a.reservationIntentId === intent.intentId) ||
                    (matchedOffer?.offerId && a.offerId === matchedOffer.offerId)
                  );
                });

                const isAgrPaid =
                  matchingAgreement &&
                  (matchingAgreement.contractStatus === "ACTIVE" ||
                    matchingAgreement.contractStatus === "PAYMENT_CONFIRMED" ||
                    matchingAgreement.billingStatus === "ACTIVE" ||
                    (matchingAgreement.billingStatus as any) === "PAID" ||
                    (matchingAgreement as any).paymentStatus === "PAID" ||
                    (matchingAgreement as any).paymentStatus === "CONFIRMED");

                const matchingHolding = companyHoldings.find((h) => {
                  return (
                    isExactIntentMatch(h) ||
                    (h.canonicalPropertyKey && intent.canonicalPropertyKey && h.canonicalPropertyKey.toLowerCase() === intent.canonicalPropertyKey.toLowerCase())
                  );
                });

                const isPaidOrActive = Boolean(
                  isAgrPaid ||
                  intent.status === "PAID" ||
                  (intent.status as any) === "ACTIVE" ||
                  (intent.status as any) === "PAYMENT_CONFIRMED" ||
                  (intent.status as any) === "COMPLETED" ||
                  (matchedOffer && (matchedOffer.status === "PAID" || (matchedOffer.status as any) === "ACTIVE")) ||
                  (matchingHolding && ((matchingHolding.commercialStatus === "ACTIVE" || matchingHolding.availabilityStatus === "ACTIVE") && matchingHolding.commercialStatus !== "OFFERED" && matchingHolding.commercialStatus !== "RESERVED"))
                );

                const isOfferCreated = !isPaidOrActive && (intent.status === "OFFER_CREATED" || Boolean(intent.offerId) || (matchedOffer && (matchedOffer.status === "ISSUED" || !matchedOffer.status)));
                const isUnderReview = !isPaidOrActive && !isOfferCreated && (intent.status === "PENDING_REVIEW" || intent.status === "UNDER_COMMERCIAL_REVIEW");
                const isDeclined = !isPaidOrActive && (intent.status === "DECLINED" || intent.status === "CANCELLED");
                const isMatchedOfferExpired = Boolean(
                  matchedOffer &&
                  matchedOffer.expiresAt &&
                  new Date(matchedOffer.expiresAt).getTime() < Date.now()
                );

                return (
                  <div
                    key={intent.intentId}
                    className={`p-6 rounded-3xl bg-white shadow-sm space-y-5 relative overflow-hidden border ${
                      isPaidOrActive
                        ? "border-emerald-200"
                        : isOfferCreated && isMatchedOfferExpired
                        ? "border-rose-300 bg-rose-50/10"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-bold tracking-widest text-royal bg-royal/5 px-2.5 py-0.5 rounded border border-royal/20">
                            {intent.canonicalPropertyKey}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase flex items-center gap-1 ${
                              isPaidOrActive
                                ? "bg-emerald-500 text-white shadow-xs"
                                : isOfferCreated && isMatchedOfferExpired
                                ? "bg-rose-600 text-white shadow-xs"
                                : isOfferCreated
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : isUnderReview
                                ? "bg-amber-100 text-amber-800 border border-amber-300"
                                : "bg-rose-100 text-rose-800 border border-rose-300"
                            }`}
                          >
                            {isPaidOrActive ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>ACTIVE & PAID &bull; 1-YEAR PLACEMENT DEPLOYED</span>
                              </>
                            ) : isOfferCreated && isMatchedOfferExpired ? (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>EXPIRED &bull; 3-DAY PAYMENT WINDOW CLOSED</span>
                              </>
                            ) : isOfferCreated ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>ADMIN APPROVED &bull; 3-DAY PAYMENT WINDOW ACTIVE</span>
                              </>
                            ) : isUnderReview ? (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                                <span>UNDER COMMERCIAL REVIEW</span>
                              </>
                            ) : (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                <span>DECLINED / EXPIRED</span>
                              </>
                            )}
                          </span>
                          {isOfferCreated && !isMatchedOfferExpired && matchedOffer?.expiresAt && (
                            <LiveCountdownPill expiresAt={matchedOffer.expiresAt} />
                          )}
                          <span className="text-[10px] font-bold text-slate-500 uppercase">
                            {(intent.cityId || "").toUpperCase()}.CITY ({intent.regionCode || ""})
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          Applied: <strong>{new Date(intent.requestedAt).toLocaleString("en-US")}</strong> &bull; Requester: <strong>{intent.requestedBy}</strong>
                        </div>
                      </div>

                      {isPaidOrActive ? (
                        <button
                          onClick={() => {
                            const matchedHolding = matchingHolding || companyHoldings.find(
                              (h) =>
                                getNormalizedSlotKey(h) === getNormalizedSlotKey(intent) ||
                                (h.canonicalPropertyKey && intent.canonicalPropertyKey && h.canonicalPropertyKey.toLowerCase() === intent.canonicalPropertyKey.toLowerCase())
                            );
                            setCreativeModalProperty({
                              ...(matchedHolding || {}),
                              canonicalPropertyKey: intent.canonicalPropertyKey,
                              cityId: intent.cityId,
                              regionCode: intent.regionCode,
                              slotId: intent.slotId,
                              tier: intent.commercialTermsSnapshot?.tier || matchedHolding?.tier || "LANDMARK",
                              propertyName: matchedHolding?.propertyName || `${intent.commercialTermsSnapshot?.tier || "Landmark"} Showroom & Billboard`,
                              frontageDescription: matchedHolding?.frontageDescription || `Exclusive placement in ${(intent.cityId || "").toUpperCase()}.`,
                              creative: (matchedHolding as any)?.creative,
                            } as any);
                          }}
                          className="px-5 py-2.5 bg-royal hover:bg-royal-dark active:scale-95 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5 cursor-pointer self-start md:self-auto transition-all"
                        >
                          <Megaphone className="w-4 h-4" />
                          <span>CUSTOMIZE AD CREATIVE &rarr;</span>
                        </button>
                      ) : isOfferCreated ? (
                        isMatchedOfferExpired ? (
                          <button
                            onClick={() => handleDeleteExpiredApplication(intent.intentId, matchedOffer?.offerId, intent.canonicalPropertyKey, intent.cityId)}
                            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5 cursor-pointer self-start md:self-auto transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Delete Expired Application</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              const targetOffer =
                                allRemoteOffers.find(
                                  (o) =>
                                    (intent.offerId && o.offerId === intent.offerId) ||
                                    (o.reservationIntentId && o.reservationIntentId === intent.intentId) ||
                                    (o.canonicalPropertyKey && o.canonicalPropertyKey === intent.canonicalPropertyKey)
                                ) ||
                                companyOffers.find((o) => o.canonicalPropertyKey === intent.canonicalPropertyKey) ||
                                ({
                                  offerId: intent.offerId || `off-${intent.intentId}`,
                                  reservationIntentId: intent.intentId,
                                  companyId: intent.companyId,
                                  companyName: intent.companyName || intent.companyId,
                                  propertyKey: intent.canonicalPropertyKey,
                                  canonicalPropertyKey: intent.canonicalPropertyKey,
                                  cityId: intent.cityId,
                                  regionCode: intent.regionCode,
                                  slotId: intent.slotId,
                                  tier: intent.commercialTermsSnapshot?.tier || "FLAGSHIP",
                                  price: intent.commercialTermsSnapshot?.price || 18000,
                                  currency: intent.commercialTermsSnapshot?.currency || "USD",
                                  billingPeriod: "YEAR",
                                  termMonths: 12,
                                  annualRate: intent.commercialTermsSnapshot?.price || 18000,
                                  totalContractValue: intent.commercialTermsSnapshot?.price || 18000,
                                  status: "ISSUED",
                                  expiresAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
                                  startDate: new Date().toISOString(),
                                  endDate: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
                                  autoRenew: true,
                                  createdBy: "deal-desk",
                                  createdAt: new Date().toISOString(),
                                  isImmutable: false,
                                } as CommercialOffer);

                              setSelectedOffer(targetOffer);
                            }}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5 cursor-pointer self-start md:self-auto transition-all"
                          >
                            <CreditCard className="w-4 h-4" />
                            <span>View 3-Day Offer & Pay Now &rarr;</span>
                          </button>
                        )
                      ) : isUnderReview ? (
                        <button
                          onClick={() => handleWithdrawIntent(intent.intentId, intent.canonicalPropertyKey, intent.cityId)}
                          className="px-4 py-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 rounded-xl text-xs font-bold uppercase tracking-wider shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer self-start md:self-auto transition-all"
                        >
                          <XCircle className="w-4 h-4 text-rose-500" />
                          <span>Withdraw Application</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDeleteIntent(intent.intentId, intent.canonicalPropertyKey, intent.cityId)}
                          className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold uppercase tracking-wider shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer self-start md:self-auto transition-all"
                        >
                          <Trash2 className="w-4 h-4 text-rose-600" />
                          <span>Delete Record</span>
                        </button>
                      )}
                    </div>

                    {/* 4-STAGE PIPELINE STEPPER */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-[11px] pt-1">
                      {/* Stage 1 */}
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                        <div className="flex items-center justify-between font-bold text-[10px] uppercase text-emerald-700">
                          <span>1. Application</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        </div>
                        <div className="font-extrabold text-xs text-emerald-900">Submitted</div>
                        <p className="text-[10px] text-emerald-800/80">Slot requirements & notes logged in Firestore</p>
                      </div>

                      {/* Stage 2 */}
                      <div className={`p-3 rounded-2xl border space-y-1 ${
                        isPaidOrActive || isOfferCreated || isDeclined
                          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                          : "bg-amber-50 border-amber-200 text-amber-950"
                      }`}>
                        <div className="flex items-center justify-between font-bold text-[10px] uppercase text-slate-600">
                          <span>2. Admin Review</span>
                          {isPaidOrActive || isOfferCreated ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                          )}
                        </div>
                        <div className="font-extrabold text-xs">
                          {isPaidOrActive || isOfferCreated ? "Approved" : "In Evaluation"}
                        </div>
                        <p className="text-[10px] text-slate-600">Ops desk verifies exclusivity and company profile</p>
                      </div>

                      {/* Stage 3 */}
                      <div className={`p-3 rounded-2xl border space-y-1 ${
                        isPaidOrActive
                          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                          : isOfferCreated && isMatchedOfferExpired
                          ? "bg-rose-50 border-rose-300 text-rose-950"
                          : isOfferCreated
                          ? "bg-sky-50 border-sky-300 text-sky-950 ring-2 ring-sky-400/20"
                          : "bg-slate-50 border-slate-200 text-slate-400"
                      }`}>
                        <div className="flex items-center justify-between font-bold text-[10px] uppercase text-slate-600">
                          <span>3. Payment Lock</span>
                          {isPaidOrActive ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : isOfferCreated && isMatchedOfferExpired ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          ) : isOfferCreated ? (
                            <Sparkles className="w-3.5 h-3.5 text-sky-600 animate-pulse" />
                          ) : null}
                        </div>
                        <div className={`font-extrabold text-xs ${
                          isPaidOrActive
                            ? "text-emerald-900"
                            : isOfferCreated && isMatchedOfferExpired
                            ? "text-rose-900"
                            : isOfferCreated
                            ? "text-sky-900"
                            : "text-slate-500"
                        }`}>
                          {isPaidOrActive
                            ? "Payment Confirmed"
                            : isOfferCreated && isMatchedOfferExpired
                            ? "Payment Window Expired"
                            : isOfferCreated
                            ? "3-Day Window Active"
                            : "Pending Approval"}
                        </div>
                        <p className="text-[10px] text-slate-500">
                          {isPaidOrActive
                            ? "Stripe / Cloud Billing lease confirmed"
                            : isOfferCreated && isMatchedOfferExpired
                            ? "3-day payment timeframe has closed"
                            : isOfferCreated
                            ? "Stripe / Cloud Billing lease checkout"
                            : "Awaiting deal desk review"}
                        </p>
                      </div>

                      {/* Stage 4 */}
                      <div className={`p-3 rounded-2xl border space-y-1 ${
                        isPaidOrActive
                          ? "bg-emerald-50 border-emerald-200 text-emerald-950 ring-2 ring-emerald-400/20"
                          : "bg-slate-50 border-slate-200 text-slate-400"
                      }`}>
                        <div className="flex items-center justify-between font-bold text-[10px] uppercase text-slate-500">
                          <span>4. Live Broadcast</span>
                          {isPaidOrActive ? (
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                          ) : (
                            <Globe className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </div>
                        <div className={`font-extrabold text-xs ${isPaidOrActive ? "text-emerald-900" : "text-slate-500"}`}>
                          {isPaidOrActive ? "1-Year Live Active" : "365 Days Active"}
                        </div>
                        <p className="text-[10px] text-slate-400">{isPaidOrActive ? "Spatial showroom & billboard live in city entrance" : "Deployed live across Sector City entrance"}</p>
                      </div>
                    </div>

                    {/* Applicant Notes & Special Requirements */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        Application Terms & Custom Notes:
                      </div>
                      <div className="font-medium text-slate-800">
                        Tier: <strong>{intent.commercialTermsSnapshot?.tier || (intent as any).tier || "COMMERCIAL"}</strong> &bull; Rate: <strong>${(intent.commercialTermsSnapshot?.price ?? (intent as any).offeredPrice ?? 18000).toLocaleString()} {intent.commercialTermsSnapshot?.currency || "USD"} / year</strong> &bull; {intent.commercialTermsSnapshot?.termLengthMonths || 12} Months Active
                      </div>
                      {intent.notes && (
                        <p className="text-slate-600 italic bg-white p-2.5 rounded-xl border border-slate-200/80 mt-1">
                          "{intent.notes}"
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 6. RENEWALS MANAGEMENT TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "RENEWALS" && (
        <div className="space-y-6">
          <div className="p-5 bg-royal/5 border border-royal/20 rounded-3xl text-xs text-royal-dark space-y-1">
            <h4 className="font-bold uppercase tracking-wider text-[10px]">Continuous Digital Real Estate Entitlement</h4>
            <p>
              Properties nearing term completion (within 180 days) enter the renewal window. Renewing guarantees uninterrupted anchor frontage and rolls forward verified creative governance assets.
            </p>
          </div>

          {renewalApproachingAgreements.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-3xl text-slate-500 text-xs">
              No property agreements currently approaching renewal window.
            </div>
          ) : (
            <div className="space-y-4">
              {renewalApproachingAgreements.map((ag) => (
                <div
                  key={ag.agreementId}
                  className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold tracking-widest text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                        {ag.canonicalPropertyKey}
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 uppercase">
                        RENEWAL ELIGIBLE
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      Term Ends: {new Date(ag.endDate).toLocaleDateString()}
                    </div>
                    <div className="text-xs text-slate-500">
                      Current Rate: ${ag.annualRate.toLocaleString()} {ag.currency} / yr &bull; Auto-renew: {ag.autoRenew ? "Enabled" : "Disabled"}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => alert("Renewal request submitted to MarineWorld Commercial Deal Desk.")}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
                    >
                      Request Renewal Offer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 6. BILLING & PAYMENTS TAB */}
      {/* ------------------------------------------------------------- */}
      {activeTab === "BILLING" && (
        <div className="pt-2">
          <CompanyStudioBillingView
            companyId={companyId}
            memberRole={memberRole}
            userEmail={userEmail}
          />
        </div>
      )}

      {/* DETAIL MODAL */}
      {detailModalProperty && (
        <CommercialPropertyDetailModal
          property={detailModalProperty}
          config={config}
          companyId={companyId}
          canModify={canModify}
          onClose={() => setDetailModalProperty(null)}
          onReservationCreated={(intent) => {
            handleDataRefresh();
            setActiveTab("RESERVATIONS");
          }}
          onLaunchEditor={handleLaunchEditor}
        />
      )}

      {/* OFFER MODAL */}
      {selectedOffer && (
        <CommercialOfferModal
          offer={selectedOffer}
          memberRole={memberRole}
          userEmail={userEmail}
          onClose={() => setSelectedOffer(null)}
          onUpdated={() => {
            handleDataRefresh();
            setActiveTab("AGREEMENTS");
          }}
        />
      )}

      {/* LANDMARK AD CREATIVE & BANNER MODAL */}
      {creativeModalProperty && (
        <LandmarkAdCreativeModal
          companyId={companyId}
          companyName={companyRecord?.displayName || companyRecord?.legalName || companyId}
          canonicalPropertyKey={creativeModalProperty.canonicalPropertyKey}
          cityId={creativeModalProperty.cityId}
          regionCode={creativeModalProperty.regionCode}
          slotId={creativeModalProperty.slotId}
          tier={creativeModalProperty.tier}
          initialCreative={(creativeModalProperty as any)?.creative}
          onClose={() => setCreativeModalProperty(null)}
          onSaved={() => {
            handleDataRefresh();
          }}
        />
      )}

      {/* ACTION CONFIRMATION MODAL POPUP */}
      {confirmActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-5 transform transition-all animate-in zoom-in-95 duration-200">
            {/* Header Icon + Title */}
            <div className="flex items-start gap-4">
              <div className={`p-3.5 rounded-2xl shrink-0 ${
                confirmActionModal.type === "WITHDRAW_INTENT"
                  ? "bg-amber-100 text-amber-600"
                  : "bg-rose-100 text-rose-600"
              }`}>
                {confirmActionModal.type === "WITHDRAW_INTENT" ? (
                  <XCircle className="w-6 h-6" />
                ) : (
                  <Trash2 className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  {confirmActionModal.title}
                </h3>
                {confirmActionModal.propertyKey && (
                  <span className="inline-block font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                    {confirmActionModal.propertyKey}
                  </span>
                )}
              </div>
            </div>

            {/* Description Body */}
            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmActionModal.description}
            </p>

            {/* Warning Box */}
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>Permanent Database Deletion:</strong> This entry will be removed immediately from Firestore and will no longer appear in your company studio or the Admin Ops Desk.
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={() => setConfirmActionModal(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessingAction}
                onClick={executeConfirmedAction}
                className={`px-5 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50 ${
                  confirmActionModal.type === "WITHDRAW_INTENT"
                    ? "bg-amber-600 hover:bg-amber-700 active:scale-95"
                    : "bg-rose-600 hover:bg-rose-700 active:scale-95"
                }`}
              >
                {isProcessingAction ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : confirmActionModal.type === "WITHDRAW_INTENT" ? (
                  <>
                    <XCircle className="w-4 h-4" />
                    <span>Confirm Withdrawal</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Confirm & Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
