import { saveUserPlan, getUserPlan, saveUserInvoice, getUserInvoices } from "../src/lib/repositories/userPlanRepository";
import { processPayment, createSubscriptionIntent } from "../src/lib/services/companyOnboardingService";
import type { UserPlanRecord, UserInvoiceRecord } from "../src/lib/types";

async function runTests() {
  console.log("=== Testing User_Plans and User_Invoices Lifecycle ===");

  // 1. Test Paid Plan Processing via processPayment
  const companyId = "test-corp-" + Date.now();
  const intent = createSubscriptionIntent(companyId, "STARTER", undefined, "ANNUAL");
  console.log("Created intent:", intent.id, "Plan:", intent.planCode, "Amount:", intent.finalAmount);

  const paymentResult = await processPayment(intent.id, true, `ref-stripe-${Date.now()}`);
  console.log("Payment result:", paymentResult.success, paymentResult.status);

  // 2. Fetch User_Plans
  const userPlan = await getUserPlan(companyId);
  console.log("User_Plans record:", userPlan?.planCode, userPlan?.billingCycle, userPlan?.amount, userPlan?.isPaid);
  if (!userPlan || !userPlan.isPaid || userPlan.planCode !== "STARTER") {
    throw new Error("Failed to verify User_Plans persistence for STARTER");
  }

  // 3. Fetch User_Invoices
  const invoices = await getUserInvoices(companyId);
  console.log("User_Invoices count:", invoices.length);
  if (invoices.length === 0 || invoices[0].status !== "PAID" || invoices[0].amount !== 2990) {
    throw new Error("Failed to verify User_Invoices record for paid plan");
  }
  console.log("First invoice:", invoices[0].invoiceNumber, invoices[0].amount, invoices[0].currency, invoices[0].status);

  // 4. Test FREE plan does NOT generate paid records
  const freeCompanyId = "free-corp-" + Date.now();
  const freeIntent = createSubscriptionIntent(freeCompanyId, "FREE", undefined, "MONTHLY");
  const freePayRes = await processPayment(freeIntent.id, true, `free-act-${Date.now()}`);
  console.log("Free activation result:", freePayRes.success);

  const freeUserPlan = await getUserPlan(freeCompanyId);
  const freeInvoices = await getUserInvoices(freeCompanyId);
  console.log("Free User_Plans is null/undefined:", freeUserPlan == null);
  console.log("Free User_Invoices count:", freeInvoices.length);

  if (freeUserPlan != null || freeInvoices.length > 0) {
    throw new Error("FREE plan should not create paid User_Plans or User_Invoices records");
  }

  console.log("=== ALL USER_PLANS & USER_INVOICES TESTS PASSED ===");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
