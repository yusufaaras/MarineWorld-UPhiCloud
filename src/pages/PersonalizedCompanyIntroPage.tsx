import React, { useEffect, useMemo, useState } from "react";
import type { SectorConfig } from "@/lib/types";
import { getCompanyBySlug } from "@/lib/registry";
import { GlobalHeader } from "@/components/foundation/GlobalHeader";
import { GlobalFooter } from "@/components/foundation/GlobalFooter";
import {
  Building2,
  Globe,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Share2,
  Copy,
  ExternalLink,
  Layers,
  Bot,
  MapPin,
  Compass,
  FileText,
  Briefcase,
  Store,
  ChevronRight,
  Anchor,
} from "lucide-react";
import {
  getCampaignBySlug,
  recordCampaignClick,
  type EmailStudioCampaign,
} from "@/lib/services/emailStudioService";

interface PersonalizedCompanyIntroPageProps {
  config: SectorConfig;
  companySlug: string;
  seriesSlug?: string;
  onNavigate?: (path: string) => void;
}

export const PersonalizedCompanyIntroPage: React.FC<PersonalizedCompanyIntroPageProps> = ({
  config,
  companySlug,
  seriesSlug = "business-url",
  onNavigate,
}) => {
  const [campaign, setCampaign] = useState<EmailStudioCampaign | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Navigate helper
  const handleNav = (targetPath: string) => {
    if (onNavigate) {
      onNavigate(targetPath);
    } else {
      window.history.pushState({}, "", targetPath);
      window.dispatchEvent(new PopStateEvent("popstate"));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Resolve company from MarineWorld Registry
  const registeredCompany = useMemo(() => {
    return getCompanyBySlug(config, companySlug);
  }, [config, companySlug]);

  // Derived or fallback company name
  const formattedSlugName = useMemo(() => {
    return companySlug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }, [companySlug]);

  const companyName = campaign?.companyName || registeredCompany?.name || formattedSlugName;
  const recipientName =
    campaign?.recipientName ||
    new URLSearchParams(window.location.search).get("for") ||
    new URLSearchParams(window.location.search).get("recipient") ||
    "";

  // Record click event and fetch campaign metadata if exists
  useEffect(() => {
    let mounted = true;
    (async () => {
      const found = await getCampaignBySlug(companySlug, seriesSlug);
      if (mounted && found) {
        setCampaign(found);
        if (found.id) {
          recordCampaignClick(found.id);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [companySlug, seriesSlug]);

  // Update document title and OpenGraph metadata dynamically for LinkedIn sharing
  useEffect(() => {
    const pageTitle = `${companyName} | MarineWorld.City Business Twin`;
    document.title = pageTitle;

    const setMeta = (nameOrProp: string, content: string) => {
      let el = document.querySelector(`meta[property="${nameOrProp}"], meta[name="${nameOrProp}"]`);
      if (!el) {
        el = document.createElement("meta");
        if (nameOrProp.startsWith("og:") || nameOrProp.startsWith("twitter:")) {
          el.setAttribute("property", nameOrProp);
        } else {
          el.setAttribute("name", nameOrProp);
        }
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta("description", `Review the prepared AI-Native Business Twin of ${companyName} on MarineWorld.City.`);
    setMeta("og:title", pageTitle);
    setMeta("og:description", `Structured digital foundation, canonical URLs, and Company AI for ${companyName}.`);
    setMeta("og:type", "website");
    setMeta("og:url", window.location.href);
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", pageTitle);
    setMeta("twitter:description", `Inspect and claim the AI-Native company presence for ${companyName}.`);
  }, [companyName]);

  const handleShareLinkedIn = () => {
    const shareUrl = encodeURIComponent(window.location.href);
    const shareTitle = encodeURIComponent(`${companyName} · AI-Native Company & Business Twin | MarineWorld.City`);
    const shareSummary = encodeURIComponent(`Inspect and claim the AI-Native Company presence for ${companyName} on the Global Maritime AI-Native Network.`);
    const linkedInUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}&title=${shareTitle}&summary=${shareSummary}`;
    window.open(linkedInUrl, "_blank", "width=600,height=600,noopener,noreferrer");
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const directCompanyUrl = `/companies/${companySlug}`;
  const claimUrl = `/company/onboarding?claim=${encodeURIComponent(companySlug)}&companyName=${encodeURIComponent(companyName)}`;

  return (
    <div className="min-h-screen bg-[#0b1424] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      <GlobalHeader config={config} />

      {/* Top Notification Banner */}
      <div className="bg-gradient-to-r from-sky-950 via-[#102a52] to-sky-950 border-b border-sky-500/20 py-2.5 px-4 text-center">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-400/10 border border-cyan-400/30 text-cyan-300 font-bold uppercase tracking-wider text-[10px]">
            <Sparkles className="w-3 h-3 text-cyan-400 animate-pulse" />
            Personalized Business Briefing
          </span>
          <span className="text-slate-200 font-medium">
            Maritime AI-Native Business Twin · Series: <strong className="text-white font-semibold">{seriesSlug}</strong>
          </span>
        </div>
      </div>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
        {/* Hero Section */}
        <section className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#13233f] to-[#0c182c] border border-cyan-500/20 p-6 sm:p-10 lg:p-12 shadow-2xl overflow-hidden">
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 -mt-16 -mr-16 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 -mb-16 -ml-16 w-80 h-80 rounded-full bg-blue-600/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-6">
            {/* Header Badge */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white/5 border border-cyan-400/30 text-cyan-300 font-bold text-xs uppercase tracking-wider">
                <Building2 className="w-3.5 h-3.5" />
                PREPARED FOR {companyName.toUpperCase()}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleShareLinkedIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0077b5]/90 hover:bg-[#0077b5] text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
                  title="Share on LinkedIn"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share on LinkedIn</span>
                </button>
                <button
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium border border-white/10 transition-all cursor-pointer"
                  title="Copy Page Link"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLink ? "Copied!" : "Copy Link"}</span>
                </button>
              </div>
            </div>

            {/* Main Headline */}
            <div className="space-y-2">
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08]">
                Your real business. <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-sky-300 to-blue-400">
                  Your Business Twin.
                </span>
              </h1>
              <p className="text-lg sm:text-xl font-bold text-slate-200 pt-2">
                Your AI-Native Company is ready to review.
              </p>
              {recipientName && (
                <p className="text-sm font-semibold text-cyan-300/90 pt-1">
                  Prepared specifically for <span className="underline decoration-cyan-400/50">{recipientName}</span>
                </p>
              )}
            </div>

            {/* Explanatory Body */}
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl font-normal">
              MarineWorld.City is not just a website or company listing. It provides the AI-native digital
              business layer for a real company—structuring its identity, approved knowledge, products, services
              and capabilities so they can be discovered by people and utilized across connected AI workflows
              such as Gemini, ChatGPT, Copilot, and Claude. We have prepared the starting digital representation
              of <strong className="text-white font-semibold">{companyName}</strong> for executive review and ownership.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-4">
              <button
                onClick={() => handleNav(directCompanyUrl)}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs sm:text-sm tracking-wide uppercase transition-all shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                <span>REVIEW YOUR AI-NATIVE COMPANY</span>
                <ArrowRight className="w-4 h-4 text-slate-950 stroke-[3]" />
              </button>

              <button
                onClick={() => handleNav(claimUrl)}
                className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs sm:text-sm tracking-wide uppercase border border-white/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <span>CLAIM THIS COMPANY</span>
              </button>

              <button
                onClick={() => handleNav("/gateway")}
                className="w-full sm:w-auto px-4 py-3.5 rounded-xl text-slate-300 hover:text-white font-bold text-xs sm:text-sm tracking-wide uppercase hover:bg-white/5 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>ENTER STUDIO</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>

            {/* Canonical Company URL Indicator */}
            <div className="pt-2 text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
              <span>Your company’s digital address:</span>
              <a
                href={directCompanyUrl}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(directCompanyUrl);
                }}
                className="text-cyan-400 hover:text-cyan-300 font-mono font-semibold underline underline-offset-2 break-all"
              >
                https://marineworld.city/companies/{companySlug}
              </a>
            </div>
          </div>
        </section>

        {/* 3 Core Architecture Pillars */}
        <section className="space-y-4">
          <div className="text-center sm:text-left">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-cyan-400">
              Architectural Foundation
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Three Pillars of Your Digital Presence
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 hover:border-cyan-500/40 transition-all space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                <Building2 className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                AI-Native Company
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                The structured digital counterpart of your real business, preserving corporate identity and commercial sovereignty.
              </p>
            </div>

            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 hover:border-cyan-500/40 transition-all space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                <MapPin className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                Sector City
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                The relevant maritime industry environment and digital geography for your Business Twin within 82 sector cities.
              </p>
            </div>

            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 hover:border-cyan-500/40 transition-all space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <Globe className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                Business URLs
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                A canonical company URL, plus an independent, shareable entry-point URL for every product and service.
              </p>
            </div>
          </div>
        </section>

        {/* 3-Step Journey: Review, Claim, Activate */}
        <section className="bg-[#0f1d35] border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Review it. Claim it. Activate your Business Twin.
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-2xl">
              This is more than a public company profile. It is the starting digital representation of your real business—structured
              so company identity, approved knowledge, products, services and capabilities can be found, understood and connected to business workflows.
            </p>
          </div>

          <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-cyan-400 uppercase tracking-widest pt-0.5 shrink-0">
                  01 / REVIEW
                </span>
                <div>
                  <h4 className="text-sm font-bold text-white">Inspect your Business Twin</h4>
                  <p className="text-xs text-slate-400 mt-0.5">Explore the prepared company presence and verified catalog.</p>
                </div>
              </div>
              <button
                onClick={() => handleNav(directCompanyUrl)}
                className="self-start sm:self-auto px-4 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 text-xs font-semibold transition-all border border-cyan-500/20 cursor-pointer"
              >
                Inspect Now →
              </button>
            </div>

            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-cyan-400 uppercase tracking-widest pt-0.5 shrink-0">
                  02 / CLAIM
                </span>
                <div>
                  <h4 className="text-sm font-bold text-white">Confirm ownership</h4>
                  <p className="text-xs text-slate-400 mt-0.5">Follow the sovereign on-page process to claim your official digital identity.</p>
                </div>
              </div>
              <button
                onClick={() => handleNav(claimUrl)}
                className="self-start sm:self-auto px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-all cursor-pointer"
              >
                Claim Identity →
              </button>
            </div>

            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-cyan-400 uppercase tracking-widest pt-0.5 shrink-0">
                  03 / ACTIVATE
                </span>
                <div>
                  <h4 className="text-sm font-bold text-white">Connect your business knowledge</h4>
                  <p className="text-xs text-slate-400 mt-0.5">Complete company information for Company AI, executive team, and business workflows.</p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/company/onboarding")}
                className="self-start sm:self-auto px-4 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all border border-slate-700 cursor-pointer"
              >
                Onboarding Guide →
              </button>
            </div>
          </div>
        </section>

        {/* 6 Next Steps Cards in MarineWorld */}
        <section className="space-y-4">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-cyan-400">
              Interactive Ecosystem
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Next Steps in MarineWorld
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Use these direct links whenever you are ready to continue your company setup or explore connected business tools.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Card 1: Private Company Studio */}
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-cyan-500/40 transition-all">
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase">
                  01 · COMPANY ACCESS
                </span>
                <h3 className="text-base font-bold text-white">Private Company Studio</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Open your private workspace for company profile, verification, product catalogs, and AI-powered operations.
                </p>
                <div className="p-3 bg-white/5 rounded-lg border-l-2 border-cyan-400 space-y-1">
                  <span className="text-[10px] font-bold text-slate-200 tracking-wider uppercase block">
                    DIRECT COMMERCE · FROM INQUIRY TO DEAL
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Make it an Official Inquiry → RFQ → Offer → Business.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/gateway")}
                className="self-start text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>ENTER COMPANY STUDIO</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 2: Company Setup & Onboarding */}
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-cyan-500/40 transition-all">
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase">
                  02 · COMPANY SETUP
                </span>
                <h3 className="text-base font-bold text-white">Register &amp; Activate</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Build your verified marine business presence across company identity, digital identity, plans, and activation.
                </p>
                <div className="p-3 bg-white/5 rounded-lg border-l-2 border-cyan-400 space-y-1">
                  <span className="text-[10px] font-bold text-slate-200 tracking-wider uppercase block">
                    7-STEP ACTIVATION WORKFLOW
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Identity → Digital ID → Plan → Verification → Live Presence.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/company/onboarding")}
                className="self-start text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>START REGISTRATION</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 3: Platform Guide */}
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-cyan-500/40 transition-all">
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase">
                  03 · PLATFORM GUIDE
                </span>
                <h3 className="text-base font-bold text-white">Build Your Business Presence</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Follow the getting started guide to position your products, services, AI Advisors, and direct commercial connectivity.
                </p>
                <div className="p-3 bg-white/5 rounded-lg border-l-2 border-cyan-400 space-y-1">
                  <span className="text-[10px] font-bold text-slate-200 tracking-wider uppercase block">
                    FIVE SIMPLE STEPS
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Identify → Position → Activate → Publish → Trade.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/getting-started")}
                className="self-start text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>VIEW GETTING STARTED</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 4: U-Commerce & Showrooms */}
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-cyan-500/40 transition-all">
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase">
                  04 · U-COMMERCE
                </span>
                <h3 className="text-base font-bold text-white">One Connected Customer Space</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Bring products, customer communication, and direct commercial deals into one interactive showroom space.
                </p>
                <div className="p-3 bg-white/5 rounded-lg border-l-2 border-cyan-400 space-y-1">
                  <span className="text-[10px] font-bold text-slate-200 tracking-wider uppercase block">
                    EVERY CUSTOMER · EVERY EMPLOYEE
                  </span>
                  <p className="text-[11px] text-slate-400">
                    5 or 1,000 showrooms. Still completely free.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/login/personal")}
                className="self-start text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>CREATE A SHOWROOM</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 5: EaaS - Ecosystem-as-a-Service */}
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-cyan-500/40 transition-all">
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase">
                  05 · EAAS — ECOSYSTEM-AS-A-SERVICE
                </span>
                <h3 className="text-base font-bold text-white">Your Branded Business Ecosystem</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Connect your companies, distribution locations, and global partners under your sovereign maritime brand.
                </p>
                <div className="p-3 bg-white/5 rounded-lg border-l-2 border-cyan-400 space-y-1">
                  <span className="text-[10px] font-bold text-slate-200 tracking-wider uppercase block">
                    BRING YOUR NETWORK TOGETHER
                  </span>
                  <p className="text-[11px] text-slate-400">
                    One place for global industry customers to discover.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/ecosystem/access")}
                className="self-start text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>YOUR ECOSYSTEM HUB</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 6: Institutional Operating Portal */}
            <div className="bg-[#101e36] border border-slate-700/60 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-cyan-500/40 transition-all">
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase">
                  06 · INSTITUTIONAL ACCESS
                </span>
                <h3 className="text-base font-bold text-white">Institutional Operating Portal</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  For maritime associations, port authorities, chambers of commerce, federations, and marine research institutes.
                </p>
                <div className="p-3 bg-white/5 rounded-lg border-l-2 border-cyan-400 space-y-1">
                  <span className="text-[10px] font-bold text-slate-200 tracking-wider uppercase block">
                    BUILD YOUR INDUSTRY ECOSYSTEM
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Organization → Members → Companies → Sector Network.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleNav("/ecosystem/access")}
                className="self-start text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer pt-2"
              >
                <span>INSTITUTIONAL PORTAL</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Company Micro-Ecosystem & AI Compatibility Details */}
        <section className="bg-[#0e1b30] border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              IDENTIFY → POSITION → ACTIVATE → PUBLISH → TRADE
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-white">
              Your Company’s Micro-Ecosystem
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              One connected digital business environment—built around your company, its people, products, services and commercial relationships.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 pt-2">
            {[
              "A company URL and an independent, shareable URL for every product and service—creating clear digital entry points for your business information.",
              "Company AI grounded in your approved knowledge, with structured information designed to support discovery across compatible AI platforms such as Gemini, ChatGPT, Copilot and Claude.",
              "A company micro-ecosystem: connect your identity, products, services, Company AI, customers, employees and interactive showrooms in one branded business environment.",
              "Create interactive showrooms for customers and employees at no cost—whether you need 5 or 1,000 spaces.",
              "With U-Commerce, connect customer spaces to global customers and the maritime supply chain, supporting a direct path from inquiry to RFQ, offer and commerce.",
            ].map((cap, i) => (
              <div key={i} className="flex items-start gap-2.5 text-xs text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{cap}</span>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-800">
            Structured for discovery across compatible AI platforms. Crawling, indexing, eligibility and visibility depend on each platform’s requirements and processes.
          </p>
        </section>

        {/* Bottom Overview Attachment Banner */}
        <section className="rounded-2xl bg-gradient-to-r from-sky-950/80 to-[#102a52]/80 border border-cyan-500/20 p-6 sm:p-8 space-y-3">
          <span className="text-[10px] font-extrabold tracking-widest text-cyan-400 uppercase block">
            ATTACHED COMPANY OVERVIEW
          </span>
          <h3 className="text-lg font-bold text-white">
            A Closer Look at the MarineWorld Model
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            The MarineWorld model establishes an AI-Native Company as a structured digital foundation for a real business;
            a canonical URL for the company and independent URLs for products and services; Company AI connected to approved
            company knowledge; customer spaces and interactive showrooms; U-Commerce for direct commercial workflows; and a branded company micro-ecosystem.
          </p>
          <div className="pt-2">
            <button
              onClick={() => handleNav(directCompanyUrl)}
              className="px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md"
            >
              Explore {companyName} AI Twin →
            </button>
          </div>
        </section>
      </main>

      <GlobalFooter config={config} />
    </div>
  );
};
