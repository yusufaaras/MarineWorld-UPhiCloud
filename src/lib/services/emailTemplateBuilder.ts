/**
 * MarineWorld.City - Email Body Template Generator
 * Produces clean, inline-styled, table-based HTML compatible with Gmail, Outlook, Apple Mail, etc.
 * Supports complete text customization for all sections of the email template.
 */

export interface EmailTemplateTexts {
  // Meta / Subject
  emailSubject: string;

  // Header & Brand
  headerBrand: string;
  headerSubtitle: string;
  headerSloganLine1: string;
  headerSloganLine2: string;

  // Hero Section
  badgeText: string;
  heroHeadingLine1: string;
  heroHeadingLine2: string;
  heroSubheading: string;
  greetingText: string;
  heroParagraph: string;
  primaryButtonText: string;
  digitalAddressLabel: string;

  // Reservation / Claim Callout
  reservationBadge: string;
  reservationMessage: string;
  reservationClaimLabel: string;

  // 3 Value / Pillar Tiles
  tile1Title: string;
  tile1Desc: string;
  tile2Title: string;
  tile2Desc: string;
  tile3Title: string;
  tile3Desc: string;

  // Journey Section
  journeyTitle: string;
  journeyDesc: string;
  step1Badge: string;
  step1Title: string;
  step1Desc: string;
  step2Badge: string;
  step2Title: string;
  step2Desc: string;
  step3Badge: string;
  step3Title: string;
  step3Desc: string;

  // Next Steps Section
  nextStepsTitle: string;
  nextStepsDesc: string;

  // Next Steps Cards (6 Cards)
  card1Badge: string;
  card1Title: string;
  card1Desc: string;
  card1HighlightTitle: string;
  card1HighlightDesc: string;
  card1HighlightSub: string;
  card1Button: string;

  card2Badge: string;
  card2Title: string;
  card2Subbadge: string;
  card2Subtitle: string;
  card2Button: string;

  card3Badge: string;
  card3Title: string;
  card3Desc: string;
  card3Highlight: string;
  card3HighlightDesc: string;
  card3Button: string;

  card4Badge: string;
  card4Title: string;
  card4Desc: string;
  card4HighlightTitle: string;
  card4HighlightDesc1: string;
  card4HighlightDesc2: string;
  card4HighlightDesc3: string;
  card4Button: string;

  card5Badge: string;
  card5Title: string;
  card5Desc: string;
  card5HighlightTitle: string;
  card5HighlightDesc1: string;
  card5HighlightDesc2: string;
  card5Button: string;

  card6Badge: string;
  card6Title: string;
  card6Desc: string;
  card6HighlightTitle: string;
  card6HighlightDesc: string;
  card6Button: string;

  // Micro-Ecosystem Section
  microEcosystemTitle: string;
  microEcosystemDesc: string;
  capability1: string;
  capability2: string;
  capability3: string;
  capability4: string;
  capability5: string;
  aiDiscoveryNotice: string;

  // Attached Company Overview Section
  overviewBadge: string;
  overviewTitle: string;
  overviewBody: string;

  // Footer Section
  footerNetworkTitle: string;
  footerCloudText: string;
  footerPartnerText: string;
  footerOperatorText: string;
}

export interface EmailTemplateParams {
  company: string;
  recipient?: string;
  companyUrl: string;
  ecosystemUrl?: string;
  institutionalUrl?: string;
  reservationCode?: string;
  claimUrl?: string;
  texts?: Partial<EmailTemplateTexts>;
}

export const LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 100 100" role="img" aria-label="MarineWorld.City"><rect x="43" y="2" width="14" height="14" fill="#1E93B3"/><rect x="32" y="24" width="36" height="7" fill="#0F2651"/><rect x="22" y="38" width="56" height="7" fill="#0F2651"/><rect x="9" y="52" width="82" height="7" fill="#0F2651"/><rect x="22" y="66" width="56" height="7" fill="#0F2651"/><rect x="32" y="80" width="36" height="7" fill="#0F2651"/></svg>';

