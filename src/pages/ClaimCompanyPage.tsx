import React, { useState, useEffect } from "react";
import type { SectorConfig, CompanyEntity } from "@/lib/types";
import {
  ShieldCheck,
  Building2,
  KeyRound,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Lock,
  Globe2,
  ChevronRight,
  Copy,
  Check,
} from "lucide-react";
import {
  validateReservationCode,
  getReservedCompanyBySlug,
  type ReservedCompanyRecord,
} from "@/lib/services/reservedCompanyService";
import { getCompanyBySlug as getFirestoreCompanyBySlug } from "@/services/companyService";

interface ClaimCompanyPageProps {
  config: SectorConfig;
  companySlug: string;
  onNavigate?: (path: string) => void;
}

export const ClaimCompanyPage: React.FC<ClaimCompanyPageProps> = ({
  config,
  companySlug,
  onNavigate,
}) => {
  const [reservedComp, setReservedComp] = useState<ReservedCompanyRecord | CompanyEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const cleanSlug = (companySlug || "").trim().toLowerCase();

  // Read code from URL if passed as ?code=XXXXXX
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get("code");
      if (urlCode && urlCode.length === 6) {
        setCode(urlCode.toUpperCase());
      }
    }
  }, []);

  // Fetch company info
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      try {
        const rc = await getReservedCompanyBySlug(cleanSlug);
        if (isMounted && rc) {
          setReservedComp(rc);
        } else {
          const comp = await getFirestoreCompanyBySlug(cleanSlug);
          if (isMounted) setReservedComp(comp);
        }
      } catch (err) {
        console.warn("[ClaimCompanyPage] fetch error:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [cleanSlug]);

  const navigateTo = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  const handleCopy = (text: string, key: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedLink(key);
      setTimeout(() => setCopiedLink(null), 2000);
    }
  };

  const handleVerifyAndClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode || cleanCode.length !== 6) {
      setErrorMsg("Please enter a valid 6-character code.");
      return;
    }

    setVerifying(true);
    try {
      const res = await validateReservationCode(cleanCode, cleanSlug);
      if (!res.valid) {
        setErrorMsg(res.error || "The reservation code entered is invalid or already claimed.");
        return;
      }

      // Valid code! Navigate directly to onboarding with claim parameters
      navigateTo(`/company/onboarding?claim=${encodeURIComponent(cleanSlug)}&code=${encodeURIComponent(cleanCode)}`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to verify reservation code.");
    } finally {
      setVerifying(false);
    }
  };

  const displayName =
    (reservedComp as any)?.displayName ||
    (reservedComp as any)?.name ||
    cleanSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const isAlreadyClaimed =
    (reservedComp as any)?.reservationStatus === "CLAIMED" ||
    ((reservedComp as any)?.isReserved === false && (reservedComp as any)?.status === "ACTIVE");

  const origin = typeof window !== "undefined" ? window.location.origin : "https://marineworld.city";
  const businessTwinUrl = `${origin}/${cleanSlug}`;
  const claimUrl = `${origin}/${cleanSlug}/claim`;
  const workspaceUrl = `${origin}/login`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased flex flex-col justify-between">
      {/* Top Header */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigateTo("/");
          }}
          className="flex items-center gap-3 text-decoration-none"
        >
          <div className="w-8 h-8 rounded-lg bg-[#0a2540] flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
            MW
          </div>
          <div>
            <div className="text-sm font-extrabold text-slate-900 tracking-tight">
              MarineWorld.City
            </div>
            <div className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
              Identity Verification & Claim
            </div>
          </div>
        </a>

        <div className="flex items-center gap-3">
          <a
            href={businessTwinUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-bold text-slate-600 hover:text-slate-900 hidden sm:flex items-center gap-1"
          >
            <span>View Business Twin</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={() => navigateTo("/login")}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
          >
            Company Sign In
          </button>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-xl">
          {/* Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xl overflow-hidden">
            {/* Top Accent Strip */}
            <div className="h-2 bg-gradient-to-r from-[#0a2540] via-[#0070ba] to-cyan-500" />

            <div className="p-6 sm:p-8 space-y-6">
              {/* Badge & Title */}
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold font-mono">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>RESERVED DIGITAL IDENTITY</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-3">
                  Claim {displayName}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  The verified digital twin and commercial presence for <strong className="text-slate-900">{displayName}</strong> has been pre-configured on MarineWorld. Enter your single-use 6-character Reserved Account Code below to claim ownership.
                </p>
              </div>

              {/* Already Claimed Notice */}
              {isAlreadyClaimed ? (
                <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>This company identity has already been claimed and activated.</span>
                  </div>
                  <p className="text-xs text-emerald-700 leading-relaxed">
                    All pre-configured digital assets and commercial functions have been transferred to the verified account owner.
                  </p>
                  <div className="flex items-center gap-3 pt-2">
                    <button
                      onClick={() => navigateTo("/login")}
                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <span>Sign In to Company Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={businessTwinUrl}
                      className="px-4 py-2 bg-white hover:bg-slate-50 border border-emerald-300 text-emerald-800 font-bold text-xs rounded-lg transition"
                    >
                      View Live Business Twin
                    </a>
                  </div>
                </div>
              ) : (
                /* Verification Form */
                <form onSubmit={handleVerifyAndClaim} className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Enter 6-Character Reserved Code *
                    </label>

                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <KeyRound className="w-5 h-5 text-blue-600" />
                      </div>
                      <input
                        type="text"
                        maxLength={6}
                        value={code}
                        onChange={(e) => {
                          setCode(e.target.value.toUpperCase());
                          setErrorMsg(null);
                        }}
                        placeholder="e.g. A7X9K2"
                        className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-300 bg-slate-50/50 text-slate-900 font-mono font-black text-xl tracking-[0.25em] uppercase text-center focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition"
                        autoFocus
                      />
                    </div>

                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-400" />
                      <span>This single-use code was generated by the MarineWorld executive team and shared privately.</span>
                    </p>
                  </div>

                  {errorMsg && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={verifying || code.trim().length !== 6}
                    className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition cursor-pointer shadow-md ${
                      code.trim().length === 6 && !verifying
                        ? "bg-[#0a2540] hover:bg-[#081e33] text-white shadow-blue-900/20"
                        : "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                    }`}
                  >
                    {verifying ? (
                      <span>Verifying Reservation Code...</span>
                    ) : (
                      <>
                        <span>Claim & Complete Registration</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Verified Identity Context & 3 Core Links */}
              <div className="pt-5 border-t border-slate-200 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  PLATFORM ACCESS STRUCTURE
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  {/* Link 1: Business Twin */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Globe2 className="w-3.5 h-3.5 text-blue-600" />
                        <span>1. Business Twin — Public Presence</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate max-w-[280px] sm:max-w-md mt-0.5">
                        {businessTwinUrl}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCopy(businessTwinUrl, "twin")}
                      className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 text-[11px] font-bold flex items-center gap-1"
                      title="Copy URL"
                    >
                      {copiedLink === "twin" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Link 2: Claim URL */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                        <span>2. Claim — Verification & Ownership</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate max-w-[280px] sm:max-w-md mt-0.5">
                        {claimUrl}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCopy(claimUrl, "claim")}
                      className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 text-[11px] font-bold flex items-center gap-1"
                      title="Copy URL"
                    >
                      {copiedLink === "claim" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Link 3: Company Workspace */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-purple-600" />
                        <span>3. Company Workspace — Studio Management</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate max-w-[280px] sm:max-w-md mt-0.5">
                        {workspaceUrl}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCopy(workspaceUrl, "studio")}
                      className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 text-[11px] font-bold flex items-center gap-1"
                      title="Copy URL"
                    >
                      {copiedLink === "studio" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Assistance */}
          <div className="text-center mt-6 text-xs text-slate-500">
            Need assistance or misplaced your reservation code? Contact executive support at{" "}
            <a href="mailto:contact@marineworld.city" className="text-blue-600 hover:underline font-semibold">
              contact@marineworld.city
            </a>
          </div>
        </div>
      </main>
    </div>
  );
};
