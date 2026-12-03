import React from "react";
import type { SectorConfig } from "@/lib/types";
import { DigiContainer, DigiSection, Reveal } from "@/components/digione/primitives";
import {
  ArrowRight,
  Building2,
  Layers,
  Brain,
  Handshake,
  Share2,
} from "lucide-react";

/**
 * 11 / NETWORK ACCESS
 * One Network. Three Ways In.
 */
export function SectorNetworkAccess({ config }: { config?: SectorConfig }) {
  const brandName = config?.sectorName ? `${config.sectorName}.City` : "MarineWorld.City";

  const infrastructureItems = [
    {
      icon: Building2,
      title: "Company Entity",
      subtitle: "Your digital business identity.",
    },
    {
      icon: Layers,
      title: "Company Studio",
      subtitle: "Your private control center.",
    },
    {
      icon: Brain,
      title: "Company AI",
      subtitle: "Your company's intelligence layer.",
    },
    {
      icon: Handshake,
      title: "U-Commerce",
      subtitle: "Your direct digital customer channel.",
    },
    {
      icon: Share2,
      title: "EaaS",
      subtitle: "Your connected business ecosystem.",
    },
  ];

  return (
    <DigiSection id="network-access" className="bg-canvas border-b border-line py-16 md:py-24 relative">
      <DigiContainer>
        {/* ============================================================
            TOP HEADER
            ============================================================ */}
        <Reveal>
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6">
            <div>
              {/* Eyebrow with horizontal line */}
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-blue-600 tracking-widest uppercase">
                  11 / NETWORK ACCESS
                </span>
                <span className="w-8 h-px bg-slate-300 inline-block" />
              </div>

              {/* Title */}
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-graphite uppercase mt-4 leading-tight">
                ONE NETWORK.<br />
                THREE WAYS IN.
              </h2>

              {/* Subtitle */}
              <p className="mt-3 text-slate-600 text-sm md:text-base leading-relaxed">
                Join MarineWorld directly, through an ecosystem, or via Google Cloud Marketplace.
              </p>
            </div>

            {/* Right Tagline */}
            <div className="text-left md:text-right shrink-0 pt-1">
              <p className="text-[10px] font-bold text-slate-400 tracking-widest uppercase leading-tight">
                CONNECTING
              </p>
              <div className="flex items-center md:justify-end gap-2 mt-0.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                  THE MARITIME WORLD
                </span>
                <span className="w-6 h-px bg-slate-300 inline-block" />
              </div>
            </div>
          </div>
        </Reveal>

        {/* ============================================================
            THREE WAYS IN (3 COLUMNS)
            ============================================================ */}
        <Reveal delay={100}>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0">
            {/* Column 01: DIRECT */}
            <div className="flex flex-col justify-between pr-0 md:pr-8">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400">01</span>
                  <span className="w-5 h-px bg-slate-300" />
                </div>
                <h4 className="text-xs font-bold text-blue-600 uppercase tracking-wider mt-2">
                  DIRECT
                </h4>
                <h3 className="font-black text-base sm:text-lg text-graphite mt-2 leading-snug">
                  MarineWorld → Company
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed mt-2.5">
                  Create your AI-Native Company directly and start growing your business in the global maritime network.
                </p>
              </div>

              <div className="pt-6">
                <a
                  href="/company/onboarding"
                  className="inline-flex items-center gap-3 group text-xs font-bold text-graphite hover:text-blue-600 transition"
                >
                  <div className="w-9 h-9 rounded-full bg-[#0B1E36] text-white flex items-center justify-center group-hover:scale-105 transition shadow-xs">
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <span>Get Started</span>
                </a>
              </div>
            </div>

            {/* Column 02: ECOSYSTEM (EaaS) */}
            <div className="flex flex-col justify-between md:border-l md:border-slate-200 md:px-8">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400">02</span>
                  <span className="w-5 h-px bg-slate-300" />
                </div>
                <h4 className="text-xs font-bold text-blue-600 uppercase tracking-wider mt-2">
                  ECOSYSTEM (EaaS)
                </h4>
                <h3 className="font-black text-base sm:text-lg text-graphite mt-2 leading-snug">
                  Organization / Company<br />
                  → Network → MarineWorld
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed mt-2.5">
                  Build your own ecosystem with EaaS, invite your network and benefit from subscription discounts starting from 20% and increasing with network size.
                </p>
              </div>

              <div className="pt-6">
                <a
                  href="/ecosystem/onboarding"
                  className="inline-flex items-center gap-3 group text-xs font-bold text-graphite hover:text-blue-600 transition"
                >
                  <div className="w-9 h-9 rounded-full border border-slate-300 text-graphite flex items-center justify-center group-hover:border-blue-600 group-hover:text-blue-600 transition shadow-xs">
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <span>Build Your Ecosystem</span>
                </a>
              </div>
            </div>

            {/* Column 03: CLOUD MARKETPLACE */}
            <div className="flex flex-col justify-between md:border-l md:border-slate-200 md:pl-8">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400">03</span>
                  <span className="w-5 h-px bg-slate-300" />
                </div>
                <h4 className="text-xs font-bold text-blue-600 uppercase tracking-wider mt-2">
                  CLOUD MARKETPLACE
                </h4>
                <h3 className="font-black text-base sm:text-lg text-graphite mt-2 leading-snug">
                  Google Cloud → Company<br />
                  → MarineWorld
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed mt-2.5">
                  Access MarineWorld through Google Cloud Marketplace.
                </p>
              </div>

              <div className="pt-6">
                <a
                  href="https://cloud.google.com/marketplace"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-3 group text-xs font-bold text-graphite hover:text-blue-600 transition"
                >
                  <div className="w-9 h-9 rounded-full border border-slate-300 text-graphite flex items-center justify-center group-hover:border-blue-600 group-hover:text-blue-600 transition shadow-xs">
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <span>Learn More</span>
                </a>
              </div>
            </div>
          </div>
        </Reveal>

        {/* ============================================================
            ONE INFRASTRUCTURE CARD
            ============================================================ */}
        <Reveal delay={150}>
          <div className="mt-12 bg-white border border-slate-200/90 rounded-2xl p-6 md:p-8 shadow-xs">
            {/* Top Label with dash */}
            <div className="flex items-center gap-2 mb-6">
              <span className="text-[11px] font-extrabold tracking-wider text-blue-600 uppercase">
                ONE INFRASTRUCTURE
              </span>
              <span className="w-6 h-px bg-slate-300" />
            </div>

            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-8">
              {/* Left Headline */}
              <div className="max-w-[340px] shrink-0">
                <h4 className="text-base sm:text-lg md:text-xl font-black text-graphite leading-snug">
                  However you enter, you become part of the same AI-native maritime business network.
                </h4>
              </div>

              {/* Right: 5 Infrastructure Items */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 flex-1 lg:border-l lg:border-slate-200 lg:pl-8">
                {infrastructureItems.map((item, idx) => {
                  const ItemIcon = item.icon;
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="w-11 h-11 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-center text-blue-600">
                        <ItemIcon className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <h5 className="text-xs font-bold text-graphite tracking-tight pt-1">
                        {item.title}
                      </h5>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        {item.subtitle}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Reveal>

        {/* ============================================================
            BOTTOM BRAND & HORIZON BAR
            ============================================================ */}
        <Reveal delay={200}>
          <div className="mt-10 pt-6 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Left */}
            <div className="flex items-center gap-3">
              <span className="font-bold text-graphite text-xs sm:text-sm tracking-tight">
                {brandName}
              </span>
              <span className="w-6 h-px bg-slate-300" />
              <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase font-semibold">
                THE GLOBAL MARITIME BUSINESS NETWORK
              </span>
            </div>

            {/* Right */}
            <div className="text-[10px] tracking-widest text-slate-400 font-bold uppercase">
              PEOPLE · PRODUCTS · SERVICES · OPPORTUNITIES
            </div>
          </div>
        </Reveal>
      </DigiContainer>
    </DigiSection>
  );
}