export function escapeHTML(s: string): string {
  return String(s || "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c] || c)
  );
}

export function sanitizeCompanyUrl(raw: string): string {
  try {
    let value = (raw || "").trim();
    if (value && !/^https?:\/\//i.test(value)) {
      value = "https://" + value;
    }
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

/**
 * Returns complete default texts with dynamic {company} and {recipient} interpolation.
 */
export function getDefaultTemplateTexts(companyName = "Your Company", recipientName = ""): EmailTemplateTexts {
  const c = companyName.trim() || "Your Company";
  return {
    emailSubject: `${c} | MarineWorld.City — Your AI-Native Company & Business Twin`,

    headerBrand: "MARINEWORLD.CITY",
    headerSubtitle: "THE MARITIME BUSINESS NETWORK",
    headerSloganLine1: "ONE OCEAN.",
    headerSloganLine2: "INFINITE OPPORTUNITIES.",

    badgeText: `PREPARED FOR ${c.toUpperCase()}`,
    heroHeadingLine1: "Your real business.",
    heroHeadingLine2: "Your Business Twin.",
    heroSubheading: "Your AI-Native Company is ready to review.",
    greetingText: recipientName ? `Prepared for ${recipientName}` : "",
    heroParagraph: `MarineWorld.City is not just a website or company listing. It provides the AI-native digital business layer for a real company—structuring its identity, approved knowledge, products, services and capabilities so they can be understood by people and used in connected business workflows. We have prepared the starting digital representation of ${c} for review and ownership.`,
    primaryButtonText: "REVIEW YOUR AI-NATIVE COMPANY   →",
    digitalAddressLabel: "Your company’s digital address:",

    reservationBadge: "RESERVED ENTERPRISE ACCOUNT · CLAIM CODE",
    reservationMessage: "Your AI-Native Company identity has been pre-configured on MarineWorld. Use this single-use code to verify ownership and claim your Business Twin:",
    reservationClaimLabel: "Claim Link:",

    tile1Title: "AI-NATIVE COMPANY",
    tile1Desc: "The structured digital counterpart of your real business.",
    tile2Title: "SECTOR CITY",
    tile2Desc: "The relevant maritime industry environment for your Business Twin.",
    tile3Title: "BUSINESS URLS",
    tile3Desc: "A company URL, plus an independent URL for every product and service.",

    journeyTitle: "Review it. Claim it. Activate your Business Twin.",
    journeyDesc: "This is more than a public company profile. It is the starting digital representation of your real business—structured so company identity, approved knowledge, products, services and capabilities can be found, understood and connected to business workflows.",
    step1Badge: "01 / REVIEW",
    step1Title: "Inspect your Business Twin",
    step1Desc: "Explore the prepared company presence.",
    step2Badge: "02 / CLAIM",
    step2Title: "Confirm ownership",
    step2Desc: "Follow the on-page process to claim your digital identity.",
    step3Badge: "03 / ACTIVATE",
    step3Title: "Connect your business knowledge",
    step3Desc: "Complete company information for Company AI and business workflows.",

    nextStepsTitle: "Next steps in MarineWorld",
    nextStepsDesc: "Use these links whenever you’re ready to continue your company setup or explore connected business tools.",

    card1Badge: "01 · COMPANY ACCESS",
    card1Title: "Private Company Studio",
    card1Desc: "Open your company workspace for its profile, verification, products, services and AI-powered operations.",
    card1HighlightTitle: "DIRECT COMMERCE · FROM INQUIRY TO DEAL",
    card1HighlightDesc: "Turn qualified demand into clear offers and governed business.",
    card1HighlightSub: "Make it an Official Inquiry → RFQ → Offer → Business.",
    card1Button: "ENTER COMPANY STUDIO   →",

    card2Badge: "02 · COMPANY SETUP",
    card2Title: "Register & activate",
    card2Subbadge: "PLATFORM GUIDE · COMPANY REGISTRATION & ONBOARDING",
    card2Subtitle: "Build Your Verified Marine Business Presence",
    card2Button: "START REGISTRATION   →",

    card3Badge: "03 · PLATFORM GUIDE",
    card3Title: "Build your business presence",
    card3Desc: "Follow the guide to shape your identity, profile, products, services, AI Advisors and direct commercial connectivity.",
    card3Highlight: "Identify → Position → Activate → Publish → Trade",
    card3HighlightDesc: "Five simple steps to establish your company’s verified digital business presence.",
    card3Button: "VIEW GETTING STARTED   →",

    card4Badge: "04 · U-COMMERCE",
    card4Title: "One connected customer space",
    card4Desc: "Bring products, customer communication and commerce into one space.",
    card4HighlightTitle: "DIRECT COMMERCE · END TO END.",
    card4HighlightDesc1: "One Company. Many Customers. Direct Relationships.",
    card4HighlightDesc2: "From Inquiry to Deal · Real Buyers. Real Companies.",
    card4HighlightDesc3: "5 or 1,000. Still Free.",
    card4Button: "CREATE A SHOWROOM   →",

    card5Badge: "05 · EAAS — ECOSYSTEM-AS-A-SERVICE",
    card5Title: "Your branded business ecosystem",
    card5Desc: "Connect your companies, distribution locations and partners under your brand.",
    card5HighlightTitle: "Build Your Own Business Ecosystem",
    card5HighlightDesc1: "Bring Your Network Together.",
    card5HighlightDesc2: "One Place for Customers to Discover.",
    card5Button: "YOUR ECOSYSTEM HUB   →",

    card6Badge: "06 · INSTITUTIONAL ACCESS",
    card6Title: "Institutional operating portal",
    card6Desc: "For associations, port authorities, chambers of commerce, federations and marine research institutions.",
    card6HighlightTitle: "Build Your Industry Ecosystem",
    card6HighlightDesc: "Organization → Members → Companies → Sector Network → Business Opportunities",
    card6Button: "INSTITUTIONAL PORTAL   →",

    microEcosystemTitle: "YOUR COMPANY’S MICRO-ECOSYSTEM",
    microEcosystemDesc: "One connected digital business environment—built around your company, its people, products, services and commercial relationships.",
    capability1: "A company URL and an independent, shareable URL for every product and service—creating clear digital entry points for your business information.",
    capability2: "Company AI grounded in your approved knowledge, with structured information designed to support discovery across compatible AI platforms such as Gemini, ChatGPT, Copilot and Claude.",
    capability3: "A company micro-ecosystem: connect your identity, products, services, Company AI, customers, employees and interactive showrooms in one branded business environment.",
    capability4: "Create interactive showrooms for customers and employees at no cost—whether you need 5 or 1,000 spaces.",
    capability5: "With U-Commerce, connect customer spaces to global customers and the maritime supply chain, supporting a direct path from inquiry to RFQ, offer and commerce.",
    aiDiscoveryNotice: "Structured for discovery across compatible AI platforms. Crawling, indexing, eligibility and visibility depend on each platform’s requirements and processes.",

    overviewBadge: "ATTACHED COMPANY OVERVIEW",
    overviewTitle: "A closer look at the MarineWorld model",
    overviewBody: "The attached three-page overview explains the model: an AI-Native Company as a structured digital foundation for a real business; a canonical URL for the company and independent URLs for products and services; Company AI connected to approved company knowledge; customer spaces and interactive showrooms; U-Commerce for direct commercial workflows; and a branded company micro-ecosystem. These structured URLs support sharing and discovery, while platform indexing and visibility remain subject to each platform’s processes.",

    footerNetworkTitle: "MarineWorld.City | Global Maritime AI-Native Business Network",
    footerCloudText: "Cloud Infrastructure: Powered by UPhi.cloud (AI-Native Cloud Platform, US)",
    footerPartnerText: "Partner Ecosystem: Google Cloud ISV Partner Ecosystem",
    footerOperatorText: "Operated by ARGENTO",
  };
}

function resolveInterpolation(str: string, company: string, recipient?: string): string {
  if (!str) return "";
  return str
    .replace(/\{company\}/gi, company)
    .replace(/\{recipient\}/gi, recipient || "");
}

export function generateEmailHtml(params: EmailTemplateParams): string {
  const company = params.company || "Your Company";
  const recipient = params.recipient || "";
  const defaults = getDefaultTemplateTexts(company, recipient);
  const rawTexts = { ...defaults, ...(params.texts || {}) };

  // Resolve placeholders for all text fields
  const t: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawTexts)) {
    if (typeof v === "string") {
      t[k] = escapeHTML(resolveInterpolation(v, company, recipient));
    }
  }

  const u = escapeHTML(sanitizeCompanyUrl(params.companyUrl) || "https://marineworld.city/");
  const eu = escapeHTML(sanitizeCompanyUrl(params.ecosystemUrl || "") || "https://marineworld.city/ecosystem/access");
  const iu = escapeHTML(sanitizeCompanyUrl(params.institutionalUrl || "") || "https://marineworld.city/ecosystem/access");

  const greeting = t.greetingText
    ? `<p style="font:13px/1.5 Arial,sans-serif;color:#52657e;margin:0 0 15px">${t.greetingText}</p>`
    : "";

  const resCode = params.reservationCode ? escapeHTML(params.reservationCode.trim().toUpperCase()) : "";
  const claimLink = params.claimUrl
    ? escapeHTML(sanitizeCompanyUrl(params.claimUrl))
    : (resCode ? `${u}/claim` : "");

  const reservationCallout = resCode
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px"><tr><td style="padding:14px 16px"><div style="font:bold 10px Arial,sans-serif;letter-spacing:1px;color:#1d4ed8;text-transform:uppercase">${t.reservationBadge}</div><div style="font:12px/1.45 Arial,sans-serif;color:#1e3a8a;margin-top:4px">${t.reservationMessage}</div><div style="margin-top:10px;display:inline-block;padding:8px 16px;background:#0a2540;color:#ffffff;font-family:monospace;font-size:16px;font-weight:bold;letter-spacing:3px;border-radius:5px">${resCode}</div><div style="margin-top:10px;font:11px/1.45 Arial,sans-serif;color:#3b82f6">${t.reservationClaimLabel} <a href="${claimLink}?code=${resCode}" style="color:#1d4ed8;font-weight:bold;text-decoration:underline">${claimLink}</a></div></td></tr></table>`
    : "";

  const tiles = [
    [t.tile1Title, t.tile1Desc],
    [t.tile2Title, t.tile2Desc],
    [t.tile3Title, t.tile3Desc],
  ]
    .map(
      (x) =>
        `<td width="33.33%" valign="top" style="padding:12px 10px;border:1px solid #d7e2ee;background:#fff"><div style="font:bold 10px Arial,sans-serif;letter-spacing:.55px;color:#102650">${x[0]}</div><div style="font:11px/1.45 Arial,sans-serif;color:#61738b;margin-top:6px">${x[1]}</div></td>`
    )
    .join('<td width="6"></td>');

  const journey = [
    [t.step1Badge, t.step1Title, t.step1Desc],
    [t.step2Badge, t.step2Title, t.step2Desc],
    [t.step3Badge, t.step3Title, t.step3Desc],
  ]
    .map(
      (x) =>
        `<tr><td width="93" valign="top" style="padding:11px 8px 11px 0;border-top:1px solid #d7e2ee;font:bold 10px Arial,sans-serif;letter-spacing:.55px;color:#168da8">${x[0]}</td><td valign="top" style="padding:10px 0;border-top:1px solid #d7e2ee"><div style="font:bold 12px Arial,sans-serif;color:#102650">${x[1]}</div><div style="font:12px/1.45 Arial,sans-serif;color:#60738e;margin-top:3px">${x[2]}</div></td></tr>`
    )
    .join("");

  const capabilityRows = [
    t.capability1,
    t.capability2,
    t.capability3,
    t.capability4,
    t.capability5,
  ]
    .filter(Boolean)
    .map(
      (x) =>
        `<tr><td width="16" valign="top" style="padding:3px 0;color:#16a8c0;font:bold 15px Arial,sans-serif">·</td><td style="padding:3px 0;font:12px/1.45 Arial,sans-serif;color:#536780">${x}</td></tr>`
    )
    .join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(t.emailSubject || `${company} | MarineWorld.City`)}</title></head><body style="margin:0;padding:22px 8px;background:#eef3f8;font-family:Arial,Helvetica,sans-serif;color:#101a2f"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center"><table role="presentation" width="680" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:680px;background:#f9fbfe;border:1px solid #d7e2ee"><tr><td style="padding:23px 30px 15px;border-bottom:1px solid #d7e2ee"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td><table role="presentation" cellspacing="0" cellpadding="0"><tr><td valign="middle" style="padding-right:10px">${LOGO_SVG}</td><td valign="middle" style="font:bold 14px Arial,sans-serif;letter-spacing:1.8px;color:#102650">${t.headerBrand}<br><span style="font:10px Arial,sans-serif;letter-spacing:1px;color:#647891">${t.headerSubtitle}</span></td></tr></table></td><td align="right" style="font:bold 10px/1.5 Arial,sans-serif;letter-spacing:1.3px;color:#102650">${t.headerSloganLine1}<br><span style="font:10px Arial,sans-serif;color:#647891">${t.headerSloganLine2}</span></td></tr></table></td></tr><tr><td style="padding:25px 30px 9px"><div style="display:inline-block;padding:6px 9px;border:1px solid #cbdced;background:#f1f6fb;font:bold 9px Arial,sans-serif;letter-spacing:1.2px;color:#506782">${t.badgeText}</div><h1 style="font:bold 37px/1.04 Arial,Helvetica,sans-serif;letter-spacing:-1.4px;color:#101a2f;margin:16px 0 10px">${t.heroHeadingLine1}<br><span style="color:#2465d8">${t.heroHeadingLine2}</span></h1><div style="font:bold 16px/1.3 Arial,sans-serif;color:#102650;margin:0 0 13px">${t.heroSubheading}</div>${greeting}${reservationCallout}<p style="font:13px/1.58 Arial,Helvetica,sans-serif;color:#53647c;margin:0 0 17px">${t.heroParagraph}</p><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 16px"><tr><td bgcolor="#102650" style="border-radius:4px"><a href="${u}" style="display:inline-block;padding:14px 18px;font:bold 11px Arial,sans-serif;letter-spacing:.75px;color:#fff;text-decoration:none">${t.primaryButtonText}</a></td></tr></table><div style="font:11px/1.5 Arial,sans-serif;color:#60738e">${t.digitalAddressLabel} <a href="${u}" style="font-weight:bold;color:#2465d8;text-decoration:underline;word-break:break-all">${u}</a></div></td></tr><tr><td style="padding:18px 30px 9px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${tiles}</tr></table></td></tr><tr><td style="padding:18px 30px 5px"><div style="font:bold 19px/1.2 Arial,sans-serif;letter-spacing:-.25px;color:#102650">${t.journeyTitle}</div><p style="font:12px/1.5 Arial,sans-serif;color:#5d7088;margin:8px 0 11px">${t.journeyDesc}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${journey}</table></td></tr><tr><td style="padding:13px 30px 14px;border-top:1px solid #d7e2ee"><div style="font:bold 14px/1.25 Arial,sans-serif;color:#102650">${t.nextStepsTitle}</div><div style="font:10.5px/1.45 Arial,sans-serif;color:#60738e;margin-top:4px">${t.nextStepsDesc}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:11px"><tr><td width="50%" valign="top" style="padding:0 5px 9px 0"><table role="presentation" width="100%" height="260" cellspacing="0" cellpadding="0" border="0" style="height:260px;background:#fff;border:1px solid #dfe7f0;border-radius:6px"><tr><td valign="top" style="padding:11px 12px 5px"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1px;color:#159db4">${t.card1Badge}</div><div style="font:bold 13px/1.25 Arial,sans-serif;color:#102650;margin-top:6px">${t.card1Title}</div><div style="font:11px/1.45 Arial,sans-serif;color:#60738e;margin-top:5px">${t.card1Desc}</div><div style="margin-top:9px;padding:9px 10px;background:#f7f9fc;border-left:2px solid #b6dbe3"><div style="font:bold 9px/1.35 Arial,sans-serif;letter-spacing:.35px;color:#102650">${t.card1HighlightTitle}</div><div style="font:10px/1.4 Arial,sans-serif;color:#60738e;margin-top:4px">${t.card1HighlightDesc}</div><div style="font:bold 9px/1.4 Arial,sans-serif;color:#168da8;margin-top:4px">${t.card1HighlightSub}</div></div></td></tr><tr><td valign="bottom" style="padding:6px 12px 10px"><a href="https://marineworld.city/gateway" style="display:inline-block;padding:5px 0;background:transparent;color:#102650;text-align:left;text-decoration:none;font:bold 9px Arial,sans-serif;letter-spacing:.35px;border-bottom:1px solid #16a8c0">${t.card1Button}</a></td></tr></table></td><td width="50%" valign="top" style="padding:0 0 9px 5px"><table role="presentation" width="100%" height="260" cellspacing="0" cellpadding="0" border="0" style="height:260px;background:#fff;border:1px solid #dfe7f0;border-radius:6px"><tr><td valign="top" style="padding:11px 12px 5px"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1px;color:#159db4">${t.card2Badge}</div><div style="font:bold 13px/1.25 Arial,sans-serif;color:#102650;margin-top:6px">${t.card2Title}</div><div style="font:bold 8px/1.35 Arial,sans-serif;letter-spacing:.35px;color:#159db4;margin-top:7px">${t.card2Subbadge}</div><div style="font:bold 11px/1.3 Arial,sans-serif;color:#102650;margin-top:4px">${t.card2Subtitle}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:6px"><tr><td width="50%" style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">01</strong>&nbsp; COMPANY IDENTITY</td><td width="50%" style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">02</strong>&nbsp; DIGITAL IDENTITY</td></tr><tr><td style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">03</strong>&nbsp; BUSINESS ID</td><td style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">04</strong>&nbsp; PLAN</td></tr><tr><td style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">05</strong>&nbsp; SUBSCRIPTION</td><td style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">06</strong>&nbsp; VERIFICATION</td></tr><tr><td colspan="2" style="padding:3px 2px;font:8px/1.3 Arial,sans-serif;color:#526780"><strong style="color:#159db4">07</strong>&nbsp; ACTIVATION</td></tr></table></td></tr><tr><td valign="bottom" style="padding:6px 12px 10px"><a href="https://marineworld.city/company/onboarding" style="display:inline-block;padding:5px 0;background:transparent;color:#102650;text-align:left;text-decoration:none;font:bold 9px Arial,sans-serif;letter-spacing:.35px;border-bottom:1px solid #16a8c0">${t.card2Button}</a></td></tr></table></td></tr><tr><td width="50%" valign="top" style="padding:0 5px 9px 0"><table role="presentation" width="100%" height="260" cellspacing="0" cellpadding="0" border="0" style="height:260px;background:#fff;border:1px solid #dfe7f0;border-radius:6px"><tr><td valign="top" style="padding:11px 12px 5px"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1px;color:#159db4">${t.card3Badge}</div><div style="font:bold 13px/1.25 Arial,sans-serif;color:#102650;margin-top:6px">${t.card3Title}</div><div style="font:11px/1.45 Arial,sans-serif;color:#60738e;margin-top:5px">${t.card3Desc}</div><div style="margin-top:9px;padding:8px 9px;background:#f7f9fc;border-left:2px solid #b6dbe3"><div style="font:bold 9px/1.4 Arial,sans-serif;color:#168da8">${t.card3Highlight}</div><div style="font:10px/1.4 Arial,sans-serif;color:#526780;margin-top:4px">${t.card3HighlightDesc}</div></div></td></tr><tr><td valign="bottom" style="padding:6px 12px 10px"><a href="https://marineworld.city/getting-started" style="display:inline-block;padding:5px 0;background:transparent;color:#102650;text-align:left;text-decoration:none;font:bold 9px Arial,sans-serif;letter-spacing:.35px;border-bottom:1px solid #16a8c0">${t.card3Button}</a></td></tr></table></td><td width="50%" valign="top" style="padding:0 0 9px 5px"><table role="presentation" width="100%" height="260" cellspacing="0" cellpadding="0" border="0" style="height:260px;background:#fff;border:1px solid #dfe7f0;border-radius:6px"><tr><td valign="top" style="padding:11px 12px 5px"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1px;color:#159db4">${t.card4Badge}</div><div style="font:bold 13px/1.25 Arial,sans-serif;color:#102650;margin-top:6px">${t.card4Title}</div><div style="font:10.5px/1.4 Arial,sans-serif;color:#60738e;margin-top:5px">${t.card4Desc}</div><div style="margin-top:8px;padding:8px 9px;background:#f7f9fc;border-left:2px solid #b6dbe3"><div style="font:bold 9px/1.35 Arial,sans-serif;letter-spacing:.3px;color:#102650">${t.card4HighlightTitle}</div><div style="font:9px/1.35 Arial,sans-serif;color:#526780;margin-top:3px">${t.card4HighlightDesc1}</div><div style="font:9px/1.35 Arial,sans-serif;color:#526780;margin-top:2px">${t.card4HighlightDesc2}</div><div style="border-top:1px solid #dfe7f0;margin-top:5px;padding-top:5px;font:bold 9px/1.35 Arial,sans-serif;color:#102650">${t.card4HighlightDesc3}</div></div></td></tr><tr><td valign="bottom" style="padding:6px 12px 10px"><a href="https://marineworld.city/login/personal" style="display:inline-block;padding:5px 0;background:transparent;color:#102650;text-align:left;text-decoration:none;font:bold 9px Arial,sans-serif;letter-spacing:.35px;border-bottom:1px solid #16a8c0">${t.card4Button}</a></td></tr></table></td></tr><tr><td width="50%" valign="top" style="padding:0 5px 0 0"><table role="presentation" width="100%" height="260" cellspacing="0" cellpadding="0" border="0" style="height:260px;background:#fff;border:1px solid #dfe7f0;border-radius:6px"><tr><td valign="top" style="padding:11px 12px 5px"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1px;color:#159db4">${t.card5Badge}</div><div style="font:bold 13px/1.25 Arial,sans-serif;color:#102650;margin-top:6px">${t.card5Title}</div><div style="font:11px/1.45 Arial,sans-serif;color:#60738e;margin-top:5px">${t.card5Desc}</div><div style="margin-top:9px;padding:8px 9px;background:#f7f9fc;border-left:2px solid #b6dbe3"><div style="font:bold 10px/1.35 Arial,sans-serif;color:#102650">${t.card5HighlightTitle}</div><div style="font:10px/1.35 Arial,sans-serif;color:#526780;margin-top:4px">${t.card5HighlightDesc1}</div><div style="font:10px/1.35 Arial,sans-serif;color:#526780;margin-top:2px">${t.card5HighlightDesc2}</div></div></td></tr><tr><td valign="bottom" style="padding:6px 12px 10px"><a href="${eu}" style="display:inline-block;padding:5px 0;background:transparent;color:#102650;text-align:left;text-decoration:none;font:bold 9px Arial,sans-serif;letter-spacing:.35px;border-bottom:1px solid #16a8c0">${t.card5Button}</a></td></tr></table></td><td width="50%" valign="top" style="padding:0 0 0 5px"><table role="presentation" width="100%" height="260" cellspacing="0" cellpadding="0" border="0" style="height:260px;background:#fff;border:1px solid #dfe7f0;border-radius:6px"><tr><td valign="top" style="padding:11px 12px 5px"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1px;color:#159db4">${t.card6Badge}</div><div style="font:bold 13px/1.25 Arial,sans-serif;color:#102650;margin-top:6px">${t.card6Title}</div><div style="font:11px/1.45 Arial,sans-serif;color:#60738e;margin-top:5px">${t.card6Desc}</div><div style="margin-top:9px;padding:8px 9px;background:#f7f9fc;border-left:2px solid #b6dbe3"><div style="font:bold 10px/1.35 Arial,sans-serif;color:#102650">${t.card6HighlightTitle}</div><div style="font:9px/1.4 Arial,sans-serif;color:#526780;margin-top:4px">${t.card6HighlightDesc}</div></div></td></tr><tr><td valign="bottom" style="padding:6px 12px 10px"><a href="${iu}" style="display:inline-block;padding:5px 0;background:transparent;color:#102650;text-align:left;text-decoration:none;font:bold 9px Arial,sans-serif;letter-spacing:.35px;border-bottom:1px solid #16a8c0">${t.card6Button}</a></td></tr></table></td></tr></table><div style="font:bold 10px/1.4 Arial,sans-serif;letter-spacing:.35px;color:#526780;margin-top:10px">IDENTIFY → POSITION → ACTIVATE → PUBLISH → TRADE</div><div style="font:bold 12px Arial,sans-serif;letter-spacing:.8px;color:#102650;margin-top:14px;padding-top:12px;border-top:1px solid #d7e2ee">${t.microEcosystemTitle}</div><div style="font:11px/1.45 Arial,sans-serif;color:#60738e;margin-top:5px">${t.microEcosystemDesc}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px">${capabilityRows}</table><div style="font:10px/1.45 Arial,sans-serif;color:#71839b;margin-top:7px">${t.aiDiscoveryNotice}</div></td></tr><tr><td style="padding:17px 30px;background:#eef5fb;border-top:1px solid #d7e2ee;border-bottom:1px solid #d7e2ee"><div style="font:bold 9px Arial,sans-serif;letter-spacing:1.2px;color:#159db4">${t.overviewBadge}</div><div style="font:bold 15px Arial,sans-serif;color:#102650;margin-top:6px">${t.overviewTitle}</div><p style="font:12px/1.5 Arial,sans-serif;color:#536780;margin:6px 0 0">${t.overviewBody}</p></td></tr><tr><td style="padding:15px 30px 19px;border-top:1px solid #d7e2ee"><div style="font:bold 11px/1.45 Arial,sans-serif;letter-spacing:.2px;color:#102650">${t.footerNetworkTitle}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:7px"><tr><td style="padding:1px 0;font:10px/1.45 Arial,sans-serif;color:#71839b">${t.footerCloudText}</td></tr><tr><td style="padding:1px 0;font:10px/1.45 Arial,sans-serif;color:#71839b">${t.footerPartnerText}</td></tr></table><div style="margin-top:7px;text-align:right;font:10px/1.4 Arial,sans-serif;color:#71839b">${t.footerOperatorText}</div></td></tr></table></td></tr></table></body></html>`;
}
