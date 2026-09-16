import React from "react";
import type { SectorConfig } from "@/lib/types";
import { DigiContainer, DigiSection, Reveal } from "@/components/digione/primitives";
import {
  Landmark,
  Users,
  ShieldCheck,
  Share2,
  BarChart3,
  Building2,
  ArrowRight,
} from "lucide-react";

/**
 * 07 / ORGANIZATION ECOSYSTEM
 * Build Your Industry Ecosystem.
 */
export function SectorOrganizationEcosystem({ config }: { config?: SectorConfig }) {
  const cards = [
    {
      id: "01",
      icon: Landmark,
      title: "ORGANIZATION",
      subtitle: "Create Your Ecosystem",
      p1: "Create your organization's digital presence and establish your own industry ecosystem inside MarineWorld.",
      p2: "Define your ecosystem around your industry, community, region or business purpose.",
    },
    {
      id: "02",
      icon: Users,
      title: "MEMBERS",
      subtitle: "Invite & Manage Companies",
      p1: "Invite your members and participating companies into your ecosystem.",
      p2: "Manage membership, participation and company relationships from one connected workspace.",
    },
    {
      id: "03",
      icon: ShieldCheck,
      title: "VERIFY",
      subtitle: "Build Trusted Relationships",
      p1: "Connect your organization's identity with its members and participating companies.",
      p2: "Verification helps establish trusted relationships across your ecosystem.",
    },
    {
      id: "04",
      icon: Share2,
      title: "CONNECT",
      subtitle: "Connect Your Industry",
      p1: "Bring companies, products, services, sectors and cities together through your organization's ecosystem.",
      p2: "Your members become connected to the wider MarineWorld network while remaining part of your own ecosystem.",
    },
    {
      id: "05",
      icon: BarChart3,
      title: "GROW",
      subtitle: "Create New Business Opportunities",
      p1: "Give your members a digital environment where they can discover companies, products and services, exchange information, connect with businesses and create new opportunities.",
      p2: "Your ecosystem becomes an active part of the maritime business network.",
    },
  ];

  const flowSteps = [
    {
      icon: Landmark,
      title: "ORGANIZATION",
      subtitle: "Create & Manage",
    },
    {
      icon: Users,
      title: "MEMBERS",
      subtitle: "Invite & Participate",
    },
    {
      icon: Building2,
      title: "COMPANIES",
      subtitle: "Connect Real Businesses",
    },
    {
      icon: Share2,
      title: "SECTOR NETWORK",
      subtitle: "Connect Companies, Products, Services & Cities",
    },
    {
      icon: BarChart3,
      title: "BUSINESS OPPORTUNITIES",
      subtitle: "Discover · Connect · Inquire · Trade",
    },
  ];

  return (
    <DigiSection id="organization-ecosystem" className="bg-canvas border-b border-line py-16 md:py-24 relative">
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
                  ORGANIZATION ECOSYSTEM
                </span>
                <span className="font-mono text-[11px] font-bold tracking-widest text-blue-500 uppercase">
                  07 / ORGANIZATION
                </span>
              </div>

              {/* Title */}
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-graphite uppercase mt-4">
                BUILD YOUR INDUSTRY ECOSYSTEM.
              </h2>

              {/* Description */}
              <div className="mt-4 text-slate-600 text-sm md:text-[15px] leading-relaxed max-w-[700px] space-y-1">
                <p>
                  MarineWorld enables chambers, associations, federations, authorities and verified industry organizations to create, manage and grow their own digital industry ecosystems.
                </p>
                <p>
                  Bring your members together, connect real businesses, and build a structured digital environment for your industry.
                </p>
              </div>
            </div>

            {/* Right Callout */}
            <div className="border-l-2 border-slate-200/90 pl-5 py-1 text-left shrink-0">
              <p className="text-xs font-black tracking-wider text-graphite uppercase leading-tight">
                A STRONGER INDUSTRY.
              </p>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                Your members.<br />
                Real businesses.<br />
                Global opportunities.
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

                        {/* Paragraph 1 */}
                        <p className="text-xs text-slate-500 leading-relaxed mt-3">
                          {card.p1}
                        </p>

                        {/* Paragraph 2 */}
                        <p className="text-xs text-slate-500 leading-relaxed mt-2.5">
                          {card.p2}
                        </p>
                      </div>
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
            THE ECOSYSTEM FLOW STRIP
            ============================================================ */}
        <Reveal delay={150}>
          <div className="mt-5 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
            {/* Badge / Label */}
            <div className="text-[11px] font-extrabold tracking-wider text-blue-600 uppercase mb-4">
              THE ECOSYSTEM FLOW
            </div>

            {/* Steps Container */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-2 overflow-x-auto pb-2 scrollbar-none">
              {flowSteps.map((step, idx) => {
                const StepIcon = step.icon;
                return (
                  <React.Fragment key={idx}>
                    <div className="flex items-center md:flex-col md:text-center gap-3 md:gap-1.5 flex-1 min-w-fit shrink-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50/70 border border-blue-100/80 flex items-center justify-center text-blue-600 shrink-0">
                        <StepIcon className="w-5 h-5 stroke-[2]" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-graphite tracking-tight uppercase leading-tight">
                          {step.title}
                        </p>
                        <p className="text-[10px] text-slate-400 font-medium mt-0.5 leading-tight">
                          {step.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Arrow between steps */}
                    {idx < flowSteps.length - 1 && (
                      <div className="hidden md:flex items-center justify-center text-blue-400 shrink-0 px-1">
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
            BOTTOM ORGANIZATION ACCESS STRIP
            ============================================================ */}
        <Reveal delay={200}>
          <div className="mt-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
            {/* Left Content */}
            <div className="flex items-center gap-4 flex-1">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                <Users className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="space-y-0.5">
                <h4 className="text-xs sm:text-sm font-black text-graphite tracking-tight">
                  Organization Access
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Free organization access for chambers, associations, federations, authorities and verified industry organizations.
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Your Industry. Your Ecosystem. Your Network.
                </p>
              </div>
            </div>

            {/* Right Action Button */}
            <div className="shrink-0 pt-2 md:pt-0">
              <a
                href="/ecosystem"
                className="inline-flex items-center justify-center gap-2 bg-[#0B1E36] hover:bg-[#071526] text-white text-xs font-bold px-6 py-2.5 rounded-xl transition duration-200 shadow-sm active:scale-95 whitespace-nowrap"
              >
                <span>ENTER ORGANIZATION</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </a>
            </div>
          </div>
        </Reveal>
      </DigiContainer>
    </DigiSection>
  );
}
