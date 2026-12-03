import React, { useState, useEffect, useRef } from "react";
import type { SectorConfig } from "@/lib/types";
import { submitHelpRequest, type HelpRequest } from "@/lib/services/helpCenterService";
import {
  Search,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  CheckCircle2,
  Building2,
  LayoutGrid,
  Users,
  Compass,
  FileText,
  Bot,
  Store,
  Layers,
  HelpCircle,
  Mail,
  Send,
  Sparkles,
  MapPin,
  Globe,
  Share2,
  Briefcase,
  AlertCircle,
  X,
} from "lucide-react";

interface HelpCenterPageProps {
  config: SectorConfig;
  onNavigate?: (path: string) => void;
}

// Articles definitions for instant search and rendering
interface ArticleData {
  id: string;
  cat: string;
  title: string;
  lead: string;
  screenTitle?: string;
  keywords: string;
}

const ARTICLES_LIST: ArticleData[] = [
  {
    id: "getting-started",
    cat: "Start here",
    title: "Getting started with MarineWorld",
    lead: "Use this guide to choose the right workspace and understand the path from company setup to commercial activity.",
    screenTitle: "Getting Started guide and workspace selection",
    keywords: "company register customer employee showroom association institutional setup onboarding sequence",
  },
  {
    id: "registration",
    cat: "Company setup",
    title: "Register and activate your company",
    lead: "Create the official company record first. The onboarding flow guides you through each required checkpoint in sequence.",
    screenTitle: "Company Registration & Onboarding · active setup step",
    keywords: "identity digital id business id plan subscription verification activation onboarding checkpoints",
  },
  {
    id: "sector-cities",
    cat: "Company setup",
    title: "Choose the right Sector City",
    lead: "Sector Cities organize MarineWorld around maritime industries. Choose the environment that best matches your company’s main activity.",
    screenTitle: "Sector City discovery and selection",
    keywords: "sector city maritime industry environment shipyard charter offshore logistics",
  },
  {
    id: "identity-profile",
    cat: "Company setup",
    title: "Complete your company identity and public profile",
    lead: "The Identity area brings your legal registry details, verification state, operating profile and network presence together.",
    screenTitle: "Company Identity and Public Company Profile",
    keywords: "registry legal name trading name jurisdiction public profile direct reach verification passport",
  },
  {
    id: "presence",
    cat: "Company setup",
    title: "Map your operating presence",
    lead: "Presence records where your company operates and connects your real operating footprint with the Sector Cities where your business is active.",
    screenTitle: "Presence · headquarters, facilities and Sector City participation",
    keywords: "headquarters facilities drydocks shipyards corridors regional scope physical footprint",
  },
  {
    id: "business-url",
    cat: "Company setup",
    title: "Share your company, product and service URLs",
    lead: "Each public company, product or service record can have its own shareable MarineWorld address.",
    screenTitle: "Public company page · Share and Copy link controls",
    keywords: "share company url product url service url canonical link linkedin discovery chatgpt gemini copilot",
  },
  {
    id: "team-access",
    cat: "Company setup",
    title: "Give your team the right access",
    lead: "Use the company workspace for business administration and the personal area for individual showrooms.",
    screenTitle: "Company Studio team or access settings",
    keywords: "team access roles permissions admin studio credentials sign in security",
  },
  {
    id: "company-ai",
    cat: "AI & offerings",
    title: "Ask Company AI & an Offering Advisor",
    lead: "Company AI helps visitors understand a company. An Offering AI Advisor focuses on a specific product or service.",
    screenTitle: "Offering page · Ask about this product and Company AI",
    keywords: "company ai offering advisor prompts rfq technical specifications direct connect grounding",
  },
  {
    id: "offerings",
    cat: "AI & offerings",
    title: "Publish a clear, verified offering",
    lead: "A product or service page brings its description, technical information, media, documents, company credentials and relevant AI assistance together.",
    screenTitle: "Offering record · Overview, Media, Documents and Company",
    keywords: "products services catalog 3d blueprint specifications datasheets certificates publish",
  },
  {
    id: "showrooms",
    cat: "Customers & commerce",
    title: "Your showroom can become a marine business space",
    lead: "With one My MarineWorld sign-in using your email, a company manager, employee or customer can create free interactive showrooms.",
    screenTitle: "My MarineWorld · select, group and create a showroom",
    keywords: "interactive showroom customer space employee curation personal workspace free commerce",
  },
  {
    id: "customer-commerce",
    cat: "Customers & commerce",
    title: "Customer space & U-Commerce",
    lead: "U-Commerce connects a company, its products, customer communication and commercial activity in one customer space.",
    screenTitle: "Customer space · Quick Inquiry and Official Offer (RFQ)",
    keywords: "u-commerce inquiry rfq offer incoterms buyer deal supplier communication direct",
  },
  {
    id: "business-ecosystem",
    cat: "Ecosystems",
    title: "Manage your branded business ecosystem",
    lead: "Ecosystem-as-a-Service lets a company bring its companies, locations, distribution partners, products and services together under its own brand.",
    screenTitle: "Company Studio · branded ecosystem controls",
    keywords: "eaas branded ecosystem network branches partners distribution discovery",
  },
  {
    id: "organization-ecosystem",
    cat: "Ecosystems",
    title: "Manage your MarineWorld Ecosystem Hub",
    lead: "The institutional workspace helps eligible organizations manage their members, MarineWorld activation and public AI-Native ecosystem presence.",
    screenTitle: "Ecosystem Hub · overview and management modules",
    keywords: "institutional portal chambers associations port authorities federations members accreditation",
  },
  {
    id: "workspaces",
    cat: "Understand MarineWorld",
    title: "Manage your public company page in Company Studio",
    lead: "Company Studio is your self-managed workspace to shape company identity, positioning, physical presence, offerings, knowledge and AI.",
    screenTitle: "Company Studio overview, company creation and operations",
    keywords: "public page company studio digital business card direct reach operations setup hub",
  },
  {
    id: "troubleshooting",
    cat: "Understand MarineWorld",
    title: "Access and common questions",
    lead: "Use the route that matches the task you need to complete. If a step is unavailable, contact MarineWorld Support.",
    screenTitle: "Sign-in or access status screen",
    keywords: "support contact questions login issue form help desk email inquiry ticket",
  },
];

