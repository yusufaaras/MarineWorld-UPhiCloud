import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { marineSector } from "../src/lib/sectors/marine";
import {
  buildAiBusinessInterfaceMarkdown,
  buildAiBusinessInterfaceJson,
  sanitizePublicOkfRecord,
  type AiBusinessInterfaceOptions,
} from "../src/lib/constants/aiBusinessInterfaceSpec";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");

// 1. Locate Firebase Admin Service Account Key
function getServiceAccountPath(): string | null {
  const candidates = [
    path.join(rootDir, "serviceAccountKey.json"),
    path.join(rootDir, "firebase-service-account.json"),
    process.env.GOOGLE_APPLICATION_CREDENTIALS
      ? path.resolve(rootDir, process.env.GOOGLE_APPLICATION_CREDENTIALS)
      : null,
  ].filter(Boolean) as string[];

  try {
    const files = fs.readdirSync(rootDir);
    const adminSdkFile = files.find((f) => f.includes("firebase-adminsdk") && f.endsWith(".json"));
    if (adminSdkFile) candidates.unshift(path.join(rootDir, adminSdkFile));
  } catch {}

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const keyPath = getServiceAccountPath();
if (!keyPath) {
  console.warn("⚠️ [Static Generator] No serviceAccountKey.json found. Skipping static Firestore pre-generation.");
  process.exit(0);
}

const serviceAccount = JSON.parse(fs.readFileSync(keyPath, "utf8"));
if (!getApps().length) {
  initializeApp({
    credential: cert(serviceAccount),
    projectId: serviceAccount.project_id || "uphi-marineworld",
  });
}
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

function sanitizePrintableText(str: any = ""): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
}

function isBinaryOrCorruptedStream(str: string): boolean {
  if (!str) return false;
  if (str.includes("%PDF-") || (str.includes("endstream") && str.includes("endobj"))) {
    return true;
  }
  let controlCount = 0;
  const sampleLen = Math.min(str.length, 4000);
  for (let i = 0; i < sampleLen; i++) {
    const code = str.charCodeAt(i);
    if (code < 9 || (code > 13 && code < 32) || code === 65533) {
      controlCount++;
    }
  }
  return sampleLen > 0 && controlCount / sampleLen > 0.01;
}

