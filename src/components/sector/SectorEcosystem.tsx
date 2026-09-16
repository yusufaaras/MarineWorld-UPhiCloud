import React from "react";
import type { SectorConfig } from "@/lib/types";
import { DigiContainer, DigiSection, Reveal } from "@/components/digione/primitives";
import {
  Compass,
  Share2,
  Layers,
  User,
  BarChart3,
  Briefcase,
  Users,
  Award,
  ArrowRight,
} from "lucide-react";

/**
 * 05 / ECOSYSTEM (Ecosystem-as-a-Service)
 * Build Your Own Business Ecosystem.
 */
export function SectorEcosystem({ config }: { config?: SectorConfig }) {
  const cards = [
    {
      id: "01",
      icon: Compass,
      title: "CREATE",
      subtitle: "Your Own Ecosystem",
      description:
        "Create a digital ecosystem under your own brand, identity and business structure.",
    },
    {
      id: "02",
      icon: Share2,
      title: "CONNECT",
      subtitle: "Bring Your Network Together",
      description:
        "Connect your companies, sales locations, service centers, distributors, partners, products and services.",
      badge: "One Brand → One Connected Ecosystem",
    },
    {
      id: "03",
      icon: Layers,
      title: "ORGANIZE",
      subtitle: "Structure Your Business",
      description:
        "Organize your network around the way your business or organization actually operates.",
    },
    {
      id: "04",
      icon: User,
      title: "DISCOVER",
      subtitle: "Give Customers One Place",
      description:
        "Customers can discover your companies, products, services and locations through one connected digital environment.",
    },
    {
      id: "05",
      icon: BarChart3,
      title: "GROW",
      subtitle: "Turn Your Ecosystem Into Business",
      description:
        "Connect discovery, interaction, inquiries and commercial opportunities across your ecosystem.",
    },
  ];

  const modelSteps = [
    {
      icon: Award,
      title: "YOUR BRAND",
      subtitle: "Identity",
    },
    {
      icon: Layers,
      title: "YOUR ECOSYSTEM",
      subtitle: "Structure",
    },
    {
      icon: Share2,
      title: "YOUR NETWORK",
      subtitle: "Locations · Partners",
    },
    {
      icon: Briefcase,
      title: "COMPANIES · PRODUCTS · SERVICES · LOCATIONS",
      subtitle: "Your Business",
    },
    {
      icon: Users,
      title: "CUSTOMERS",
      subtitle: "Discover · Connect",
    },
    {
      icon: BarChart3,
      title: "BUSINESS",
      subtitle: "Inquiry · RFQ · Commerce",
    },
  ];

  return (
    <DigiSection id="ecosystem-service" className="bg-canvas border-b border-line py-16 md:py-24 relative">
      <DigiContainer>
        {/* ============================================================
            SECTION HEADER
            ============================================================ */}
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-10">
            {/* Left Header */}
            <div className="max-w-[760px]">
              {/* Badges */}
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50/90 border border-blue-200/80 text-[11px] font-bold tracking-wider text-blue-600 uppercase shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mr-2 inline-block" />
                  ECOSYSTEM-AS-A-SERVICE
                </span>
                <span className="font-mono text-[11px] font-bold tracking-widest text-blue-500 uppercase">
                  05 / ECOSYSTEM
                </span>
              </div>

              {/* Title */}
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-graphite uppercase mt-4">
                BUILD YOUR OWN BUSINESS ECOSYSTEM.
              </h2>

              {/* Description */}
              <div className="mt-4 text-slate-600 text-sm md:text-[15px] leading-relaxed max-w-[700px]">
                <p>
                  MarineWorld enables companies and organizations to create their own branded digital ecosystem — bringing their business network, companies, products and services together in one connected environment.
                </p>
              </div>
            </div>

            {/* Right Callout */}
            <div className="border-l-2 border-slate-200/90 pl-5 py-1 text-left shrink-0">
              <p className="text-xs font-black tracking-wider text-graphite uppercase leading-tight">
                YOUR BUSINESS. ONE ECOSYSTEM.
              </p>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                One brand.<br />
                All your locations, companies and services.<br />
                A stronger, more connected business.
              </p>
            </div>
          </div>
        </Reveal>

        {/* ============================================================
            ROW OF 5 CARDS WITH ARROW CONNECTORS
            ============================================================ */}
        <Reveal delay={100}>
          <div className="relative">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
              {cards.map((card, idx) => {
                const IconComponent = card.icon;
                return (
                  <div key={card.id} className="relative flex flex-col">
                    <div className="flex-1 bg-white border border-slate-200/80 hover:border-blue-300 rounded-2xl p-5 shadow-xs hover:shadow-sm transition-all duration-300 flex flex-col justify-between group">
                      <div>
                        {/* Top: Icon + Index */}
                        <div className="flex items-center justify-between">
                          <div className="w-12 h-12 rounded-xl bg-blue-50/90 border border-blue-100 flex items-center justify-center text-blue-600 group-hover:scale-105 transition-transform duration-200">
                            <IconComponent className="w-6 h-6 stroke-[2.2]" />
                          </div>
                          <span className="font-mono text-xs font-bold text-blue-600">
                            {card.id}
                          </span>
                        </div>

                        {/* Title & Subtitle */}
                        <div className="mt-5">
                          <h3 className="font-black text-sm text-graphite tracking-tight uppercase">
                            {card.title}
                          </h3>
                          <p className="text-xs font-medium text-blue-600/80 mt-0.5">
                            {card.subtitle}
                          </p>
                        </div>

                        {/* Description */}
                        <p className="text-xs text-slate-500 leading-relaxed mt-3">
                          {card.description}
                        </p>
                      </div>

                      {/* Optional Bottom Badge (Card 02) */}
                      {card.badge && (
                        <div className="mt-4 pt-3 border-t border-slate-100">
                          <span className="inline-block px-2 py-1 rounded-md bg-blue-50/90 border border-blue-100 text-[10px] sm:text-[11px] font-semibold text-blue-600 leading-tight">
                            {card.badge}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Connector Arrow for Desktop */}
                    {idx < cards.length - 1 && (
                      <div
                        className="hidden lg:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white border border-blue-200 shadow-xs items-center justify-center text-blue-500 pointer-events-none"
                        aria-hidden="true"
                      >
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>

        {/* ============================================================
            THE MODEL FLOW STRIP
            ============================================================ */}
        <Reveal delay={150}>
          <div className="mt-5 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
            {/* Badge / Label */}
            <div className="text-[11px] font-extrabold tracking-wider text-blue-600 uppercase mb-4">
              THE MODEL
            </div>

            {/* Steps Container */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-1 overflow-x-auto pb-2 scrollbar-none">
              {modelSteps.map((step, idx) => {
                const StepIcon = step.icon;
                return (
                  <React.Fragment key={idx}>
                    <div className="flex items-center md:flex-col md:text-center gap-2.5 md:gap-1.5 flex-1 min-w-fit shrink-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50/70 border border-blue-100/80 flex items-center justify-center text-blue-600 shrink-0">
                        <StepIcon className="w-5 h-5 stroke-[2]" />
                      </div>
                      <div>
                        <p className="text-[10.5px] font-bold text-graphite tracking-tight uppercase leading-tight">
                          {step.title}
                        </p>
                        <p className="text-[10px] text-slate-400 font-medium mt-0.5 leading-tight">
                          {step.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Arrow between steps */}
                    {idx < modelSteps.length - 1 && (
                      <div className="hidden md:flex items-center justify-center text-blue-400 shrink-0 px-0.5">
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </Reveal>

        {/* ============================================================
            BOTTOM EAAS ACTION STRIP
            ============================================================ */}
        <Reveal delay={200}>
          <div className="mt-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
            {/* Left Content */}
            <div className="flex items-center gap-4 flex-1">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                <Share2 className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="space-y-0.5">
                <h4 className="text-xs sm:text-sm font-black text-graphite tracking-tight uppercase">
                  EaaS — Ecosystem-as-a-Service
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  MarineWorld provides the infrastructure to create, operate and grow your own branded digital business ecosystem.
                </p>
              </div>
            </div>

            {/* Middle Divider & Tagline */}
            <div className="border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-6 space-y-0.5 shrink-0">
              <p className="text-xs sm:text-sm font-bold text-graphite leading-tight">
                Create once.
              </p>
              <p className="text-xs sm:text-sm font-bold text-blue-600 leading-tight">
                Connect the network. Grow the business.
              </p>
            </div>

            {/* Right Action Button */}
            <div className="shrink-0 pt-2 md:pt-0">
              <a
                href="/getting-started"
                className="inline-flex items-center justify-center gap-2 bg-[#0B1E36] hover:bg-[#071526] text-white text-xs font-bold px-6 py-2.5 rounded-xl transition duration-200 shadow-sm active:scale-95"
              >
                <span>GET STARTED</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </a>
            </div>
          </div>
        </Reveal>
      </DigiContainer>
    </DigiSection>
  );
}
