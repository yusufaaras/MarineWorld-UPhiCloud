import React, { useState, useEffect, useMemo } from "react";
import {
  Package,
  Wrench,
  Cpu,
  Plus,
  Edit2,
  Trash2,
  Save,
  AlertCircle,
  CheckCircle2,
  Bot,
  ExternalLink,
  ShieldCheck,
  FileText,
  Layers,
  ChevronRight,
  Eye,
  Archive,
  RefreshCw,
  SlidersHorizontal,
  ArrowUpDown,
  Crown,
  Zap,
  ArrowUpRight,
  ArrowRight,
  Check,
  Info,
  Lock,
  X,
} from "lucide-react";
import type {
  CompanyEntity,
  CompanyOffering,
  CompanyProfile,
  PlanCode,
} from "@/lib/types";
import { getCompanyById, saveCompany } from "@/lib/services/companyService";
import { CANONICAL_CAPABILITIES_TAXONOMY, updateCompanyCapabilities } from "@/lib/businessTwinStore";
import { getCompanyRecordSync, getCompanyRecord } from "@/lib/repositories/companyRepository";
import { getUserPlanSync, getUserPlan, saveUserPlan } from "@/lib/repositories/userPlanRepository";
import {
  getCompanySubscription,
  AVAILABLE_PLANS,
  createSubscriptionIntent,
  processPayment,
} from "@/lib/services/companyOnboardingService";
import {
  createStudioPlanUpgradeStripeSession,
  verifyStudioPlanUpgradeStripeSession,
} from "@/lib/services/stripeService";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import {
  getCompanyOfferings,
  fetchCompanyOfferingsAsync,
  saveCanonicalOffering,
  saveCanonicalOfferingAsync,
  publishOffering,
  archiveOffering,
  deleteOffering,
  deleteOfferingAsync,
  reorderOfferings,
  reorderOfferingsAsync,
  MAX_ACTIVE_OFFERINGS_PER_COMPANY,
  countActiveOfferings,
  isPassiveOffering,
} from "@/lib/services/offeringEntityService";
import { OfferingLimitUsageBar } from "./offerings/OfferingLimitUsageBar";
import { OfferingCardItem } from "./offerings/OfferingCardItem";
import { OfferingCreationWizardModal } from "./offerings/OfferingCreationWizardModal";
import { AddProductBlueprintModal } from "./offerings/AddProductBlueprintModal";
import { DeleteOfferingConfirmationModal } from "./offerings/DeleteOfferingConfirmationModal";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ProductExperienceModal } from "@/components/company/ProductExperienceModal";
import { ErrorBoundary } from "@/components/foundation/ErrorBoundary";

type OfferingTab = "ALL" | "PRODUCTS" | "SERVICES" | "PASSIVE" | "CAPABILITIES" | "ARCHIVED";

interface CompanyStudioOfferingsViewProps {
  companyId: string;
  onSaved?: () => void;
  onNavigateToAI?: () => void;
}

