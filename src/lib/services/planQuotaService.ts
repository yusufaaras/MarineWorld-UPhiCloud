import type { PlanLimits } from "@/lib/types";
import { getCompanyProducts, applyPlanQuotaStatus as applyProductPlanQuotaStatus } from "@/lib/services/productService";
import { getCompanyServices, applyPlanQuotaStatus as applyServicePlanQuotaStatus } from "@/lib/services/serviceService";

/**
 * Plan Quota Enforcement Service
 *
 * Reconciles a company's product/service catalog against its current plan limits. The rule is
 * symmetric in both directions: keep the oldest-created `limit` items ACTIVE, suspend the rest.
 * Shrinking the limit (downgrade/expiry) suspends the newest overflow; growing it (upgrade)
 * reactivates the oldest-suspended items first — no separate "upgrade" logic is required.
 *
 * Kept in its own file (rather than inside companyOnboardingService.ts) so productService.ts /
 * serviceService.ts never need to import companyOnboardingService.ts back — this stays a
 * one-directional dependency.
 */

function reconcile<T extends { id: string; status?: string; suspendedByPlanLimit?: boolean; createdAt?: string | unknown }>(
  items: T[],
  limit: number,
  applyStatus: (id: string, active: boolean) => void
): void {
  const eligible = items.filter(
    (item) => item.status === "ACTIVE" || (item.status === "INACTIVE" && item.suspendedByPlanLimit === true)
  );

  const sorted = [...eligible].sort((a, b) => {
    const aTime = a.createdAt ? new Date(a.createdAt as string).getTime() : 0;
    const bTime = b.createdAt ? new Date(b.createdAt as string).getTime() : 0;
    return aTime - bTime;
  });

  sorted.forEach((item, index) => {
    const shouldBeActive = index < limit;
    const isCurrentlySuspendedByPlan = item.status === "INACTIVE" && item.suspendedByPlanLimit === true;
    const isCurrentlyActive = item.status === "ACTIVE";

    if (shouldBeActive && !isCurrentlyActive) {
      applyStatus(item.id, true);
    } else if (!shouldBeActive && !isCurrentlySuspendedByPlan) {
      applyStatus(item.id, false);
    }
  });
}

export function enforceCompanyResourceQuotas(companyId: string, limits: PlanLimits): void {
  const products = getCompanyProducts(companyId);
  reconcile(products, limits.maxProducts, (id, active) => applyProductPlanQuotaStatus(companyId, id, active));

  const services = getCompanyServices(companyId);
  reconcile(services, limits.maxServices, (id, active) => applyServicePlanQuotaStatus(companyId, id, active));
}