export const HelpCenterPage: React.FC<HelpCenterPageProps> = ({ config, onNavigate }) => {
  // Navigation / active article state (synced with URL hash or state)
  const [activeArticle, setActiveArticle] = useState<string>(() => {
    if (typeof window !== "undefined" && window.location.hash) {
      const h = window.location.hash.replace("#", "");
      if (h && ARTICLES_LIST.some((a) => a.id === h)) return h;
    }
    return "home";
  });

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Support Form State
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formOrg, setFormOrg] = useState("");
  const [formTopic, setFormTopic] = useState("");
  const [formPage, setFormPage] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<HelpRequest | null>(null);

  // Sync hash with browser URL
  useEffect(() => {
    const handleHash = () => {
      const h = window.location.hash.replace("#", "");
      if (h && ARTICLES_LIST.some((a) => a.id === h)) {
        setActiveArticle(h);
      } else {
        setActiveArticle("home");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  const selectArticle = (id: string) => {
    setActiveArticle(id);
    window.location.hash = id === "home" ? "" : id;
    setSearchQuery("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Filtered search results
  const searchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return ARTICLES_LIST.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.lead.toLowerCase().includes(q) ||
        a.cat.toLowerCase().includes(q) ||
        a.keywords.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [searchQuery]);

  // Handle Support Form Submit
  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim() || !formMessage.trim()) return;

    setIsSubmitting(true);
    try {
      const record = await submitHelpRequest({
        name: formName,
        email: formEmail,
        organization: formOrg,
        topic: formTopic || "General Inquiry",
        pageOrScreen: formPage,
        message: formMessage,
      });

      setSubmittedRequest(record);
      setFormName("");
      setFormEmail("");
      setFormOrg("");
      setFormTopic("");
      setFormPage("");
      setFormMessage("");
    } catch (err) {
      console.error("Support submit error:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-[#101a2f] font-sans flex flex-col">
      {/* ─── Topbar ─── */}
      <header className="h-[74px] bg-white border-b border-[#dce5ef] flex items-center justify-between px-4 sm:px-8 lg:px-16 sticky top-0 z-30 shadow-xs">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            selectArticle("home");
          }}
          className="flex items-center gap-3 text-[#102650] no-underline hover:opacity-90"
        >
          <svg className="w-9 h-9" viewBox="0 0 100 100" role="img" aria-label="MarineWorld.City">
            <rect x="43" y="2" width="14" height="14" fill="#1E93B3" />
            <rect x="32" y="24" width="36" height="7" fill="#0F2651" />
            <rect x="22" y="38" width="56" height="7" fill="#0F2651" />
            <rect x="9" y="52" width="82" height="7" fill="#0F2651" />
            <rect x="22" y="66" width="56" height="7" fill="#0F2651" />
            <rect x="32" y="80" width="36" height="7" fill="#0F2651" />
          </svg>
          <div>
            <span className="font-extrabold text-[15px] sm:text-[16px] tracking-[0.11em] text-[#102650] block leading-none">
              MARINEWORLD.CITY
            </span>
            <span className="text-[9px] font-bold tracking-[0.16em] text-[#60738e] uppercase block mt-1">
              HELP CENTER
            </span>
          </div>
        </a>

        <div className="flex items-center gap-4 sm:gap-6 text-xs text-[#60738e]">
          <button
            onClick={() => selectArticle("home")}
            className={`font-semibold hover:text-[#2465d8] transition cursor-pointer hidden sm:inline ${
              activeArticle === "home" ? "text-[#2465d8] font-bold" : ""
            }`}
          >
            Help Topics
          </button>
          <a
            href="/"
            className="px-3.5 py-2 border border-[#dce5ef] rounded-lg text-[#102650] font-bold text-xs hover:border-[#16b9d2] transition no-underline flex items-center gap-1.5"
          >
            <span>Open MarineWorld</span>
            <ExternalLink className="w-3 h-3 text-[#60738e]" />
          </a>
        </div>
      </header>

      {/* ─── Main Two-Column Layout ─── */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left Sticky Sidebar */}
        <aside className="bg-white border-b lg:border-b-0 lg:border-r border-[#dce5ef] p-4 sm:p-6 lg:py-7 lg:px-4 lg:sticky lg:top-[74px] lg:h-[calc(100vh-74px)] overflow-y-auto select-none">
          <div className="text-[9px] font-extrabold text-[#91a0b4] tracking-[0.17em] uppercase mb-3 px-2">
            HELP TOPICS
          </div>

          <nav className="space-y-5 text-xs">
            {/* Start here */}
            <div>
              <span className="text-[11px] font-extrabold text-[#102650] px-2 block mb-1">
                Start here
              </span>
              <button
                onClick={() => selectArticle("home")}
                className={`w-full text-left px-2.5 py-2 rounded-md transition font-medium cursor-pointer ${
                  activeArticle === "home"
                    ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                    : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                }`}
              >
                Overview
              </button>
              <button
                onClick={() => selectArticle("getting-started")}
                className={`w-full text-left px-2.5 py-2 rounded-md transition font-medium cursor-pointer ${
                  activeArticle === "getting-started"
                    ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                    : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                }`}
              >
                Getting started
              </button>
            </div>

            {/* Company setup */}
            <div>
              <span className="text-[11px] font-extrabold text-[#102650] px-2 block mb-1">
                Company setup
              </span>
              {[
                { id: "registration", label: "Register & activate" },
                { id: "sector-cities", label: "Choose a Sector City" },
                { id: "identity-profile", label: "Identity & profile" },
                { id: "presence", label: "Presence" },
                { id: "business-url", label: "Company, product & service URLs" },
                { id: "team-access", label: "Team access" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectArticle(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md transition text-xs font-medium cursor-pointer ${
                    activeArticle === item.id
                      ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                      : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* AI & offerings */}
            <div>
              <span className="text-[11px] font-extrabold text-[#102650] px-2 block mb-1">
                AI &amp; offerings
              </span>
              {[
                { id: "company-ai", label: "Company AI & AI Advisors" },
                { id: "offerings", label: "Products & services" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectArticle(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md transition text-xs font-medium cursor-pointer ${
                    activeArticle === item.id
                      ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                      : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Customers & commerce */}
            <div>
              <span className="text-[11px] font-extrabold text-[#102650] px-2 block mb-1">
                Customers &amp; commerce
              </span>
              {[
                { id: "showrooms", label: "Interactive showrooms" },
                { id: "customer-commerce", label: "Customer space & U-Commerce" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectArticle(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md transition text-xs font-medium cursor-pointer ${
                    activeArticle === item.id
                      ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                      : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Ecosystems */}
            <div>
              <span className="text-[11px] font-extrabold text-[#102650] px-2 block mb-1">
                Ecosystems
              </span>
              {[
                { id: "business-ecosystem", label: "Business ecosystem (EaaS)" },
                { id: "organization-ecosystem", label: "Organization ecosystem" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectArticle(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md transition text-xs font-medium cursor-pointer ${
                    activeArticle === item.id
                      ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                      : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Understand MarineWorld */}
            <div>
              <span className="text-[11px] font-extrabold text-[#102650] px-2 block mb-1">
                Understand MarineWorld
              </span>
              {[
                { id: "workspaces", label: "Public page & Company Studio" },
                { id: "troubleshooting", label: "Access & common questions" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectArticle(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md transition text-xs font-medium cursor-pointer ${
                    activeArticle === item.id
                      ? "bg-[#eaf5fa] text-[#102650] font-bold border-l-2 border-[#16b9d2]"
                      : "text-[#52647c] hover:bg-[#f1f6fb] hover:text-[#102650]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
        </aside>

        {/* Right Main Content Area */}
        <main className="min-w-0 p-4 sm:p-8 lg:py-9 lg:px-14 space-y-8">
          {/* Search bar */}
          <div className="relative max-w-3xl mx-auto">
            <div className="h-12 flex items-center gap-3 px-4 bg-white border border-[#d4deea] rounded-xl shadow-sm focus-within:border-[#16b9d2] focus-within:ring-2 focus-within:ring-[#16b9d2]/20 transition-all">
              <Search className="w-4 h-4 text-[#63758f] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search setup, Company AI, showroom, RFQ..."
                className="w-full bg-transparent text-sm text-[#101a2f] placeholder-[#8796aa] focus:outline-none"
              />
              {searchQuery ? (
                <button
                  onClick={() => setSearchQuery("")}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="hidden sm:inline-block text-[10px] font-mono text-[#8594a8] border border-[#e0e7ef] rounded px-1.5 py-0.5">
                  /
                </span>
              )}
            </div>

            {/* Live Search Results Dropdown */}
            {searchQuery.trim().length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-[#dce5ef] rounded-xl shadow-xl max-h-80 overflow-y-auto z-40 divide-y divide-slate-100">
                {searchResults.length > 0 ? (
                  searchResults.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => selectArticle(r.id)}
                      className="w-full text-left p-3.5 hover:bg-[#f5f9fc] transition cursor-pointer flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-xs text-[#102650]">{r.title}</div>
                        <div className="text-[11px] text-[#60738e] mt-0.5">
                          {r.cat} · {r.lead}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                    </button>
                  ))
                ) : (
                  <div className="p-4 text-xs text-[#60738e] text-center">
                    No guide matched that search. Try “company”, “showroom”, “RFQ” or “ecosystem”.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ─── HOME OVERVIEW VIEW ─── */}
          {activeArticle === "home" && (
            <div className="space-y-10 animate-in fade-in duration-200">
              {/* Hero Banner */}
              <section className="relative max-w-4xl mx-auto p-8 sm:p-11 rounded-2xl bg-gradient-to-br from-white to-[#f4f8fc] border border-[#e0e8f1] shadow-lg overflow-hidden">
                <div className="relative z-10 space-y-4">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#1698ae]">
                    MarineWorld.City · Executive Platform Guide
                  </span>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[#102650] tracking-tight leading-[1.08]">
                    Find your next step. <br />
                    Build your marine business presence.
                  </h1>
                  <p className="text-sm sm:text-base text-[#60718a] leading-relaxed max-w-2xl">
                    Practical, step-by-step help for maritime companies, their teams, buyers and industry organizations—without technical jargon.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <a
                      href="https://marineworld.city/getting-started"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-lg bg-[#102650] hover:bg-[#0b1c3a] text-white font-bold text-xs uppercase tracking-wider transition shadow-md flex items-center gap-2"
                    >
                      <span>Start the platform guide</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href="https://marineworld.city/gateway"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-lg bg-white border border-[#d5e1ed] text-[#102650] font-bold text-xs uppercase tracking-wider hover:border-[#16b9d2] transition flex items-center gap-1.5"
                    >
                      <span>Enter Company Studio</span>
                      <ExternalLink className="w-3 h-3 text-[#60738e]" />
                    </a>
                  </div>
                </div>
              </section>

              {/* Path Grid: 4 Roles */}
              <section className="max-w-4xl mx-auto space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#102650] tracking-tight">
                    Choose the path that fits your role
                  </h2>
                  <p className="text-xs text-[#60738e] mt-0.5">
                    Start with your task. Each guide takes you to the right place.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Path 1 */}
                  <button
                    onClick={() => selectArticle("registration")}
                    className="p-5 rounded-xl bg-white border border-[#dce5ef] hover:border-[#9bd7e0] hover:-translate-y-0.5 transition shadow-sm text-left flex flex-col justify-between space-y-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#eef5fa] text-[#102650] flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#102650]">I manage a maritime company</h3>
                      <p className="text-xs text-[#60738e] mt-1 leading-relaxed">
                        Register your company, choose its Sector City and build a verified digital presence.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#176da6] tracking-wide pt-2">
                      SET UP YOUR COMPANY →
                    </span>
                  </button>

                  {/* Path 2 */}
                  <button
                    onClick={() => selectArticle("showrooms")}
                    className="p-5 rounded-xl bg-white border border-[#dce5ef] hover:border-[#9bd7e0] hover:-translate-y-0.5 transition shadow-sm text-left flex flex-col justify-between space-y-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#eef5fa] text-[#102650] flex items-center justify-center">
                      <Store className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#102650]">I am a customer or employee</h3>
                      <p className="text-xs text-[#60738e] mt-1 leading-relaxed">
                        Create an interactive showroom to organize and share relevant marine businesses and offerings.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#176da6] tracking-wide pt-2">
                      CREATE A SHOWROOM →
                    </span>
                  </button>

                  {/* Path 3 */}
                  <button
                    onClick={() => selectArticle("customer-commerce")}
                    className="p-5 rounded-xl bg-white border border-[#dce5ef] hover:border-[#9bd7e0] hover:-translate-y-0.5 transition shadow-sm text-left flex flex-col justify-between space-y-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#eef5fa] text-[#102650] flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#102650]">I am a buyer or business partner</h3>
                      <p className="text-xs text-[#60738e] mt-1 leading-relaxed">
                        Explore companies and offerings, then move from a direct inquiry to an RFQ or offer.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#176da6] tracking-wide pt-2">
                      EXPLORE BUSINESS →
                    </span>
                  </button>

                  {/* Path 4 */}
                  <button
                    onClick={() => selectArticle("organization-ecosystem")}
                    className="p-5 rounded-xl bg-white border border-[#dce5ef] hover:border-[#9bd7e0] hover:-translate-y-0.5 transition shadow-sm text-left flex flex-col justify-between space-y-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#eef5fa] text-[#102650] flex items-center justify-center">
                      <Compass className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#102650]">I represent an industry organization</h3>
                      <p className="text-xs text-[#60738e] mt-1 leading-relaxed">
                        Bring members and participating businesses into a connected industry ecosystem.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#176da6] tracking-wide pt-2">
                      OPEN THE ORGANIZATION GUIDE →
                    </span>
                  </button>
                </div>
              </section>

              {/* Journey Steps: 01 to 05 */}
              <section className="max-w-4xl mx-auto p-6 rounded-xl bg-white border border-[#dce5ef] space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#102650]">
                    Your business presence, step by step
                  </h2>
                  <span className="text-[9px] font-extrabold tracking-[0.14em] text-[#8998aa] uppercase">
                    AFTER COMPANY SETUP
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  {[
                    { num: "01", name: "Identify", desc: "Establish your business identity" },
                    { num: "02", name: "Position", desc: "Complete your company profile" },
                    { num: "03", name: "Activate", desc: "Connect approved knowledge and AI" },
                    { num: "04", name: "Publish", desc: "Present products and services" },
                    { num: "05", name: "Trade", desc: "Connect and manage opportunities" },
                  ].map((s) => (
                    <div key={s.num} className="space-y-1 p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="w-6 h-6 rounded-full bg-[#102650] text-white flex items-center justify-center text-[10px] font-bold">
                        {s.num}
                      </div>
                      <div className="font-bold text-xs text-[#102650] uppercase tracking-wide">
                        {s.name}
                      </div>
                      <p className="text-[10px] text-[#60738e] leading-snug">{s.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Two Workspaces Info */}
              <section className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                  <h3 className="text-sm font-bold text-[#102650]">Know which space to use</h3>
                  <p className="text-xs text-[#60738e] leading-relaxed">
                    Your public business presence is where customers and partners discover your company. Your private workspace is where your authorized team manages it.
                  </p>
                  <div className="space-y-2 text-xs pt-1">
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-100">
                      <b className="text-[#102650] block text-[11px]">PUBLIC COMPANY PAGE</b>
                      <span className="text-[#60738e] text-[10px]">Company address · Offerings · AI Advisors · Direct inquiries</span>
                    </div>
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-100">
                      <b className="text-[#102650] block text-[11px]">PRIVATE COMPANY STUDIO</b>
                      <span className="text-[#60738e] text-[10px]">Company identity · Approved knowledge · Products · RFQs · Team</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                  <h3 className="text-sm font-bold text-[#102650]">What you can build</h3>
                  <p className="text-xs text-[#60738e] leading-relaxed">
                    A connected foundation for maritime business operations and discovery across AI ecosystems.
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    {[
                      "Verified company",
                      "Business address",
                      "Company AI",
                      "AI Advisors",
                      "Direct reach",
                      "Commercial opportunities",
                    ].map((out, i) => (
                      <div key={i} className="p-2 rounded bg-slate-50 border border-slate-100 text-[10px] font-bold text-[#102650] flex items-center gap-1.5">
                        <span className="text-[#1698ae]">0{i + 1}</span>
                        <span>{out}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ─── DETAILED ARTICLE VIEWS ─── */}
          {activeArticle !== "home" && (
            <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-200">
              {/* Breadcrumb */}
              <div className="flex items-center gap-2 text-xs text-[#8a99ac]">
                <button
                  onClick={() => selectArticle("home")}
                  className="hover:text-[#102650] font-medium cursor-pointer"
                >
                  Help Center
                </button>
                <span>›</span>
                <span className="text-[#58708b] font-semibold">
                  {ARTICLES_LIST.find((a) => a.id === activeArticle)?.cat}
                </span>
              </div>

              {/* Title & Lead */}
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.17em] text-[#1799b1] block">
                  {ARTICLES_LIST.find((a) => a.id === activeArticle)?.cat}
                </span>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#102650] tracking-tight mt-1">
                  {ARTICLES_LIST.find((a) => a.id === activeArticle)?.title}
                </h1>
                <p className="text-sm sm:text-base text-[#60718a] leading-relaxed mt-2">
                  {ARTICLES_LIST.find((a) => a.id === activeArticle)?.lead}
                </p>
              </div>

              {/* Dynamic Action Buttons for current article */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="https://marineworld.city/gateway"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-[#102650] hover:bg-[#0b1c3a] text-white font-bold text-xs uppercase tracking-wider shadow-sm flex items-center gap-1.5"
                >
                  <span>Enter Company Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                {activeArticle === "registration" && (
                  <a
                    href="https://marineworld.city/company/onboarding"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-white border border-[#d5e1ed] text-[#102650] font-bold text-xs uppercase tracking-wider hover:border-[#16b9d2] flex items-center gap-1.5"
                  >
                    <span>Start / Resume Onboarding</span>
                    <ArrowRight className="w-3 h-3 text-[#1698ae]" />
                  </a>
                )}

                {activeArticle === "showrooms" && (
                  <a
                    href="https://marineworld.city/login/personal"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-white border border-[#d5e1ed] text-[#102650] font-bold text-xs uppercase tracking-wider hover:border-[#16b9d2] flex items-center gap-1.5"
                  >
                    <span>Enter My MarineWorld</span>
                    <ArrowRight className="w-3 h-3 text-[#1698ae]" />
                  </a>
                )}
              </div>

              {/* Article Specific Content Blocks */}
              {activeArticle === "getting-started" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Start with the right path</h2>
                    <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
                      <li><b>Company:</b> register and activate your business, then build its digital presence.</li>
                      <li><b>Customer or employee:</b> enter the personal area to create and share interactive showrooms.</li>
                      <li><b>Association or institution:</b> access the institutional workspace to manage members and ecosystem activity.</li>
                    </ul>
                  </div>

                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-2">
                    <h2 className="text-base font-bold text-[#102650]">Two sequences, two purposes</h2>
                    <p className="leading-relaxed">
                      <b>Company setup</b> establishes your account and company record. The seven onboarding checkpoints are Company Identity, Digital Identity, Business ID, Plan, Subscription, Verification and Activation.
                    </p>
                    <p className="leading-relaxed">
                      <b>Business onboarding</b> helps you develop the activated company through Identify → Position → Activate → Publish → Trade.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "registration" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">The seven setup checkpoints</h2>
                    <ol className="space-y-2.5">
                      {[
                        { step: "01", name: "Company Identity", desc: "Enter the legal company identity." },
                        { step: "02", name: "Digital Identity", desc: "Establish the company’s digital identity." },
                        { step: "03", name: "Business ID", desc: "Continue with the Business ID assigned in the flow." },
                        { step: "04", name: "Plan", desc: "Review the available plan step." },
                        { step: "05", name: "Subscription", desc: "Complete the applicable subscription step." },
                        { step: "06", name: "Verification", desc: "Submit the information needed for verification." },
                        { step: "07", name: "Activation", desc: "Finish activation to proceed into your company workspace." },
                      ].map((cp) => (
                        <li key={cp.step} className="flex items-start gap-3 p-2 rounded bg-slate-50">
                          <span className="font-mono text-cyan-600 font-bold">{cp.step}</span>
                          <div>
                            <b className="text-[#102650] block">{cp.name}</b>
                            <span className="text-[#60738e] text-[11px]">{cp.desc}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}

              {activeArticle === "sector-cities" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">How to choose a Sector City</h2>
                    <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                      <li>Start with the sector that best describes your primary marine business activity.</li>
                      <li>Review the companies, products and services represented in that Sector City.</li>
                      <li>If your company serves several sectors, choose the most relevant primary environment first; describe wider capabilities in your profile.</li>
                      <li>Continue registration and review your public presence before sharing it.</li>
                    </ol>
                  </div>
                </div>
              )}

              {activeArticle === "identity-profile" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Registry &amp; Legal Identity</h2>
                    <p className="leading-relaxed">
                      Use the legal information that matches your official company records: registered legal name, trading name, jurisdiction, entity structure, founded year, and public registration number.
                    </p>
                    <p className="leading-relaxed">
                      MarineWorld assigns its own Registry ID as part of the company identity flow. Keep it distinct from government-issued registration numbers.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "presence" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Operational Footprint &amp; Facilities</h2>
                    <p className="leading-relaxed">
                      Add headquarters, shipyards, drydocks, factories, offices, and logistics hubs. Connect regional scope with Sector City participation.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "business-url" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Which link should I share?</h2>
                    <p className="leading-relaxed">
                      <b>Company URL:</b> opens the company’s public page under <code>marineworld.city/companies/…</code>.
                    </p>
                    <p className="leading-relaxed">
                      <b>Product or service URL:</b> opens a specific offering under <code>marineworld.city/companies/products/…</code>.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "company-ai" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Company AI &amp; Offering Advisors</h2>
                    <p className="leading-relaxed">
                      Grounded in approved company knowledge and technical catalogs. Visitors can ask technical specifications, class compliance, availability, and pricing.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "showrooms" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Personal Interactive Showrooms</h2>
                    <p className="leading-relaxed">
                      Any employee or customer can create free interactive showrooms. Group verified products and services into project folders for fleets, sourcing, or commercial opportunities.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "customer-commerce" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">Quick Inquiry vs. Official Offer (RFQ)</h2>
                    <p className="leading-relaxed">
                      <b>Quick Inquiry:</b> send a direct supplier message when you have a question.
                    </p>
                    <p className="leading-relaxed">
                      <b>Official RFQ:</b> provide Incoterms, delivery port, timeline, custom engineering and commercial terms for a formal offer.
                    </p>
                  </div>
                </div>
              )}

              {activeArticle === "organization-ecosystem" && (
                <div className="space-y-4 text-xs text-[#536780]">
                  <div className="p-5 rounded-xl bg-white border border-[#dce5ef] space-y-3">
                    <h2 className="text-base font-bold text-[#102650]">MarineWorld Ecosystem Hub</h2>
                    <p className="leading-relaxed">
                      Designed for maritime chambers, port authorities, associations, and federations to manage members, enrollment programs, accreditation, and sector intelligence.
                    </p>
                  </div>
                </div>
              )}

              {/* ─── CONTACT SUPPORT FORM (Always available on troubleshooting or below) ─── */}
              <section className="p-6 rounded-2xl bg-white border border-[#dce5ef] space-y-5 shadow-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-5 h-5 text-[#1698ae]" />
                    <h2 className="text-lg font-bold text-[#102650]">
                      Contact MarineWorld Support &amp; Submit Inquiry
                    </h2>
                  </div>
                  <p className="text-xs text-[#60738e] mt-1">
                    Describe what you are trying to do. Your request will be directly logged into our operations desk and recorded in Firebase.
                  </p>
                </div>

                {submittedRequest ? (
                  <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 space-y-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <h4 className="font-extrabold text-sm text-emerald-900">
                        Destek Talebiniz Başarıyla Alındı!
                      </h4>
                    </div>
                    <p>
                      Talebiniz kayıt altına alındı. Referans No:{" "}
                      <strong className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200">
                        {submittedRequest.id}
                      </strong>
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Ekibimiz <strong>{submittedRequest.email}</strong> adresiniz üzerinden en kısa sürede geri dönüş yapacaktır.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmittedRequest(null)}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Yeni Talep Gönder
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSupportSubmit} className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-bold text-[#102650] uppercase tracking-wider text-[10px]">
                          Your Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder="Alex Morgan"
                          className="w-full bg-[#fbfcfe] border border-[#d5e1ed] rounded-lg p-2.5 text-[#101a2f] focus:outline-none focus:border-[#16b9d2]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-[#102650] uppercase tracking-wider text-[10px]">
                          Business Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={formEmail}
                          onChange={(e) => setFormEmail(e.target.value)}
                          placeholder="alex@northstar-marine.com"
                          className="w-full bg-[#fbfcfe] border border-[#d5e1ed] rounded-lg p-2.5 text-[#101a2f] focus:outline-none focus:border-[#16b9d2] font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-bold text-[#102650] uppercase tracking-wider text-[10px]">
                          Company / Organization
                        </label>
                        <input
                          type="text"
                          value={formOrg}
                          onChange={(e) => setFormOrg(e.target.value)}
                          placeholder="Northstar Marine LLC"
                          className="w-full bg-[#fbfcfe] border border-[#d5e1ed] rounded-lg p-2.5 text-[#101a2f] focus:outline-none focus:border-[#16b9d2]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-[#102650] uppercase tracking-wider text-[10px]">
                          Help Topic *
                        </label>
                        <select
                          required
                          value={formTopic}
                          onChange={(e) => setFormTopic(e.target.value)}
                          className="w-full bg-[#fbfcfe] border border-[#d5e1ed] rounded-lg p-2.5 text-[#101a2f] focus:outline-none focus:border-[#16b9d2]"
                        >
                          <option value="">Choose a topic</option>
                          <option value="Company setup or verification">Company setup or verification</option>
                          <option value="Company Studio or Presence">Company Studio or Presence</option>
                          <option value="Products, services or Company AI">Products, services or Company AI</option>
                          <option value="Showroom or U-Commerce">Showroom or U-Commerce</option>
                          <option value="Organization Ecosystem Hub">Organization Ecosystem Hub</option>
                          <option value="Login or technical issue">Login or technical issue</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-[#102650] uppercase tracking-wider text-[10px]">
                        Page or Screen Name
                      </label>
                      <input
                        type="text"
                        value={formPage}
                        onChange={(e) => setFormPage(e.target.value)}
                        placeholder="For example: Company Studio → Presence"
                        className="w-full bg-[#fbfcfe] border border-[#d5e1ed] rounded-lg p-2.5 text-[#101a2f] focus:outline-none focus:border-[#16b9d2]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-[#102650] uppercase tracking-wider text-[10px]">
                        How can we help? *
                      </label>
                      <textarea
                        required
                        rows={4}
                        value={formMessage}
                        onChange={(e) => setFormMessage(e.target.value)}
                        placeholder="Describe what you were trying to do and what happened."
                        className="w-full bg-[#fbfcfe] border border-[#d5e1ed] rounded-lg p-2.5 text-[#101a2f] focus:outline-none focus:border-[#16b9d2] resize-y"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-6 py-2.5 rounded-lg bg-[#102650] hover:bg-[#0b1c3a] text-white font-bold text-xs uppercase tracking-wider transition shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-2"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSubmitting ? "Submitting..." : "Submit to Support Desk"}</span>
                      </button>

                      <a
                        href={`mailto:contact@marineworld.city?subject=MarineWorld Support Inquiry&body=Name: ${encodeURIComponent(formName)}%0D%0ACompany: ${encodeURIComponent(formOrg)}%0D%0AMessage: ${encodeURIComponent(formMessage)}`}
                        className="text-[11px] text-[#176da6] font-semibold hover:underline"
                      >
                        Or send via email client →
                      </a>
                    </div>
                  </form>
                )}
              </section>

              {/* Article Footer */}
              <div className="flex items-center justify-between pt-4 border-t border-[#dce5ef] text-xs text-[#60738e]">
                <span>Follow the steps in order. You can return to this guide at any time.</span>
                <button
                  onClick={() => selectArticle("home")}
                  className="font-bold text-[#176da6] hover:underline cursor-pointer"
                >
                  ← Back to Topics
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ─── Footer ─── */}
      <footer className="bg-white border-t border-[#dce5ef] px-4 sm:px-8 lg:px-16 py-8 text-xs text-[#73839b]">
        <div className="max-w-[1380px] mx-auto grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
          <div className="space-y-1">
            <div className="font-extrabold text-sm text-[#102650]">MarineWorld.City</div>
            <p className="text-[11px] text-[#8492a6]">Global Maritime AI-Native Business Network</p>
          </div>

          <div className="space-y-1">
            <span className="font-extrabold text-[9px] uppercase tracking-widest text-[#7184a0] block">
              Cloud Infrastructure
            </span>
            <span className="text-[#536681]">
              Powered by <strong className="text-[#102650]">UPhi.cloud</strong>
              <br />
              AI-Native Industry Platform · US
            </span>
          </div>

          <div className="space-y-1">
            <span className="font-extrabold text-[9px] uppercase tracking-widest text-[#7184a0] block">
              Partner Ecosystem
            </span>
            <span className="text-[#536681]">
              <strong className="text-[#102650]">Google Cloud</strong>
              <br />
              ISV Partner Ecosystem
            </span>
          </div>

          <div className="space-y-1">
            <span className="font-extrabold text-[9px] uppercase tracking-widest text-[#7184a0] block">
              Platform Owner
            </span>
            <span className="text-[#536681]">
              <strong className="text-[#102650]">DigiOne Intellectual Property Holding LLC</strong>
              <br />
              WY, US
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