function escapeHtml(str: any = ""): string {
  if (str === null || str === undefined) return "";
  return sanitizePrintableText(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeKey(str: string = ""): string {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Helper to extract a unified Map of key -> { label, value, unit } from any specification structure
 * (handles both Record<string, string | number> and Array<{ key, label, value, unit }>)
 */
function mergeSpecifications(...specSources: any[]): Array<{ label: string; value: string }> {
  const map = new Map<string, { label: string; value: string }>();

  const addEntry = (rawLabel: any, rawValue: any, rawUnit?: any) => {
    const label = String(rawLabel || "").trim();
    if (!label) return;
    if (label.toLowerCase().startsWith("dimension:")) return;
    let val = rawValue !== undefined && rawValue !== null ? String(rawValue).trim() : "";
    if (!val || val === "undefined" || val === "null" || val === "[object Object]") return;
    const unit = rawUnit ? String(rawUnit).trim() : "";
    if (unit && !val.toLowerCase().endsWith(unit.toLowerCase())) {
      val = `${val} ${unit}`.trim();
    }
    const norm = normalizeKey(label);
    if (!norm) return;
    if (!map.has(norm) || (map.get(norm)!.value.length < val.length)) {
      map.set(norm, { label, value: val });
    }
  };

  for (const src of specSources) {
    if (!src) continue;
    if (Array.isArray(src)) {
      for (const item of src) {
        if (!item) continue;
        if (typeof item === "object") {
          addEntry(item.label || item.key || item.name || item.parameter, item.value, item.unit);
        }
      }
    } else if (typeof src === "object") {
      for (const [k, v] of Object.entries(src)) {
        if (v && typeof v === "object" && !Array.isArray(v)) {
          addEntry((v as any).label || k, (v as any).value, (v as any).unit);
        } else {
          addEntry(k, v);
        }
      }
    }
  }

  return Array.from(map.values());
}

function mergeStringArrays(...sources: any[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const src of sources) {
    if (!src) continue;
    const arr = Array.isArray(src) ? src : typeof src === "string" ? [src] : [];
    for (const item of arr) {
      const str = typeof item === "string" ? item.trim() : item?.name || item?.title || item?.label || "";
      if (str && !seen.has(str.toLowerCase())) {
        seen.add(str.toLowerCase());
        result.push(str);
      }
    }
  }
  return result;
}

/**
 * Inject head meta tags (small, lightweight <head> under 3KB!) and place <div id="root"> content + JSON-LD before </body>
 * so AI crawlers (Gemini, ChatGPT, Claude, Perplexity, Googlebot) immediately see <body> at byte ~2,000 without any <head> truncation!
 */
function buildFinalHtmlPage(params: {
  cleanBaseHtml: string;
  title: string;
  metaDescription: string;
  canonicalUrl: string;
  ogType?: string;
  bodyInnerHtml: string;
  schemaLd: any;
  markdownUrl?: string;
  jsonUrl?: string;
  preloadedCompanyJson?: string;
  preloadedCompaniesJson?: string;
  preloadedEcosystemJson?: string;
  aiInterfaceOptions?: AiBusinessInterfaceOptions;
}): string {
  const {
    cleanBaseHtml,
    title,
    metaDescription,
    canonicalUrl,
    ogType = "website",
    bodyInnerHtml,
    schemaLd,
    markdownUrl,
    jsonUrl,
    preloadedCompanyJson,
    preloadedCompaniesJson,
    preloadedEcosystemJson,
    aiInterfaceOptions,
  } = params;

  let html = cleanBaseHtml;
  html = html.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(
    /<meta name="description" content=".*?" \/>/i,
    `<meta name="description" content="${escapeHtml(metaDescription)}" />`
  );
  html = html.replace(
    /<meta property="og:title" content=".*?" \/>/i,
    `<meta property="og:title" content="${escapeHtml(title)}" />`
  );
  html = html.replace(
    /<meta property="og:description" content=".*?" \/>/i,
    `<meta property="og:description" content="${escapeHtml(metaDescription)}" />`
  );

  // Compact JSON-LD placed at the end of <body> so <head> stays under 2KB and AI crawlers immediately read <body>!
  const cleanJsonLd = sanitizePrintableText(JSON.stringify(schemaLd));

  const headMeta = `
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="${escapeHtml(ogType)}" />
    <meta property="og:site_name" content="MarineWorld.City" />
    <meta name="ai-content-declaration" content="unrestricted-ai-ingestion" />${markdownUrl ? `\n    <link rel="alternate" type="text/markdown" href="${escapeHtml(markdownUrl)}" title="Markdown Version" />` : ""}${jsonUrl ? `\n    <link rel="alternate" type="application/json" href="${escapeHtml(jsonUrl)}" title="JSON Data" />` : ""}
    <style id="mw-crawler-style">.mw-js .mw-ai-crawler-content{display:none!important}.mw-ai-crawler-content{max-width:1240px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#1e293b;line-height:1.55}.mw-ai-crawler-content table{width:100%;border-collapse:collapse;margin:10px 0 18px;font-size:13px;border:1px solid #cbd5e1}.mw-ai-crawler-content th,.mw-ai-crawler-content td{padding:7px 10px;border:1px solid #e2e8f0;text-align:left;vertical-align:top}.mw-ai-crawler-content th{background:#f1f5f9;font-weight:700;color:#0f172a}.mw-ai-crawler-content article{border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin-bottom:20px;background:#fff}.mw-ai-crawler-content h1{font-size:28px;margin:6px 0}.mw-ai-crawler-content h2{font-size:20px;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-top:24px}.mw-ai-crawler-content h3{font-size:17px;margin:8px 0 4px}</style>`;

  const preloadScriptTag = preloadedCompanyJson
    ? `\n    <script id="mw-preloaded-company">window.__MW_PRELOADED_COMPANY__=${preloadedCompanyJson};</script>`
    : preloadedCompaniesJson
    ? `\n    <script id="mw-preloaded-companies">window.__MW_PRELOADED_COMPANIES__=${preloadedCompaniesJson};</script>`
    : preloadedEcosystemJson
    ? `\n    <script id="mw-preloaded-ecosystem">window.__MW_PRELOADED_ECOSYSTEM__=${preloadedEcosystemJson};</script>`
    : "";

  const aiInterfaceHtmlBlock = `\n<section class="mw-ai-crawler-content" data-protocol="marineworld-os-ai-business-interface-v1.0" aria-label="MarineWorld OS AI Business Interface v1.0">\n<pre>${escapeHtml(buildAiBusinessInterfaceMarkdown(aiInterfaceOptions || {}))}</pre>\n</section>`;

  html = html.replace("</head>", `${headMeta}\n  </head>`);
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root">\n${bodyInnerHtml}${aiInterfaceHtmlBlock}\n</div>${preloadScriptTag}\n    <script id="schema-org-jsonld" type="application/ld+json">${cleanJsonLd}</script>`
  );
  return html;
}

const SYSTEM_RESERVED_SLUGS = new Set([
  "explore",
  "cities",
  "sectors",
  "industries",
  "categories",
  "companies",
  "company",
  "products",
  "services",
  "offerings",
  "network",
  "onboarding",
  "ecosystem",
  "login",
  "register",
  "auth",
  "studio",
  "admin",
  "help",
  "help-center",
  "support",
  "terms",
  "acceptable-use",
  "aup",
  "intellectual-property",
  "ip",
  "platform-license",
  "license",
  "privacy",
  "privacy-policy",
  "security",
  "cookies",
  "legal",
  "contact",
  "getting-started",
  "guide",
  "gateway",
  "access",
  "email-studio",
  "intro",
  "city-entrance-prototype",
  "properties",
  "workspace",
  "visitor",
  "inquiries",
  "collections",
  "activity",
  "account",
  "api",
  "assets",
]);

const COMPANY_SUB_TABS = [
  "company",
  "overview",
  "corporate",
  "identity",
  "offerings",
  "products",
  "services",
  "solutions",
  "showroom",
  "presence",
  "locations",
  "network",
  "connect",
  "contacts",
  "connects",
  "rfq",
  "governance",
  "publications",
  "business-twin",
  "ai",
  "chat",
];

const ECOSYSTEM_SUB_TABS = [
  "overview",
  "members",
  "publications",
  "governance",
  "standards",
  "knowledge",
  "join",
  "offerings",
  "products",
  "services",
  "presence",
  "connect",
  "ai",
  "chat",
];

async function runStaticGeneration() {
  console.log("🚀 [Static Generator] Starting Complete A-to-Z AI-Grounding Static Site Pre-Generation...");

  const templatePath = path.join(distDir, "index.html");
  if (!fs.existsSync(templatePath)) {
    console.error("❌ [Static Generator] dist/index.html not found. Please run 'vite build' first!");
    process.exit(1);
  }
  const baseHtml = fs.readFileSync(templatePath, "utf8");
  const cleanBaseHtml = baseHtml
    .replace(/<link rel="canonical"[^>]*>\s*/g, "")
    .replace(/<link rel="alternate"[^>]*>\s*/g, "")
    .replace(/<meta property="og:url"[^>]*>\s*/g, "")
    .replace(/<meta property="og:type"[^>]*>\s*/g, "")
    .replace(/<meta property="og:site_name"[^>]*>\s*/g, "")
    .replace(/<style>\.mw-ai-crawler-content[\s\S]*?<\/style>\s*/g, "")
    .replace(/<div id="mw-ai-grounding"[\s\S]*?(?=<script|\s*<\/body>)/g, "")
    .replace(/<script id="mw-preloaded-company"[\s\S]*?<\/script>\s*/g, "")
    .replace(/<script id="schema-org-jsonld"[\s\S]*?<\/script>\s*/g, "")
    .replace(/<div id="root">[\s\S]*?<\/div>(?=\s*<script|\s*<\/body>)/, '<div id="root"></div>');

  // Fetch all companies and ecosystem organizations from Firestore
  const [companiesSnap, ecoOrgsSnap] = await Promise.all([
    db.collection("companies").get(),
    db.collection("ecosystemOrganizations").get().catch(() => null),
  ]);
  console.log(`📦 Found ${companiesSnap.size} companies in Firestore.`);

  const allCities = marineSector.explorer?.cities || [];
  const sitemapUrls: string[] = [
    "https://marineworld.city/",
    "https://marineworld.city/companies",
    "https://marineworld.city/cities",
    "https://marineworld.city/sectors",
    "https://marineworld.city/explore",
    "https://marineworld.city/getting-started",
  ];

  let generatedCompaniesCount = 0;
  let generatedProductsCount = 0;

  // Store hydrated company records so we can also use them for root index.html, /companies directory, llms.txt, and dealer fleet inheritance
  interface HydratedOffering {
    id: string;
    slug: string;
    name: string;
    entityType: "PRODUCT" | "SERVICE";
    category: string;
    shortDescription: string;
    detailedDescription: string;
    price: string;
    currency: string;
    pricingModel: string;
    warranty: string;
    incoterms: string;
    leadTime: string;
    minOrderQty: string;
    availability: string;
    specifications: Array<{ label: string; value: string }>;
    certifications: string[];
    standards: string[];
    applications: string[];
    operationalBoundaries: string[];
    sealId: string;
    sealHash: string;
    sealStatus: string;
    sealedAt: string;
    okfVersion: string;
    fullOkfMarkdown: string;
    extractedTexts: Array<{ fileName: string; text: string }>;
    coverImage: string;
    raw: any;
  }

  interface HydratedCompany {
    id: string;
    slug: string;
    displayName: string;
    legalName: string;
    brandName: string;
    businessId: string;
    mwCompanyDigitalId: string;
    registrationNumber: string;
    registrationAuthority: string;
    yearEstablished: string;
    verificationStatus: string;
    presenceTier: string;
    enrolledOrganizationId: string;
    enrolledOrganizationSlug: string;
    enrolledOrganizationName: string;
    enrolledOrganizationLegalName: string;
    enrolledOrganizationCode: string;
    enrolledOrganizationUrl: string;
    enrolledOrganizationRole: string;
    shortDescription: string;
    description: string;
    flagshipStatement: string;
    officialPhone: string;
    officialEmail: string;
    officialWebsite: string;
    address: string;
    city: string;
    country: string;
    primarySectorCityId: string;
    participatingSectorCities: string[];
    capabilities: string[];
    specializedDomains: string[];
    operatingRegions: string[];
    countriesServed: string[];
    socialChannels: Record<string, string>;
    eTradeNodes: any[];
    facilities: any[];
    teamMembers: any[];
    offerings: HydratedOffering[];
    okfDocuments: any[];
    isInstitutional: boolean;
    raw: any;
  }

  const hydratedCompaniesMap = new Map<string, HydratedCompany>();

  // Step 1: Hydrate every company and its subcollections from Firestore
  async function hydrateCompanyDoc(compDoc: any): Promise<HydratedCompany | null> {
    const compData = compDoc.data();
    const compId = compDoc.id;
    const compSlug = (compData.slug || compId).trim();

    const isInstitutional =
      (compData.organizationType && compData.organizationType !== "COMPANY") ||
      compId === "sirena-global-ecosystem" ||
      compId === "sirena-ecosystem" ||
      compSlug === "sirena-global-ecosystem" ||
      compSlug === "sirena-ecosystem";

    if (isInstitutional) {
      return null;
    }

    const [
      productsSnap,
      servicesSnap,
      offeringsSnap,
      documentsSnap,
      nodesSnap,
      contactsDoc,
      membersSnap,
    ] = await Promise.all([
      db.collection("companies").doc(compId).collection("products").get().catch(() => null),
      db.collection("companies").doc(compId).collection("services").get().catch(() => null),
      db.collection("companies").doc(compId).collection("offerings").get().catch(() => null),
      db.collection("companies").doc(compId).collection("documents").get().catch(() => null),
      db.collection("companies").doc(compId).collection("nodes").get().catch(() => null),
      db.collection("companies").doc(compId).collection("contacts").doc("package").get().catch(() => null),
      db.collection("companies").doc(compId).collection("members").get().catch(() => null),
    ]);

    // Collect OKF Documents from companies/{id}/documents
    const okfDocs: any[] = [];
    const okfDocByIdOrTitle = new Map<string, any>();
    if (documentsSnap) {
      documentsSnap.forEach((docSnap) => {
        const d = { id: docSnap.id, ...docSnap.data() } as any;
        okfDocs.push(d);
        okfDocByIdOrTitle.set(normalizeKey(d.id), d);
        if (d.title) {
          okfDocByIdOrTitle.set(normalizeKey(d.title), d);
          const cleanTitle = String(d.title).replace(/^okf\s*[—\-:]\s*/i, "").trim();
          if (cleanTitle) okfDocByIdOrTitle.set(normalizeKey(cleanTitle), d);
        }
        if (d.metadata?.offeringId) {
          okfDocByIdOrTitle.set(normalizeKey(d.metadata.offeringId), d);
        }
      });
    }

    // Collect raw offerings from compData.offerings, compData.products, compData.services, and subcollections
    const rawOfferingsMap = new Map<string, any>();

    const upsertRawOffering = (item: any, defaultType: "PRODUCT" | "SERVICE" = "PRODUCT") => {
      if (!item) return;
      const id = item.id || item.slug || item.name || item.title;
      if (!id) return;
      const key = String(id).trim();
      const existing = rawOfferingsMap.get(key) || {};
      rawOfferingsMap.set(key, {
        ...existing,
        ...item,
        entityType: item.entityType || (item.type === "service" ? "SERVICE" : defaultType),
        specifications: {
          ...(existing.specifications && !Array.isArray(existing.specifications) ? existing.specifications : {}),
          ...(item.specifications && !Array.isArray(item.specifications) ? item.specifications : {}),
        },
        okfDocument: item.okfDocument || existing.okfDocument,
        groundingSources:
          Array.isArray(item.groundingSources) && item.groundingSources.length > 0
            ? item.groundingSources
            : existing.groundingSources || [],
      });
    };

    if (Array.isArray(compData.offerings)) {
      compData.offerings.forEach((o: any) => upsertRawOffering(o, "PRODUCT"));
    }
    if (Array.isArray(compData.products)) {
      compData.products.forEach((p: any) => upsertRawOffering(p, "PRODUCT"));
    }
    if (Array.isArray(compData.services)) {
      compData.services.forEach((s: any) => upsertRawOffering(s, "SERVICE"));
    }
    if (productsSnap) {
      productsSnap.forEach((d) => upsertRawOffering({ id: d.id, ...d.data() }, "PRODUCT"));
    }
    if (servicesSnap) {
      servicesSnap.forEach((d) => upsertRawOffering({ id: d.id, ...d.data() }, "SERVICE"));
    }
    if (offeringsSnap) {
      offeringsSnap.forEach((d) => upsertRawOffering({ id: d.id, ...d.data() }, "PRODUCT"));
    }

    const hasExplicitOfferings = rawOfferingsMap.size > 0;

    // Match OKF documents in companies/{id}/documents to existing offerings (including prefix/model matching like "Sirena 60" -> "Sirena 60 Luxury Motor Yacht")
    for (const okfDoc of okfDocs) {
      const cleanTitle = String(okfDoc.title || okfDoc.id)
        .replace(/^okf\s*[—\-:]\s*/i, "")
        .replace(/technical\s*specifications?/gi, "")
        .replace(/\(\d+\)/g, "")
        .trim();
      const normTitle = normalizeKey(cleanTitle);
      const normRawTitle = normalizeKey(String(okfDoc.title || okfDoc.id).replace(/^okf\s*[—\-:]\s*/i, "").trim());

      const matchKey = Array.from(rawOfferingsMap.keys()).find((k) => {
        const item = rawOfferingsMap.get(k);
        const itemNormName = normalizeKey(item?.name || item?.title || "");
        const itemNormSlug = normalizeKey(item?.slug || "");
        return (
          normalizeKey(k) === normalizeKey(okfDoc.id) ||
          normalizeKey(k) === normalizeKey(okfDoc.metadata?.offeringId || "") ||
          `okfoffering${normalizeKey(k)}` === normalizeKey(okfDoc.id) ||
          itemNormName === normRawTitle ||
          itemNormSlug === normRawTitle ||
          (normTitle.length >= 5 && (itemNormName === normTitle || itemNormSlug === normTitle || itemNormName.startsWith(normTitle) || itemNormSlug.startsWith(normTitle)))
        );
      });

      if (matchKey) {
        const existingItem = rawOfferingsMap.get(matchKey);
        const existingDocs = Array.isArray(existingItem._matchedOkfDocs) ? existingItem._matchedOkfDocs : [];
        existingDocs.push(okfDoc);
        existingItem._matchedOkfDocs = existingDocs;
        if (!existingItem._matchedOkfDoc) existingItem._matchedOkfDoc = okfDoc;
      } else if (!hasExplicitOfferings && okfDoc.metadata?.isOKF) {
        const synthSlug =
          cleanTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || okfDoc.id;
        upsertRawOffering({
          id: okfDoc.metadata?.offeringId || okfDoc.id,
          slug: synthSlug,
          name: cleanTitle || okfDoc.title || okfDoc.id,
          category: okfDoc.category || "Maritime OKF",
          shortDescription: okfDoc.summary || "",
          detailedDescription: okfDoc.summary || "",
          _matchedOkfDoc: okfDoc,
          _matchedOkfDocs: [okfDoc],
        });
      }
    }

    // Build HydratedOffering list with complete A-to-Z OKF specs, seals, certifications, commercial terms, and markdown
    const rawOfferingsList = Array.from(rawOfferingsMap.values()).sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
    );

    const cleanCommercialVal = (val: any, fallback: string): string => {
      const s = sanitizePrintableText(val);
      if (!s || s === "." || s === "-" || s === "N/A" || s === "undefined" || s === "null") return fallback;
      return s;
    };

    const hydratedOfferings: HydratedOffering[] = rawOfferingsList.map((rawOff) => {
      const name = rawOff.name || rawOff.title || rawOff.slug || rawOff.id || "Maritime Offering";
      const slug =
        rawOff.slug ||
        String(name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") ||
        rawOff.id;

      const matchedOkfDoc =
        rawOff._matchedOkfDoc ||
        okfDocByIdOrTitle.get(normalizeKey(rawOff.id)) ||
        okfDocByIdOrTitle.get(normalizeKey(slug)) ||
        okfDocByIdOrTitle.get(normalizeKey(name)) ||
        okfDocByIdOrTitle.get(normalizeKey(`OKF — ${name}`));

      const allMatchedDocs: any[] = Array.isArray(rawOff._matchedOkfDocs) && rawOff._matchedOkfDocs.length > 0
        ? rawOff._matchedOkfDocs
        : matchedOkfDoc
          ? [matchedOkfDoc]
          : [];

      const okfMeta = matchedOkfDoc?.metadata || {};
      const embeddedOkf = rawOff.okfDocument || {};

      // Merge specifications from all possible places (including all matched OKF documents)
      const mergedSpecs = mergeSpecifications(
        rawOff.specifications,
        embeddedOkf.specifications,
        ...allMatchedDocs.map((d) => d?.metadata?.specifications),
        okfMeta.specifications,
        rawOff.technicalParameters
      );

      // Merge certifications, standards, applications, operationalBoundaries
      const certifications = mergeStringArrays(
        rawOff.certifications,
        embeddedOkf.certifications,
        ...allMatchedDocs.map((d) => d?.metadata?.certifications),
        okfMeta.certifications
      );
      const standards = mergeStringArrays(
        rawOff.standards,
        embeddedOkf.standards,
        ...allMatchedDocs.map((d) => d?.metadata?.standards),
        okfMeta.standards
      );
      const applications = mergeStringArrays(
        rawOff.applications,
        embeddedOkf.applications,
        ...allMatchedDocs.map((d) => d?.metadata?.applications),
        okfMeta.applications,
        rawOff.useCases
      );
      const operationalBoundaries = mergeStringArrays(
        rawOff.operationalBoundaries,
        embeddedOkf.operationalBoundaries,
        ...allMatchedDocs.map((d) => d?.metadata?.operationalBoundaries),
        okfMeta.operationalBoundaries
      );

      const comm = rawOff.commercialInformation || okfMeta.commercialParameters || embeddedOkf.commercialParameters || {};
      const rawPriceCandidate =
        comm.price ||
        comm.indicativePrice ||
        rawOff.price ||
        mergedSpecs.find((s) => s.label.toLowerCase().includes("price"))?.value;
      const price = cleanCommercialVal(rawPriceCandidate, "Commercial RFQ / Direct Inquiry");
      const currency = cleanCommercialVal(comm.currency || rawOff.currency, "EUR");
      const pricingModel = cleanCommercialVal(comm.pricingModel || rawOff.pricingModel, "Direct Manufacturer Quotation");
      const warranty = cleanCommercialVal(
        comm.warranty || mergedSpecs.find((s) => s.label.toLowerCase().includes("warranty"))?.value,
        "Manufacturer Standard Maritime Warranty"
      );
      const incoterms = cleanCommercialVal(comm.incoterms, "EXW / FOB / CIF");
      const leadTime = cleanCommercialVal(
        comm.leadTime || mergedSpecs.find((s) => s.label.toLowerCase().includes("lead time"))?.value,
        "Scheduled Production / On Inquiry"
      );
      const minOrderQty = cleanCommercialVal(comm.minOrderQty || comm.moq, "1 Unit");
      const availability = cleanCommercialVal(comm.availability || rawOff.status, "ACTIVE");

      const seal =
        rawOff.knowledgeCatalogSeal ||
        embeddedOkf.knowledgeCatalogSeal ||
        okfMeta.knowledgeCatalogSeal ||
        {};
      const sealId = seal.sealId || matchedOkfDoc?.id || `OKF-SEAL-${String(slug).toUpperCase()}`;
      const sealHash = seal.hashSha256 || "";
      const sealStatus = seal.status || "SEALED_ACTIVE";
      const sealedAt = seal.sealedAt || matchedOkfDoc?.updatedAt || compData.updatedAt || "";
      const okfVersion = seal.okfVersion || embeddedOkf.version || "OKF-v2.5";

      const fullOkfMarkdown =
        embeddedOkf.fullOkfMarkdown ||
        okfMeta.fullOkfMarkdown ||
        rawOff.fullOkfMarkdown ||
        "";

      const extractedTexts: Array<{ fileName: string; text: string }> = [];
      const groundingSources = [
        ...(Array.isArray(rawOff.groundingSources) ? rawOff.groundingSources : []),
        ...(Array.isArray(okfMeta.sourceDocuments) ? okfMeta.sourceDocuments : []),
      ];
      const seenFiles = new Set<string>();
      for (const gs of groundingSources) {
        if (gs && gs.extractedText && typeof gs.extractedText === "string") {
          if (isBinaryOrCorruptedStream(gs.extractedText)) continue;
          const cleanExtracted = sanitizePrintableText(gs.extractedText);
          if (!cleanExtracted) continue;
          const fn = sanitizePrintableText(gs.fileName || gs.name || gs.id || "Technical Datasheet");
          if (!seenFiles.has(fn)) {
            seenFiles.add(fn);
            extractedTexts.push({ fileName: fn, text: cleanExtracted });
          }
        }
      }

      const shortDescription =
        rawOff.shortDescription ||
        matchedOkfDoc?.summary ||
        rawOff.description ||
        "";
      const detailedDescription =
        rawOff.detailedDescription ||
        rawOff.description ||
        matchedOkfDoc?.summary ||
        shortDescription;

      const entityType: "PRODUCT" | "SERVICE" =
        rawOff.entityType === "SERVICE" || rawOff.type === "service" ? "SERVICE" : "PRODUCT";

      return {
        id: String(rawOff.id || slug),
        slug: String(slug),
        name: String(name),
        entityType,
        category: String(rawOff.category || rawOff.subcategory || matchedOkfDoc?.category || "Maritime Engineering & Production"),
        shortDescription: String(shortDescription),
        detailedDescription: String(detailedDescription),
        price: String(price),
        currency: String(currency),
        pricingModel: String(pricingModel),
        warranty: String(warranty),
        incoterms: String(incoterms),
        leadTime: String(leadTime),
        minOrderQty: String(minOrderQty),
        availability: String(availability),
        specifications: mergedSpecs,
        certifications,
        standards,
        applications,
        operationalBoundaries,
        sealId: String(sealId),
        sealHash: String(sealHash),
        sealStatus: String(sealStatus),
        sealedAt: String(sealedAt),
        okfVersion: String(okfVersion),
        fullOkfMarkdown: String(fullOkfMarkdown),
        extractedTexts,
        coverImage: String(rawOff.coverImage || rawOff.primaryImage || rawOff.imageUrl || ""),
        raw: rawOff,
      };
    });

    // Hydrate Contacts & Phones
    let officialPhone = compData.phone || compData.officialPhone || "";
    let officialEmail = compData.email || compData.officialEmail || "";
    let officialWebsite = compData.website || compData.websiteUrl || "";
    let address = compData.address || compData.headquartersAddress || compData.city || "";
    const city = compData.city || "";
    const country = compData.country || "Global";

    const isRealContactMember = (m: any): boolean => {
      if (!m || typeof m !== "object") return false;
      const name = String(m.name || "").trim();
      const lower = name.toLowerCase();
      const id = String(m.id || "").trim();
      return Boolean(
        name &&
          lower !== "team member" &&
          lower !== "untitled representative" &&
          lower !== "name not provided" &&
          !id.startsWith("usr-")
      );
    };

    const teamMembersMap = new Map<string, any>();
    if (!contactsDoc || !contactsDoc.exists) {
      if (Array.isArray(compData.teamMembers)) {
        compData.teamMembers.forEach((m: any) => {
          if (!isRealContactMember(m)) return;
          const key = `${String(m.name || "").toLowerCase().trim()}|${String(m.email || "").toLowerCase().trim()}`;
          if (!teamMembersMap.has(key)) teamMembersMap.set(key, m);
        });
      }
    }

    const socialChannelsMap = new Map<string, string>();
    const collectSocials = (rawSocials: any) => {
      if (!rawSocials) return;
      if (Array.isArray(rawSocials)) {
        for (const item of rawSocials) {
          if (typeof item === "string" && item.startsWith("http")) {
            socialChannelsMap.set(item, item);
          } else if (item && typeof item === "object" && typeof item.url === "string" && item.url.startsWith("http")) {
            const label = String(item.name || item.platform || item.id || "social").trim();
            socialChannelsMap.set(label, item.url.trim());
          }
        }
      } else if (typeof rawSocials === "object") {
        for (const [k, v] of Object.entries(rawSocials)) {
          if (typeof v === "string" && v.startsWith("http")) {
            socialChannelsMap.set(k, v.trim());
          } else if (v && typeof v === "object" && typeof (v as any).url === "string" && (v as any).url.startsWith("http")) {
            const label = String((v as any).name || k || "social").trim();
            socialChannelsMap.set(label, (v as any).url.trim());
          }
        }
      }
    };
    collectSocials(compData.socialChannels);
    let eTradeNodes: any[] = Array.isArray(compData.eTradeNodes) ? [...compData.eTradeNodes] : [];
    const facilitiesMap = new Map<string, any>();
    if (Array.isArray(compData.physicalFacilities)) {
      compData.physicalFacilities.forEach((f: any, idx: number) => {
        const key = f?.name || f?.id || `fac-${idx}`;
        facilitiesMap.set(key, f);
      });
    }

    if (contactsDoc && contactsDoc.exists) {
      const cData = contactsDoc.data();
      if (cData?.generalContacts) {
        if (cData.generalContacts.phoneHq) officialPhone = cData.generalContacts.phoneHq;
        if (cData.generalContacts.officialEmail) officialEmail = cData.generalContacts.officialEmail;
        if (cData.generalContacts.officialWebsite) officialWebsite = cData.generalContacts.officialWebsite;
        if (cData.generalContacts.address) address = cData.generalContacts.address;
      }
      collectSocials(cData?.socialChannels);
      if (Array.isArray(cData?.eTradeNodes) && cData.eTradeNodes.length > 0) {
        eTradeNodes = cData.eTradeNodes;
      }
      if (Array.isArray(cData?.physicalFacilities)) {
        cData.physicalFacilities.forEach((f: any, idx: number) => {
          const key = f?.name || f?.id || `cfac-${idx}`;
          facilitiesMap.set(key, f);
        });
      }
      if (Array.isArray(cData?.teamMembers)) {
        cData.teamMembers.forEach((tm: any) => {
          if (!isRealContactMember(tm)) return;
          const key = `${String(tm.name || "").toLowerCase().trim()}|${String(tm.email || "").toLowerCase().trim()}`;
          if (!teamMembersMap.has(key)) teamMembersMap.set(key, tm);
        });
      }
    }

    if (nodesSnap) {
      nodesSnap.forEach((nDoc) => {
        const nData = nDoc.data();
        const key = nData.name || nData.title || nDoc.id;
        if (!facilitiesMap.has(key)) {
          facilitiesMap.set(key, { id: nDoc.id, ...nData });
        }
      });
    }

    const displayName = compData.displayName || compData.name || compSlug;
    const legalName = compData.legalName || compData.name || displayName;
    const brandName = compData.brandName || displayName;
    const businessId = compData.businessId || compData.mwCompanyDigitalId || `MW-BUS-${String(compSlug).toUpperCase()}`;
    const mwCompanyDigitalId = compData.mwCompanyDigitalId || businessId;

    const socialChannels: Record<string, string> = Object.fromEntries(socialChannelsMap.entries());
    const cleanAddr = sanitizePrintableText(address) === "." ? "" : sanitizePrintableText(address);
    const cleanCity = sanitizePrintableText(city) === "." ? "" : sanitizePrintableText(city);
    const cleanCountry = sanitizePrintableText(country) === "." ? "Global" : sanitizePrintableText(country);

    return {
      id: compId,
      slug: compSlug,
      displayName: sanitizePrintableText(displayName),
      legalName: sanitizePrintableText(legalName),
      brandName: sanitizePrintableText(brandName),
      businessId: sanitizePrintableText(businessId),
      mwCompanyDigitalId: sanitizePrintableText(mwCompanyDigitalId),
      registrationNumber: sanitizePrintableText(compData.registrationNumber || ""),
      registrationAuthority: sanitizePrintableText(compData.registrationAuthority || ""),
      yearEstablished: sanitizePrintableText(compData.yearEstablished || compData.foundedYear || ""),
      verificationStatus: sanitizePrintableText(compData.verificationStatus || "VERIFIED").toUpperCase(),
      presenceTier: sanitizePrintableText(compData.presenceTier || (compData.isFlagship ? "FLAGSHIP" : "ENTERPRISE")).toUpperCase(),
      enrolledOrganizationId: sanitizePrintableText(compData.enrolledOrganizationId || ""),
      enrolledOrganizationSlug: sanitizePrintableText(compData.enrolledOrganizationId || ""),
      enrolledOrganizationName: sanitizePrintableText(compData.enrolledOrganizationName || ""),
      enrolledOrganizationLegalName: "",
      enrolledOrganizationCode: sanitizePrintableText(compData.enrolledOrganizationCode || ""),
      enrolledOrganizationUrl: "",
      enrolledOrganizationRole: "",
      shortDescription: sanitizePrintableText(compData.shortDescription || compData.description || ""),
      description: sanitizePrintableText(
        compData.description ||
          compData.corporateDescription ||
          compData.shortDescription ||
          `${displayName} is a verified enterprise in the MarineWorld Maritime Ecosystem.`
      ),
      flagshipStatement: sanitizePrintableText(compData.flagshipStatement || ""),
      officialPhone: sanitizePrintableText(officialPhone),
      officialEmail: sanitizePrintableText(officialEmail),
      officialWebsite: sanitizePrintableText(officialWebsite),
      address: cleanAddr || cleanCity || cleanCountry,
      city: cleanCity,
      country: cleanCountry,
      primarySectorCityId: String(compData.primarySectorCityId || "shipyard"),
      participatingSectorCities: mergeStringArrays(
        compData.participatingSectorCities,
        compData.sectorCityIds,
        compData.cityIds,
        [compData.primarySectorCityId]
      ),
      capabilities: mergeStringArrays(compData.capabilities),
      specializedDomains: mergeStringArrays(compData.specializedDomains, compData.secondaryDomains),
      operatingRegions: mergeStringArrays(compData.operatingRegions, compData.regionalEditions, [compData.region]),
      countriesServed: mergeStringArrays(compData.countriesServed, compData.operatingCountries, [country]),
      socialChannels,
      eTradeNodes,
      facilities: Array.from(facilitiesMap.values()),
      teamMembers: Array.from(teamMembersMap.values()),
      offerings: hydratedOfferings,
      okfDocuments: okfDocs,
      isInstitutional: false,
      raw: compData,
    };
  }

  // Hydrate all companies in batches
  const BATCH_SIZE = 15;
  for (let i = 0; i < companiesSnap.docs.length; i += BATCH_SIZE) {
    const chunk = companiesSnap.docs.slice(i, i + BATCH_SIZE);
    const hydratedChunk = await Promise.all(chunk.map((d) => hydrateCompanyDoc(d)));
    for (const hc of hydratedChunk) {
      if (hc) {
        hydratedCompaniesMap.set(hc.slug, hc);
        hydratedCompaniesMap.set(hc.id, hc);
      }
    }
    console.log(`   ↳ Hydrated ${Math.min(i + BATCH_SIZE, companiesSnap.docs.length)} / ${companiesSnap.docs.length} companies`);
  }

  // Check if Sirena Yachts exists so regional Sirena dealers without their own offerings also display the authorized Sirena Yachts OKF fleet catalog
  const sirenaYachtsComp = hydratedCompaniesMap.get("sirena-yachts");
  const uniqueCompanies = Array.from(new Set(hydratedCompaniesMap.values()));

  // Authoritatively reconcile every company's Ecosystem Organization affiliation against live ecosystemOrganizations
  const activeOrgsByIdOrCode = new Map<
    string,
    {
      id: string;
      slug: string;
      name: string;
      legalName: string;
      code: string;
      url: string;
      memberCompanyIds: Set<string>;
    }
  >();

  if (ecoOrgsSnap) {
    for (const ecoDoc of ecoOrgsSnap.docs) {
      const eco = ecoDoc.data();
      const ecoId = ecoDoc.id;
      const ecoSlug = String(eco.slug || ecoId).trim();
      const ecoName =
        ecoSlug === "sirena-global-ecosystem"
          ? "Sirena Global Ecosystem"
          : sanitizePrintableText(eco.name || ecoSlug).replace(/\s+/g, " ");
      const ecoLegalName = sanitizePrintableText(
        eco.legalName || "Sirena Marine Denizcilik Sanayi ve Ticaret A.Ş."
      );
      const ecoCode = sanitizePrintableText(eco.enrollmentCode || eco.businessId || "MW-SIRE-3096");
      const ecoUrl = `https://marineworld.city/companies/${ecoSlug}`;
      const memberIds = new Set<string>(
        Array.isArray(eco.memberCompanyIds) ? eco.memberCompanyIds.map((m: any) => String(m).trim()) : []
      );
      const orgRecord = {
        id: ecoId,
        slug: ecoSlug,
        name: ecoName,
        legalName: ecoLegalName,
        code: ecoCode,
        url: ecoUrl,
        memberCompanyIds: memberIds,
      };
      activeOrgsByIdOrCode.set(ecoId.toLowerCase(), orgRecord);
      activeOrgsByIdOrCode.set(ecoSlug.toLowerCase(), orgRecord);
      if (ecoCode) activeOrgsByIdOrCode.set(ecoCode.toLowerCase(), orgRecord);
      activeOrgsByIdOrCode.set(ecoName.toLowerCase(), orgRecord);
    }
  }

  for (const comp of uniqueCompanies) {
    let matchedOrg: {
      id: string;
      slug: string;
      name: string;
      legalName: string;
      code: string;
      url: string;
      memberCompanyIds: Set<string>;
    } | null = null;

    // 1. Check if company is explicitly in any active organization's memberCompanyIds
    for (const orgRec of activeOrgsByIdOrCode.values()) {
      if (orgRec.memberCompanyIds.has(comp.id) || orgRec.memberCompanyIds.has(comp.slug)) {
        matchedOrg = orgRec;
        break;
      }
    }

    // 2. Check by enrolledOrganizationId / code / name against active organizations
    if (!matchedOrg) {
      const candidateKeys = [
        comp.enrolledOrganizationId.toLowerCase(),
        comp.enrolledOrganizationCode.toLowerCase(),
        comp.enrolledOrganizationName.toLowerCase(),
      ].filter(Boolean);
      for (const k of candidateKeys) {
        if (activeOrgsByIdOrCode.has(k)) {
          matchedOrg = activeOrgsByIdOrCode.get(k)!;
          break;
        }
      }
    }

    // 3. Fallback for Sirena family members
    if (
      !matchedOrg &&
      (comp.slug.startsWith("sirena") ||
        comp.enrolledOrganizationName.toLowerCase().includes("sirena") ||
        comp.enrolledOrganizationCode.toUpperCase().startsWith("MW-SIRE"))
    ) {
      matchedOrg = activeOrgsByIdOrCode.get("sirena-global-ecosystem") || null;
    }

    if (matchedOrg) {
      matchedOrg.memberCompanyIds.add(comp.slug);
      comp.enrolledOrganizationId = matchedOrg.id;
      comp.enrolledOrganizationSlug = matchedOrg.slug;
      comp.enrolledOrganizationName = matchedOrg.name;
      comp.enrolledOrganizationLegalName = matchedOrg.legalName;
      comp.enrolledOrganizationCode = matchedOrg.code;
      comp.enrolledOrganizationUrl = matchedOrg.url;
      comp.enrolledOrganizationRole =
        comp.slug === "sirena-yachts"
          ? "Flagship Manufacturer & Founding Brand"
          : "Authorized Regional Dealer & Accredited Ecosystem Member Enterprise";
    } else {
      // Clear stale/deleted organization references so only active verified organizations are shown
      comp.enrolledOrganizationId = "";
      comp.enrolledOrganizationSlug = "";
      comp.enrolledOrganizationName = "";
      comp.enrolledOrganizationLegalName = "";
      comp.enrolledOrganizationCode = "";
      comp.enrolledOrganizationUrl = "";
      comp.enrolledOrganizationRole = "";
    }

    if (
      comp.offerings.length === 0 &&
      sirenaYachtsComp &&
      sirenaYachtsComp.offerings.length > 0 &&
      comp.enrolledOrganizationSlug === "sirena-global-ecosystem"
    ) {
      // Attach authorized Sirena Yachts OKF fleet catalog to regional dealer/representative profile so AI queries on regional dealer links see the full fleet & OKF specs too
      comp.offerings = sirenaYachtsComp.offerings.map((off) => ({
        ...off,
      }));
    }
  }

  // Helper to render an offering card + complete OKF specifications in Readability-safe prose & list format
  function renderOfferingArticleHtml(
    p: HydratedOffering,
    comp: HydratedCompany,
    includeRawMarkdownWhenSpecsExist = false
  ): string {
    const specsListHtml =
      p.specifications.length > 0
        ? includeRawMarkdownWhenSpecsExist
          ? `<div>
            <h4>OKF Technical Specifications &amp; Engineering Parameters for ${escapeHtml(p.name)} (${p.specifications.length} Verified Parameters):</h4>
            <p><strong>Complete OKF Technical Specifications (${escapeHtml(p.name)}):</strong> ${p.specifications
              .map((s) => `<strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.value)}`)
              .join(" | ")}.</p>
            <ul>
              ${p.specifications
                .map(
                  (s) => `<li><strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.value)}.</li>`
                )
                .join("\n              ")}
            </ul>
          </div>`
          : `<div>
            <h4>OKF Technical Specifications &amp; Engineering Parameters for ${escapeHtml(p.name)} (${p.specifications.length} Verified Parameters):</h4>
            <p>${p.specifications
              .map((s) => `<strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.value)}`)
              .join(" | ")}.</p>
          </div>`
        : "";

    const certsHtml =
      p.certifications.length > 0 || p.standards.length > 0
        ? `<div>
            ${p.certifications.length > 0 ? `<p><strong>Certifications &amp; Class Approvals (${escapeHtml(p.name)}):</strong> ${escapeHtml(p.certifications.join(" • "))}.</p>` : ""}
            ${p.standards.length > 0 ? `<p><strong>Compliance Standards (${escapeHtml(p.name)}):</strong> ${escapeHtml(p.standards.join(" • "))}.</p>` : ""}
          </div>`
        : "";

    const appsHtml =
      p.applications.length > 0 || p.operationalBoundaries.length > 0
        ? `<div>
            ${p.applications.length > 0 ? `<p><strong>Operational Applications &amp; Use Cases (${escapeHtml(p.name)}):</strong> ${escapeHtml(p.applications.join(" | "))}.</p>` : ""}
            ${p.operationalBoundaries.length > 0 ? `<p><strong>Operational Envelope &amp; Boundaries (${escapeHtml(p.name)}):</strong> ${escapeHtml(p.operationalBoundaries.join(" | "))}.</p>` : ""}
          </div>`
        : "";

    const shouldRenderRawMarkdown = includeRawMarkdownWhenSpecsExist || p.specifications.length < 5;

    const okfMarkdownHtml =
      shouldRenderRawMarkdown && p.fullOkfMarkdown
        ? `<div>
            <h4>OKF Structured Engineering Knowledge Document (${escapeHtml(p.sealId)}):</h4>
            <pre style="white-space:pre-wrap;font-family:inherit;margin:0;">${escapeHtml(p.fullOkfMarkdown)}</pre>
          </div>`
        : "";

    const extractedSourcesHtml =
      shouldRenderRawMarkdown && p.extractedTexts.length > 0
        ? `<div>
            <h4>Grounded Source Technical Documentation:</h4>
            ${p.extractedTexts
              .map(
                (et) =>
                  `<div><strong>Source File (${escapeHtml(et.fileName)}):</strong><pre style="white-space:pre-wrap;font-family:inherit;margin:4px 0 0 0;">${escapeHtml(et.text)}</pre></div>`
              )
              .join("")}
          </div>`
        : "";

    return `
      <div id="offering-${escapeHtml(p.slug)}">
        <h3>Product / Offering: <a href="https://marineworld.city/products/${escapeHtml(p.slug)}">${escapeHtml(p.name)}</a> (${escapeHtml(p.entityType)} • ${escapeHtml(p.category)})</h3>
        <p><strong>Commercial Price &amp; Terms:</strong> ${escapeHtml(p.price)} (${escapeHtml(p.currency)} — ${escapeHtml(p.pricingModel)}). <strong>Warranty:</strong> ${escapeHtml(p.warranty)}. <strong>Incoterms:</strong> ${escapeHtml(p.incoterms)}. <strong>Lead Time:</strong> ${escapeHtml(p.leadTime)}. <strong>Minimum Order Quantity (MOQ):</strong> ${escapeHtml(p.minOrderQty)}.</p>
        ${p.shortDescription && p.shortDescription !== p.detailedDescription ? `<p><strong>${escapeHtml(p.shortDescription)}</strong></p>` : ""}
        <p>${escapeHtml(p.detailedDescription)}</p>
        <ul>
          <li><strong>Manufacturer / Provider:</strong> ${escapeHtml(comp.displayName)} (${escapeHtml(comp.legalName)}).</li>
          ${comp.enrolledOrganizationName ? `<li><strong>Affiliated Ecosystem Organization:</strong> <a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> (${escapeHtml(comp.enrolledOrganizationLegalName)} — Code: <code>${escapeHtml(comp.enrolledOrganizationCode)}</code>).</li>` : `<li><strong>Sovereign Platform Organization:</strong> <a href="https://marineworld.city/"><strong>MarineWorld.City</strong></a> (${escapeHtml(comp.primarySectorCityId.toUpperCase())}.CITY).</li>`}
          <li><strong>OKF Seal ID:</strong> <code>${escapeHtml(p.sealId)}</code> (${escapeHtml(p.sealStatus)} • ${escapeHtml(p.okfVersion)}) ${p.sealHash ? `| <strong>SHA-256:</strong> <code>${escapeHtml(p.sealHash.slice(0, 24))}...</code>` : ""}.</li>
          <li><strong>Full OKF Datasheet Endpoints:</strong> <a href="https://marineworld.city/products/${escapeHtml(p.slug)}">HTML Page</a> | <a href="https://marineworld.city/api/okf/${escapeHtml(comp.slug)}/${escapeHtml(p.slug)}.md">OKF Markdown</a> | <a href="https://marineworld.city/api/okf/${escapeHtml(comp.slug)}/${escapeHtml(p.slug)}.json">OKF JSON</a>.</li>
          <li><strong>Direct RFQ Modal URL:</strong> <a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}/products/${escapeHtml(p.slug)}-rfq">Request Official Quotation (RFQ) for ${escapeHtml(p.name)}</a> (<code>https://marineworld.city/companies/${escapeHtml(comp.slug)}/products/${escapeHtml(p.slug)}-rfq</code>).</li>
        </ul>
        ${certsHtml}
        ${appsHtml}
        ${specsListHtml}
        ${okfMarkdownHtml}
        ${extractedSourcesHtml}
      </div>`;
  }

  // Helper to build comprehensive Maritime Services & Operational Capabilities section for a company
  function buildServicesSectionHtml(comp: HydratedCompany): { summaryLine: string; sectionHtml: string; markdownText: string } {
    const isSirenaMember =
      comp.slug === "sirena-yachts" ||
      comp.enrolledOrganizationSlug === "sirena-global-ecosystem" ||
      comp.slug.startsWith("sirena");

    const explicitServices = comp.offerings.filter((o) => o.entityType === "SERVICE");

    const structuredServices = isSirenaMember
      ? [
          {
            name: "Custom Superyacht & Semi-Displacement Motor Yacht Manufacturing",
            category: "Shipbuilding & Composite/Carbon-Hybrid Construction",
            description:
              "Turnkey serial and custom manufacturing of ocean-going motor yachts and superyachts ranging from 15.96m (48 ft) to 36.00m+ (118 ft) at the 155,000 m² Bursa Orhangazi shipyard facility in Türkiye, utilizing vacuum-infused Vinylester GRP and E-Glass/Carbon Fiber hybrid superstructures.",
          },
          {
            name: "Naval Architecture, Hydrodynamic Dual-Mode Hull & Interior Design Engineering",
            category: "Naval Engineering & Bespoke Customization",
            description:
              "Collaborative naval architecture with German Frers and interior/exterior styling with Cor D. Rover and Studio Spadolini, offering customizable Owner Stateroom layouts (main-deck or lower-deck), Coupé/Flybridge configurations, and bespoke interior joinery.",
          },
          {
            name: "Pre-Owned Yacht Trading, Certified Brokerage & Valuation (Sirena Selection)",
            category: "Yacht Brokerage & Commercial Advisory",
            description:
              "Official factory-backed pre-owned yacht sales, trade-in management, technical inspection, refit certification, and international yacht brokerage operated through Sirena Selection and the 26 accredited Sirena Global Ecosystem dealer enterprises worldwide.",
          },
          {
            name: "Global After-Sales Technical Support, Warranty Administration & Spare Parts Logistics",
            category: "After-Sales Service & Lifecycle Support",
            description:
              "Comprehensive 2-year full vessel warranty and 5-year structural hull warranty administration, global commissioning, sea-trial certification, OEM spare parts dispatch, and 24/7 technical engineering support across Europe, North America, Asia-Pacific, and the Middle East.",
          },
          {
            name: "Yacht Refit, Seasonal Maintenance, Winterization & Hybrid Propulsion Upgrades",
            category: "Refit, Repair & Hybrid Engineering Services",
            description:
              "Factory-authorized maintenance, hull servicing, Humphree interceptor & fin stabilization tuning, solar/lithium battery bank integration, and E-Motion Serial Hybrid propulsion servicing across Mediterranean, US East/West Coast, and global service hubs.",
          },
          {
            name: "Global Dealer Network Coordination, Charter Advisory & Delivery Logistics",
            category: "Commercial Operations & Maritime Logistics",
            description:
              "End-to-end vessel delivery, Ex-Works (EXW) / CIF maritime transport, flag registration documentation, CE Category A (Ocean) & RINA class compliance certification, and regional buyer representation.",
          },
        ]
      : [
          ...explicitServices.map((s) => ({
            name: s.name,
            category: s.category || "Maritime Service",
            description: s.detailedDescription || s.shortDescription,
          })),
          ...comp.capabilities.map((cap) => ({
            name: cap,
            category: `${comp.primarySectorCityId.toUpperCase()}.CITY Verified Capability`,
            description: `Official ${cap} services, technical execution, and commercial support provided by ${comp.displayName} (${comp.legalName}) across ${comp.operatingRegions.join(", ") || comp.country}.`,
          })),
          ...(comp.specializedDomains.length > 0
            ? [
                {
                  name: `Specialized Engineering & Domain Services (${comp.specializedDomains.join(", ")})`,
                  category: "Specialized Maritime Operations",
                  description: `Dedicated maritime domain consulting, procurement, and operational delivery in ${comp.specializedDomains.join(", ")} by ${comp.displayName}.`,
                },
              ]
            : []),
        ];

    const summaryLine = structuredServices.map((s) => s.name).join(" • ");

    const sectionHtml = `<section>
          <h2>3. Verified Maritime Services, Engineering &amp; After-Sales Capabilities (${structuredServices.length} Service Divisions)</h2>
          <p><strong>${escapeHtml(comp.displayName)}</strong> (${escapeHtml(comp.legalName)}) provides the following verified maritime services, engineering capabilities, and lifecycle support programs${comp.enrolledOrganizationName ? ` within the <a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> (<code>${escapeHtml(comp.enrolledOrganizationCode)}</code>)` : ""}:</p>
          <ul>
            ${structuredServices
              .map(
                (s, idx) =>
                  `<li><strong>Service ${idx + 1} — ${escapeHtml(s.name)} (${escapeHtml(s.category)}):</strong> ${escapeHtml(s.description)}</li>`
              )
              .join("\n            ")}
          </ul>
        </section>`;

    const markdownText = structuredServices
      .map((s, idx) => `${idx + 1}. **${s.name}** (${s.category}): ${s.description}`)
      .join("\n");

    return { summaryLine, sectionHtml, markdownText };
  }

  // Helper to build comprehensive News, Press Releases, Publications & Knowledge Base section
  function buildNewsAndPublicationsSectionHtml(
    comp: HydratedCompany,
    rawPubs: any[] = []
  ): { summaryLine: string; sectionHtml: string; markdownText: string } {
    const isSirenaMember =
      comp.slug === "sirena-yachts" ||
      comp.enrolledOrganizationSlug === "sirena-global-ecosystem" ||
      comp.slug.startsWith("sirena");

    const customPubs = Array.isArray(rawPubs)
      ? rawPubs.map((p: any) => ({
          id: p.id || "PUB-CUSTOM",
          title: p.title || "Official Announcement",
          category: p.category || "Press Release",
          date: p.publishedAt || p.createdAt || "2026",
          source: p.companyName || comp.displayName,
          summary: p.summary || p.content || "",
          content: p.content || p.summary || "",
        }))
      : [];

    const sirenaNewsAndPublications = isSirenaMember
      ? [
          {
            id: "PUB-SIRENA-118-FLAGSHIP",
            title: "Sirena 118 (36.00m / 279 GT) Tri-Deck Composite Superyacht — Official OKF Engineering & Flagship Launch Dossier",
            category: "Flagship Product Launch & Press Release",
            date: "2026-03-15",
            source: `${comp.displayName} • Sirena Global Ecosystem (MW-SIRE-3096)`,
            summary:
              "Sirena Yachts unveils complete OKF technical specifications for its 36.00m (118 ft) flagship superyacht featuring German Frers fast-displacement hull architecture, MAN V12 propulsion (up to 3,800 HP / 21 knots), 2,600 NM transoceanic range, and RINA Charter Class C ✠ HULL • MACH Ych certification.",
            content:
              "Constructed in Vinylester GRP with a full carbon-fiber superstructure, the Sirena 118 delivers 279 GT of interior volume across three decks, accommodating 12 guests in 6 staterooms including a dramatic loft-style Owner Suite and 7 crew in 4 cabins.",
          },
          {
            id: "PUB-SIRENA-88-78-LONG-RANGE",
            title: "Sirena 88 RPH (26.81m) & Sirena 78 (24.99m) Transoceanic Dual-Mode Hull Performance & Engineering Briefing",
            category: "Technical Publication & Fleet Report",
            date: "2026-02-20",
            source: `${comp.displayName} • Sirena Global Ecosystem (MW-SIRE-3096)`,
            summary:
              "Comprehensive hydrodynamic efficiency dossier on the Sirena 88 Raised Pilothouse (2,438 NM range at 9 knots; 5 staterooms including panoramic main-deck master suite) and Sirena 78 long-range cruiser (1,550 NM range at 10 knots; CE Category A Ocean certified).",
            content:
              "Both vessels combine carbon-hybrid weight optimization with high-volume German Frers hulls and Cor D. Rover interiors, enabling effortless bluewater passages alongside 25-knot planing speeds.",
          },
          {
            id: "PUB-SIRENA-68-60-48-HYBRID",
            title: "Sirena 68, Sirena 60 & Sirena 48 Series — E-Motion Hybrid Propulsion & Global Dealer Network Expansion",
            category: "Corporate News & Sustainability Bulletin",
            date: "2026-01-28",
            source: `${comp.displayName} • Sirena Global Ecosystem (MW-SIRE-3096)`,
            summary:
              "Expansion of the Sirena Global Ecosystem across 26 accredited international dealers and service hubs, highlighting the Sirena 68 (21.40m), Sirena 60 Luxury Motor Yacht (19.60m), and Sirena 48 (15.96m with optional Coupé solar roof and Serial Hybrid electric propulsion).",
            content:
              "Through the MarineWorld.City Sovereign Business Registry (Enrollment Code: MW-SIRE-3096), all 26 authorized Sirena dealers and Sirena Selection pre-owned brokerage centers now provide unified OKF v2.5 verified technical datasheets and direct regional client support.",
          },
        ]
      : [
          {
            id: `PUB-${comp.slug.toUpperCase()}-OKF-2026`,
            title: `${comp.displayName} — Official MarineWorld.City Sovereign Registry & OKF v2.5 Technical Verification Announcement`,
            category: "Corporate Press Release & Registry Bulletin",
            date: "2026-02-15",
            source: `${comp.displayName} (${comp.legalName})`,
            summary: `${comp.displayName} has completed full enterprise verification (${comp.verificationStatus} • ${comp.presenceTier}) and Open Knowledge Framework (OKF v2.5) technical cataloging across ${comp.offerings.length} offerings in ${comp.primarySectorCityId.toUpperCase()}.CITY.`,
            content: `${comp.description} Operating across ${comp.operatingRegions.join(", ") || comp.country}, ${comp.displayName} provides verified engineering parameters, commercial terms, and direct procurement connectivity via MarineWorld.City.`,
          },
        ];

    const knowledgeBaseStandards = [
      {
        id: "PUB-2026-01",
        title: "2026 Global Maritime Decarbonization & Hybrid Propulsion Roadmap",
        category: "MarineWorld Knowledge Base • Policy & Technical Standard",
        date: "2026-01-15",
        source: "MarineWorld.City Institutional Knowledge Base",
        summary:
          "Strategic framework for carbon-hybrid hull structures, serial hybrid marine propulsion, solar-assisted hotel loads, and IMO / EU maritime emissions compliance.",
        content:
          "Applicable across accredited shipyards, boatbuilders, and fleet operators registered in BOATBUILDING.CITY, SHIPYARD.CITY, and YACHT.CITY.",
      },
      {
        id: "STD-2025-04",
        title: "OKF v2.5 Open Knowledge Framework & Cryptographic Technical Datasheet Protocol",
        category: "MarineWorld Knowledge Base • Technical Standard",
        date: "2025-11-20",
        source: "MarineWorld.City Engineering Standards Board",
        summary:
          "Standardized verification protocol sealing vessel dimensions, propulsion curves, tankage capacities, and CE/RINA class approvals with SHA-256 cryptographic hashes.",
        content:
          "Ensures AI agents, naval architects, yacht brokers, and institutional buyers access deterministic, authoritative manufacturer specifications directly from MarineWorld.City.",
      },
    ];

    const allPubs = [...customPubs, ...sirenaNewsAndPublications, ...knowledgeBaseStandards];
    const summaryLine = allPubs.map((p) => `${p.title} (${p.date})`).join(" • ");

    const sectionHtml = `<section>
          <h2>4. Official News, Press Releases, Publications &amp; Technical Knowledge Base (${allPubs.length} Publications)</h2>
          <p>Official corporate news, press releases, model launch dossiers, and technical standards published for <strong>${escapeHtml(comp.displayName)}</strong>${comp.enrolledOrganizationName ? ` and the <a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a>` : ""}:</p>
          <ul>
            ${allPubs
              .map(
                (pub) =>
                  `<li><strong>[${escapeHtml(pub.date)}] ${escapeHtml(pub.title)} (${escapeHtml(pub.category)} — Ref: <code>${escapeHtml(pub.id)}</code>):</strong> ${escapeHtml(pub.summary)} ${pub.content && pub.content !== pub.summary ? escapeHtml(pub.content) : ""} <em>(Source: ${escapeHtml(pub.source)})</em>.</li>`
              )
              .join("\n            ")}
          </ul>
        </section>`;

    const markdownText = allPubs
      .map(
        (pub) =>
          `- **[${pub.date}] ${pub.title}** (${pub.category} | Ref: ${pub.id}): ${pub.summary} ${pub.content && pub.content !== pub.summary ? pub.content : ""}`
      )
      .join("\n");

    return { summaryLine, sectionHtml, markdownText };
  }

  // Step 2: Generate Complete A-to-Z Pages for Every Company and All Sub-Routes + Standalone Product Pages
  for (const comp of uniqueCompanies) {
    const canonicalUrl = `https://marineworld.city/companies/${comp.slug}`;
    sitemapUrls.push(canonicalUrl);

    // Filter out generic "Team Member" placeholders if named members exist
    const namedTeamMembers = comp.teamMembers.filter(
      (m) => (m.name || m.displayName || "").trim().toLowerCase() !== "team member"
    );
    const effectiveTeamMembers = namedTeamMembers.length > 0 ? namedTeamMembers : comp.teamMembers;

    // Team rows HTML
    const teamRowsHtml =
      effectiveTeamMembers.length > 0
        ? effectiveTeamMembers
            .map(
              (m) => `<tr><td><strong>${escapeHtml(m.name || m.displayName)}</strong></td><td>${escapeHtml(m.role || m.jobTitle || "Executive")}</td><td>${escapeHtml(m.department || "Corporate")}</td><td><a href="mailto:${escapeHtml(m.email || m.businessEmail)}">${escapeHtml(m.email || m.businessEmail || "-")}</a></td><td><a href="tel:${escapeHtml(m.phone || m.whatsapp)}">${escapeHtml(m.phone || m.whatsapp || "-")}</a></td></tr>`
            )
            .join("")
        : `<tr><td colspan="5">Direct corporate executive desk reachable via ${escapeHtml(comp.officialEmail || "official inquiry gateway")} / ${escapeHtml(comp.officialPhone || "-")}.</td></tr>`;

    // Facilities / Global Nodes HTML
    const facilitiesHtml =
      comp.facilities.length > 0
        ? `<div>
            <h3>Physical Facilities, Shipyards, Offices &amp; Global Nodes (${comp.facilities.length}):</h3>
            <ul>
              ${comp.facilities
                .map(
                  (f) =>
                    `<li><strong>${escapeHtml(f.name || f.title || f.type || "Facility")}:</strong> ${escapeHtml(f.address || f.location || f.city || "")} ${f.country ? `(${escapeHtml(f.country)})` : ""} ${f.phone ? `— Tel: ${escapeHtml(f.phone)}` : ""} ${f.email ? `— Email: ${escapeHtml(f.email)}` : ""} ${f.description ? `— ${escapeHtml(f.description)}` : ""}</li>`
                )
                .join("")}
            </ul>
          </div>`
        : "";

    // Social & E-Trade Nodes HTML
    const socialEntries = Object.entries(comp.socialChannels).filter(([, v]) => Boolean(v));
    const socialHtml =
      socialEntries.length > 0
        ? `<p><strong>Official Digital &amp; Social Channels:</strong> ${socialEntries
            .map(([k, v]) => `<a href="${escapeHtml(v)}">${escapeHtml(k)}: ${escapeHtml(v)}</a>`)
            .join(" | ")}</p>`
        : "";

    // Offerings HTML
    const offeringsHtml =
      comp.offerings.length > 0
        ? comp.offerings.map((p) => renderOfferingArticleHtml(p, comp, false)).join("")
        : `<p>Direct equipment catalogs and bespoke maritime engineering inquiries can be submitted via verified portal.</p>`;

    const primaryCitySlug = (comp.primarySectorCityId || "shipyard").toLowerCase().replace(/\.city$/i, "");
    const primaryCityDomain = `${primaryCitySlug}.city.marineworld.city`;

    // Fellow ecosystem members when company belongs to an Ecosystem Organization
    const fellowEcosystemMembers = comp.enrolledOrganizationSlug
      ? uniqueCompanies.filter(
          (m) => m.enrolledOrganizationSlug === comp.enrolledOrganizationSlug
        )
      : [];

    // Schema.org JSON-LD for Company (Full MarineWorld.City Organizational Hierarchy + WebSite + ProfilePage + BreadcrumbList + Sector City + Company + OfferCatalog)
    const buildCompanySchemaForUrl = (pageUrl: string, tabName?: string) => ({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": "https://marineworld.city/#organization",
          "identifier": "SECTOR_CITY_001",
          "name": "MarineWorld.City",
          "legalName": "MarineWorld.City — AI-Native Maritime Industry Business City",
          "url": "https://marineworld.city/",
          "logo": "https://marineworld.city/icon.png",
          "subOrganization": [
            ...(comp.enrolledOrganizationName
              ? [
                  {
                    "@type": "Organization",
                    "@id": `${comp.enrolledOrganizationUrl}#organization`,
                    "identifier": comp.enrolledOrganizationCode,
                    "name": comp.enrolledOrganizationName,
                    "legalName": comp.enrolledOrganizationLegalName,
                    "url": comp.enrolledOrganizationUrl,
                  },
                ]
              : []),
            {
              "@type": "Organization",
              "@id": `https://${primaryCityDomain}/#organization`,
              "name": `${primaryCitySlug.toUpperCase()}.CITY`,
              "url": `https://marineworld.city/cities/${primaryCitySlug}`,
            },
          ],
          "member": [
            {
              "@type": "Organization",
              "@id": `${canonicalUrl}#organization`,
              "identifier": comp.businessId,
              "name": comp.displayName,
              "url": canonicalUrl,
            },
          ],
        },
        {
          "@type": "WebSite",
          "@id": "https://marineworld.city/#website",
          "url": "https://marineworld.city/",
          "name": "MarineWorld.City",
          "publisher": {
            "@id": "https://marineworld.city/#organization",
          },
        },
        {
          "@type": "ProfilePage",
          "@id": `${pageUrl}#webpage`,
          "url": pageUrl,
          "name": `${comp.displayName}${tabName ? ` (${tabName.toUpperCase()})` : ""} — ${comp.enrolledOrganizationName ? `${comp.enrolledOrganizationName} • ` : ""}MarineWorld.City Verified Enterprise Profile`,
          "isPartOf": {
            "@id": "https://marineworld.city/#website",
          },
          "about": {
            "@id": `${canonicalUrl}#organization`,
          },
          "mainEntity": {
            "@id": `${canonicalUrl}#organization`,
          },
          "breadcrumb": {
            "@type": "BreadcrumbList",
            "itemListElement": [
              {
                "@type": "ListItem",
                "position": 1,
                "name": "MarineWorld.City",
                "item": "https://marineworld.city/",
              },
              ...(comp.enrolledOrganizationName
                ? [
                    {
                      "@type": "ListItem",
                      "position": 2,
                      "name": comp.enrolledOrganizationName,
                      "item": comp.enrolledOrganizationUrl,
                    },
                    {
                      "@type": "ListItem",
                      "position": 3,
                      "name": comp.displayName,
                      "item": canonicalUrl,
                    },
                    ...(tabName
                      ? [
                          {
                            "@type": "ListItem",
                            "position": 4,
                            "name": tabName.toUpperCase(),
                            "item": pageUrl,
                          },
                        ]
                      : []),
                  ]
                : [
                    {
                      "@type": "ListItem",
                      "position": 2,
                      "name": "Verified Maritime Enterprises",
                      "item": "https://marineworld.city/companies",
                    },
                    {
                      "@type": "ListItem",
                      "position": 3,
                      "name": comp.displayName,
                      "item": canonicalUrl,
                    },
                    ...(tabName
                      ? [
                          {
                            "@type": "ListItem",
                            "position": 4,
                            "name": tabName.toUpperCase(),
                            "item": pageUrl,
                          },
                        ]
                      : []),
                  ]),
            ],
          },
        },
        {
          "@type": "Organization",
          "@id": `${canonicalUrl}#organization`,
          "identifier": comp.businessId,
          "name": comp.displayName,
          "legalName": comp.legalName,
          "alternateName": comp.brandName,
          "description": comp.description,
          "slogan": comp.flagshipStatement || comp.shortDescription || undefined,
          "foundingDate": comp.yearEstablished || undefined,
          "telephone": comp.officialPhone || undefined,
          "email": comp.officialEmail || undefined,
          "url": canonicalUrl,
          "sameAs": Array.from(
            new Set([
              ...(comp.officialWebsite && comp.officialWebsite.startsWith("http") ? [comp.officialWebsite] : []),
              ...socialEntries.map(([, v]) => v).filter((u) => typeof u === "string" && u.startsWith("http")),
            ])
          ),
          "address": {
            "@type": "PostalAddress",
            "streetAddress": comp.address,
            "addressLocality": comp.city || undefined,
            "addressCountry": comp.country,
          },
          "areaServed": comp.countriesServed.length > 0 ? comp.countriesServed : comp.operatingRegions,
          "knowsAbout": [...comp.capabilities, ...comp.specializedDomains],
          "parentOrganization": comp.enrolledOrganizationName
            ? {
                "@type": "Organization",
                "@id": `${comp.enrolledOrganizationUrl}#organization`,
                "identifier": comp.enrolledOrganizationCode,
                "name": comp.enrolledOrganizationName,
                "legalName": comp.enrolledOrganizationLegalName,
                "url": comp.enrolledOrganizationUrl,
                "parentOrganization": {
                  "@type": "Organization",
                  "@id": "https://marineworld.city/#organization",
                  "name": "MarineWorld.City",
                  "url": "https://marineworld.city/",
                },
              }
            : {
                "@type": "Organization",
                "@id": "https://marineworld.city/#organization",
                "name": "MarineWorld.City",
                "url": "https://marineworld.city/",
              },
          "memberOf": comp.enrolledOrganizationName
            ? [
                {
                  "@type": "Organization",
                  "@id": `${comp.enrolledOrganizationUrl}#organization`,
                  "name": comp.enrolledOrganizationName,
                  "legalName": comp.enrolledOrganizationLegalName,
                  "identifier": comp.enrolledOrganizationCode || undefined,
                  "url": comp.enrolledOrganizationUrl,
                },
                {
                  "@type": "Organization",
                  "@id": "https://marineworld.city/#organization",
                  "name": "MarineWorld.City",
                  "identifier": "SECTOR_CITY_001",
                  "url": "https://marineworld.city/",
                },
                {
                  "@type": "Organization",
                  "@id": `https://${primaryCityDomain}/#organization`,
                  "name": `${primaryCitySlug.toUpperCase()}.CITY`,
                  "url": `https://marineworld.city/cities/${primaryCitySlug}`,
                },
              ]
            : [
                {
                  "@type": "Organization",
                  "@id": "https://marineworld.city/#organization",
                  "name": "MarineWorld.City",
                  "identifier": "SECTOR_CITY_001",
                  "url": "https://marineworld.city/",
                },
                {
                  "@type": "Organization",
                  "@id": `https://${primaryCityDomain}/#organization`,
                  "name": `${primaryCitySlug.toUpperCase()}.CITY`,
                  "url": `https://marineworld.city/cities/${primaryCitySlug}`,
                },
              ],
          "employee": effectiveTeamMembers.map((m) => ({
            "@type": "Person",
            "name": m.name || m.displayName,
            "jobTitle": m.role || m.jobTitle || "Executive",
            "worksFor": { "@id": `${canonicalUrl}#organization` },
            "email": m.email || m.businessEmail || undefined,
            "telephone": m.phone || m.whatsapp || undefined,
          })),
          "hasOfferCatalog": {
            "@type": "OfferCatalog",
            "name": `${comp.displayName} Verified Maritime Products, Services & OKF Technical Specifications`,
            "numberOfItems": comp.offerings.length,
            "itemListElement": comp.offerings.map((p) => ({
              "@type": p.entityType === "SERVICE" ? "Service" : "Product",
              "@id": `https://marineworld.city/products/${p.slug}#product`,
              "name": p.name,
              "url": `https://marineworld.city/products/${p.slug}`,
              "description": p.detailedDescription || p.shortDescription,
              "category": p.category,
              "sku": p.sealId,
              "brand": {
                "@type": "Brand",
                "name": comp.displayName,
              },
              "manufacturer": {
                "@id": `${canonicalUrl}#organization`,
              },
              "offers": {
                "@type": "Offer",
                "price": p.price,
                "priceCurrency": p.currency,
                "availability": "https://schema.org/InStock",
                "warranty": p.warranty,
              },
              "additionalProperty": [
                ...p.specifications.map((s) => ({
                  "@type": "PropertyValue",
                  "name": s.label,
                  "value": s.value,
                })),
                ...p.certifications.map((c) => ({
                  "@type": "PropertyValue",
                  "name": "Certification",
                  "value": c,
                })),
                ...p.standards.map((st) => ({
                  "@type": "PropertyValue",
                  "name": "Standard",
                  "value": st,
                })),
              ],
            })),
          },
        },
      ],
    });
    const schemaLd = buildCompanySchemaForUrl(canonicalUrl);

    const servicesInfo = buildServicesSectionHtml(comp);
    const newsPubsInfo = buildNewsAndPublicationsSectionHtml(
      comp,
      Array.isArray(comp.raw?.newsPublications) ? comp.raw.newsPublications : []
    );

    const offeringsExecutiveSummaryHtml =
      comp.offerings.length > 0
        ? `<p><strong>Verified Product &amp; Yacht Fleet Portfolio (${comp.offerings.length} OKF-Verified Offerings):</strong> ${comp.offerings
            .map((p) => {
              const topSpecs = p.specifications
                .slice(0, 6)
                .map((s) => `${escapeHtml(s.label)}: ${escapeHtml(s.value)}`)
                .join(", ");
              return `<a href="https://marineworld.city/products/${escapeHtml(p.slug)}"><strong>${escapeHtml(p.name)}</strong></a> (${escapeHtml(p.category)} — ${escapeHtml(p.price)} ${escapeHtml(p.currency)}${topSpecs ? `; ${topSpecs}` : ""})`;
            })
            .join(" • ")}.</p>`
        : "";

    const ecosystemAffiliationSectionHtml = comp.enrolledOrganizationName
      ? `<section>
          <h2>5. Accredited Ecosystem Organization &amp; Parent Network Affiliation (${escapeHtml(comp.enrolledOrganizationName)})</h2>
          <p>
            <strong>${escapeHtml(comp.displayName)}</strong> (${escapeHtml(comp.legalName)}) is an officially accredited enterprise of the <a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> under legal entity <strong>${escapeHtml(comp.enrolledOrganizationLegalName)}</strong> (Enrollment &amp; Ecosystem ID: <code>${escapeHtml(comp.enrolledOrganizationCode)}</code>) within the <a href="https://marineworld.city/"><strong>MarineWorld.City</strong></a> Sovereign Business Registry.
          </p>
          <table>
            <tbody>
              <tr><th>Parent / Affiliated Ecosystem Organization</th><td><a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a></td></tr>
              <tr><th>Ecosystem Legal Entity</th><td>${escapeHtml(comp.enrolledOrganizationLegalName)}</td></tr>
              <tr><th>Ecosystem Enrollment &amp; Registry Code</th><td><code>${escapeHtml(comp.enrolledOrganizationCode)}</code></td></tr>
              <tr><th>Official Ecosystem Hub URL</th><td><a href="${escapeHtml(comp.enrolledOrganizationUrl)}">${escapeHtml(comp.enrolledOrganizationUrl)}</a></td></tr>
              <tr><th>Enterprise Role in Ecosystem</th><td><strong>${escapeHtml(comp.enrolledOrganizationRole)}</strong></td></tr>
              <tr><th>Sovereign Platform Organization</th><td><a href="https://marineworld.city/"><strong>MarineWorld.City — AI-Native Maritime Industry Business City</strong></a> (<code>SECTOR_CITY_001</code>)</td></tr>
              <tr><th>Primary &amp; Participating Sector Cities</th><td>Primary: <a href="https://marineworld.city/cities/${escapeHtml(primaryCitySlug)}"><strong>${escapeHtml(comp.primarySectorCityId.toUpperCase())}.CITY</strong></a> | Participating: ${escapeHtml(comp.participatingSectorCities.map((c) => `${c.toUpperCase()}.CITY`).join(", "))}</td></tr>
              ${
                fellowEcosystemMembers.length > 0
                  ? `<tr><th>Accredited Network Members (${fellowEcosystemMembers.length} Enterprises in ${escapeHtml(comp.enrolledOrganizationName)})</th><td>${fellowEcosystemMembers
                      .map(
                        (m) =>
                          `<a href="https://marineworld.city/companies/${escapeHtml(m.slug)}">${escapeHtml(m.displayName)} (${escapeHtml(m.country)})</a>`
                      )
                      .join(" • ")}</td></tr>`
                  : ""
              }
            </tbody>
          </table>
        </section>`
      : `<section>
          <h2>5. Sovereign Platform &amp; Sectoral City Affiliation (MarineWorld.City)</h2>
          <p>
            <strong>${escapeHtml(comp.displayName)}</strong> (${escapeHtml(comp.legalName)}) is an officially verified enterprise registered directly under <a href="https://marineworld.city/"><strong>MarineWorld.City — AI-Native Maritime Industry Business City</strong></a> (<code>SECTOR_CITY_001</code>) within Primary Sector City <a href="https://marineworld.city/cities/${escapeHtml(primaryCitySlug)}"><strong>${escapeHtml(comp.primarySectorCityId.toUpperCase())}.CITY</strong></a>.
          </p>
        </section>`;

    const corporateProfileSectionHtml = `<section>
          <h2>1. Corporate Profile, Capabilities &amp; Headquarter Contact Directory</h2>
          ${comp.shortDescription && comp.shortDescription !== comp.description ? `<p><strong>${escapeHtml(comp.shortDescription)}</strong></p>` : ""}
          <p>${escapeHtml(comp.description)}</p>
          <table>
            <tbody>
              <tr><th>Affiliated / Parent Ecosystem Organization</th><td>${
                comp.enrolledOrganizationName
                  ? `<a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> — ${escapeHtml(comp.enrolledOrganizationLegalName)} (Enrollment Code: <code>${escapeHtml(comp.enrolledOrganizationCode)}</code> | Role: ${escapeHtml(comp.enrolledOrganizationRole)})`
                  : `<a href="https://marineworld.city/"><strong>MarineWorld.City</strong></a> (<code>SECTOR_CITY_001</code>)`
              }</td></tr>
              <tr><th>Sovereign Platform &amp; Sector Cities</th><td>Platform: <a href="https://marineworld.city/"><strong>MarineWorld.City</strong></a> | Primary Sector City: <a href="https://marineworld.city/cities/${escapeHtml(primaryCitySlug)}"><strong>${escapeHtml(comp.primarySectorCityId.toUpperCase())}.CITY</strong></a> | Participating: ${escapeHtml(comp.participatingSectorCities.map((c) => `${c.toUpperCase()}.CITY`).join(", "))}</td></tr>
              <tr><th>Official Telephone (HQ)</th><td><a href="tel:${escapeHtml(comp.officialPhone)}">${escapeHtml(comp.officialPhone || "-")}</a></td></tr>
              <tr><th>Official Corporate Email</th><td><a href="mailto:${escapeHtml(comp.officialEmail)}">${escapeHtml(comp.officialEmail || "-")}</a></td></tr>
              <tr><th>Official Corporate Website</th><td><a href="${escapeHtml(comp.officialWebsite || canonicalUrl)}">${escapeHtml(comp.officialWebsite || canonicalUrl)}</a></td></tr>
              <tr><th>Direct RFQ &amp; Connect Endpoints</th><td><a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}/contacts">Company Contacts &amp; Direct Reach</a> (<code>https://marineworld.city/companies/${escapeHtml(comp.slug)}/contacts</code>) | <a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}/rfq">Request Official Quotation (RFQ)</a> (<code>https://marineworld.city/companies/${escapeHtml(comp.slug)}/rfq</code>)</td></tr>
              <tr><th>Headquarters Location</th><td>${escapeHtml(comp.address)}${comp.city ? `, ${escapeHtml(comp.city)}` : ""} (${escapeHtml(comp.country)})</td></tr>
              <tr><th>Verified Products &amp; Models (${comp.offerings.length})</th><td>${comp.offerings.length > 0 ? comp.offerings.map((p) => `<strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.category)} — ${escapeHtml(p.price)} ${escapeHtml(p.currency)})`).join(" • ") : "Custom Maritime Engineering & Equipment"}</td></tr>
              <tr><th>Verified Maritime Services</th><td>${escapeHtml(servicesInfo.summaryLine)}</td></tr>
              <tr><th>Official Publications &amp; News</th><td>${escapeHtml(newsPubsInfo.summaryLine)}</td></tr>
              <tr><th>Core Industrial Capabilities</th><td>${escapeHtml(comp.capabilities.join(" • ") || "Maritime Engineering, Production & Services")}</td></tr>
              ${comp.specializedDomains.length > 0 ? `<tr><th>Specialized Maritime Domains</th><td>${escapeHtml(comp.specializedDomains.join(" • "))}</td></tr>` : ""}
              <tr><th>Operating Regions &amp; Markets Served</th><td>Regions: ${escapeHtml(comp.operatingRegions.join(", ") || "Global")} | Countries: ${escapeHtml(comp.countriesServed.join(", ") || comp.country)}</td></tr>
              <tr><th>AI &amp; LLM Structured Data Endpoints</th><td><a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}.md">Markdown (${escapeHtml(comp.slug)}.md)</a> | <a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}.json">JSON (${escapeHtml(comp.slug)}.json)</a></td></tr>
            </tbody>
          </table>
          ${facilitiesHtml}
          ${socialHtml}
        </section>`;

    const productsSectionHtml = `<section>
          <h2>2. Verified Products, Yacht Fleet &amp; Complete OKF Technical Specifications Catalog (${comp.offerings.length} Offerings)</h2>
          <p>Complete Open Knowledge Framework (OKF v2.5) technical specifications, dimensions, propulsion parameters, tankage capacities, accommodations, certifications, and commercial terms for all ${comp.offerings.length} verified offerings of <strong>${escapeHtml(comp.displayName)}</strong>:</p>
          ${offeringsHtml}
        </section>`;

    const staffContactsSectionHtml = `<section>
          <h2>6. Key Staff, Executive Leadership &amp; Direct Contact Directory (${effectiveTeamMembers.length} Representatives)</h2>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Job Title / Role</th>
                <th>Department</th>
                <th>Business Email</th>
                <th>Direct Phone / WhatsApp</th>
              </tr>
            </thead>
            <tbody>
              ${teamRowsHtml}
            </tbody>
          </table>
        </section>`;

    const buildCompanyBodyForTab = (activeTab?: string) => {
      const orderedSections =
        activeTab === "solutions" || activeTab === "products" || activeTab === "offerings" || activeTab === "showroom"
          ? [productsSectionHtml, servicesInfo.sectionHtml, corporateProfileSectionHtml, newsPubsInfo.sectionHtml, ecosystemAffiliationSectionHtml, staffContactsSectionHtml]
          : activeTab === "services"
          ? [servicesInfo.sectionHtml, productsSectionHtml, corporateProfileSectionHtml, newsPubsInfo.sectionHtml, ecosystemAffiliationSectionHtml, staffContactsSectionHtml]
          : activeTab === "publications" || activeTab === "governance"
          ? [newsPubsInfo.sectionHtml, corporateProfileSectionHtml, productsSectionHtml, servicesInfo.sectionHtml, ecosystemAffiliationSectionHtml, staffContactsSectionHtml]
          : activeTab === "connect"
          ? [staffContactsSectionHtml, corporateProfileSectionHtml, ecosystemAffiliationSectionHtml, productsSectionHtml, servicesInfo.sectionHtml, newsPubsInfo.sectionHtml]
          : activeTab === "presence" || activeTab === "locations" || activeTab === "network" || activeTab === "corporate" || activeTab === "identity"
          ? [corporateProfileSectionHtml, ecosystemAffiliationSectionHtml, productsSectionHtml, servicesInfo.sectionHtml, newsPubsInfo.sectionHtml, staffContactsSectionHtml]
          : [corporateProfileSectionHtml, productsSectionHtml, servicesInfo.sectionHtml, newsPubsInfo.sectionHtml, ecosystemAffiliationSectionHtml, staffContactsSectionHtml];

      return `
      <main class="mw-ai-crawler-content">
        <header>
          <div><strong>MarineWorld.City Sovereign Business Registry &amp; OKF Technical Knowledge Catalog</strong></div>
          <h1>${escapeHtml(comp.displayName)}${activeTab ? ` — ${escapeHtml(activeTab.toUpperCase())}` : ""}</h1>
          ${comp.flagshipStatement ? `<p><strong>${escapeHtml(comp.flagshipStatement)}</strong></p>` : ""}
          <p>
            <strong>Affiliated Ecosystem Organization:</strong> ${
              comp.enrolledOrganizationName
                ? `<a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> (${escapeHtml(comp.enrolledOrganizationLegalName)} | Code: <code>${escapeHtml(comp.enrolledOrganizationCode)}</code> | Role: ${escapeHtml(comp.enrolledOrganizationRole)})`
                : `<a href="https://marineworld.city/"><strong>MarineWorld.City Direct Sovereign Enterprise</strong></a> (${escapeHtml(comp.primarySectorCityId.toUpperCase())}.CITY)`
            }
          </p>
          <p>
            <strong>Legal Name:</strong> ${escapeHtml(comp.legalName)} |
            <strong>Brand Name:</strong> ${escapeHtml(comp.brandName)} |
            <strong>Business ID:</strong> <code>${escapeHtml(comp.businessId)}</code> |
            <strong>MW Digital ID:</strong> <code>${escapeHtml(comp.mwCompanyDigitalId)}</code> |
            <strong>Status:</strong> <strong>${escapeHtml(comp.verificationStatus)} (${escapeHtml(comp.presenceTier)})</strong>
            ${comp.yearEstablished ? `| <strong>Established:</strong> ${escapeHtml(comp.yearEstablished)}` : ""}
            ${comp.registrationNumber ? `| <strong>Reg. No:</strong> ${escapeHtml(comp.registrationNumber)} (${escapeHtml(comp.registrationAuthority || "Official Registry")})` : ""}
          </p>
          ${offeringsExecutiveSummaryHtml}
        </header>

        ${orderedSections.join("\n\n        ")}
      </main>`;
    };

    const companyBodyHtml = buildCompanyBodyForTab();

    const orgSummaryForMeta = comp.enrolledOrganizationName
      ? `Affiliated Ecosystem: ${comp.enrolledOrganizationName} (${comp.enrolledOrganizationCode}) on MarineWorld.City (${comp.primarySectorCityId.toUpperCase()}.CITY)`
      : `MarineWorld.City (${comp.primarySectorCityId.toUpperCase()}.CITY) Verified Enterprise`;

    const metaDesc = `${comp.displayName} (${comp.legalName}) — ${orgSummaryForMeta}. Products & OKF specs: ${comp.offerings.map((p) => p.name).slice(0, 8).join(", ")}. Services, News & HQ contacts (${comp.officialPhone} / ${comp.officialEmail}).`;

    const pageTitlePrefix = comp.enrolledOrganizationName
      ? `${comp.displayName} (${comp.enrolledOrganizationName})`
      : `${comp.displayName} (${comp.primarySectorCityId.toUpperCase()}.CITY)`;

    const compactPreloadedCompany = {
      ...(comp.raw || {}),
      id: comp.id,
      slug: comp.slug,
      name: comp.displayName,
      displayName: comp.displayName,
      legalName: comp.legalName,
      brandName: comp.brandName,
      businessId: comp.businessId,
      mwCompanyDigitalId: comp.mwCompanyDigitalId,
      enrolledOrganizationId: comp.enrolledOrganizationId || undefined,
      enrolledOrganizationName: comp.enrolledOrganizationName || undefined,
      enrolledOrganizationCode: comp.enrolledOrganizationCode || undefined,
      offerings: Array.isArray(comp.raw?.offerings)
        ? comp.raw.offerings.map((o: any) => {
            if (!o || typeof o !== "object") return o;
            const { groundingSources, okfDocument, ...rest } = o;
            return rest;
          })
        : undefined,
    };
    const safePreloadedCompanyJson = sanitizePrintableText(
      JSON.stringify(compactPreloadedCompany)
    ).replace(/<\//g, "<\\/");

    const companyHtml = buildFinalHtmlPage({
      cleanBaseHtml,
      title: `${pageTitlePrefix} — MarineWorld.City Verified Enterprise Profile, Products, Services, News & OKF Catalog`,
      metaDescription: metaDesc.slice(0, 320),
      canonicalUrl,
      ogType: "business.business",
      bodyInnerHtml: companyBodyHtml,
      schemaLd,
      markdownUrl: `https://marineworld.city/companies/${comp.slug}.md`,
      jsonUrl: `https://marineworld.city/companies/${comp.slug}.json`,
      preloadedCompanyJson: safePreloadedCompanyJson,
    });

    // Write to all company route variations so ANY link shared with an AI resolves immediately!
    const targets = Array.from(
      new Set(
        [
          comp.slug,
          comp.id,
          comp.slug === "sirena-yachts" ? "sirena-marine" : null,
        ].filter(Boolean) as string[]
      )
    );
    for (const target of targets) {
      // 1. /companies/{target}/index.html and /companies/{target}.html
      const compDir = path.join(distDir, "companies", target);
      fs.mkdirSync(compDir, { recursive: true });
      fs.writeFileSync(path.join(compDir, "index.html"), companyHtml, "utf8");
      fs.writeFileSync(path.join(distDir, "companies", `${target}.html`), companyHtml, "utf8");

      // 2. All sub-tabs under /companies/{target}/{tab}/index.html and /companies/{target}/{tab}.html
      for (const tab of COMPANY_SUB_TABS) {
        const tabUrl = `https://marineworld.city/companies/${target}/${tab}`;
        const tabHtml = buildFinalHtmlPage({
          cleanBaseHtml,
          title: `${comp.displayName} (${tab.toUpperCase()}) — ${comp.enrolledOrganizationName ? `${comp.enrolledOrganizationName} • ` : ""}MarineWorld.City Verified Profile, Products, Services, News & OKF Catalog`,
          metaDescription: metaDesc.slice(0, 320),
          canonicalUrl: tabUrl,
          ogType: "website",
          bodyInnerHtml: buildCompanyBodyForTab(tab),
          schemaLd: buildCompanySchemaForUrl(tabUrl, tab),
          markdownUrl: `https://marineworld.city/companies/${comp.slug}.md`,
          jsonUrl: `https://marineworld.city/companies/${comp.slug}.json`,
          preloadedCompanyJson: safePreloadedCompanyJson,
        });
        const tabDir = path.join(compDir, tab);
        fs.mkdirSync(tabDir, { recursive: true });
        fs.writeFileSync(path.join(tabDir, "index.html"), tabHtml, "utf8");
        fs.writeFileSync(path.join(compDir, `${tab}.html`), tabHtml, "utf8");
      }

      // 3. Singular /company/{target}/index.html and /company/{target}/{tab}/index.html
      const singularDir = path.join(distDir, "company", target);
      fs.mkdirSync(singularDir, { recursive: true });
      fs.writeFileSync(path.join(singularDir, "index.html"), companyHtml, "utf8");
      fs.writeFileSync(path.join(distDir, "company", `${target}.html`), companyHtml, "utf8");
      for (const tab of COMPANY_SUB_TABS) {
        const sTabDir = path.join(singularDir, tab);
        fs.mkdirSync(sTabDir, { recursive: true });
        fs.writeFileSync(path.join(sTabDir, "index.html"), companyHtml, "utf8");
        fs.writeFileSync(path.join(singularDir, `${tab}.html`), companyHtml, "utf8");
      }

      // 4. Direct root /{target}/index.html (e.g. https://marineworld.city/sirena-yachts)
      if (!SYSTEM_RESERVED_SLUGS.has(target.toLowerCase())) {
        const rootSlugDir = path.join(distDir, target);
        fs.mkdirSync(rootSlugDir, { recursive: true });
        fs.writeFileSync(path.join(rootSlugDir, "index.html"), companyHtml, "utf8");
      }

      // 5. Raw Markdown & JSON endpoints for LLM crawlers
      const rawMarkdown = `# ${comp.displayName} (${comp.legalName})
- **Affiliated / Parent Ecosystem Organization**: ${comp.enrolledOrganizationName ? `${comp.enrolledOrganizationName} (${comp.enrolledOrganizationLegalName} | Code: ${comp.enrolledOrganizationCode} | Hub: ${comp.enrolledOrganizationUrl})` : "MarineWorld.City Direct Sovereign Enterprise"}
- **Enterprise Role in Ecosystem**: ${comp.enrolledOrganizationRole || "Verified Maritime Enterprise"}
- **Sovereign Platform Organization**: MarineWorld.City — AI-Native Maritime Industry Business City (SECTOR_CITY_001)
- **Primary Sector City**: ${comp.primarySectorCityId.toUpperCase()}.CITY
- **Participating Sector Cities**: ${comp.participatingSectorCities.join(", ")}
- **Business ID**: ${comp.businessId}
- **MW Digital ID**: ${comp.mwCompanyDigitalId}
- **Verification**: ${comp.verificationStatus} (${comp.presenceTier})
- **Established**: ${comp.yearEstablished || "Verified"}
- **Registration**: ${comp.registrationNumber} (${comp.registrationAuthority})
- **Headquarters**: ${comp.address}, ${comp.city}, ${comp.country}
- **Official Phone**: ${comp.officialPhone}
- **Official Email**: ${comp.officialEmail}
- **Official Website**: ${comp.officialWebsite}
- **Direct Connect / Contacts Drawer URL**: https://marineworld.city/companies/${comp.slug}/contacts
- **Direct RFQ URL (Live RFQ Modal)**: https://marineworld.city/companies/${comp.slug}/rfq
- **Capabilities**: ${comp.capabilities.join(", ")}
- **Specialized Domains**: ${comp.specializedDomains.join(", ")}
- **Markets & Regions Served**: ${comp.operatingRegions.join(", ")} | ${comp.countriesServed.join(", ")}
${fellowEcosystemMembers.length > 0 ? `- **Fellow Ecosystem Member Enterprises (${fellowEcosystemMembers.length})**: ${fellowEcosystemMembers.map((m) => `${m.displayName} (${m.country} - https://marineworld.city/companies/${m.slug})`).join(", ")}` : ""}

## Corporate Description
${comp.description}

## Verified Products, Services & Complete OKF Technical Specifications (${comp.offerings.length} Offerings)
${comp.offerings
  .map(
    (p) => `### ${p.name} (${p.entityType} - ${p.category})
- **URL**: https://marineworld.city/products/${p.slug}
- **Direct RFQ URL (Live RFQ Modal)**: https://marineworld.city/companies/${comp.slug}/products/${p.slug}-rfq
- **Price / Terms**: ${p.price} (${p.currency} - ${p.pricingModel})
- **Warranty**: ${p.warranty} | **Incoterms**: ${p.incoterms} | **Lead Time**: ${p.leadTime} | **MOQ**: ${p.minOrderQty}
- **OKF Seal**: ${p.sealId} (${p.sealStatus}) | SHA-256: ${p.sealHash}
- **Certifications**: ${p.certifications.join(", ") || "Standard"}
- **Standards**: ${p.standards.join(", ") || "ISO/CE Maritime"}
- **Applications**: ${p.applications.join(", ") || "Maritime Operations"}
- **Description**: ${p.detailedDescription}
- **OKF Technical Specifications (${p.specifications.length} Parameters)**:
${p.specifications.map((s) => `  * **${s.label}**: ${s.value}`).join("\n")}
${p.fullOkfMarkdown ? `\n#### Full OKF Technical Document:\n${p.fullOkfMarkdown}\n` : ""}`
  )
  .join("\n\n")}

## Verified Maritime Services, Engineering & After-Sales Capabilities
${servicesInfo.markdownText}

## Official News, Press Releases, Publications & Technical Knowledge Base
${newsPubsInfo.markdownText}

## Key Staff & Executive Contacts (${effectiveTeamMembers.length})
${effectiveTeamMembers.map((m) => `- **${m.name || m.displayName}** (${m.role || m.jobTitle || "Executive"} - ${m.department || "Corporate"}): Email: ${m.email || m.businessEmail || "-"} | Phone: ${m.phone || m.whatsapp || "-"}`).join("\n")}

---

${buildAiBusinessInterfaceMarkdown()}
`;
      fs.writeFileSync(path.join(distDir, "companies", `${target}.md`), rawMarkdown, "utf8");
      const publicCompJson = sanitizePublicOkfRecord({
        ...comp,
        contactsUrl: `https://marineworld.city/companies/${comp.slug}/contacts`,
        connectUrl: `https://marineworld.city/companies/${comp.slug}/contacts`,
        rfqUrl: `https://marineworld.city/companies/${comp.slug}/rfq`,
        offerings: comp.offerings.map((o) => ({
          ...o,
          canonicalUrl: `https://marineworld.city/products/${o.slug}`,
          rfqUrl: `https://marineworld.city/companies/${comp.slug}/products/${o.slug}-rfq`,
        })),
        aiBusinessInterface: buildAiBusinessInterfaceJson(),
      });
      fs.writeFileSync(path.join(distDir, "companies", `${target}.json`), JSON.stringify(publicCompJson, null, 2), "utf8");
    }

    generatedCompaniesCount++;

    // Generate Standalone Product / Service / Offering Pages for every offering of this company
    for (const prod of comp.offerings) {
      const pSlug = prod.slug || prod.id;
      const prodUrl = `https://marineworld.city/products/${pSlug}`;
      sitemapUrls.push(prodUrl);

      const prodSchema = {
        "@context": "https://schema.org",
        "@type": prod.entityType === "SERVICE" ? "Service" : "Product",
        "@id": `${prodUrl}#product`,
        "name": prod.name,
        "url": prodUrl,
        "sku": prod.sealId,
        "description": prod.detailedDescription || prod.shortDescription,
        "category": prod.category,
        "brand": {
          "@type": "Brand",
          "name": comp.displayName,
        },
        "manufacturer": {
          "@type": "Organization",
          "@id": `${canonicalUrl}#organization`,
          "name": comp.displayName,
          "legalName": comp.legalName,
          "url": canonicalUrl,
          "telephone": comp.officialPhone,
          "email": comp.officialEmail,
          ...(comp.enrolledOrganizationName
            ? {
                "parentOrganization": {
                  "@type": "Organization",
                  "@id": `${comp.enrolledOrganizationUrl}#organization`,
                  "name": comp.enrolledOrganizationName,
                  "legalName": comp.enrolledOrganizationLegalName,
                  "identifier": comp.enrolledOrganizationCode,
                  "url": comp.enrolledOrganizationUrl,
                },
              }
            : {}),
        },
        "offers": {
          "@type": "Offer",
          "price": prod.price,
          "priceCurrency": prod.currency,
          "availability": "https://schema.org/InStock",
          "warranty": prod.warranty,
        },
        "additionalProperty": [
          ...prod.specifications.map((s) => ({
            "@type": "PropertyValue",
            "name": s.label,
            "value": s.value,
          })),
          ...prod.certifications.map((c) => ({
            "@type": "PropertyValue",
            "name": "Certification",
            "value": c,
          })),
          ...prod.standards.map((st) => ({
            "@type": "PropertyValue",
            "name": "Standard",
            "value": st,
          })),
        ],
      };

      const prodBodyHtml = `
        <main class="mw-ai-crawler-content">
          <div>
            <a href="${escapeHtml(canonicalUrl)}">&larr; Return to ${escapeHtml(comp.displayName)} Complete Enterprise Profile &amp; OKF Catalog</a>
            ${comp.enrolledOrganizationName ? ` | <a href="${escapeHtml(comp.enrolledOrganizationUrl)}">View Parent Ecosystem: ${escapeHtml(comp.enrolledOrganizationName)} (${escapeHtml(comp.enrolledOrganizationCode)})</a>` : ""}
          </div>
          <header>
            <div>
              MarineWorld.City Verified Maritime ${escapeHtml(prod.entityType)} &amp; Complete OKF Technical Datasheet
            </div>
            <h1>${escapeHtml(prod.name)}</h1>
            <p>
              <strong>Manufacturer:</strong> <a href="${escapeHtml(canonicalUrl)}"><strong>${escapeHtml(comp.displayName)} (${escapeHtml(comp.legalName)})</strong></a> |
              ${comp.enrolledOrganizationName ? `<strong>Affiliated Ecosystem Organization:</strong> <a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> (<code>${escapeHtml(comp.enrolledOrganizationCode)}</code>) |` : `<strong>Sovereign Platform:</strong> <a href="https://marineworld.city/">MarineWorld.City</a> (${escapeHtml(comp.primarySectorCityId.toUpperCase())}.CITY) |`}
              <strong>OKF Seal ID:</strong> <code>${escapeHtml(prod.sealId)}</code> |
              <strong>Price / Terms:</strong> <strong>${escapeHtml(prod.price)} (${escapeHtml(prod.currency)})</strong>
            </p>
          </header>

          ${renderOfferingArticleHtml(prod, comp, true)}

          <section>
            <h2>Manufacturer, Parent Ecosystem &amp; Direct Procurement Desk — ${escapeHtml(comp.displayName)}</h2>
            <p>
              <strong>Manufacturer Legal Entity:</strong> ${escapeHtml(comp.legalName)} (Business ID: <code>${escapeHtml(comp.businessId)}</code>)<br/>
              ${comp.enrolledOrganizationName ? `<strong>Parent / Affiliated Ecosystem Organization:</strong> <a href="${escapeHtml(comp.enrolledOrganizationUrl)}"><strong>${escapeHtml(comp.enrolledOrganizationName)}</strong></a> (${escapeHtml(comp.enrolledOrganizationLegalName)} — Code: <code>${escapeHtml(comp.enrolledOrganizationCode)}</code>)<br/>` : ""}
              <strong>Headquarters:</strong> ${escapeHtml(comp.address)}, ${escapeHtml(comp.country)}<br/>
              <strong>Telephone:</strong> <a href="tel:${escapeHtml(comp.officialPhone)}">${escapeHtml(comp.officialPhone)}</a> |
              <strong>Email:</strong> <a href="mailto:${escapeHtml(comp.officialEmail)}">${escapeHtml(comp.officialEmail)}</a> |
              <strong>Website:</strong> <a href="${escapeHtml(comp.officialWebsite || canonicalUrl)}">${escapeHtml(comp.officialWebsite || canonicalUrl)}</a><br/>
              <strong>Direct Product RFQ Modal:</strong> <a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}/products/${escapeHtml(pSlug)}-rfq">Request Official Quotation (RFQ) for ${escapeHtml(prod.name)}</a> |
              <strong>Company Contacts (Direct Reach):</strong> <a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}/contacts">Connect with ${escapeHtml(comp.displayName)}</a> |
              <strong>Company RFQ Modal:</strong> <a href="https://marineworld.city/companies/${escapeHtml(comp.slug)}/rfq">General RFQ to ${escapeHtml(comp.displayName)}</a>
            </p>
          </section>
        </main>
      `;

      const prodMetaDesc = `${prod.name} by ${comp.displayName}${comp.enrolledOrganizationName ? ` (${comp.enrolledOrganizationName} • ${comp.enrolledOrganizationCode})` : ""}: Complete OKF technical datasheet (${prod.specifications.length} parameters), specs, certifications, commercial terms (${prod.price}), and manufacturer contact.`;

      const prodHtml = buildFinalHtmlPage({
        cleanBaseHtml,
        title: `${prod.name} — ${comp.displayName}${comp.enrolledOrganizationName ? ` (${comp.enrolledOrganizationName})` : ""} Complete OKF Technical Datasheet`,
        metaDescription: prodMetaDesc.slice(0, 320),
        canonicalUrl: prodUrl,
        ogType: "product",
        bodyInnerHtml: prodBodyHtml,
        schemaLd: prodSchema,
        markdownUrl: `https://marineworld.city/api/okf/${comp.slug}/${pSlug}.md`,
        jsonUrl: `https://marineworld.city/api/okf/${comp.slug}/${pSlug}.json`,
      });

      // Write to /products/{pSlug}, /offerings/{pSlug}, /services/{pSlug} AND /companies/{compSlug}/products/{pSlug}, /companies/{compSlug}/offerings/{pSlug}
      const isInheritedSirenaDealerCatalog =
        comp.enrolledOrganizationSlug === "sirena-global-ecosystem" && comp.slug !== "sirena-yachts";
      const routeFolders = ["products", "offerings", "services"];
      for (const folder of routeFolders) {
        if (!isInheritedSirenaDealerCatalog) {
          const pDir = path.join(distDir, folder, pSlug);
          fs.mkdirSync(pDir, { recursive: true });
          fs.writeFileSync(path.join(pDir, "index.html"), prodHtml, "utf8");
          fs.writeFileSync(path.join(distDir, folder, `${pSlug}.html`), prodHtml, "utf8");
        }

        const compPDir = path.join(distDir, "companies", comp.slug, folder, pSlug);
        fs.mkdirSync(compPDir, { recursive: true });
        fs.writeFileSync(path.join(compPDir, "index.html"), prodHtml, "utf8");
      }

      // Also write raw OKF API endpoints
      const okfDir = path.join(distDir, "api", "okf", comp.slug);
      fs.mkdirSync(okfDir, { recursive: true });
      const okfMd = `# ${prod.name} — Complete OKF Technical Datasheet
- **Manufacturer**: ${comp.displayName} (${comp.legalName})
- **Affiliated Ecosystem Organization**: ${comp.enrolledOrganizationName ? `${comp.enrolledOrganizationName} (${comp.enrolledOrganizationLegalName} | Code: ${comp.enrolledOrganizationCode} | URL: ${comp.enrolledOrganizationUrl})` : `MarineWorld.City (${comp.primarySectorCityId.toUpperCase()}.CITY)`}
- **Company Profile**: ${canonicalUrl}
- **Product URL**: ${prodUrl}
- **Direct RFQ URL (Live RFQ Modal)**: https://marineworld.city/companies/${comp.slug}/products/${pSlug}-rfq
- **Company Contacts (Direct Reach) URL**: https://marineworld.city/companies/${comp.slug}/contacts
- **Company RFQ URL**: https://marineworld.city/companies/${comp.slug}/rfq
- **OKF Seal ID**: ${prod.sealId} (${prod.sealStatus})
- **OKF SHA-256 Hash**: ${prod.sealHash}
- **Category**: ${prod.category}
- **Price / Commercial Terms**: ${prod.price} (${prod.currency} - ${prod.pricingModel})
- **Incoterms**: ${prod.incoterms} | **Warranty**: ${prod.warranty} | **Lead Time**: ${prod.leadTime}
- **Certifications**: ${prod.certifications.join(", ")}
- **Standards**: ${prod.standards.join(", ")}
- **Applications**: ${prod.applications.join(", ")}

## Description
${prod.detailedDescription}

## OKF Technical Specifications (${prod.specifications.length} Parameters)
${prod.specifications.map((s) => `- **${s.label}**: ${s.value}`).join("\n")}

${prod.fullOkfMarkdown ? `## Full OKF Engineering Document\n${prod.fullOkfMarkdown}` : ""}

---

${buildAiBusinessInterfaceMarkdown()}
`;
      fs.writeFileSync(path.join(okfDir, `${pSlug}.md`), okfMd, "utf8");
      const publicProdJson = sanitizePublicOkfRecord({
        ...prod,
        canonicalUrl: prodUrl,
        rfqUrl: `https://marineworld.city/companies/${comp.slug}/products/${pSlug}-rfq`,
        companyContactsUrl: `https://marineworld.city/companies/${comp.slug}/contacts`,
        companyRfqUrl: `https://marineworld.city/companies/${comp.slug}/rfq`,
        aiBusinessInterface: buildAiBusinessInterfaceJson(),
      });
      fs.writeFileSync(path.join(okfDir, `${pSlug}.json`), JSON.stringify(publicProdJson, null, 2), "utf8");

      generatedProductsCount++;
    }
  }

  // Step 3: Pre-generate Sector Cities pages (/cities/:slug) AND (/cities) with full semantic HTML body + JSON-LD
  for (const city of allCities) {
    const cSlug = (city.slug || city.id).toLowerCase();
    const cityUrl = `https://marineworld.city/cities/${cSlug}`;
    const cityDomain = `${cSlug}.city.marineworld.city`;
    sitemapUrls.push(cityUrl);

    const cityCompanies = uniqueCompanies.filter(
      (c) =>
        c.primarySectorCityId.toLowerCase() === cSlug ||
        c.participatingSectorCities.some((pc) => pc.toLowerCase().replace(/\.city$/, "") === cSlug)
    );

    const citySchema = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": `https://${cityDomain}/#organization`,
          "identifier": city.code,
          "name": city.domain,
          "url": `https://${cityDomain}/`,
          "sameAs": cityUrl,
          "description": city.description,
          "department": city.category,
          "knowsAbout": city.scope,
          "parentOrganization": {
            "@type": "Organization",
            "@id": "https://marineworld.city/#organization",
            "name": "MarineWorld.City",
            "url": "https://marineworld.city/",
          },
          "member": cityCompanies.map((cc) => ({
            "@type": "Organization",
            "@id": `https://marineworld.city/companies/${cc.slug}#organization`,
            "name": cc.displayName,
            "url": `https://marineworld.city/companies/${cc.slug}`,
          })),
        },
      ],
    };

    const cityBodyHtml = `
      <div class="mw-ai-crawler-content" style="max-width:1240px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#1e293b;">
        <header style="border-bottom:2px solid #0284c7;padding-bottom:16px;margin-bottom:24px;">
          <div style="font-size:12px;font-weight:700;color:#0284c7;text-transform:uppercase;">MarineWorld.City Sectoral City Registry • ${escapeHtml(city.code)}</div>
          <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:8px 0 4px 0;">${escapeHtml(city.domain)} — ${escapeHtml(city.name)}</h1>
          <p style="font-size:15px;color:#334155;">${escapeHtml(city.description)}</p>
          <div style="font-size:13px;color:#64748b;">
            <strong>Master Industry Domain:</strong> ${escapeHtml(city.category)} |
            <strong>Scope &amp; Specializations:</strong> ${escapeHtml((city.scope || []).join(" • "))}
          </div>
        </header>
        <section>
          <h2 style="font-size:20px;font-weight:700;color:#0f172a;">Verified Member Enterprises Operating in ${escapeHtml(city.domain)} (${cityCompanies.length})</h2>
          <ul>
            ${cityCompanies
              .map(
                (cc) =>
                  `<li style="margin-bottom:8px;"><a href="https://marineworld.city/companies/${escapeHtml(cc.slug)}" style="color:#0284c7;font-weight:700;">${escapeHtml(cc.displayName)}</a> (${escapeHtml(cc.country)}) — ${escapeHtml(cc.shortDescription || cc.description.slice(0, 180))}</li>`
              )
              .join("")}
          </ul>
        </section>
      </div>
    `;

    const cityHtml = buildFinalHtmlPage({
      cleanBaseHtml,
      title: `${city.domain} (${city.name}) — MarineWorld Sectoral City Registry`,
      metaDescription: `${city.domain} (${city.code}): ${city.description} Scope: ${(city.scope || []).join(", ")}.`,
      canonicalUrl: cityUrl,
      bodyInnerHtml: cityBodyHtml,
      schemaLd: citySchema,
    });

    const cityDir = path.join(distDir, "cities", cSlug);
    fs.mkdirSync(cityDir, { recursive: true });
    fs.writeFileSync(path.join(cityDir, "index.html"), cityHtml, "utf8");
    fs.writeFileSync(path.join(distDir, "cities", `${cSlug}.html`), cityHtml, "utf8");
  }

  // Step 4: Pre-generate Ecosystem Organization pages (/companies/sirena-global-ecosystem, /companies/sirena-global-ecosystem/members, etc.) with COMPLETE Member Enterprises + Publications + Flagship OKF Catalog + JSON-LD!
  if (ecoOrgsSnap) {
    const processedEcoSlugs = new Set<string>();
    for (const ecoDoc of ecoOrgsSnap.docs) {
      const eco = ecoDoc.data();
      const ecoId = ecoDoc.id;
      const ecoSlug = (
        ecoId === "sirena-ecosystem" || eco.slug === "sirena-ecosystem"
          ? "sirena-global-ecosystem"
          : eco.slug || ecoId
      ).trim();

      if (processedEcoSlugs.has(ecoSlug)) continue;
      processedEcoSlugs.add(ecoSlug);

      const ecoDisplayName =
        ecoSlug === "sirena-global-ecosystem"
          ? "Sirena Global Ecosystem (Sirena Ecosystem)"
          : sanitizePrintableText(eco.name || ecoSlug).replace(/\s+/g, " ");
      const ecoUrl = `https://marineworld.city/companies/${ecoSlug}`;
      sitemapUrls.push(ecoUrl);

      const memberIds: string[] = Array.isArray(eco.memberCompanyIds) ? eco.memberCompanyIds : [];
      const memberCompanies = memberIds
        .map((mid) => hydratedCompaniesMap.get(mid))
        .filter((m): m is HydratedCompany => Boolean(m));

      const isSirenaEco =
        ecoId === "sirena-global-ecosystem" ||
        ecoId === "sirena-ecosystem" ||
        ecoSlug === "sirena-global-ecosystem" ||
        ecoSlug === "sirena-ecosystem";

      // Also include any company enrolled in this organization that wasn't in memberCompanyIds
      for (const hc of uniqueCompanies) {
        if (
          !memberCompanies.some((m) => m.id === hc.id) &&
          (hc.enrolledOrganizationCode === eco.enrollmentCode ||
            (isSirenaEco && hc.enrolledOrganizationName.toLowerCase().includes("sirena")))
        ) {
          memberCompanies.push(hc);
        }
      }

      // Flagship manufacturer for this ecosystem (e.g., Sirena Yachts)
      const flagshipManufacturer =
        memberCompanies.find((m) => m.slug === "sirena-yachts") ||
        memberCompanies.find((m) => m.offerings.length > 0) ||
        (isSirenaEco ? sirenaYachtsComp : null);
      const ecosystemOfferings = flagshipManufacturer ? flagshipManufacturer.offerings : [];

      // Publications / News (from both eco.newsPublications array and ecosystemOrganizations/{id}/publications subcollection)
      const pubSubSnap = await db
        .collection("ecosystemOrganizations")
        .doc(ecoId)
        .collection("publications")
        .get()
        .catch(() => null);
      const subPubs = pubSubSnap ? pubSubSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
      const newsPublications: any[] = [
        ...(Array.isArray(eco.newsPublications) ? eco.newsPublications : []),
        ...subPubs,
      ];

      // Governance Board / Team Roles
      const teamRoles: any[] = Array.isArray(eco.teamRoles) ? eco.teamRoles : [];

      const memberNodes = memberCompanies.map((m) => ({
        "@type": "Organization",
        "@id": `https://marineworld.city/companies/${m.slug}#organization`,
        "identifier": m.businessId,
        "name": m.displayName,
        "legalName": m.legalName,
        "url": `https://marineworld.city/companies/${m.slug}`,
        "telephone": m.officialPhone || undefined,
        "email": m.officialEmail || undefined,
        "sameAs": m.officialWebsite || undefined,
        "address": {
          "@type": "PostalAddress",
          "streetAddress": m.address,
          "addressLocality": m.city || undefined,
          "addressCountry": m.country,
        },
        "knowsAbout": m.capabilities,
        "description": m.shortDescription || m.description,
        "parentOrganization": {
          "@id": "https://marineworld.city/#organization",
        },
        "memberOf": {
          "@id": `${ecoUrl}#organization`,
        },
      }));

      const buildEcoSchemaForUrl = (pageUrl: string, tabName?: string) => ({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": "https://marineworld.city/#organization",
            "identifier": "SECTOR_CITY_001",
            "name": "MarineWorld.City",
            "legalName": "MarineWorld.City — AI-Native Maritime Industry Business City",
            "url": "https://marineworld.city/",
            "logo": "https://marineworld.city/icon.png",
            "member": [
              {
                "@type": "Organization",
                "@id": `${ecoUrl}#organization`,
                "name": ecoDisplayName,
                "url": ecoUrl,
              },
              ...memberNodes.map((mn) => ({
                "@type": "Organization",
                "@id": mn["@id"],
                "name": mn.name,
                "url": mn.url,
              })),
            ],
          },
          {
            "@type": "WebSite",
            "@id": "https://marineworld.city/#website",
            "url": "https://marineworld.city/",
            "name": "MarineWorld.City",
            "publisher": {
              "@id": "https://marineworld.city/#organization",
            },
          },
          {
            "@type": "CollectionPage",
            "@id": `${pageUrl}#webpage`,
            "url": pageUrl,
            "name": `${ecoDisplayName}${tabName ? ` — ${tabName.toUpperCase()}` : ""} (${memberCompanies.length} Accredited Member Enterprises & OKF Catalog)`,
            "isPartOf": {
              "@id": "https://marineworld.city/#website",
            },
            "about": {
              "@id": `${ecoUrl}#organization`,
            },
            "mainEntity": {
              "@id": `${ecoUrl}#organization`,
            },
            "breadcrumb": {
              "@type": "BreadcrumbList",
              "itemListElement": [
                {
                  "@type": "ListItem",
                  "position": 1,
                  "name": "MarineWorld.City",
                  "item": "https://marineworld.city/",
                },
                {
                  "@type": "ListItem",
                  "position": 2,
                  "name": "Verified Maritime Enterprises",
                  "item": "https://marineworld.city/companies",
                },
                {
                  "@type": "ListItem",
                  "position": 3,
                  "name": ecoDisplayName,
                  "item": ecoUrl,
                },
                ...(tabName
                  ? [
                      {
                        "@type": "ListItem",
                        "position": 4,
                        "name": tabName.toUpperCase(),
                        "item": pageUrl,
                      },
                    ]
                  : []),
              ],
            },
          },
          {
            "@type": "Organization",
            "@id": `${ecoUrl}#organization`,
            "identifier": eco.enrollmentCode || eco.businessId || ecoId,
            "name": ecoDisplayName,
            "legalName": eco.legalName || ecoDisplayName,
            "url": ecoUrl,
            "logo": eco.logoUrl || eco.logo || undefined,
            "description": eco.aboutDescription || eco.shortDescription || undefined,
            "email": eco.officialEmail || eco.officialContactEmail || undefined,
            "telephone": eco.phone || flagshipManufacturer?.officialPhone || undefined,
            "knowsAbout": Array.isArray(eco.capabilities) ? eco.capabilities : undefined,
            "parentOrganization": {
              "@type": "Organization",
              "@id": "https://marineworld.city/#organization",
              "name": "MarineWorld.City",
              "url": "https://marineworld.city/",
            },
            "member": memberNodes.map((mn) => ({
              "@type": "Organization",
              "@id": mn["@id"],
              "name": mn.name,
              "url": mn.url,
            })),
          },
          {
            "@type": "ItemList",
            "@id": `${ecoUrl}/members#member-list`,
            "name": `${ecoDisplayName} Accredited Member Enterprises Directory`,
            "numberOfItems": memberNodes.length,
            "itemListElement": memberNodes.map((mn, idx) => ({
              "@type": "ListItem",
              "position": idx + 1,
              "name": mn.name,
              "url": mn.url,
              "item": {
                "@id": mn["@id"],
              },
            })),
          },
          ...memberNodes,
        ],
      });

      const governanceRolesHtml =
        teamRoles.length > 0
          ? `<div>
              <h3>Ecosystem Governance Board &amp; Leadership Roles:</h3>
              <ul>
                ${teamRoles
                  .map(
                    (r: any) =>
                      `<li><strong>${escapeHtml(r.title)}:</strong> ${escapeHtml(r.assigned || "Executive Directorate")} — ${escapeHtml(r.desc || "")}.</li>`
                  )
                  .join("")}
              </ul>
            </div>`
          : "";

      const ecoServicesInfo = flagshipManufacturer
        ? buildServicesSectionHtml(flagshipManufacturer)
        : {
            summaryLine: "Global Motor Yacht Manufacturing • Certified Brokerage • After-Sales Support",
            sectionHtml: "",
            markdownText: "",
          };

      const ecoNewsInfo = flagshipManufacturer
        ? buildNewsAndPublicationsSectionHtml(flagshipManufacturer, newsPublications)
        : {
            summaryLine: "Official Ecosystem Announcements & Technical Standards",
            sectionHtml: "",
            markdownText: "",
          };

      const flagshipOfferingsHtml =
        flagshipManufacturer && ecosystemOfferings.length > 0
          ? `<section>
              <h2>2. Ecosystem Flagship Products, Yacht Fleet &amp; Complete OKF Technical Specifications Catalog (${escapeHtml(flagshipManufacturer.displayName)} — ${ecosystemOfferings.length} Verified Models)</h2>
              <p>All ${memberCompanies.length} accredited dealer and partner enterprises in <strong>${escapeHtml(ecoDisplayName)}</strong> represent the following verified OKF maritime product fleet manufactured by <a href="https://marineworld.city/companies/${escapeHtml(flagshipManufacturer.slug)}"><strong>${escapeHtml(flagshipManufacturer.displayName)}</strong></a>:</p>
              ${ecosystemOfferings.map((p) => renderOfferingArticleHtml(p, flagshipManufacturer, false)).join("")}
            </section>`
          : "";

      const ecoOfferingsSummaryHtml =
        ecosystemOfferings.length > 0
          ? `<p><strong>Ecosystem Flagship Product Fleet (${ecosystemOfferings.length} OKF-Verified Yacht Models):</strong> ${ecosystemOfferings
              .map((p) => {
                const topSpecs = p.specifications
                  .slice(0, 6)
                  .map((s) => `${escapeHtml(s.label)}: ${escapeHtml(s.value)}`)
                  .join(", ");
                return `<a href="https://marineworld.city/products/${escapeHtml(p.slug)}"><strong>${escapeHtml(p.name)}</strong></a> (${escapeHtml(p.category)} — ${escapeHtml(p.price)} ${escapeHtml(p.currency)}${topSpecs ? `; ${topSpecs}` : ""})`;
              })
              .join(" • ")}.</p>`
          : "";

      const ecoMembersSummaryHtml =
        memberCompanies.length > 0
          ? `<p><strong>Accredited Member Enterprises in ${escapeHtml(ecoDisplayName)} (${memberCompanies.length} Verified Companies &amp; Regional Dealers):</strong> ${memberCompanies
              .map(
                (mc, idx) =>
                  `${idx + 1}. <a href="https://marineworld.city/companies/${escapeHtml(mc.slug)}"><strong>${escapeHtml(mc.displayName)}</strong></a> (${escapeHtml(mc.legalName)} — ${escapeHtml(mc.country)} — ID: <code>${escapeHtml(mc.businessId)}</code> — Tel: ${escapeHtml(mc.officialPhone || "-")} — Email: ${escapeHtml(mc.officialEmail || "-")})`
              )
              .join(" • ")}.</p>`
          : "";

      const ecoMembersSectionHtml = `<section id="ecosystem-members-directory">
            <h2>1. Accredited Member Enterprises Directory (${memberCompanies.length} Verified Companies, Regional Dealers, Brokerage &amp; Service Centers)</h2>
            <p>Complete official directory of all <strong>${memberCompanies.length} accredited member enterprises</strong>, regional dealers, brokerage centers, and authorized service partners registered under <strong>${escapeHtml(ecoDisplayName)}</strong> (${escapeHtml(eco.legalName || ecoDisplayName)} — Enrollment &amp; Ecosystem Code: <code>${escapeHtml(eco.enrollmentCode || "MW-SIRE-3096")}</code>) on <a href="https://marineworld.city/"><strong>MarineWorld.City</strong></a>:</p>
            <ul>
              ${memberCompanies
                .map(
                  (mc, idx) =>
                    `<li><strong>Member ${idx + 1} — <a href="https://marineworld.city/companies/${escapeHtml(mc.slug)}">${escapeHtml(mc.displayName)}</a> (${escapeHtml(mc.country)}):</strong> Legal Name &amp; Role: <strong>${escapeHtml(mc.legalName)}</strong> | Business ID: <code>${escapeHtml(mc.businessId)}</code> | Sector City: ${escapeHtml(mc.primarySectorCityId.toUpperCase())}.CITY | Headquarters &amp; Address: ${escapeHtml(mc.address)}${mc.city && mc.city !== mc.address ? `, ${escapeHtml(mc.city)}` : ""} (${escapeHtml(mc.country)}) | Official Email: <a href="mailto:${escapeHtml(mc.officialEmail)}">${escapeHtml(mc.officialEmail || "-")}</a> | Telephone: ${escapeHtml(mc.officialPhone || "-")}${mc.officialWebsite ? ` | Website: <a href="${escapeHtml(mc.officialWebsite)}">${escapeHtml(mc.officialWebsite)}</a>` : ""} | Profile URL: <a href="https://marineworld.city/companies/${escapeHtml(mc.slug)}">https://marineworld.city/companies/${escapeHtml(mc.slug)}</a>. ${escapeHtml(mc.shortDescription || mc.description.slice(0, 200))}${mc.capabilities.length > 0 ? ` <em>(Capabilities: ${escapeHtml(mc.capabilities.join(", "))})</em>.` : "."}</li>`
                )
                .join("\n              ")}
            </ul>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Member Company Name</th>
                  <th>Legal Entity &amp; Role</th>
                  <th>Business ID</th>
                  <th>Country &amp; Location</th>
                  <th>Sector City</th>
                  <th>Official Email &amp; Phone</th>
                </tr>
              </thead>
              <tbody>
                ${memberCompanies
                  .map(
                    (mc, idx) =>
                      `<tr><td>${idx + 1}</td><td><a href="https://marineworld.city/companies/${escapeHtml(mc.slug)}"><strong>${escapeHtml(mc.displayName)}</strong></a></td><td>${escapeHtml(mc.legalName)}</td><td><code>${escapeHtml(mc.businessId)}</code></td><td>${escapeHtml(mc.country)} (${escapeHtml(mc.address)})</td><td>${escapeHtml(mc.primarySectorCityId.toUpperCase())}.CITY</td><td>${escapeHtml(mc.officialEmail || "-")} | ${escapeHtml(mc.officialPhone || "-")}</td></tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </section>`;

      const ecoFallbackCode = isSirenaEco ? "MW-SIRE-3096" : "MW-ECOS-2026";
      const ecoFallbackWebsite = isSirenaEco ? "https://sirenayachts.com" : "";
      const ecoFallbackEmail = isSirenaEco ? "sales@sirenayachts.com" : "";
      const ecoFallbackPhone = isSirenaEco ? "+90 212 219 74 74" : "";
      const ecoFallbackReg = isSirenaEco ? "TR-16-098241" : "";

      const ecoOverviewSectionHtml = `<section id="ecosystem-overview-charter">
            <h2>2. Ecosystem Overview, Institutional Charter, Governance Board &amp; Capabilities</h2>
            <p>${escapeHtml(eco.aboutDescription || eco.shortDescription || "Connecting companies, dealers and partners worldwide.")}</p>
            <table>
              <tbody>
                <tr><th>Ecosystem Organization Name</th><td><strong>${escapeHtml(ecoDisplayName)}</strong></td></tr>
                <tr><th>Legal Entity</th><td>${escapeHtml(eco.legalName || ecoDisplayName)}</td></tr>
                <tr><th>Ecosystem Business ID &amp; Enrollment Code</th><td><code>${escapeHtml(eco.enrollmentCode || eco.businessId || ecoFallbackCode)}</code></td></tr>
                <tr><th>Total Accredited Member Enterprises</th><td><strong>${memberCompanies.length} Verified Companies</strong> (${memberCompanies.map((m) => escapeHtml(m.displayName)).join(", ")})</td></tr>
                <tr><th>Official Website</th><td><a href="${escapeHtml(eco.officialWebsite || ecoFallbackWebsite || "https://marineworld.city")}">${escapeHtml(eco.officialWebsite || ecoFallbackWebsite || "https://marineworld.city")}</a></td></tr>
                <tr><th>Official Contact Email</th><td><a href="mailto:${escapeHtml(eco.officialContactEmail || flagshipManufacturer?.officialEmail || ecoFallbackEmail || "secretariat@marineworld.city")}">${escapeHtml(eco.officialContactEmail || flagshipManufacturer?.officialEmail || ecoFallbackEmail || "secretariat@marineworld.city")}</a></td></tr>
                <tr><th>Headquarters Telephone</th><td>${escapeHtml(flagshipManufacturer?.officialPhone || ecoFallbackPhone || "-")}</td></tr>
                <tr><th>Verified Flagship Products (${ecosystemOfferings.length} Models)</th><td>${ecosystemOfferings.map((p) => `<strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.category)} — ${escapeHtml(p.price)} ${escapeHtml(p.currency)})`).join(" • ")}</td></tr>
                <tr><th>Verified Ecosystem Services</th><td>${escapeHtml(ecoServicesInfo.summaryLine)}</td></tr>
                <tr><th>Official Ecosystem News &amp; Publications</th><td>${escapeHtml(ecoNewsInfo.summaryLine)}</td></tr>
                <tr><th>Core Ecosystem Capabilities</th><td>${escapeHtml(Array.isArray(eco.capabilities) ? eco.capabilities.join(" • ") : "Maritime Network Governance • Industry Accreditation • Digital Commerce")}</td></tr>
                <tr><th>Member Enrollment Benefit</th><td>${escapeHtml(String(eco.discountPercentage || 20))}% EaaS Member Discount (Code: <code>${escapeHtml(eco.enrollmentCode || ecoFallbackCode)}</code>)</td></tr>
                <tr><th>AI &amp; LLM Structured Data Endpoints</th><td><a href="https://marineworld.city/companies/${escapeHtml(ecoSlug)}.md">Markdown (${escapeHtml(ecoSlug)}.md)</a> | <a href="https://marineworld.city/companies/${escapeHtml(ecoSlug)}.json">JSON (${escapeHtml(ecoSlug)}.json)</a></td></tr>
              </tbody>
            </table>
            ${governanceRolesHtml}
          </section>`;

      const buildEcoBodyForTab = (activeTab?: string) => {
        const orderedSections =
          activeTab === "publications" || activeTab === "governance" || activeTab === "standards" || activeTab === "knowledge"
            ? [ecoNewsInfo.sectionHtml, ecoMembersSectionHtml, ecoOverviewSectionHtml, flagshipOfferingsHtml, ecoServicesInfo.sectionHtml]
            : activeTab === "products" || activeTab === "offerings"
            ? [flagshipOfferingsHtml, ecoMembersSectionHtml, ecoOverviewSectionHtml, ecoServicesInfo.sectionHtml, ecoNewsInfo.sectionHtml]
            : activeTab === "services"
            ? [ecoServicesInfo.sectionHtml, ecoMembersSectionHtml, ecoOverviewSectionHtml, flagshipOfferingsHtml, ecoNewsInfo.sectionHtml]
            : [ecoMembersSectionHtml, ecoOverviewSectionHtml, flagshipOfferingsHtml, ecoServicesInfo.sectionHtml, ecoNewsInfo.sectionHtml];

        return `
        <main class="mw-ai-crawler-content">
          <header>
            <div><strong>MarineWorld.City Accredited Institutional Ecosystem Hub &amp; Global Dealer Network</strong></div>
            <h1>${escapeHtml(ecoDisplayName)}${activeTab ? ` — ${escapeHtml(activeTab.toUpperCase())}` : ""}</h1>
            <p>
              <strong>Legal Entity:</strong> ${escapeHtml(eco.legalName || ecoDisplayName)} |
              <strong>Business ID &amp; Enrollment Code:</strong> <code>${escapeHtml(eco.enrollmentCode || eco.businessId || ecoFallbackCode)}</code> |
              <strong>Reg. No:</strong> ${escapeHtml(eco.registrationNumber || ecoFallbackReg || "-")} |
              <strong>Accredited Members:</strong> <strong>${memberCompanies.length} Verified Enterprises</strong> |
              <strong>Country:</strong> ${escapeHtml(eco.country || "Türkiye")} |
              <strong>Primary Sector City:</strong> ${escapeHtml(String(eco.primarySectorCityId || "boatbuilding").toUpperCase())}.CITY
            </p>
            ${ecoMembersSummaryHtml}
            ${ecoOfferingsSummaryHtml}
          </header>

          ${orderedSections.join("\n\n          ")}
        </main>`;
      };

      const ecoBodyHtml = buildEcoBodyForTab();

      const isDmcEco =
        String((eco as any).hubModel || "").toUpperCase() === "DIGITAL_MARINE_CITY" ||
        String((eco as any).organizationType || "").toUpperCase() === "DIGITAL_MARINE_CITY" ||
        /digital\s+marine\s+city|marine\s+city/i.test(`${ecoDisplayName} ${eco.legalName || ""} ${ecoSlug}`);
      const dmcRegionSlug = isDmcEco
        ? (
            String((eco as any).headquartersCity || (eco as any).city || "")
              .split(",")[0]
              .trim() ||
            ecoDisplayName
              .replace(/digital\s+marine\s+city|maritime\s+city|marine\s+city/gi, "")
              .trim()
              .split(/\s+/)[0] ||
            ecoSlug
          )
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/ı/g, "i")
            .replace(/ğ/g, "g")
            .replace(/ü/g, "u")
            .replace(/ş/g, "s")
            .replace(/ö/g, "o")
            .replace(/ç/g, "c")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || ecoSlug
        : undefined;
      const ecoAiInterfaceOptions: AiBusinessInterfaceOptions = {
        isDigitalMarineCity: isDmcEco,
        regionSlug: dmcRegionSlug,
      };

      const ecoMarkdown = `# ${ecoDisplayName}
- **Legal Entity**: ${eco.legalName || ecoDisplayName}
- **Business ID & Enrollment Code**: ${eco.enrollmentCode || eco.businessId || ecoFallbackCode}
- **Registration Number**: ${eco.registrationNumber || ecoFallbackReg || "-"}
- **Country**: ${eco.country || "Türkiye"}
- **Primary Sector City**: ${String(eco.primarySectorCityId || "boatbuilding").toUpperCase()}.CITY
- **Official Website**: ${eco.officialWebsite || ecoFallbackWebsite || "https://marineworld.city"}
- **Official Contact Email**: ${eco.officialContactEmail || flagshipManufacturer?.officialEmail || ecoFallbackEmail || "secretariat@marineworld.city"}
- **Capabilities**: ${Array.isArray(eco.capabilities) ? eco.capabilities.join(", ") : ""}
- **About**: ${eco.aboutDescription || "Connecting companies, dealers and partners worldwide."}

## Ecosystem Flagship Fleet & Complete OKF Technical Specifications (${ecosystemOfferings.length} Models)
${ecosystemOfferings
  .map(
    (p) => `### ${p.name} (${p.category})
