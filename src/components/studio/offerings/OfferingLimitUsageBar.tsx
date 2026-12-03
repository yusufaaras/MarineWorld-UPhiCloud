import React from "react";
import { AlertCircle, CheckCircle2, Package, ArrowUpRight, Zap, AlertTriangle, Plus } from "lucide-react";
import type { PlanCode } from "@/lib/types";

interface OfferingLimitUsageBarProps {
  activeCount: number;
  maxLimit?: number;
  passiveCount?: number;
  maxPassiveLimit?: number;
  totalProductsCount: number;
  totalServicesCount: number;
  archivedCount: number;
  passiveOverLimitCount?: number;
  isReservedAccount?: boolean;
  planCode?: PlanCode;
  planName?: string;
  onUpgradeClick?: () => void;
  onDemoIncreaseLimit?: () => void;
}

export const OfferingLimitUsageBar: React.FC<OfferingLimitUsageBarProps> = ({
  activeCount,
  maxLimit = 0,
  passiveCount = 0,
  maxPassiveLimit = 0,
  totalProductsCount,
  totalServicesCount,
  archivedCount,
  passiveOverLimitCount = 0,
  isReservedAccount = false,
  planCode = "FREE",
  planName = "FREE INITIAL ACTIVATION",
  onUpgradeClick,
  onDemoIncreaseLimit,
}) => {
  const isFreePlan = planCode === "FREE" && maxLimit === 0;
  const isAtLimit = activeCount >= maxLimit;
  const isAtPassiveLimit = maxPassiveLimit > 0 && passiveCount >= maxPassiveLimit;
  const usagePercentage =
    maxLimit === 0
      ? 100
      : Math.min(100, Math.round((activeCount / maxLimit) * 100));

  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-4 font-sans">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${isFreePlan
              ? "bg-rose-50 border-rose-200 text-rose-600"
              : isAtLimit
                ? "bg-amber-50 border-amber-300 text-amber-600"
                : "bg-royal/10 border-royal/20 text-royal"
              }`}
          >
            <Package className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-stone uppercase tracking-wider">
                CATALOG ENFORCEMENT &amp; CAPACITY
              </span>

              {isReservedAccount && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[9.5px] font-mono font-bold text-amber-900">
                  <CheckCircle2 className="w-3 h-3 text-amber-600" />
                  DEMO / RESERVED ACCOUNT
                </span>
              )}

              {isFreePlan ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-300 px-2.5 py-0.5 text-[9.5px] font-mono font-bold text-rose-800">
                  <AlertCircle className="w-3 h-3 text-rose-600" />
                  FREE PLAN · 0 OFFERINGS ALLOWED (UPGRADE REQUIRED)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-2.5 py-0.5 text-[9.5px] font-mono font-bold text-emerald-800">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  {planName.toUpperCase()} · {maxLimit} ACTIVE + {maxPassiveLimit} INVENTORY URL
                </span>
              )}
            </div>

            <div className="text-xs text-stone mt-1 max-w-2xl leading-relaxed">
              {isFreePlan ? (
                <span className="text-rose-700 font-medium">
                  Your company is on the Free Initial Activation plan. Upgrade to a Product Plan (<strong>12 / 24 / 36 / 48 / 60 Active Products</strong> with <strong>+60 to +300 Inventory URL Products</strong>) to publish your catalog.
                </span>
              ) : (
                <span>
                  Active catalog capacity allows up to <strong>{maxLimit} active products/services</strong> on your public company page, plus up to <strong>{maxPassiveLimit} Inventory URL products</strong> accessible exclusively via direct shared URL.
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
          {/* STRICTLY DEMO ACCOUNT ONLY: +1 Product Limit Button */}
          {isReservedAccount && onDemoIncreaseLimit && (
            <button
              type="button"
              id="btn-demo-increase-limit"
              onClick={onDemoIncreaseLimit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              title="Demo Account Only: Increase Offering Limit by +1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>DEMO LIMIT (+1)</span>
            </button>
          )}

          {isFreePlan ? (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>UPGRADE PLAN TO UPLOAD</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          ) : isAtLimit ? (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>LIMIT REACHED · UPGRADE</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-2xs transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-royal" />
              <span>UPGRADE PLAN</span>
            </button>
          )}

          <div className="bg-slate-50 border border-line px-4 py-2 rounded-xl shadow-2xs text-right">
            <div className="flex items-baseline gap-1.5 justify-end">
              <span
                className={`text-2xl font-black font-mono tracking-tight ${isFreePlan ? "text-rose-600" : isAtLimit ? "text-amber-600" : "text-graphite"
                  }`}
              >
                {activeCount}
              </span>
              <span className="text-xs font-mono font-bold text-stone">/</span>
              <span className="text-sm font-mono font-bold text-stone">
                {maxLimit}
              </span>
            </div>
            <span className="text-[9.5px] font-mono font-bold text-stone uppercase block mt-0.5">
              {isFreePlan ? "0 ALLOWED" : "ACTIVE USED"}
            </span>
          </div>

          {!isFreePlan && maxPassiveLimit > 0 && (
            <div className="bg-indigo-50/70 border border-indigo-200 px-4 py-2 rounded-xl shadow-2xs text-right">
              <div className="flex items-baseline gap-1.5 justify-end">
                <span
                  className={`text-2xl font-black font-mono tracking-tight ${isAtPassiveLimit ? "text-amber-600" : "text-indigo-700"
                    }`}
                >
                  {passiveCount}
                </span>
                <span className="text-xs font-mono font-bold text-indigo-400">/</span>
                <span className="text-sm font-mono font-bold text-indigo-500">
                  {maxPassiveLimit}
                </span>
              </div>
              <span className="text-[9.5px] font-mono font-bold text-indigo-700 uppercase block mt-0.5">
                INVENTORY URL
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Warning banner if live user has offerings exceeding their plan limit */}
      {!isReservedAccount && passiveOverLimitCount > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">
                Insufficient Plan Product/Service Limit — {passiveOverLimitCount} {passiveOverLimitCount === 1 ? "item is" : "items are"} currently PASSIVE ({maxLimit} active allowed on {planName}).
              </span>{" "}
              <span>
                All your pre-configured offerings and media are preserved safely, but items exceeding your plan limit remain passive until you upgrade your plan or remove unused items.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onUpgradeClick}
            className="px-3 py-1.5 rounded-lg bg-amber-900 hover:bg-slate-900 text-white font-bold text-[11px] uppercase tracking-wider shrink-0 transition cursor-pointer"
          >
            Upgrade Plan
          </button>
        </div>
      )}

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
          <div
            className={`h-full transition-all duration-500 rounded-full ${isFreePlan
              ? "bg-rose-500 w-full"
              : isAtLimit
                ? "bg-amber-500"
                : "bg-blue-600"
              }`}
            style={{ width: isFreePlan ? "100%" : `${usagePercentage}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono text-stone">
          <span>
            {isFreePlan
              ? "0 of 0 slots available on Free tier"
              : `${activeCount} of ${maxLimit} combined slots used (${usagePercentage}%)`}
          </span>
          <span>
            {isFreePlan
              ? "Upgrade required"
              : isAtLimit
                ? "Capacity limit reached"
                : `${Math.max(0, maxLimit - activeCount)} slots remaining`}
          </span>
        </div>
      </div>

      {/* Metrics overview bar */}
      <div className="pt-2 border-t border-line/60 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone">
        <div className="flex items-center gap-3">
          <span className="font-bold text-graphite">{totalProductsCount} Products</span>
          <span>•</span>
          <span className="font-bold text-graphite">{totalServicesCount} Services</span>
          {archivedCount > 0 && (
            <>
              <span>•</span>
              <span className="text-slate-400">{archivedCount} Archived</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Realtime Firestore Live</span>
        </div>
      </div>
    </div>
  );
};