export const CompanyStudioOfferingsView: React.FC<CompanyStudioOfferingsViewProps> = ({
  companyId,
  onSaved,
  onNavigateToAI,
}) => {
  const canonicalCompany = getCompanyById(companyId) || (getCompanyRecordSync(companyId) as unknown as CompanyEntity);
  const [activeTab, setActiveTab] = useState<OfferingTab>("ALL");

  const evaluateIsOurDemoAccount = (comp: any): boolean => {
    // If company was claimed / transitioned to live, it is NEVER a demo account
    if (
      comp?.reservationStatus === "CLAIMED" ||
      comp?.isCodeUsed === true ||
      (comp?.isReserved === false && comp?.isDemo === false && comp?.accountType === "COMPANY")
    ) {
      return false;
    }
    const session = getCurrentAuthSession();
    const isSetupSession = Boolean(session?.email?.toLowerCase().startsWith("setup."));
    return Boolean(
      companyId === "argento-marine" ||
      companyId.toLowerCase().includes("demo") ||
      isSetupSession ||
      comp?.setupEmail ||
      comp?.isReserved === true ||
      comp?.reservationStatus === "RESERVED" ||
      comp?.isDemo === true ||
      comp?.accountType === "RESERVED" ||
      comp?.accountType === "DEMO"
    );
  };

  const [isReservedAccount, setIsReservedAccount] = useState<boolean>(() =>
    evaluateIsOurDemoAccount(canonicalCompany)
  );

  // Extra offering limit granted via Demo Account "+1 Limit" button (strictly for our demo accounts only)
  const [demoBonusLimit, setDemoBonusLimit] = useState<number>(() => {
    if (typeof window !== "undefined" && companyId) {
      const saved = window.localStorage.getItem(`mw_demo_extra_limit_${companyId}`);
      if (saved !== null && !Number.isNaN(Number(saved))) {
        return Math.max(0, Number(saved));
      }
    }
    const fromComp = Number((canonicalCompany as any)?.demoExtraOfferingsLimit || 0);
    return Number.isNaN(fromComp) ? 0 : Math.max(0, fromComp);
  });

  const [planRefreshTick, setPlanRefreshTick] = useState(0);

  // Canonical offerings state with instant zero-latency memory/localStorage hydration
  const [offerings, setOfferings] = useState<CompanyOffering[]>(() => {
    return companyId ? getCompanyOfferings(companyId).filter((o) => Boolean(o && o.id)) : [];
  });
  const [capabilities, setCapabilities] = useState<string[]>([]);
  
  // Wizard Modal state
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardType, setWizardType] = useState<"product" | "service">("product");
  const [wizardPassiveMode, setWizardPassiveMode] = useState(false);
  const [editingOffering, setEditingOffering] = useState<CompanyOffering | null>(null);

  // Dedicated Blueprint Modal state
  const [blueprintModalOffering, setBlueprintModalOffering] = useState<CompanyOffering | null>(null);

  // Live Public Preview state
  const [livePreviewOffering, setLivePreviewOffering] = useState<CompanyOffering | null>(null);

  // Delete Offering Modal Popup state
  const [offeringToDelete, setOfferingToDelete] = useState<CompanyOffering | null>(null);

  // Swap Active -> Passive Modal state (when user activates a passive product while active quota is full)
  const [swapTargetPassiveOffering, setSwapTargetPassiveOffering] = useState<CompanyOffering | null>(null);
  const [selectedSwapActiveId, setSelectedSwapActiveId] = useState<string>("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const savingOfferingLockRef = React.useRef<Set<string>>(new Set());

  const reloadOfferings = async (overrideCompId?: string) => {
    const activeId = overrideCompId || companyId;
    if (!activeId) return;

    setIsRefreshing(true);
    const targetComp = getCompanyById(activeId) || (getCompanyRecordSync(activeId) as unknown as CompanyEntity);
    const targetId = targetComp?.id || activeId;
    const targetSlug = targetComp?.slug;

    // 1. Immediate in-memory sync / localStorage check
    const syncList = getCompanyOfferings(activeId);
    if (Array.isArray(syncList)) {
      setOfferings(syncList);
    }

    try {
      // 2. Fetch directly from Firestore (both ID and slug)
      const asyncList = await fetchCompanyOfferingsAsync(activeId);
      if (Array.isArray(asyncList)) {
        setOfferings(asyncList);
      } else if (targetId && targetId !== activeId) {
        const idList = await fetchCompanyOfferingsAsync(targetId);
        if (Array.isArray(idList)) {
          setOfferings(idList);
        }
      } else if (targetSlug && targetSlug !== activeId) {
        const slugList = await fetchCompanyOfferingsAsync(targetSlug);
        if (Array.isArray(slugList)) {
          setOfferings(slugList);
        }
      }
      const comp = (await getCompanyRecord(targetId || activeId)) || targetComp;
      if (comp) {
        const isRes = evaluateIsOurDemoAccount(comp);
        setIsReservedAccount(isRes);

        if (isRes) {
          const firestoreExtra = Number((comp as any)?.demoExtraOfferingsLimit);
          if (!Number.isNaN(firestoreExtra) && firestoreExtra >= 0) {
            setDemoBonusLimit((prev) => {
              const nextVal = Math.max(prev, firestoreExtra);
              if (typeof window !== "undefined") {
                window.localStorage.setItem(`mw_demo_extra_limit_${activeId}`, String(nextVal));
              }
              return nextVal;
            });
          }
        } else {
          // Live user: clear any demo bonus limit
          setDemoBonusLimit(0);
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(`mw_demo_extra_limit_${activeId}`);
          }
        }

        setCapabilities(
          (comp as any)?.capabilities?.length > 0
            ? (comp as any).capabilities
            : ["MANUFACTURING", "ENGINEERING & DESIGN", "MAINTENANCE", "SYSTEM INTEGRATION"]
        );
      }
      // Also ensure User_Plans is hydrated from Firestore
      await getUserPlan(activeId).catch(() => null);
      setPlanRefreshTick((t) => t + 1);
    } catch (err) {
      console.warn("[CompanyStudioOfferingsView] Firestore reload error:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!companyId) return;

    // Immediate hydration from cache
    const immediate = getCompanyOfferings(companyId);
    if (immediate.length > 0) {
      setOfferings(immediate);
    }

    reloadOfferings(companyId);

    const targetComp = getCompanyById(companyId) || (getCompanyRecordSync(companyId) as unknown as CompanyEntity);
    const targetId = targetComp?.id || companyId;
    const targetSlug = targetComp?.slug;
    const businessId = (targetComp as any)?.businessId;
    const watchIds = Array.from(new Set([targetId, companyId, targetSlug, businessId].filter(Boolean) as string[]));

    // Link known aliases
    if (companyId === "sirena-yachts" || targetSlug === "sirena-yachts") {
      if (!watchIds.includes("MW-SIRE-4953")) watchIds.push("MW-SIRE-4953");
    }
    if (companyId === "ra-powers" || targetSlug === "ra-powers") {
      if (!watchIds.includes("MW-RAPO-2037")) watchIds.push("MW-RAPO-2037");
    }

    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    const debouncedReload = () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        reloadOfferings(companyId);
      }, 350);
    };

    const unsubscribers: (() => void)[] = [];

    // Realtime listeners for direct live Firestore updates
    watchIds.forEach((id) => {
      try {
        const prodsUnsub = onSnapshot(collection(db, "companies", id, "products"), () => {
          debouncedReload();
        }, () => {});
        unsubscribers.push(prodsUnsub);

        const servsUnsub = onSnapshot(collection(db, "companies", id, "services"), () => {
          debouncedReload();
        }, () => {});
        unsubscribers.push(servsUnsub);

        const offsUnsub = onSnapshot(collection(db, "companies", id, "offerings"), () => {
          debouncedReload();
        }, () => {});
        unsubscribers.push(offsUnsub);

        const compDocUnsub = onSnapshot(doc(db, "companies", id), () => {
          debouncedReload();
        }, () => {});
        unsubscribers.push(compDocUnsub);
      } catch (err) {
        console.debug("[CompanyStudioOfferingsView] Realtime subscription note:", err);
      }
    });

    return () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      unsubscribers.forEach((u) => u());
    };
  }, [companyId]);

  // Derived counts (Passive/Link-Only products are tracked in their own quota, separate from Active catalog)
  const passiveList = useMemo(
    () =>
      offerings.filter(
        (o) => (o.status as string)?.toUpperCase() !== "ARCHIVED" && isPassiveOffering(o)
      ),
    [offerings]
  );
  const productsList = useMemo(
    () =>
      offerings.filter(
        (o) =>
          o.type === "product" &&
          (o.status as string)?.toUpperCase() !== "ARCHIVED" &&
          !isPassiveOffering(o)
      ),
    [offerings]
  );
  const servicesList = useMemo(
    () =>
      offerings.filter(
        (o) =>
          o.type === "service" &&
          (o.status as string)?.toUpperCase() !== "ARCHIVED" &&
          !isPassiveOffering(o)
      ),
    [offerings]
  );
  const archivedList = useMemo(
    () => offerings.filter((o) => (o.status as string)?.toUpperCase() === "ARCHIVED"),
    [offerings]
  );

  // Active count = Products + Services combined that are NOT archived, NOT draft, and NOT passive
  const activeOfferings = useMemo(
    () =>
      offerings.filter((o) => {
        const s = (o.status as string)?.toUpperCase();
        return s !== "ARCHIVED" && s !== "DRAFT" && !isPassiveOffering(o);
      }),
    [offerings]
  );

  const activeCount = activeOfferings.length;
  const passiveCount = passiveList.length;

  // Resolve verified company plan: strictly paid records only; otherwise FREE
  const canonicalSubscription = useMemo(
    () => getCompanySubscription(companyId),
    [companyId, planRefreshTick]
  );
  const userPlanRecord = useMemo(
    () => getUserPlanSync(companyId),
    [companyId, planRefreshTick]
  );

  const verifiedPlan = useMemo(() => {
    // 1. Check verified paid record in User_Plans
    if (
      userPlanRecord &&
      userPlanRecord.isPaid &&
      userPlanRecord.status === "ACTIVE" &&
      userPlanRecord.planCode !== "FREE"
    ) {
      const plan = AVAILABLE_PLANS[userPlanRecord.planCode as PlanCode];
      if (plan) return plan;
    }

    // 2. Check active subscription
    if (
      canonicalSubscription &&
      canonicalSubscription.status === "ACTIVE" &&
      canonicalSubscription.planCode &&
      canonicalSubscription.planCode !== "FREE"
    ) {
      const plan = AVAILABLE_PLANS[canonicalSubscription.planCode as PlanCode];
      if (plan) return plan;
    }

    // 3. Check claimed company planDetails / requestedPlanCode while User_Plans hydrates
    const compPlanDetails = (canonicalCompany as any)?.planDetails;
    const isClaimedLive =
      (canonicalCompany as any)?.reservationStatus === "CLAIMED" ||
      (canonicalCompany as any)?.isCodeUsed === true;
    if (
      compPlanDetails?.planCode &&
      compPlanDetails.planCode !== "FREE" &&
      (compPlanDetails.isPaid || isClaimedLive)
    ) {
      const plan = AVAILABLE_PLANS[compPlanDetails.planCode as PlanCode];
      if (plan) return plan;
    }
    if (
      !userPlanRecord &&
      isClaimedLive &&
      canonicalCompany?.requestedPlanCode &&
      canonicalCompany.requestedPlanCode !== "FREE"
    ) {
      const plan = AVAILABLE_PLANS[canonicalCompany.requestedPlanCode as PlanCode];
      if (plan) return plan;
    }

    // 4. Unpaid or unverified companies are strictly FREE
    return AVAILABLE_PLANS.FREE;
  }, [userPlanRecord, canonicalSubscription, canonicalCompany]);

  // Base plan limit (reads dynamically from verifiedPlan.limits for PLAN_12..PLAN_60 & legacy plans)
  const basePlanLimit = useMemo(() => {
    if (verifiedPlan.code === "FREE") return 0;
    return verifiedPlan.limits?.maxCombinedOfferings ?? verifiedPlan.limits?.maxProducts ?? 0;
  }, [verifiedPlan]);

  // Combined product + service capacity limit:
  // - Live users (!isReservedAccount): strictly basePlanLimit
  // - Our Demo accounts (isReservedAccount): basePlanLimit + demoBonusLimit
  const maxActiveLimit = useMemo(() => {
    if (isReservedAccount) {
      return basePlanLimit + demoBonusLimit;
    }
    return basePlanLimit;
  }, [isReservedAccount, basePlanLimit, demoBonusLimit]);

  // Passive (Link-Only) additional product quota (5 passive slots per active product)
  const maxPassiveLimit = useMemo(() => {
    if (verifiedPlan.code === "FREE" && !isReservedAccount) return 0;
    const planPassive = verifiedPlan.limits?.maxPassiveProducts;
    if (typeof planPassive === "number" && planPassive > 0) {
      return isReservedAccount ? planPassive + demoBonusLimit * 5 : planPassive;
    }
    return maxActiveLimit * 5;
  }, [verifiedPlan, isReservedAccount, demoBonusLimit, maxActiveLimit]);

  // Non-archived active (non-passive) offerings list in showcase order
  const nonArchivedOfferings = useMemo(
    () =>
      offerings.filter(
        (o) => (o.status as string)?.toUpperCase() !== "ARCHIVED" && !isPassiveOffering(o)
      ),
    [offerings]
  );

  // For LIVE accounts (!isReservedAccount), any offering beyond maxActiveLimit is PASSIVE and can ONLY be deleted
  const passiveOfferingIds = useMemo(() => {
    const set = new Set<string>();
    if (isReservedAccount) return set;
    nonArchivedOfferings.forEach((off, idx) => {
      if (idx >= maxActiveLimit) {
        set.add(off.id);
      }
    });
    return set;
  }, [isReservedAccount, nonArchivedOfferings, maxActiveLimit]);

  const passiveOverLimitCount = passiveOfferingIds.size;

  // Demo Account "+1 Limit" handler — strictly restricted to our demo accounts
  const handleDemoIncreaseLimit = async () => {
    if (!isReservedAccount) return;
    const nextBonus = Math.max(demoBonusLimit + 1, activeCount - basePlanLimit + 1);
    setDemoBonusLimit(nextBonus);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`mw_demo_extra_limit_${companyId}`, String(nextBonus));
    }
    setSuccessMessage(
      `Demo account limit increased by +1 (New capacity: ${basePlanLimit + nextBonus} offerings).`
    );
    setTimeout(() => setSuccessMessage(null), 4000);

    try {
      const targetComp =
        getCompanyById(companyId) || (getCompanyRecordSync(companyId) as unknown as CompanyEntity);
      if (targetComp) {
        (targetComp as any).demoExtraOfferingsLimit = nextBonus;
        saveCompany(targetComp as any);
      }
      await setDoc(
        doc(db, "companies", companyId),
        { demoExtraOfferingsLimit: nextBonus, updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch (err) {
      console.warn("[CompanyStudioOfferingsView] Demo extra limit persist note:", err);
    }
  };

  // Upgrade required modal states & Stripe direct checkout state
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState<string>("");
  const [selectedUpgradePlanCode, setSelectedUpgradePlanCode] = useState<"STARTER" | "GROWTH">("STARTER");
  const [selectedUpgradeBillingCycle, setSelectedUpgradeBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [isProcessingStripeUpgrade, setIsProcessingStripeUpgrade] = useState(false);

  // Keep default selected upgrade target higher than current plan
  useEffect(() => {
    if (verifiedPlan.code === "STARTER") {
      setSelectedUpgradePlanCode("GROWTH");
    } else if (verifiedPlan.code === "FREE") {
      setSelectedUpgradePlanCode("STARTER");
    }
  }, [verifiedPlan.code]);

  // Verify Stripe Checkout return parameters (?studio_upgrade_stripe=success|canceled&session_id=cs_...)
  useEffect(() => {
    if (typeof window === "undefined" || !companyId) return;
    const params = new URLSearchParams(window.location.search);
    const stripeStatus = params.get("studio_upgrade_stripe");
    const sessionId = params.get("session_id");
    const returnedCompanyId = params.get("company_id");

    if (!stripeStatus) return;
    if (returnedCompanyId && returnedCompanyId.toLowerCase() !== companyId.toLowerCase()) {
      return;
    }

    const cleanUrl = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("studio_upgrade_stripe");
      url.searchParams.delete("session_id");
      url.searchParams.delete("plan_code");
      url.searchParams.delete("billing_cycle");
      url.searchParams.delete("company_id");
      window.history.replaceState({}, document.title, url.pathname + url.search);
    };

    if (stripeStatus === "canceled") {
      cleanUrl();
      setErrorMessage(
        "Stripe payment was incomplete or canceled. Your company plan was NOT upgraded."
      );
      return;
    }

    if (stripeStatus === "success") {
      if (!sessionId) {
        cleanUrl();
        setErrorMessage(
          "Could not verify Stripe payment session (missing session_id). Plan was NOT upgraded."
        );
        return;
      }

      let isMounted = true;
      (async () => {
        setIsRefreshing(true);
        try {
          const verification = await verifyStudioPlanUpgradeStripeSession(sessionId);
          cleanUrl();

          if (!verification.verified || !verification.planCode) {
            if (isMounted) {
              setErrorMessage(
                verification.error ||
                  "Stripe payment could not be verified as PAID. Your company plan was NOT upgraded."
              );
            }
            return;
          }

          // Strictly verified as PAID by Stripe — now upgrade the company plan
          const upgradedPlanCode = verification.planCode;
          const upgradedCycle = verification.billingCycle || "MONTHLY";
          const intent = createSubscriptionIntent(companyId, upgradedPlanCode, upgradedCycle);
          await processPayment(intent.id, true, verification.sessionId || sessionId);

          const planObj = AVAILABLE_PLANS[upgradedPlanCode] || AVAILABLE_PLANS.STARTER;
          const isAnnual = upgradedCycle === "ANNUAL";
          const session = getCurrentAuthSession();

          await saveUserPlan({
            id: companyId,
            userId: session?.userId || (canonicalCompany as any)?.ownerUserId || companyId,
            userEmail:
              verification.customerEmail ||
              session?.email ||
              canonicalCompany?.officialEmail ||
              "",
            companyId,
            companyName:
              canonicalCompany?.displayName ||
              canonicalCompany?.legalName ||
              companyId,
            businessId: (canonicalCompany as any)?.businessId || companyId,
            planId: planObj.id,
            planCode: upgradedPlanCode,
            planName: planObj.name,
            billingCycle: upgradedCycle,
            amount:
              verification.amountTotal ||
              (isAnnual ? planObj.annualPrice ?? planObj.price * 12 : planObj.price),
            currency: verification.currency || planObj.currency || "USD",
            status: "ACTIVE",
            paymentMethod: "STRIPE",
            paymentReference: verification.sessionId || sessionId,
            purchasedAt: new Date().toISOString(),
            currentPeriodStart: new Date().toISOString(),
            currentPeriodEnd: new Date(
              Date.now() + (isAnnual ? 365 : 30) * 86400 * 1000
            ).toISOString(),
            features: planObj.features,
            limits: planObj.limits,
            isPaid: true,
            updatedAt: new Date().toISOString(),
          });

          if (isMounted) {
            setPlanRefreshTick((t) => t + 1);
            setIsUpgradeModalOpen(false);
            setSuccessMessage(
              `Stripe payment verified! Your plan has been upgraded to ${planObj.name} (${planObj.limits.maxCombinedOfferings} offerings capacity).`
            );
            if (onSaved) onSaved();
          }
        } catch (err: any) {
          cleanUrl();
          if (isMounted) {
            setErrorMessage(
              err?.message || "Failed to verify Stripe payment. Plan was NOT upgraded."
            );
          }
        } finally {
          if (isMounted) setIsRefreshing(false);
        }
      })();

      return () => {
        isMounted = false;
      };
    }
  }, [companyId]);

  // Direct Stripe Checkout redirect handler inside Upgrade Modal
  const handleStartStripeUpgrade = async () => {
    setErrorMessage(null);

    if (
      verifiedPlan.code === selectedUpgradePlanCode ||
      (verifiedPlan.code === "GROWTH" && selectedUpgradePlanCode === "STARTER")
    ) {
      setErrorMessage("Please select a higher plan tier than your current active plan.");
      return;
    }

    setIsProcessingStripeUpgrade(true);
    try {
      const session = getCurrentAuthSession();
      const compName =
        canonicalCompany?.displayName ||
        canonicalCompany?.legalName ||
        canonicalCompany?.brandName ||
        companyId;
      const email =
        session?.email ||
        canonicalCompany?.officialEmail ||
        (canonicalCompany as any)?.email ||
        undefined;

      const res = await createStudioPlanUpgradeStripeSession({
        companyId,
        companyName: compName,
        planCode: selectedUpgradePlanCode,
        billingCycle: selectedUpgradeBillingCycle,
        customerEmail: email,
      });

      if (!res.success || !res.url) {
        setErrorMessage(res.error || "Could not start Stripe Checkout session.");
        setIsProcessingStripeUpgrade(false);
        return;
      }

      // Redirect directly to Stripe Checkout (plan is NOT upgraded until return verification succeeds)
      window.location.href = res.url;
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to redirect to Stripe Checkout.");
      setIsProcessingStripeUpgrade(false);
    }
  };

  // Filtered offerings based on active tab
  const displayedOfferings = useMemo(() => {
    switch (activeTab) {
      case "PRODUCTS":
        return productsList;
      case "SERVICES":
        return servicesList;
      case "PASSIVE":
        return passiveList;
      case "ARCHIVED":
        return archivedList;
      case "ALL":
      default:
        return offerings.filter(
          (o) => (o.status as string)?.toUpperCase() !== "ARCHIVED" && !isPassiveOffering(o)
        );
    }
  }, [offerings, activeTab, productsList, servicesList, passiveList, archivedList]);

  // Drag and drop / reorder state
  const [draggedOfferingId, setDraggedOfferingId] = useState<string | null>(null);

  // Shift / slide offering position
  const handleMoveOffering = (offeringId: string, direction: "prev" | "next") => {
    if (passiveOfferingIds.has(offeringId)) {
      setErrorMessage("This offering is passive because it exceeds your current plan limit. It can only be deleted unless you upgrade your plan.");
      return;
    }
    const currentList = [...displayedOfferings];
    const currentIndex = currentList.findIndex((o) => o.id === offeringId);
    if (currentIndex === -1) return;

    const targetIndex = direction === "prev" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= currentList.length) return;

    const [movedItem] = currentList.splice(currentIndex, 1);
    currentList.splice(targetIndex, 0, movedItem);

    let fullList: CompanyOffering[];
    if (activeTab === "ALL") {
      fullList = currentList;
    } else {
      const set = new Set(currentList.map((o) => o.id));
      const others = offerings.filter((o) => !set.has(o.id));
      fullList = [...currentList, ...others];
    }

    const reorderedList = fullList.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));

    setOfferings(reorderedList);
    reorderOfferings(companyId, reorderedList);
    setSuccessMessage(`Order updated: "${movedItem.name}" moved ${direction === "prev" ? "forward" : "backward"}.`);
    setTimeout(() => setSuccessMessage(null), 3000);

    if (onSaved) onSaved();

    reorderOfferingsAsync(companyId, reorderedList).catch((err) => {
      console.warn("[CompanyStudioOfferingsView] Reorder async error:", err);
    });
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    if (passiveOfferingIds.has(id)) {
      e.preventDefault();
      return;
    }
    setDraggedOfferingId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedOfferingId || e.dataTransfer.getData("text/plain");
    setDraggedOfferingId(null);
    if (!sourceId || sourceId === targetId) return;
    if (passiveOfferingIds.has(sourceId) || passiveOfferingIds.has(targetId)) return;

    const currentList = [...displayedOfferings];
    const sourceIndex = currentList.findIndex((o) => o.id === sourceId);
    const targetIndex = currentList.findIndex((o) => o.id === targetId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const [movedItem] = currentList.splice(sourceIndex, 1);
    currentList.splice(targetIndex, 0, movedItem);

    let fullList: CompanyOffering[];
    if (activeTab === "ALL") {
      fullList = currentList;
    } else {
      const set = new Set(currentList.map((o) => o.id));
      const others = offerings.filter((o) => !set.has(o.id));
      fullList = [...currentList, ...others];
    }

    const reorderedList = fullList.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));

    setOfferings(reorderedList);
    reorderOfferings(companyId, reorderedList);
    setSuccessMessage(`Order updated: "${movedItem.name}" placed in new position.`);
    setTimeout(() => setSuccessMessage(null), 3000);

    if (onSaved) onSaved();

    reorderOfferingsAsync(companyId, reorderedList).catch((err) => {
      console.warn("[CompanyStudioOfferingsView] Reorder async error:", err);
    });
  };

  // Open creation wizard with strict plan enforcement:
  // - FREE plan: 0 offerings allowed, cannot upload products or services (must upgrade, or if demo account, increase demo limit)
  // - STARTER plan: max 6 offerings combined
  // - GROWTH plan: max 24 offerings combined
  const handleOpenCreateWizard = (type: "product" | "service") => {
    setErrorMessage(null);

    // Rule 1: Free plan with 0 limit cannot upload any offerings
    if (maxActiveLimit <= 0 && verifiedPlan.code === "FREE") {
      setUpgradeModalMessage(
        "Your company is currently active on the FREE INITIAL ACTIVATION plan. The Free tier does not include product or service publishing (0 offerings allowed). To upload and publish products or services in your catalog, please upgrade to AI-Native Starter (up to 6 offerings) or AI-Native Growth (up to 24 offerings)."
      );
      setIsUpgradeModalOpen(true);
      return;
    }

    // Rule 2: Active limit reached -> automatically add as Passive (Link-Only) if passive quota remains
    if (activeCount >= maxActiveLimit) {
      if (passiveCount < maxPassiveLimit) {
        setWizardType(type);
        setWizardPassiveMode(true);
        setEditingOffering(null);
        setIsWizardOpen(true);
        return;
      }

      setUpgradeModalMessage(
        `You have reached both your active limit (${maxActiveLimit}) and passive product limit (${maxPassiveLimit}) for the ${verifiedPlan.name} plan. Please upgrade your company plan to add more.`
      );
      setIsUpgradeModalOpen(true);
      return;
    }

    setWizardType(type);
    setWizardPassiveMode(false);
    setEditingOffering(null);
    setIsWizardOpen(true);
  };

  // Open edit wizard
  const handleEditOffering = (offering: CompanyOffering) => {
    if (passiveOfferingIds.has(offering.id)) {
      setErrorMessage(
        "This offering is passive because your current plan does not allow this many offerings. You can only delete it or upgrade your plan."
      );
      return;
    }
    setEditingOffering(offering);
    setWizardType(offering.type as "product" | "service");
    setWizardPassiveMode(isPassiveOffering(offering));
    setIsWizardOpen(true);
  };

  // Handle Save from wizard (Fast optimistic UI update + background Firebase sync + duplicate prevention)
  const handleSaveOfferingFromWizard = async (savedOffering: CompanyOffering) => {
    const normName = (savedOffering.name || "").trim().toLowerCase().replace(/\s+/g, " ");
    const lockKey = `${savedOffering.type || "product"}:${normName || savedOffering.id}`;

    // 0. Prevent double-click / concurrent duplicate submissions for the same offering
    if (savingOfferingLockRef.current.has(lockKey)) {
      return;
    }
    savingOfferingLockRef.current.add(lockKey);

    try {
      // Deduplicate against existing non-archived offerings with the exact same name & type
      const currentPool = [...offerings, ...getCompanyOfferings(companyId)];
      const existingSameName = currentPool.find((o) => {
        if (!o || !o.id) return false;
        if (String(o.status || "").toUpperCase() === "ARCHIVED") return false;
        if (o.id === savedOffering.id) return false;
        const oNormName = (o.name || "").trim().toLowerCase().replace(/\s+/g, " ");
        return Boolean(normName && oNormName === normName && (o.type || "product") === (savedOffering.type || "product"));
      });

      const canonicalToSave: CompanyOffering = existingSameName
        ? {
            ...savedOffering,
            id: existingSameName.id,
            offeringId: existingSameName.id,
            digitalId: existingSameName.digitalId || savedOffering.digitalId,
            createdAt: existingSameName.createdAt || savedOffering.createdAt,
          }
        : savedOffering;

      // 1. Instantly update synchronous state & cache without firing premature un-uploaded Firestore write
      saveCanonicalOffering(canonicalToSave, { skipFirestorePersist: true });
      const immediateList = getCompanyOfferings(companyId);
      if (immediateList && immediateList.length > 0) {
        setOfferings(immediateList);
      }
      setSuccessMessage(
        existingSameName
          ? `Offering "${canonicalToSave.name}" already existed and was updated instead of creating a duplicate.`
          : `Offering "${canonicalToSave.name}" saved successfully.`
      );
      setTimeout(() => setSuccessMessage(null), 3500);
      if (onSaved) onSaved();

      // 2. Perform Firebase Storage upload & 1MB-safe Firestore persistence
      const result = await saveCanonicalOfferingAsync(canonicalToSave);
      if (!result.success) {
        console.warn("[CompanyStudioOfferingsView] Save warning:", result.error);
      } else {
        const freshList = getCompanyOfferings(companyId);
        if (freshList && freshList.length > 0) {
          setOfferings(freshList);
        }
      }
      // Background reload without blocking UI
      reloadOfferings().catch(() => {});
    } catch (err: any) {
      console.error("[CompanyStudioOfferingsView] Save offering error:", err);
      setErrorMessage(err?.message || "Failed to save offering to Firebase.");
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      savingOfferingLockRef.current.delete(lockKey);
    }
  };

  // 1-Click Regional 3-Tier Syndication (Single Record -> YACHT ID / GO·CHARTER / CO·BROKERAGE)
  const handleToggleRegionalChannel = (
    offeringId: string,
    channel: "charter" | "brokerage",
    brokerageVisibility?: "PUBLIC" | "BROKER_NETWORK"
  ) => {
    const target = offerings.find((o) => o.id === offeringId);
    if (!target) return;

    const existingCities = Array.isArray(target.sectorCities) ? [...target.sectorCities] : [];
    let updated: CompanyOffering = { ...target };

    if (channel === "charter") {
      const nextEnabled = !target.charterEnabled;
      updated.charterEnabled = nextEnabled;
      if (nextEnabled && !existingCities.includes("charter")) {
        existingCities.push("charter");
      }
      updated.sectorCities = existingCities;
      setSuccessMessage(
        nextEnabled
          ? `"${target.name}" 1-click synced to GO·CHARTER & CHARTER.CITY using the same OKF record.`
          : `"${target.name}" removed from GO·CHARTER showcase (YACHT ID passport remains intact).`
      );
    } else {
      const nextEnabled = brokerageVisibility ? true : !target.brokerageEnabled;
      updated.brokerageEnabled = nextEnabled;
      updated.brokerageVisibility = brokerageVisibility || target.brokerageVisibility || "PUBLIC";
      if (nextEnabled && !existingCities.includes("yachtsales")) {
        existingCities.push("yachtsales");
      }
      updated.sectorCities = existingCities;
      setSuccessMessage(
        nextEnabled
          ? `"${target.name}" 1-click synced to CO·BROKERAGE (${updated.brokerageVisibility === "BROKER_NETWORK" ? "Broker MLS Network" : "Public"}) & YACHTSALES.CITY.`
          : `"${target.name}" removed from CO·BROKERAGE portfolio (YACHT ID passport remains intact).`
      );
    }

    saveCanonicalOffering(updated);
    saveCanonicalOfferingAsync(updated).catch(() => {});
    setOfferings(getCompanyOfferings(companyId));
    setTimeout(() => setSuccessMessage(null), 4000);
    if (onSaved) onSaved();
  };

  // Change Offering Status (Active / Passive Link-Only / Draft / Archive / Publish)
  const handleStatusChange = (offeringId: string, newStatus: "ACTIVE" | "PASSIVE" | "DRAFT" | "ARCHIVED") => {
    if (passiveOfferingIds.has(offeringId)) {
      setErrorMessage(
        "This offering is passive because it exceeds your current plan capacity. Only deletion is allowed unless you upgrade your plan."
      );
      return;
    }
    if (newStatus === "PASSIVE") {
      const target = offerings.find((o) => o.id === offeringId);
      if (!target) return;
      if (!isPassiveOffering(target) && passiveCount >= maxPassiveLimit) {
        setErrorMessage(`Passive product limit (${maxPassiveLimit}) reached for your current plan.`);
        setTimeout(() => setErrorMessage(null), 5000);
        return;
      }
      const updatedPassive: CompanyOffering = {
        ...target,
        status: "PASSIVE",
        isPassiveOnly: true,
        publishState: "PUBLISHED",
      };
      saveCanonicalOffering(updatedPassive);
      saveCanonicalOfferingAsync(updatedPassive).catch(() => {});
      setOfferings(getCompanyOfferings(companyId));
      setSuccessMessage(`"${target.name}" moved to Inventory URL. It is hidden on your company page and accessible only via its copied URL.`);
      setTimeout(() => setSuccessMessage(null), 4000);
      if (onSaved) onSaved();
      return;
    }
    if (newStatus === "ARCHIVED") {
      const res = archiveOffering(companyId, offeringId);
      if (!res.success) {
        setErrorMessage(res.error || "Failed to archive offering.");
        setTimeout(() => setErrorMessage(null), 4000);
        return;
      }
      setOfferings(getCompanyOfferings(companyId));
      setSuccessMessage("Offering moved to Archive.");
      setTimeout(() => setSuccessMessage(null), 3000);
      if (onSaved) onSaved();
      return;
    }

    if (newStatus === "ACTIVE") {
      const target = offerings.find((o) => o.id === offeringId);
      if (target && isPassiveOffering(target) && activeCount >= maxActiveLimit && !isReservedAccount) {
        // Active quota is full -> open Swap modal so user selects an active product to move to Passive
        setSwapTargetPassiveOffering(target);
        setSelectedSwapActiveId(activeOfferings[0]?.id || "");
        return;
      }
      if (target && isPassiveOffering(target)) {
        const updatedActive: CompanyOffering = {
          ...target,
          status: "ACTIVE",
          isPassiveOnly: false,
          publishState: "PUBLISHED",
        };
        saveCanonicalOffering(updatedActive);
        saveCanonicalOfferingAsync(updatedActive).catch(() => {});
        setOfferings(getCompanyOfferings(companyId));
        setSuccessMessage(`"${target.name}" is now ACTIVE and visible on your public company page.`);
        setTimeout(() => setSuccessMessage(null), 3500);
        if (onSaved) onSaved();
        return;
      }
      const res = publishOffering(companyId, offeringId);
      if (!res.success) {
        setErrorMessage(res.error || "Cannot activate offering.");
        setTimeout(() => setErrorMessage(null), 5000);
        return;
      }
      setOfferings(getCompanyOfferings(companyId));
      setSuccessMessage("Offering published & live on canonical URL.");
      setTimeout(() => setSuccessMessage(null), 3000);
      if (onSaved) onSaved();
      return;
    }

    // Setting to DRAFT
    const target = offerings.find((o) => o.id === offeringId);
    if (target) {
      saveCanonicalOffering({ ...target, status: "DRAFT", publishState: "DRAFT" });
      setOfferings(getCompanyOfferings(companyId));
      setSuccessMessage("Offering status set to DRAFT.");
      setTimeout(() => setSuccessMessage(null), 3000);
      if (onSaved) onSaved();
    }
  };

  // Delete Offering Modal Trigger
  const handleDeleteOffering = (offeringId: string) => {
    const target =
      offerings.find((o) => o.id === offeringId || o.slug === offeringId || (o as any).offeringId === offeringId) ||
      getCompanyOfferings(companyId).find((o) => o.id === offeringId || o.slug === offeringId || (o as any).offeringId === offeringId);

    if (target) {
      setOfferingToDelete(target);
    } else {
      setOfferingToDelete({ id: offeringId, companyId, name: "Offering", type: "product" } as any);
    }
  };

  const handleConfirmDelete = async () => {
    if (!offeringToDelete) return;
    const target = offeringToDelete;
    const targetKeys = [target.id, target.slug, (target as any).offeringId].filter(Boolean);

    // 1. Immediately remove from local state & close modal for 0ms zero-latency UI response
    setOfferings((prev) =>
      prev.filter((o) => !targetKeys.includes(o.id) && !targetKeys.includes(o.slug) && !targetKeys.includes((o as any).offeringId))
    );
    setOfferingToDelete(null);

    try {
      // 2. Single authoritative permanent deletion across all Firestore subcollections, company doc (+ tombstone), and local caches
      await deleteOfferingAsync(companyId, target.id, target);
      setSuccessMessage(`Offering "${target.name}" and all associated files permanently deleted from database.`);
      setTimeout(() => setSuccessMessage(null), 3500);
      if (onSaved) onSaved();

      // 3. Background verification reload
      await reloadOfferings(companyId);
    } catch (err: any) {
      console.error("[CompanyStudioOfferingsView] Deletion error:", err);
      setErrorMessage(`Deletion failed: ${err?.message || "Unknown error"}`);
      setTimeout(() => setErrorMessage(null), 4000);
    }
  };

  // Toggle Capability
  const toggleCapability = (cap: string) => {
    const updatedCaps = capabilities.includes(cap)
      ? capabilities.filter((c) => c !== cap)
      : [...capabilities, cap];

    setCapabilities(updatedCaps);
    if (canonicalCompany) {
      updateCompanyCapabilities(canonicalCompany as any, updatedCaps);
      const compUpdated = {
        ...canonicalCompany,
        capabilities: updatedCaps,
      };
      saveCompany(compUpdated as any);
    }
  };

  return (
    <div className="space-y-6 font-sans" id="module-offerings-view">
      {/* 4-Question Information Architecture Banner */}
      <div className="bg-white border border-line rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-royal/10 text-royal uppercase tracking-wider">
              04 — OFFERINGS
            </span>
            <span className="text-xs font-bold text-graphite uppercase tracking-wider">
              Commercial Products, Services & AI Advisors
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => reloadOfferings()}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-bold bg-white text-royal border border-royal/30 hover:bg-royal/5 transition cursor-pointer shadow-2xs disabled:opacity-50"
              title="Firebase Direct Cloud Sync"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-royal" : ""}`} />
              <span>{isRefreshing ? "SYNCHRONIZING..." : "REFRESH FROM FIREBASE"}</span>
            </button>
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-graphite border border-line">
              {offerings.length} TOTAL OFFERINGS
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-canvas border border-line/60 space-y-1">
            <div className="font-bold text-graphite uppercase tracking-wider text-[10px]">
              WHAT IS THIS?
            </div>
            <p className="text-stone leading-relaxed">
              Your company's published commercial solutions across physical products, operational services, and capabilities.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-canvas border border-line/60 space-y-1">
            <div className="font-bold text-graphite uppercase tracking-wider text-[10px]">
              WHAT DO I NEED TO PROVIDE?
            </div>
            <p className="text-stone leading-relaxed">
              Upload datasheets, certificates or manuals. AI extracts specifications, certifications, and grounds the Offering AI Advisor.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-canvas border border-line/60 space-y-1">
            <div className="font-bold text-graphite uppercase tracking-wider text-[10px]">
              WHAT IS ALREADY READY?
            </div>
            <p className="text-stone leading-relaxed">
              Dedicated Offering AI Advisor generated for every grounded offering without manual prompt engineering.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-canvas border border-line/60 space-y-1">
            <div className="font-bold text-graphite uppercase tracking-wider text-[10px]">
              WHAT WILL THIS CHANGE?
            </div>
            <p className="text-stone leading-relaxed">
              Live public product experience, instant specification downloads, and sealed commercial B2B RFQ routing.
            </p>
          </div>
        </div>
      </div>

      {/* Messages */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-700 font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Section 1: Active & Passive Offerings Usage Meter */}
      <OfferingLimitUsageBar
        activeCount={activeCount}
        maxLimit={maxActiveLimit}
        passiveCount={passiveCount}
        maxPassiveLimit={maxPassiveLimit}
        totalProductsCount={productsList.length}
        totalServicesCount={servicesList.length}
        archivedCount={archivedList.length}
        isReservedAccount={isReservedAccount}
        planCode={verifiedPlan.code}
        planName={verifiedPlan.name}
        passiveOverLimitCount={passiveOverLimitCount}
        onDemoIncreaseLimit={isReservedAccount ? handleDemoIncreaseLimit : undefined}
        onUpgradeClick={() => {
          setUpgradeModalMessage(
            verifiedPlan.code === "FREE"
              ? "Your company is currently active on the FREE INITIAL ACTIVATION plan. The Free tier does not include product or service publishing (0 offerings allowed). Select a plan below to upgrade directly via Stripe Checkout."
              : `Your company has reached the maximum allowed limit of ${maxActiveLimit} offerings for the ${verifiedPlan.name} plan. Select a higher plan below to upgrade directly via Stripe Checkout.`
          );
          setIsUpgradeModalOpen(true);
        }}
      />

      {/* Navigation Tabs & Primary Create Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-line pb-3">
        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="tab-offerings-all"
            onClick={() => setActiveTab("ALL")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "ALL"
                ? "bg-royal text-white shadow-2xs"
                : "bg-white text-stone hover:bg-slate-50 hover:text-graphite border border-line"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>All Offerings</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/20">
              {offerings.filter((o) => (o.status as string)?.toUpperCase() !== "ARCHIVED" && !isPassiveOffering(o)).length}
            </span>
          </button>

          <button
            type="button"
            id="tab-offerings-products"
            onClick={() => setActiveTab("PRODUCTS")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "PRODUCTS"
                ? "bg-royal text-white shadow-2xs"
                : "bg-white text-stone hover:bg-slate-50 hover:text-graphite border border-line"
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Products</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/20">
              {productsList.length}
            </span>
          </button>

          <button
            type="button"
            id="tab-offerings-services"
            onClick={() => setActiveTab("SERVICES")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "SERVICES"
                ? "bg-royal text-white shadow-2xs"
                : "bg-white text-stone hover:bg-slate-50 hover:text-graphite border border-line"
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Services</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/20">
              {servicesList.length}
            </span>
          </button>

          <button
            type="button"
            id="tab-offerings-passive"
            onClick={() => setActiveTab("PASSIVE")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "PASSIVE"
                ? "bg-indigo-600 text-white shadow-2xs"
                : "bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Inventory URL</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/20">
              {passiveList.length}/{maxPassiveLimit}
            </span>
          </button>

          <button
            type="button"
            id="tab-offerings-capabilities"
            onClick={() => setActiveTab("CAPABILITIES")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "CAPABILITIES"
                ? "bg-royal text-white shadow-2xs"
                : "bg-white text-stone hover:bg-slate-50 hover:text-graphite border border-line"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Core Capabilities</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/20">
              {capabilities.length}
            </span>
          </button>

          <button
            type="button"
            id="tab-offerings-archived"
            onClick={() => setActiveTab("ARCHIVED")}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === "ARCHIVED"
                ? "bg-slate-900 text-white shadow-2xs"
                : "bg-white text-stone hover:bg-slate-50 hover:text-graphite border border-line"
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Archived</span>
            <span className="text-[10px] font-mono">({archivedList.length})</span>
          </button>
        </div>

        {/* Action Buttons: Add Product / Add Service (auto-passive when active quota is full) */}
        {activeTab !== "CAPABILITIES" && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-add-product"
              onClick={() => handleOpenCreateWizard("product")}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-royal hover:bg-royal/90 text-white text-xs font-bold shadow-2xs transition uppercase tracking-wider cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>

            <button
              type="button"
              id="btn-add-service"
              onClick={() => handleOpenCreateWizard("service")}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold shadow-2xs transition uppercase tracking-wider cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Service</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Tab Content */}
      {activeTab === "CAPABILITIES" ? (
        /* Core Capabilities Matrix */
        <div className="rounded-2xl border border-line bg-white p-6 shadow-xs space-y-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold text-royal uppercase">
              <span>ENTERPRISE CAPABILITIES</span>
            </div>
            <h3 className="text-base font-extrabold text-graphite tracking-tight uppercase">
              Sector Capabilities Taxonomy
            </h3>
            <p className="text-xs text-stone">
              Select verified organizational capabilities. Core capabilities remain outside the 12-active product/service limit.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-2">
            {CANONICAL_CAPABILITIES_TAXONOMY.map((cap) => {
              const isSelected = capabilities.includes(cap);
              return (
                <div
                  key={cap}
                  onClick={() => toggleCapability(cap)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 select-none ${
                    isSelected
                      ? "border-royal bg-royal/10 text-royal shadow-2xs"
                      : "border-line bg-canvas hover:border-slate-300 text-stone hover:text-graphite"
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wider">{cap}</span>
                  {isSelected ? (
                    <CheckCircle2 className="w-4 h-4 text-royal shrink-0" />
                  ) : (
                    <div className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Products / Services List */
        <div className="space-y-4">
          {displayedOfferings.length > 0 ? (
            <>
              {/* Visual Reordering Info Bar */}
              <div className="rounded-xl border border-line bg-canvas/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-royal/10 text-royal flex items-center justify-center shrink-0">
                    <ArrowUpDown className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-graphite font-sans">
                      Showcase Order:
                    </span>{" "}
                    <span className="text-stone font-sans">
                      Use the <strong>[Move Left]</strong> and <strong>[Move Right]</strong> controls on each card or drag and drop to set the showcase order on your public company profile.
                    </span>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono font-bold text-royal bg-royal/10 border border-royal/20 px-2.5 py-1 rounded-md shrink-0 uppercase tracking-wider">
                  Synced with Company Profile
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {displayedOfferings.filter((o) => Boolean(o && o.id)).map((offering, idx) => (
                  <ErrorBoundary key={offering.id}>
                    <OfferingCardItem
                      offering={offering}
                      orderIndex={idx + 1}
                      totalCount={displayedOfferings.length}
                      isFirst={idx === 0}
                      isLast={idx === displayedOfferings.length - 1}
                      onMovePrev={() => handleMoveOffering(offering.id, "prev")}
                      onMoveNext={() => handleMoveOffering(offering.id, "next")}
                      onDragStart={handleDragStart}
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      isDragging={draggedOfferingId === offering.id}
                      isPassiveByPlanLimit={passiveOfferingIds.has(offering.id)}
                      maxPlanLimit={maxActiveLimit}
                      planName={verifiedPlan.name}
                      onUpgradePlan={() => setIsUpgradeModalOpen(true)}
                      onEdit={handleEditOffering}
                      onViewLive={(off) => {
                        if (passiveOfferingIds.has(off.id)) return;
                        setLivePreviewOffering(off);
                      }}
                      onManageBlueprint={(off) => {
                        if (passiveOfferingIds.has(off.id)) return;
                        setBlueprintModalOffering(off);
                      }}
                      onStatusChange={handleStatusChange}
                      onToggleRegionalChannel={handleToggleRegionalChannel}
                      onDelete={handleDeleteOffering}
                    />
                  </ErrorBoundary>
                ))}
              </div>
            </>
          ) : (
            <div className="py-16 text-center rounded-2xl border-2 border-dashed border-line bg-white space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-royal/10 text-royal flex items-center justify-center mx-auto shadow-2xs">
                <Package className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h4 className="text-base font-extrabold text-graphite uppercase">
                  No {activeTab.toLowerCase()} Found
                </h4>
                <p className="text-xs text-stone">
                  {activeTab === "ARCHIVED"
                    ? "No archived offerings. Active and draft offerings can be archived to free up catalog capacity."
                    : "Create an offering from documents or datasheets with AI extraction."}
                </p>
              </div>
              {activeTab !== "ARCHIVED" && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleOpenCreateWizard(activeTab === "SERVICES" ? "service" : "product")}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-royal hover:bg-royal/90 text-white text-xs font-bold shadow-md transition uppercase tracking-wider cursor-pointer"
                  >
                    <Cpu className="w-4 h-4" />
                    <span>Create with AI Ingestion</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Creation & Editing Wizard Modal */}
      {isWizardOpen && (
        <OfferingCreationWizardModal
          isOpen={isWizardOpen}
          onClose={() => {
            setIsWizardOpen(false);
            setWizardPassiveMode(false);
            setEditingOffering(null);
          }}
          onSaveOffering={handleSaveOfferingFromWizard}
          companyId={companyId}
          companyName={canonicalCompany?.displayName || canonicalCompany?.legalName || canonicalCompany?.brandName || "MarineWorld Enterprise"}
          initialType={wizardType}
          initialOffering={editingOffering}
          activeOfferingsCount={activeCount}
          maxActiveLimit={maxActiveLimit}
          passiveOfferingsCount={passiveCount}
          maxPassiveLimit={maxPassiveLimit}
          initialPassiveMode={wizardPassiveMode}
          isReservedCompany={isReservedAccount}
        />
      )}

      {/* Dedicated Add / Manage Product Blueprint Modal */}
      {blueprintModalOffering && (
        <AddProductBlueprintModal
          isOpen={Boolean(blueprintModalOffering)}
          offering={blueprintModalOffering}
          onClose={() => setBlueprintModalOffering(null)}
          onSaved={(updated) => {
            setOfferings((prev) =>
              prev.map((o) => (o.id === updated.id ? updated : o))
            );
            setSuccessMessage(`3D Blueprint & Schematics saved for "${updated.name}".`);
            if (onSaved) onSaved();
          }}
        />
      )}

      {/* Live Public Offering Modal (For instant testing and live verification) */}
      {livePreviewOffering && canonicalCompany && (
        <ProductExperienceModal
          offering={livePreviewOffering}
          company={canonicalCompany as unknown as CompanyProfile}
          allOfferings={offerings}
          onClose={() => setLivePreviewOffering(null)}
          onSelectOffering={(off) => setLivePreviewOffering(off)}
        />
      )}

      {/* Delete Offering Confirmation Modal Popup */}
      <DeleteOfferingConfirmationModal
        isOpen={Boolean(offeringToDelete)}
        offeringName={offeringToDelete?.name}
        offeringType={offeringToDelete?.type}
        offeringCode={offeringToDelete?.code || (offeringToDelete as any)?.sku}
        onClose={() => setOfferingToDelete(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Swap Active -> Passive Modal (when activating a passive product while active quota is full) */}
      {swapTargetPassiveOffering && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans animate-in fade-in duration-200">
          <div className="bg-white border border-line rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-line bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-indigo-600">
                  ACTIVE LIMIT FULL ({activeCount}/{maxActiveLimit})
                </div>
                <h3 className="text-base font-extrabold text-graphite mt-0.5">
                  Select an Active Product to Move to Inventory URL
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSwapTargetPassiveOffering(null);
                  setSelectedSwapActiveId("");
                }}
                className="p-1.5 rounded-lg text-stone hover:text-graphite hover:bg-slate-200/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                To activate <strong>&ldquo;{swapTargetPassiveOffering.name}&rdquo;</strong> on your public company page, choose one currently active item below to switch to <strong>Inventory URL</strong>:
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {activeOfferings.map((item) => {
                  const isPicked = selectedSwapActiveId === item.id;
                  return (
                    <label
                      key={item.id}
                      onClick={() => setSelectedSwapActiveId(item.id)}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                        isPicked
                          ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600/30"
                          : "border-line bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="radio"
                          name="swap-active-offering"
                          checked={isPicked}
                          onChange={() => setSelectedSwapActiveId(item.id)}
                          className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-graphite truncate">{item.name}</div>
                          <div className="text-[11px] text-stone truncate">
                            {item.category} {item.sku ? `• SKU: ${item.sku}` : ""}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                        ACTIVE
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-line bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSwapTargetPassiveOffering(null);
                  setSelectedSwapActiveId("");
                }}
                className="px-4 py-2 rounded-xl border border-line bg-white text-stone hover:text-graphite text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedSwapActiveId}
                onClick={() => {
                  const activeToDemote = activeOfferings.find((o) => o.id === selectedSwapActiveId);
                  if (!activeToDemote || !swapTargetPassiveOffering) return;

                  const demotedPassive: CompanyOffering = {
                    ...activeToDemote,
                    status: "PASSIVE",
                    isPassiveOnly: true,
                    publishState: "PUBLISHED",
                  };
                  const promotedActive: CompanyOffering = {
                    ...swapTargetPassiveOffering,
                    status: "ACTIVE",
                    isPassiveOnly: false,
                    publishState: "PUBLISHED",
                  };

                  saveCanonicalOffering(demotedPassive);
                  saveCanonicalOffering(promotedActive);
                  saveCanonicalOfferingAsync(demotedPassive).catch(() => {});
                  saveCanonicalOfferingAsync(promotedActive).catch(() => {});

                  setOfferings(getCompanyOfferings(companyId));
                  setSuccessMessage(
                    `Swapped: "${promotedActive.name}" is now ACTIVE and "${demotedPassive.name}" moved to Inventory URL.`
                  );
                  setTimeout(() => setSuccessMessage(null), 4500);
                  setSwapTargetPassiveOffering(null);
                  setSelectedSwapActiveId("");
                  if (onSaved) onSaved();
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs transition"
              >
                Swap &amp; Activate Product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Institutional Plan Upgrade Required Modal */}
      {isUpgradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center shrink-0">
                  <Layers className="w-6 h-6 text-slate-900" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-[0.14em] block">
                    PUBLISHING ACCESS &amp; PLAN UPGRADE
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tracking-tight">
                    Publish your products &amp; services
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Select a higher plan to upgrade directly via Stripe Checkout. Your plan is upgraded only after payment verification.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUpgradeModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current Plan Box */}
            <div className="px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>CURRENT ACTIVE PLAN (PASSIVE FOR UPGRADE)</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200/80 text-slate-800">
                  {verifiedPlan.code === "FREE" ? "Free Initial Activation" : verifiedPlan.name}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                {verifiedPlan.code === "FREE"
                  ? "Product and service publishing is not included in the Free plan (0 offerings allowed)."
                  : upgradeModalMessage || `Your current plan includes up to ${basePlanLimit} published offerings.`}
              </p>
            </div>

            {/* Demo Account +1 Limit Section (Strictly visible ONLY for our demo accounts) */}
            {isReservedAccount && (
              <div className="px-5 py-4 rounded-2xl bg-indigo-50/90 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-mono font-bold text-indigo-800 uppercase tracking-wider">
                    DEMO ACCOUNT PRIVILEGE
                  </div>
                  <p className="text-xs text-indigo-900/80">
                    This is an internal demo/reserved account. You can increase the product/service limit by +1 immediately without Stripe payment.
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-modal-demo-increase-limit"
                  onClick={() => {
                    handleDemoIncreaseLimit();
                    setIsUpgradeModalOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-mono font-bold uppercase tracking-wider shadow-xs transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>DEMO LIMIT (+1)</span>
                </button>
              </div>
            )}

            {/* Billing Interval Selector */}
            <div className="flex items-center justify-between gap-3 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setSelectedUpgradeBillingCycle("MONTHLY")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  selectedUpgradeBillingCycle === "MONTHLY"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setSelectedUpgradeBillingCycle("ANNUAL")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  selectedUpgradeBillingCycle === "ANNUAL"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>Annual Billing</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-mono">
                  2 MONTHS FREE
                </span>
              </button>
            </div>

            {/* Plan comparison cards (Current/old plan is passive & disabled; higher plans are selectable) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* FREE Card — Always passive/disabled in upgrade modal */}
              <div
                aria-disabled="true"
                className="p-4 rounded-2xl border border-slate-200 bg-slate-100/80 opacity-60 select-none cursor-not-allowed flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-600 uppercase">
                      Free Activation
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-slate-200 text-slate-700 uppercase">
                      {verifiedPlan.code === "FREE" ? "CURRENT PLAN" : "PREVIOUS PLAN"}
                    </span>
                  </div>
                  <div translate="no" className="notranslate flex items-baseline gap-1.5 pb-3 border-b border-slate-200">
                    <span className="text-2xl font-extrabold text-slate-600 tracking-tight leading-none">
                      $0
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded">
                      USD
                    </span>
                    <span className="text-xs text-slate-500 font-medium">/ mo</span>
                  </div>
                  <div className="flex items-start gap-2 pt-0.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-500">
                      0 published offerings allowed
                    </div>
                  </div>
                </div>
                <div className="pt-2">
                  <span className="w-full py-1.5 px-2.5 rounded-lg bg-slate-200 text-slate-600 text-[10px] font-mono font-bold uppercase tracking-wider block text-center">
                    {verifiedPlan.code === "FREE" ? "CURRENT PLAN (PASSIVE)" : "PASSIVE"}
                  </span>
                </div>
              </div>

              {/* STARTER Card — Passive if user is already on STARTER or GROWTH; selectable if on FREE */}
              {(() => {
                const isCurrentOrLower =
                  verifiedPlan.code === "STARTER" ||
                  verifiedPlan.code === "GROWTH" ||
                  verifiedPlan.code === "ENTERPRISE";
                const isSelected = !isCurrentOrLower && selectedUpgradePlanCode === "STARTER";
                const priceDisplay = selectedUpgradeBillingCycle === "ANNUAL" ? "$2,990" : "$299";
                const periodDisplay = selectedUpgradeBillingCycle === "ANNUAL" ? "/ year" : "/ month";

                return (
                  <div
                    onClick={() => {
                      if (!isCurrentOrLower) setSelectedUpgradePlanCode("STARTER");
                    }}
                    aria-disabled={isCurrentOrLower}
                    className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${
                      isCurrentOrLower
                        ? "border-slate-200 bg-slate-100/80 opacity-65 select-none cursor-not-allowed"
                        : isSelected
                        ? "border-[#0B2559] ring-2 ring-[#0B2559]/15 bg-blue-50/20 cursor-pointer shadow-sm"
                        : "border-slate-300 hover:border-slate-400 bg-white cursor-pointer"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span translate="no" className="notranslate text-sm font-bold text-slate-900">
                          AI-Native Starter
                        </span>
                        {verifiedPlan.code === "STARTER" ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-slate-200 text-slate-700 uppercase">
                            CURRENT PLAN
                          </span>
                        ) : isCurrentOrLower ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-slate-200 text-slate-600 uppercase">
                            PREVIOUS
                          </span>
                        ) : isSelected ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#0B2559] text-white uppercase">
                            SELECTED
                          </span>
                        ) : null}
                      </div>
                      <div
                        key={`upgrade-starter-price-${selectedUpgradeBillingCycle}`}
                        translate="no"
                        className="notranslate flex items-baseline gap-1.5 pb-3 border-b border-slate-100"
                      >
                        <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-none">
                          {priceDisplay}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                          USD
                        </span>
                        <span className="text-xs text-slate-500 font-medium">
                          {periodDisplay}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 pt-0.5">
                        <div className="w-4 h-4 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 leading-snug">
                            Up to 6 offerings
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Products &amp; services combined.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="pt-2">
                      <span
                        className={`w-full py-1.5 px-2.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider block text-center ${
                          isCurrentOrLower
                            ? "bg-slate-200 text-slate-600"
                            : isSelected
                            ? "bg-[#0B2559] text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {verifiedPlan.code === "STARTER"
                          ? "CURRENT PLAN (PASSIVE)"
                          : isCurrentOrLower
                          ? "PASSIVE"
                          : isSelected
                          ? "SELECTED FOR UPGRADE"
                          : "SELECT STARTER"}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* GROWTH Card — Passive if user is already on GROWTH; selectable otherwise */}
              {(() => {
                const isCurrentOrLower =
                  verifiedPlan.code === "GROWTH" || verifiedPlan.code === "ENTERPRISE";
                const isSelected = !isCurrentOrLower && selectedUpgradePlanCode === "GROWTH";
                const priceDisplay = selectedUpgradeBillingCycle === "ANNUAL" ? "$8,990" : "$899";
                const periodDisplay = selectedUpgradeBillingCycle === "ANNUAL" ? "/ year" : "/ month";

                return (
                  <div
                    onClick={() => {
                      if (!isCurrentOrLower) setSelectedUpgradePlanCode("GROWTH");
                    }}
                    aria-disabled={isCurrentOrLower}
                    className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${
                      isCurrentOrLower
                        ? "border-slate-200 bg-slate-100/80 opacity-65 select-none cursor-not-allowed"
                        : isSelected
                        ? "border-[#0B2559] ring-2 ring-[#0B2559]/15 bg-blue-50/20 cursor-pointer shadow-sm"
                        : "border-slate-300 hover:border-slate-400 bg-white cursor-pointer"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span translate="no" className="notranslate text-sm font-bold text-slate-900">
                          AI-Native Growth
                        </span>
                        {verifiedPlan.code === "GROWTH" ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-slate-200 text-slate-700 uppercase">
                            CURRENT PLAN
                          </span>
                        ) : isSelected ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#0B2559] text-white uppercase">
                            SELECTED
                          </span>
                        ) : null}
                      </div>
                      <div
                        key={`upgrade-growth-price-${selectedUpgradeBillingCycle}`}
                        translate="no"
                        className="notranslate flex items-baseline gap-1.5 pb-3 border-b border-slate-100"
                      >
                        <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-none">
                          {priceDisplay}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                          USD
                        </span>
                        <span className="text-xs text-slate-500 font-medium">
                          {periodDisplay}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 pt-0.5">
                        <div className="w-4 h-4 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 leading-snug">
                            Up to 24 offerings
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Products &amp; services combined.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="pt-2">
                      <span
                        className={`w-full py-1.5 px-2.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider block text-center ${
                          isCurrentOrLower
                            ? "bg-slate-200 text-slate-600"
                            : isSelected
                            ? "bg-[#0B2559] text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {verifiedPlan.code === "GROWTH"
                          ? "CURRENT PLAN (PASSIVE)"
                          : isSelected
                          ? "SELECTED FOR UPGRADE"
                          : "SELECT GROWTH"}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Info Notice */}
            <div className="flex items-center gap-2.5 text-xs text-slate-500 pb-4 border-b border-slate-100">
              <Info className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                You will be redirected directly to Stripe Checkout. If payment is canceled or unverified, your plan will remain unchanged.
              </span>
            </div>

            {/* Footer Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsUpgradeModalOpen(false)}
                disabled={isProcessingStripeUpgrade}
                className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Not now
              </button>
              <button
                type="button"
                id="btn-upgrade-direct-stripe"
                onClick={handleStartStripeUpgrade}
                disabled={
                  isProcessingStripeUpgrade ||
                  verifiedPlan.code === "GROWTH" ||
                  verifiedPlan.code === "ENTERPRISE"
                }
                className="px-6 py-2.5 rounded-xl bg-[#0B2559] hover:bg-[#081b42] text-white text-sm font-semibold transition inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>
                  {isProcessingStripeUpgrade
                    ? "Redirecting to Stripe..."
                    : `Upgrade to ${selectedUpgradePlanCode === "GROWTH" ? "Growth" : "Starter"} with Stripe`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
