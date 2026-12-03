import React, { useEffect, useState } from "react";
import type { SectorConfig } from "@/lib/types";
import {
  resolveEntityByDigitalIdAsync,
  type ResolvedDigitalIdEntity,
} from "@/lib/services/offeringEntityService";
import { OfferingStandalonePage } from "@/pages/OfferingStandalonePage";
import { ShieldCheck, Home, AlertCircle, Package } from "lucide-react";

interface DigitalIdResolverPageProps {
  config: SectorConfig;
  digitalId: string;
  onNavigate?: (path: string) => void;
}

export function DigitalIdResolverPage({
  config,
  digitalId,
  onNavigate,
}: DigitalIdResolverPageProps) {
  const [result, setResult] = useState<ResolvedDigitalIdEntity | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);

    const searchParams =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const opRef = searchParams.get("op");
    const fullInput = opRef ? `/id/${digitalId}?op=${encodeURIComponent(opRef)}` : digitalId;

    resolveEntityByDigitalIdAsync(fullInput)
      .then((res) => {
        if (!mounted) return;
        setResult(res);
        setIsLoading(false);

        if (res && res.kind === "COMPANY") {
          const compSlug = (res.company as any).slug || res.company.id;
          const targetPath = `/companies/${compSlug}`;
          if (onNavigate) {
            onNavigate(targetPath);
          } else if (typeof window !== "undefined") {
            window.history.replaceState({}, "", targetPath);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
        }
      })
      .catch((err) => {
        if (!mounted) return;
        console.warn("[DigitalIdResolverPage] Resolution error:", err);
        setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [digitalId, onNavigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col font-sans text-graphite">
        <header className="bg-white border-b border-line px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 text-sm font-bold text-graphite hover:text-royal transition">
              <Home className="w-4 h-4 text-royal" />
              <span>MarineWorld.City</span>
            </a>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>DIGITAL ID REGISTRY</span>
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-line p-8 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-full bg-royal/10 text-royal flex items-center justify-center mx-auto animate-pulse">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-graphite">Resolving Sovereign Digital ID</h1>
              <p className="text-xs text-stone mt-1">
                Verifying <code className="font-mono font-bold text-royal">{digitalId.toUpperCase()}</code> in MarineWorld Registry...
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (result && result.kind === "OFFERING") {
    const off = result.resolved.offering;
    const comp = result.resolved.parentCompany;
    return (
      <OfferingStandalonePage
        config={config}
        slug={off.slug || off.id}
        companyHint={(comp as any).slug || comp.id}
        onNavigate={onNavigate}
      />
    );
  }

  if (result && result.kind === "COMPANY") {
    return null;
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col font-sans text-graphite">
      <header className="bg-white border-b border-line px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <a href="/" className="flex items-center gap-2 text-sm font-bold text-graphite hover:text-royal transition">
            <Home className="w-4 h-4 text-royal" />
            <span>MarineWorld.City</span>
          </a>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-line p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-graphite">Digital ID Not Found</h1>
            <p className="text-xs text-stone mt-1 leading-relaxed">
              The Digital ID <code className="font-mono font-bold text-royal">{digitalId.toUpperCase()}</code> was not found or may have been archived.
            </p>
          </div>
          <div className="pt-2">
            <a
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f356c] text-white text-xs font-bold hover:bg-[#0b2852] transition shadow-xs"
            >
              <span>Return to MarineWorld</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