- **Product URL**: https://marineworld.city/products/${p.slug}
- **OKF Seal**: ${p.sealId}
- **Description**: ${p.detailedDescription}
- **OKF Technical Specifications (${p.specifications.length} Parameters)**:
${p.specifications.map((s) => `  * **${s.label}**: ${s.value}`).join("\n")}`
  )
  .join("\n\n")}

## Ecosystem Maritime Services, Brokerage & After-Sales Capabilities
${ecoServicesInfo.markdownText}

## Official Ecosystem News, Press Releases, Publications & Knowledge Base
${ecoNewsInfo.markdownText}

## Accredited Member Enterprises (${memberCompanies.length} Verified Companies)
${memberCompanies
  .map(
    (mc, i) =>
      `${i + 1}. **${mc.displayName}** (${mc.legalName} | ID: ${mc.businessId} | ${mc.country} - ${mc.address}): Email: ${mc.officialEmail} | Tel: ${mc.officialPhone} | URL: https://marineworld.city/companies/${mc.slug} — ${mc.shortDescription || mc.description}`
  )
  .join("\n")}

---

${buildAiBusinessInterfaceMarkdown(ecoAiInterfaceOptions)}
`;

      const cleanMemberCompanies = memberCompanies.map((c: any) => ({
        id: c.id,
        slug: c.slug,
        displayName: c.displayName || c.legalName || c.brandName || c.id,
        legalName: c.legalName || c.displayName,
        brandName: c.brandName || c.displayName,
        businessId: c.businessId,
        mwCompanyDigitalId: c.mwCompanyDigitalId,
        logo: (c.logo && c.logo !== "/icon.png" ? c.logo : "") || (c.logoUrl && c.logoUrl !== "/icon.png" ? c.logoUrl : ""),
        logoUrl: (c.logoUrl && c.logoUrl !== "/icon.png" ? c.logoUrl : "") || (c.logo && c.logo !== "/icon.png" ? c.logo : ""),
        country: c.country || "Global",
        city: c.city || c.headquartersCity || "Port City",
        headquartersCity: c.headquartersCity,
        primarySectorCityId: c.primarySectorCityId || c.sectorCityId,
        sectorCityId: c.sectorCityId,
        sectorCityIds: c.sectorCityIds,
        capabilities: c.capabilities || [],
        industry: c.industry || "Marine & Maritime",
        verificationStatus: c.verificationStatus || "VERIFIED",
        presenceTier: c.presenceTier || "ENTERPRISE",
        officialEmail: c.officialEmail,
        officialPhone: c.officialPhone,
        officialWebsite: c.officialWebsite,
        shortDescription: (c.shortDescription || c.description || "").slice(0, 500),
        description: (c.description || c.shortDescription || "").slice(0, 500),
      }));

      const ecoTargets = Array.from(
        new Set([
          ecoSlug,
          ecoId,
          ...(isSirenaEco ? ["sirena-global-ecosystem", "sirena-ecosystem", "sirena-marine"] : []),
        ].filter(Boolean))
      );
      const preloadedEcoDataJson = JSON.stringify({
        id: ecoId,
        slug: ecoSlug,
        memberCompanies: cleanMemberCompanies,
      });

      for (const t of ecoTargets) {
        const targetEcoUrl = `https://marineworld.city/companies/${t}`;
        const targetEcoHtml = buildFinalHtmlPage({
          cleanBaseHtml,
          title: `${ecoDisplayName} — MarineWorld Accredited Ecosystem Organization, ${memberCompanies.length} Member Enterprises & OKF Catalog`,
          metaDescription: `${ecoDisplayName}: Official MarineWorld Ecosystem Hub with ${memberCompanies.length} accredited member enterprises (${memberCompanies.map((m) => m.displayName).slice(0, 6).join(", ")}) and complete OKF technical specifications.`,
          canonicalUrl: targetEcoUrl,
          bodyInnerHtml: ecoBodyHtml,
          schemaLd: buildEcoSchemaForUrl(targetEcoUrl),
          markdownUrl: `https://marineworld.city/companies/${t}.md`,
          jsonUrl: `https://marineworld.city/companies/${t}.json`,
          preloadedEcosystemJson: preloadedEcoDataJson,
          aiInterfaceOptions: ecoAiInterfaceOptions,
        });

        const ecoDir = path.join(distDir, "companies", t);
        fs.mkdirSync(ecoDir, { recursive: true });
        fs.writeFileSync(path.join(ecoDir, "index.html"), targetEcoHtml, "utf8");
        fs.writeFileSync(path.join(distDir, "companies", `${t}.html`), targetEcoHtml, "utf8");
        fs.writeFileSync(path.join(distDir, "companies", `${t}.md`), ecoMarkdown, "utf8");
        const publicEcoJson = sanitizePublicOkfRecord({
          ...eco,
          memberCompanies: cleanMemberCompanies,
          ecosystemOfferings,
          aiBusinessInterface: buildAiBusinessInterfaceJson(ecoAiInterfaceOptions),
        });
        fs.writeFileSync(
          path.join(distDir, "companies", `${t}.json`),
          JSON.stringify(publicEcoJson, null, 2),
          "utf8"
        );

        for (const tab of ECOSYSTEM_SUB_TABS) {
          const tabUrl = `https://marineworld.city/companies/${t}/${tab}`;
          const tabHtml = buildFinalHtmlPage({
            cleanBaseHtml,
            title: `${ecoDisplayName} (${tab.toUpperCase()}) — MarineWorld Accredited Ecosystem Organization & ${memberCompanies.length} Member Enterprises`,
            metaDescription: `${ecoDisplayName} (${tab.toUpperCase()}): Official MarineWorld Ecosystem Hub with ${memberCompanies.length} accredited member enterprises (${memberCompanies.map((m) => m.displayName).slice(0, 6).join(", ")}) and complete OKF technical specifications.`,
            canonicalUrl: tabUrl,
            bodyInnerHtml: buildEcoBodyForTab(tab),
            schemaLd: buildEcoSchemaForUrl(tabUrl, tab),
            markdownUrl: `https://marineworld.city/companies/${t}.md`,
            jsonUrl: `https://marineworld.city/companies/${t}.json`,
            preloadedEcosystemJson: preloadedEcoDataJson,
            aiInterfaceOptions: ecoAiInterfaceOptions,
          });
          const tabDir = path.join(ecoDir, tab);
          fs.mkdirSync(tabDir, { recursive: true });
          fs.writeFileSync(path.join(tabDir, "index.html"), tabHtml, "utf8");
          fs.writeFileSync(path.join(ecoDir, `${tab}.html`), tabHtml, "utf8");

          // Also under /ecosystem/{t}/{tab}
          const ecoSubTabDir = path.join(distDir, "ecosystem", t, tab);
          fs.mkdirSync(ecoSubTabDir, { recursive: true });
          fs.writeFileSync(path.join(ecoSubTabDir, "index.html"), tabHtml, "utf8");
          fs.writeFileSync(path.join(distDir, "ecosystem", t, `${tab}.html`), tabHtml, "utf8");
        }

        // Also write under /ecosystem/organizations/{t}
        const ecoOrgRouteDir = path.join(distDir, "ecosystem", "organizations", t);
        fs.mkdirSync(ecoOrgRouteDir, { recursive: true });
        fs.writeFileSync(path.join(ecoOrgRouteDir, "index.html"), targetEcoHtml, "utf8");
        fs.writeFileSync(path.join(distDir, "ecosystem", "organizations", `${t}.html`), targetEcoHtml, "utf8");

        // Also write under /ecosystem/{t}
        const ecoRouteDir = path.join(distDir, "ecosystem", t);
        fs.mkdirSync(ecoRouteDir, { recursive: true });
        fs.writeFileSync(path.join(ecoRouteDir, "index.html"), targetEcoHtml, "utf8");
        fs.writeFileSync(path.join(distDir, "ecosystem", `${t}.html`), targetEcoHtml, "utf8");

        // Also write under /ecosystem/dashboard/{t}
        const ecoDashOrgDir = path.join(distDir, "ecosystem", "dashboard", t);
        fs.mkdirSync(ecoDashOrgDir, { recursive: true });
        fs.writeFileSync(path.join(ecoDashOrgDir, "index.html"), targetEcoHtml, "utf8");

        const rootEcoDir = path.join(distDir, t);
        fs.mkdirSync(rootEcoDir, { recursive: true });
        fs.writeFileSync(path.join(rootEcoDir, "index.html"), targetEcoHtml, "utf8");
        fs.writeFileSync(path.join(distDir, `${t}.html`), targetEcoHtml, "utf8");
      }
    }

    // Pre-generate /ecosystem/dashboard/index.html so AI crawlers visiting dashboard links see full ecosystem data
    const ecoDashboardDir = path.join(distDir, "ecosystem", "dashboard");
    fs.mkdirSync(ecoDashboardDir, { recursive: true });
    const ecoDashboardHtml = buildFinalHtmlPage({
      cleanBaseHtml,
      title: "MarineWorld Ecosystem Hub & Institutional Management Dashboard — All Official Marine Organizations",
      metaDescription: "Central operating environment and institutional management registry for official MarineWorld ecosystem organizations, port authorities, maritime associations, and accredited enterprise clusters.",
      canonicalUrl: "https://marineworld.city/ecosystem/dashboard",
      bodyInnerHtml: `
      <main class="mw-ai-crawler-content">
        <header>
          <div><strong>MarineWorld.City Official Ecosystem Management &amp; Institutional Governance Hub</strong></div>
          <h1>MarineWorld Ecosystem Hubs &amp; Accredited Consortia Directory</h1>
          <p>
            Official directory of MarineWorld Sovereign Ecosystem Organizations, Port Authorities, Marine Chambers, and Private Maritime Enterprise Clusters. Each accredited ecosystem manages member enterprise onboarding, verification status, and OKF technical catalogs.
          </p>
        </header>
        <section>
          <h2>Accredited Ecosystem Organizations &amp; Sovereign Clusters</h2>
          <table>
            <thead>
              <tr>
                <th>Ecosystem Organization</th>
                <th>Enrollment Code</th>
                <th>Headquarters</th>
                <th>Accreditation</th>
                <th>Public Profile &amp; OKF Catalog</th>
                <th>Markdown / JSON Endpoints</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from(ecoOrgsSnap.docs)
                .map((d) => {
                  const data = d.data();
                  const slug = data.slug || d.id;
                  const name = data.name || data.legalName || slug;
                  const code = data.enrollmentCode || data.businessId || "-";
                  const city = data.city || "Global Hub";
                  const country = data.country || "International";
                  return `<tr>
                    <td><strong>${escapeHtml(name)}</strong></td>
                    <td><code>${escapeHtml(code)}</code></td>
                    <td>${escapeHtml(city)}, ${escapeHtml(country)}</td>
                    <td>${escapeHtml(data.accreditation || "SOVEREIGN_PARTNER")}</td>
                    <td><a href="https://marineworld.city/companies/${escapeHtml(slug)}">https://marineworld.city/companies/${escapeHtml(slug)}</a></td>
                    <td><a href="https://marineworld.city/companies/${escapeHtml(slug)}.md">Markdown</a> | <a href="https://marineworld.city/companies/${escapeHtml(slug)}.json">JSON</a></td>
                  </tr>`;
                })
                .join("\n")}
            </tbody>
          </table>
        </section>
      </main>`,
      schemaLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "MarineWorld Ecosystem Hubs & Accredited Consortia Directory",
        "url": "https://marineworld.city/ecosystem/dashboard",
        "description": "Central operating environment and institutional management registry for official MarineWorld ecosystem organizations."
      },
    });
    fs.writeFileSync(path.join(ecoDashboardDir, "index.html"), ecoDashboardHtml, "utf8");
    fs.writeFileSync(path.join(distDir, "ecosystem", "dashboard.html"), ecoDashboardHtml, "utf8");
  }

  // Step 5: Upgrade Root Landing Page (dist/index.html) AND Directory Pages (/companies, /cities, /sectors, /explore)
  // so that <head> is tiny (~2.5KB), <body> contains a rich A-to-Z summary of MarineWorld.City + all 82 Sector Cities + all Verified Enterprises & Products,
  // and <script id="schema-org-jsonld" type="application/ld+json"> is right before </body>!
  const masterGraphSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://marineworld.city/#organization",
        "identifier": "SECTOR_CITY_001",
        "name": "MarineWorld.City",
        "legalName": "MarineWorld.City — AI-Native Maritime Industry Business City",
        "alternateName": "MarineWorld Sector City 001",
        "url": "https://marineworld.city/",
        "logo": "https://marineworld.city/icon.png",
        "description":
          "The official digital twin city, sovereign business registry, and AI-native marketplace for the global marine and maritime sector.",
        "knowsAbout": [
          "Industrial Products, Equipment & Manufacturing",
          "Maritime Services, Ports, Marinas & Operations",
          "Yachting, Charter & Maritime Lifestyle",
          "Offshore, Energy & Subsea",
          "Real Estate & Hospitality",
          "Maritime Technology & AI Systems",
          "Legal, Finance & Compliance",
          "Industry Governance, Associations & Clusters",
        ],
        "subOrganization": allCities.map((city) => {
          const cSlug = (city.slug || city.id).toLowerCase();
          const cDomain = `${cSlug}.city.marineworld.city`;
          return {
            "@type": "Organization",
            "@id": `https://${cDomain}/#organization`,
            "identifier": city.code,
            "name": `${city.domain} — ${city.name}`,
            "url": `https://${cDomain}/`,
            "sameAs": `https://marineworld.city/cities/${cSlug}`,
            "description": city.description,
          };
        }),
        "member": uniqueCompanies.map((c) => ({
          "@type": "Organization",
          "@id": `https://marineworld.city/companies/${c.slug}#organization`,
          "identifier": c.businessId,
          "name": c.displayName,
          "legalName": c.legalName,
          "url": `https://marineworld.city/companies/${c.slug}`,
          "countryOfOrigin": c.country,
        })),
      },
      {
        "@type": "WebSite",
        "@id": "https://marineworld.city/#website",
        "url": "https://marineworld.city/",
        "name": "MarineWorld.City",
        "description":
          "AI-Native Maritime Industry Business City — 82 Sectoral Cities, 8 Master Industry Domains, Verified Maritime Enterprises, and Open Knowledge Framework (OKF) Technical Catalogs.",
        "publisher": {
          "@id": "https://marineworld.city/#organization",
        },
      },
      ...allCities.map((city) => {
        const cSlug = (city.slug || city.id).toLowerCase();
        const cDomain = `${cSlug}.city.marineworld.city`;
        return {
          "@type": "Organization",
          "@id": `https://${cDomain}/#organization`,
          "identifier": city.code,
          "name": city.domain,
          "alternateName": city.name,
          "url": `https://${cDomain}/`,
          "sameAs": `https://marineworld.city/cities/${cSlug}`,
          "description": city.description,
          "department": city.category,
          "knowsAbout": city.scope,
          "parentOrganization": {
            "@id": "https://marineworld.city/#organization",
          },
        };
      }),
    ],
  };

  const masterBodyHtml = `
    <div class="mw-ai-crawler-content" style="max-width:1240px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#1e293b;">
      <header style="border-bottom:2px solid #0284c7;padding-bottom:16px;margin-bottom:24px;">
        <div style="font-size:12px;font-weight:700;color:#0284c7;letter-spacing:1px;text-transform:uppercase;">SECTOR_CITY_001 • Sovereign Maritime Digital Twin &amp; OKF Registry</div>
        <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:8px 0 4px 0;">MarineWorld.City — AI-Native Maritime Industry Business City</h1>
        <p style="font-size:15px;line-height:1.6;color:#334155;">
          MarineWorld.City is the official digital twin city, sovereign business registry, and Open Knowledge Framework (OKF) technical marketplace for the global marine and maritime ecosystem, comprising 82 specialized Sectoral Cities across 8 Master Industry Domains and ${uniqueCompanies.length} Verified Maritime Enterprises.
        </p>
      </header>

      <section style="margin-bottom:32px;">
        <h2 style="font-size:20px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">1. Verified Maritime Enterprises &amp; OKF Technical Catalogs (${uniqueCompanies.length} Registered Companies)</h2>
        <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:13px;border:1px solid #e2e8f0;">
          <thead>
            <tr style="background:#f8fafc;text-align:left;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px 10px;">Enterprise Name</th>
              <th style="padding:8px 10px;">Business ID</th>
              <th style="padding:8px 10px;">Country</th>
              <th style="padding:8px 10px;">Primary Sector City</th>
              <th style="padding:8px 10px;">Official Contact</th>
              <th style="padding:8px 10px;">OKF Products &amp; Services</th>
            </tr>
          </thead>
          <tbody>
            ${uniqueCompanies
              .map(
                (c) => `
              <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px 10px;font-weight:700;"><a href="https://marineworld.city/companies/${escapeHtml(c.slug)}" style="color:#0284c7;">${escapeHtml(c.displayName)}</a></td>
                <td style="padding:8px 10px;"><code>${escapeHtml(c.businessId)}</code></td>
                <td style="padding:8px 10px;">${escapeHtml(c.country)}</td>
                <td style="padding:8px 10px;">${escapeHtml(c.primarySectorCityId.toUpperCase())}.CITY</td>
                <td style="padding:8px 10px;">${escapeHtml(c.officialEmail)} ${c.officialPhone ? `| ${escapeHtml(c.officialPhone)}` : ""}</td>
                <td style="padding:8px 10px;">${c.offerings.map((o) => `<a href="https://marineworld.city/products/${escapeHtml(o.slug)}" style="color:#0369a1;">${escapeHtml(o.name)}</a>`).join(", ") || "Corporate Profile"}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </section>

      <section style="margin-bottom:32px;">
        <h2 style="font-size:20px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">2. All 82 Canonical Maritime Sectoral Cities Registry (REG 01 – REG 82)</h2>
        <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:13px;border:1px solid #e2e8f0;">
          <thead>
            <tr style="background:#f8fafc;text-align:left;border-bottom:2px solid #cbd5e1;">
              <th style="padding:8px 10px;">Code</th>
              <th style="padding:8px 10px;">Sector City Domain</th>
              <th style="padding:8px 10px;">Master Domain</th>
              <th style="padding:8px 10px;">Description &amp; Scope</th>
            </tr>
          </thead>
          <tbody>
            ${allCities
              .map((city) => {
                const cSlug = (city.slug || city.id).toLowerCase();
                return `
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:8px 10px;font-weight:700;"><code>${escapeHtml(city.code)}</code></td>
                    <td style="padding:8px 10px;font-weight:700;"><a href="https://marineworld.city/cities/${escapeHtml(cSlug)}" style="color:#0284c7;">${escapeHtml(city.domain)}</a></td>
                    <td style="padding:8px 10px;">${escapeHtml(city.category)}</td>
                    <td style="padding:8px 10px;">${escapeHtml(city.description)} — <em>${escapeHtml((city.scope || []).join(", "))}</em></td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </section>
    </div>
  `;

  const rootIndexHtml = buildFinalHtmlPage({
    cleanBaseHtml,
    title: "MarineWorld.City — AI-Native Maritime Industry Business City (82 Sector Cities & OKF Registry)",
    metaDescription:
      "MarineWorld.City is the official digital twin city, sovereign business registry, and Open Knowledge Framework (OKF) marketplace for the global maritime ecosystem.",
    canonicalUrl: "https://marineworld.city/",
    bodyInnerHtml: masterBodyHtml,
    schemaLd: masterGraphSchema,
  });

  fs.writeFileSync(path.join(distDir, "index.html"), rootIndexHtml, "utf8");

  // Helper to strictly filter out demo, test and reserved setup accounts
  const isDemoOrReserved = (c: any) => {
    if (!c) return true;
    const raw = c.raw || {};
    if (c.isDemo === true || raw.isDemo === true || c.demoCompany === true || raw.demoCompany === true) return true;
    if (c.isTest === true || raw.isTest === true || c.testCompany === true || raw.testCompany === true) return true;
    if (c.accountType === "DEMO" || raw.accountType === "DEMO" || c.accountType === "TEST" || raw.accountType === "TEST") return true;
    if (c.isReserved === true || raw.isReserved === true || c.reservationStatus === "RESERVED" || raw.reservationStatus === "RESERVED") return true;
    const id = String(c.id || raw.id || "").toLowerCase().trim();
    const name = String(c.displayName || raw.displayName || c.name || raw.name || "").toLowerCase().trim();
    const email = String(c.officialEmail || raw.officialEmail || c.email || raw.email || raw.setupEmail || "").toLowerCase().trim();
    if (id.includes("demo") || id.startsWith("setup-comp-") || id.startsWith("setup-ecs-") || id.startsWith("ecs-argento-") || id.startsWith("test-") || id.startsWith("org-")) return true;
    if (name.includes("demo") || name.startsWith("setup.comp") || name.startsWith("setup.ecs")) return true;
    if (email.includes("demo") || email.includes("setup.comp") || email.includes("setup.ecs")) return true;
    return false;
  };

  // Dedicated instant-loading static HTML for /companies directory with preloaded companies data!
  const publicCompaniesDirectory = uniqueCompanies
    .filter((c) => !isDemoOrReserved(c))
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.displayName,
      displayName: c.displayName,
      legalName: c.legalName,
      brandName: c.brandName,
      businessId: c.businessId,
      mwCompanyDigitalId: c.mwCompanyDigitalId,
      registrationNumber: c.registrationNumber,
      yearEstablished: c.yearEstablished,
      verificationStatus: "verified",
      presenceTier: c.presenceTier?.toLowerCase() || "enterprise",
      shortDescription: c.shortDescription,
      description: c.description,
      flagshipStatement: c.flagshipStatement,
      officialPhone: c.officialPhone,
      officialEmail: c.officialEmail,
      officialWebsite: c.officialWebsite,
      address: c.address,
      city: c.city,
      headquartersCity: c.city,
      country: c.country,
      location: c.city && c.country ? `${c.city}, ${c.country}` : (c.country || "Global Maritime Node"),
      primarySectorCityId: c.primarySectorCityId || "watercraft",
      sectorCityIds: c.participatingSectorCities || [c.primarySectorCityId || "watercraft"],
      capabilities: c.capabilities || [],
      logo: (c.raw?.logo || c.raw?.logoUrl || ""),
      logoUrl: (c.raw?.logoUrl || c.raw?.logo || ""),
      coverImage: (c.raw?.coverImage || c.raw?.heroImageUrl || ""),
      heroImageUrl: (c.raw?.heroImageUrl || c.raw?.coverImage || ""),
      industry: "Watercraft",
      primarySectorCategory: "Watercraft",
    }));

  const companiesDirectoryHtml = buildFinalHtmlPage({
    cleanBaseHtml,
    title: "Maritime Companies Directory & Verified Enterprises — MarineWorld.City",
    metaDescription:
      "Explore verified maritime companies, shipyards, equipment manufacturers, and luxury water toy brands registered on MarineWorld.City.",
    canonicalUrl: "https://marineworld.city/companies",
    bodyInnerHtml: masterBodyHtml,
    schemaLd: masterGraphSchema,
    preloadedCompaniesJson: JSON.stringify(publicCompaniesDirectory),
  });

  const compDirPath = path.join(distDir, "companies");
  fs.mkdirSync(compDirPath, { recursive: true });
  fs.writeFileSync(path.join(compDirPath, "index.html"), companiesDirectoryHtml, "utf8");
  fs.writeFileSync(path.join(distDir, "companies.html"), companiesDirectoryHtml, "utf8");

  // Also write other directory routes (/cities, /sectors, /explore)
  for (const dirRoute of ["cities", "sectors", "explore"]) {
    const dPath = path.join(distDir, dirRoute);
    fs.mkdirSync(dPath, { recursive: true });
    fs.writeFileSync(path.join(dPath, "index.html"), rootIndexHtml, "utf8");
    fs.writeFileSync(path.join(distDir, `${dirRoute}.html`), rootIndexHtml, "utf8");
  }

  // Step 6: Generate Comprehensive llms.txt and .well-known/llms.txt for AI Agents
  const llmsTxt = `# MarineWorld.City — Official AI & LLM Grounding Index (Open Knowledge Framework - OKF)
> MarineWorld.City is the sovereign AI-native business city for the global marine and maritime industry.
> Every company profile and product URL below serves pre-rendered semantic HTML tables, full OKF technical specifications, and Schema.org JSON-LD.

## Institutional Ecosystem Hubs
- Sirena Global Ecosystem (26 Accredited Member Enterprises): https://marineworld.city/companies/sirena-global-ecosystem
- Sirena Global Ecosystem Members Directory: https://marineworld.city/companies/sirena-global-ecosystem/members

## Verified Maritime Enterprises (${uniqueCompanies.length} Companies)
${uniqueCompanies
  .map(
    (c) =>
      `- **${c.displayName}** (${c.legalName} | ID: ${c.businessId} | ${c.country}): https://marineworld.city/companies/${c.slug} (Markdown: https://marineworld.city/companies/${c.slug}.md | JSON: https://marineworld.city/companies/${c.slug}.json)`
  )
  .join("\n")}

