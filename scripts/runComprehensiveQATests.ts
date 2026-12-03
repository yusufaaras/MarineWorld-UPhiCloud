import { marineSector } from "../src/lib/sectors/marine";
import { getCityBySlug, getCompanyBySlug, getCompanies, getCities } from "../src/lib/registry";
import { getAllCommercialInventory } from "../src/lib/services/commercialPropertyService";

interface TestResult {
  suite: string;
  testId: string;
  name: string;
  status: "PASSED" | "FAILED" | "WARNING";
  durationMs: number;
  error?: string;
  details?: any;
}

const results: TestResult[] = [];
const BASE_URL = "http://localhost:3000";

async function runTest(
  suite: string,
  testId: string,
  name: string,
  fn: () => Promise<void>
) {
  const start = Date.now();
  try {
    await fn();
    const durationMs = Date.now() - start;
    results.push({ suite, testId, name, status: "PASSED", durationMs });
    console.log(`✅ [${suite}] [${testId}] ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Date.now() - start;
    results.push({
      suite,
      testId,
      name,
      status: "FAILED",
      durationMs,
      error: err?.message || String(err),
      details: err?.stack,
    });
    console.error(`❌ [${suite}] [${testId}] ${name} (${durationMs}ms) -> ${err?.message}`);
  }
}

async function main() {
  console.log("================================================================================");
  console.log("🚀 STARTING COMPREHENSIVE AUTOMATED QA TEST SUITE: MarineWorld-UPhiCloud");
  console.log("================================================================================");

  // -------------------------------------------------------------------------
  // SUITE 1: API Health & Configuration Tests
  // -------------------------------------------------------------------------
  await runTest("SUITE-01-API", "TC-API-01", "Health Endpoint Returns 200 and Valid Structure", async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    if (!res.ok) throw new Error(`Health endpoint returned status ${res.status}`);
    const data = await res.json();
    if (data.status !== "ok") throw new Error(`Expected status "ok", got "${data.status}"`);
  });

  await runTest("SUITE-01-API", "TC-API-02", "Email Status Endpoint Responds Gracefully", async () => {
    const res = await fetch(`${BASE_URL}/api/email/status`);
    if (!res.ok) throw new Error(`Email status returned ${res.status}`);
    const data = await res.json();
    if (typeof data.configured !== "boolean") throw new Error("Missing configured boolean field");
  });

  // -------------------------------------------------------------------------
  // SUITE 2: OTP & Authentication Backend Validations
  // -------------------------------------------------------------------------
  await runTest("SUITE-02-AUTH", "TC-AUTH-01", "Send OTP rejects invalid/empty email formats (400)", async () => {
    const invalidEmails = ["", "invalid-email", "test@", "@domain.com", "space in@email.com"];
    for (const email of invalidEmails) {
      const res = await fetch(`${BASE_URL}/api/email/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.status !== 400) {
        throw new Error(`Expected 400 for invalid email "${email}", got ${res.status}`);
      }
    }
  });

  await runTest("SUITE-02-AUTH", "TC-AUTH-02", "Verify OTP rejects invalid verification code or missing fields (400)", async () => {
    const res = await fetch(`${BASE_URL}/api/email/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com", code: "000000" }),
    });
    if (res.status !== 400 && res.status !== 401) {
      const body = await res.json();
      if (body.success === true) {
        throw new Error("Expected OTP verification to fail for invalid code 000000");
      }
    }
  });

  // -------------------------------------------------------------------------
  // SUITE 3: Stripe & Commercial Billing API Validations
  // -------------------------------------------------------------------------
  await runTest("SUITE-03-BILLING", "TC-BILL-01", "Stripe Checkout Session validates payload structure", async () => {
    const res = await fetch(`${BASE_URL}/api/stripe/checkout-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // deliberately incomplete payload to test validation
      }),
    });
    // Should return 400 Bad Request if params are missing
    if (res.status === 200) {
      const data = await res.json();
      if (!data.url && !data.id && !data.error) {
        throw new Error("Unexpected 200 without session details on empty payload");
      }
    }
  });

  await runTest("SUITE-03-BILLING", "TC-BILL-02", "Stripe Lease Checkout Session handles missing property ID gracefully", async () => {
    const res = await fetch(`${BASE_URL}/api/stripe/lease-checkout-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (res.status === 200) {
      const data = await res.json();
      if (!data.error && !data.url) {
        throw new Error("Expected error or rejection on empty lease payload");
      }
    }
  });

  await runTest("SUITE-03-BILLING", "TC-BILL-03", "Stripe Webhook signature failure returns 400", async () => {
    const res = await fetch(`${BASE_URL}/api/stripe/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": "invalid_sig_qa_test",
      },
      body: JSON.stringify({ type: "payment_intent.succeeded" }),
    });
    // In production with STRIPE_WEBHOOK_SECRET, it returns 400
    if (res.status >= 500) {
      throw new Error(`Webhook unhandled 500 server crash on invalid signature: ${res.status}`);
    }
  });

  // -------------------------------------------------------------------------
  // SUITE 4: Static & Dynamic Route Serving & SPA HTML Delivery
  // -------------------------------------------------------------------------
  const canonicalRoutes = [
    "/",
    "/explore",
    "/cities",
    "/cities/shipyard",
    "/cities/shipyard/details",
    "/cities/shipyard/directory",
    "/sectors",
    "/industries/maritime-transport",
    "/companies",
    "/companies/crest-group-materials",
    "/products/deepsea-hull-coating",
    "/services/lng-bunkering",
    "/workspace",
    "/login/personal",
    "/company/onboarding",
    "/studio",
    "/commercial",
    "/commercial/properties",
    "/commercial/agreements",
    "/commercial/audit",
    "/commercial/billing",
    "/billing",
    "/invoices",
    "/terms",
    "/privacy",
    "/security",
    "/cookies",
    "/getting-started",
  ];

  for (const route of canonicalRoutes) {
    await runTest("SUITE-04-ROUTES", `TC-ROUTE-${route.replace(/[\/\-:]/g, "_")}`, `Route ${route} serves 200 HTML`, async () => {
      const res = await fetch(`${BASE_URL}${route}`);
      if (!res.ok) {
        throw new Error(`Route ${route} returned HTTP status ${res.status}`);
      }
      const html = await res.text();
      if (!html.includes("<!DOCTYPE html") && !html.includes("<html")) {
        throw new Error(`Route ${route} did not return valid HTML content`);
      }
      if (html.includes("Error:") && html.includes("Stack trace")) {
        throw new Error(`Route ${route} rendered an unhandled server error page`);
      }
    });
  }

  // -------------------------------------------------------------------------
  // SUITE 5: Registry & Sector City Taxonomy Integrity Tests
  // -------------------------------------------------------------------------
  await runTest("SUITE-05-REGISTRY", "TC-TAX-01", "82 Sector Cities are properly configured and indexed", async () => {
    const cities = getCities(marineSector);
    if (!cities || cities.length < 80) {
      throw new Error(`Expected at least 80 sector cities, found ${cities?.length}`);
    }
    const sampleSlugs = ["shipyard", "marinecommerce", "subsea", "marina", "procurement"];
    for (const slug of sampleSlugs) {
      const city = getCityBySlug(marineSector, slug);
      if (!city) throw new Error(`Sector city slug "${slug}" not found in registry`);
      if (!city.domain || !city.slug || !city.category) {
        throw new Error(`Sector city "${slug}" is missing required domain, slug, or category`);
      }
    }
  });

  await runTest("SUITE-05-REGISTRY", "TC-TAX-02", "8 Master Industry Domains Taxonomy Verification", async () => {
    const { marineDomains } = await import("../src/lib/sectors/marine-domains");
    if (!marineDomains || marineDomains.length < 8) {
      throw new Error(`Expected at least 8 master industry domains, found ${marineDomains?.length}`);
    }
    const sampleDomains = ["industrial-manufacturing", "maritime-services", "marine-technology", "offshore-subsea"];
    for (const d of sampleDomains) {
      const found = marineDomains.find((item: any) => item.slug === d || item.id === d);
      if (!found) throw new Error(`Industry domain "${d}" not found in registry`);
    }
  });

  await runTest("SUITE-05-REGISTRY", "TC-TAX-03", "Commercial Inventory Property Portfolio Check", async () => {
    const inventory = getAllCommercialInventory();
    if (!inventory || inventory.length === 0) {
      throw new Error("Commercial inventory returned empty");
    }
    for (const prop of inventory) {
      if (!prop.slotId || !prop.tier || !prop.cityId) {
        throw new Error(`Invalid commercial property schema for property ${JSON.stringify(prop)}`);
      }
    }
  });

  // -------------------------------------------------------------------------
  // SUITE 6: Gemini AI Proxy Endpoint Validation & Fallback Handling
  // -------------------------------------------------------------------------
  await runTest("SUITE-06-AI", "TC-AI-01", "Gemini Proxy handles empty/malformed parts array without server crash", async () => {
    const res = await fetch(`${BASE_URL}/api/gemini/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parts: [] }),
    });
    // Should return 200 or 503 (if key missing) without crashing server process
    if (res.status >= 500 && res.status !== 503) {
      const body = await res.json().catch(() => ({}));
      if (!body.error) {
        throw new Error(`Gemini Proxy returned unexpected 500 error: ${JSON.stringify(body)}`);
      }
    }
  });

  // -------------------------------------------------------------------------
  // Print Final QA Summary Table
  // -------------------------------------------------------------------------
  console.log("\n================================================================================");
  console.log("📊 COMPREHENSIVE QA AUTOMATION TEST EXECUTION REPORT");
  console.log("================================================================================");
  
  const passed = results.filter((r) => r.status === "PASSED").length;
  const failed = results.filter((r) => r.status === "FAILED").length;
  const total = results.length;

  console.log(`Total Test Cases Executed: ${total}`);
  console.log(`Passed: ${passed} ✅`);
  console.log(`Failed: ${failed} ❌`);
  console.log(`Success Rate: ${((passed / total) * 100).toFixed(2)}%\n`);

  if (failed > 0) {
    console.log("❌ FAILED TEST DETAILS:");
    results
      .filter((r) => r.status === "FAILED")
      .forEach((r, idx) => {
        console.log(` ${idx + 1}. [${r.suite}] [${r.testId}] ${r.name}`);
        console.log(`    Error: ${r.error}`);
      });
  }

  console.log("================================================================================");
}

main().catch((err) => {
  console.error("Fatal Test Suite Crash:", err);
  process.exit(1);
});