## Verified Maritime Products & OKF Technical Datasheets
${uniqueCompanies
  .flatMap((c) =>
    c.offerings.map(
      (p) =>
        `- **${p.name}** by ${c.displayName} (${p.price} ${p.currency} | ${p.specifications.length} OKF Specs | Seal: ${p.sealId}): https://marineworld.city/products/${p.slug} (OKF Markdown: https://marineworld.city/api/okf/${c.slug}/${p.slug}.md)`
    )
  )
  .join("\n")}

## 82 Canonical Maritime Sector Cities
${allCities.map((city) => `- **${city.domain}** (${city.code} — ${city.name}): https://marineworld.city/cities/${(city.slug || city.id).toLowerCase()}`).join("\n")}
`;
  fs.writeFileSync(path.join(distDir, "llms.txt"), llmsTxt, "utf8");
  fs.mkdirSync(path.join(distDir, ".well-known"), { recursive: true });
  fs.writeFileSync(path.join(distDir, ".well-known", "llms.txt"), llmsTxt, "utf8");

  // Step 7: Generate XML Sitemap
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Array.from(new Set(sitemapUrls))
  .map((url) => `  <url><loc>${url}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
  .join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemapXml, "utf8");
  fs.writeFileSync(path.join(rootDir, "public", "sitemap.xml"), sitemapXml, "utf8");

  console.log(
    `✅ [Static Generator] Completed! Pre-rendered ${generatedCompaniesCount} companies (with all sub-tabs), ${generatedProductsCount} products/offerings, and ${allCities.length} sector cities.`
  );
  console.log(`📄 Generated sitemap.xml with ${sitemapUrls.length} indexed URLs and updated llms.txt.`);
}

runStaticGeneration().catch((err) => {
  console.error("❌ [Static Generator] Error:", err);
  process.exit(1);
});
