import React from "react";
import type { SectorConfig } from "@/lib/types";
import { DigiContainer, DigiSection, Reveal } from "@/components/digione/primitives";
import {
  User,
  Handshake,
  Box,
  Share2,
  BarChart3,
  Building2,
  LayoutGrid,
  MessageSquare,
  FileText,
  Star,
  ArrowRight,
} from "lucide-react";

/**
 * 04 / U-COMMERCE (Business Commerce)
 * Direct Business. End to End.
 */
export function SectorCommerce({ config }: { config?: SectorConfig }) {
  const cards = [
    {
      id: "01",
      icon: User,
      title: "U-COMMERCE",
      subtitle: "One Space. One Customer.",
      description:
        "Create a dedicated digital business space for every customer, project or relationship.",
    },
    {
      id: "02",
      icon: Handshake,
      title: "CUSTOMER SPACE",
      subtitle: "A Direct Relationship",
      description:
        "The company connects directly with its customer through a private, personalized digital environment.",
      extra: "Company ↔ Customer",
    },
    {
      id: "03",
      icon: Box,
      title: "CREATOR SHOWROOM",
      subtitle: "Every Product. Its Own Showroom.",
      description:
        "Every selected product can become a rich interactive showroom with AI, specifications, media, documents and commercial information.",
    },
    {
      id: "04",
      icon: Share2,
      title: "CONNECT",
      subtitle: "Everything Stays Connected.",
      description:
        "Customer, company, product, communication, requests and commercial activity remain connected in one environment.",
    },
    {
      id: "05",
      icon: BarChart3,
      title: "COMMERCE",
      subtitle: "From Relationship to Commerce.",
      description:
        "Move directly from interaction to Request, RFQ, Offer and Commerce — without leaving the customer space.",
    },
  ];

  const workflowSteps = [
    {
      icon: Building2,
      title: "COMPANY",
      subtitle: "Create & Manage",
    },
    {
      icon: User,
      title: "CUSTOMER",
      subtitle: "Dedicated Relationship",
    },
    {
      icon: Box,
      title: "CUSTOMER-SPECIFIC SPACE",
      subtitle: "Your Business Environment",
    },
    {
      icon: LayoutGrid,
      title: "CREATOR SHOWROOM",
      subtitle: "Products & Services",
    },
    {
      icon: MessageSquare,
      title: "AI · COMMUNICATION · REQUEST",
      subtitle: "Ask · Discuss · Request",
    },
    {
      icon: FileText,
      title: "RFQ · OFFER",
      subtitle: "Request · Respond · Negotiate",
    },
    {
      icon: BarChart3,
      title: "DIRECT COMMERCE",
      subtitle: "Trade · Collaborate · Continue",
    },
  ];

  return (
    <DigiSection id="commerce" className="bg-canvas border-y border-line py-16 md:py-24 relative">
      {/* Anchor alias to maintain backwards compatibility with existing #network links */}
      <div id="network" className="absolute -top-24 left-0 pointer-events-none" aria-hidden="true" />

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
                  BUSINESS COMMERCE
                </span>
                <span className="font-mono text-[11px] font-bold tracking-widest text-blue-500 uppercase">
                  04 / U-COMMERCE
                </span>
              </div>

              {/* Title */}
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-graphite uppercase mt-4">
                DIRECT BUSINESS. END TO END.
              </h2>

              {/* Description */}
              <div className="mt-4 text-slate-600 text-sm md:text-[15px] leading-relaxed max-w-[700px] space-y-1">
                <p>
                  U-Commerce creates a direct, end-to-end digital relationship between companies and their customers.
                </p>
                <p>
                  Each customer gets a dedicated business space where products, services, AI, communication and commerce come together — without intermediaries, advertising or friction.
                </p>
              </div>
            </div>

            {/* Right Callout */}
            <div className="border-l-2 border-slate-200/90 pl-5 py-1 text-left shrink-0">
              <p className="text-xs font-black tracking-wider text-graphite uppercase leading-tight">
                NO INTERMEDIARY.<br />
                JUST REAL BUSINESS.
              </p>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                Direct. Secure. Connected.<br />
                For every customer.<br />
                Across the world.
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

                      {/* Extra bottom tag if present (e.g. Card 02) */}
                      {card.extra && (
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-semibold text-slate-600">
                          <span>{card.extra}</span>
                        </div>
                      )}
                    </div>

                    {/* Connector Arrow for Desktop (between cards) */}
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
            THE U-COMMERCE MODEL WORKFLOW STRIP
            ============================================================ */}
        <Reveal delay={150}>
          <div className="mt-5 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
            {/* Badge / Label */}
            <div className="text-[11px] font-extrabold tracking-wider text-blue-600 uppercase mb-4">
              THE U-COMMERCE MODEL
            </div>

            {/* Steps Container */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-2 overflow-x-auto pb-2 scrollbar-none">
              {workflowSteps.map((step, idx) => {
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
                    {idx < workflowSteps.length - 1 && (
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
            BOTTOM SUMMARY & DIRECT RELATIONSHIPS CONTAINER
            ============================================================ */}
        <Reveal delay={200}>
          <div className="mt-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left Box (Cols 1 - 6) */}
            <div className="lg:col-span-6 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
                <Star className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs sm:text-[13px] font-black text-graphite uppercase tracking-tight">
                  ONE COMPANY. MANY CUSTOMERS. DIRECT RELATIONSHIPS.
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Every customer gets a dedicated digital space connected directly to the company.
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Every product can become its own interactive showroom. Every relationship can continue from discovery to commerce — end to end.
                </p>
                <p className="text-xs sm:text-[13px] font-bold text-blue-600 pt-0.5">
                  No intermediary. No fragmented journey. One direct business relationship.
                </p>
              </div>
            </div>

            {/* Middle Box (Cols 7 - 9) */}
            <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6 space-y-1">
              <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block">
                U-COMMERCE
              </span>
              <h5 className="text-xs font-bold text-graphite leading-tight">
                The Digital Space Between Company and Customer
              </h5>
              <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5">
                A private, personalized and always-connected environment where the company presents, the customer engages, AI assists and business happens directly.
              </p>
            </div>

            {/* Right Box (Cols 10 - 12) */}
            <div className="lg:col-span-3">
              <div className="bg-[#0B1E36] rounded-xl p-4 text-center text-white flex flex-col justify-center items-center h-full min-h-[95px] shadow-sm">
                <p className="text-xs font-extrabold tracking-widest text-white uppercase">
                  24/7 · GLOBAL
                </p>
                <p className="text-xs font-extrabold tracking-widest text-white uppercase mt-1">
                  MULTILINGUAL
                </p>
                <p className="text-xs font-extrabold tracking-widest text-sky-400 uppercase mt-1">
                  DIRECT · END-TO-END
                </p>
              </div>
            </div>
          </div>
        </Reveal>
      </DigiContainer>
    </DigiSection>
  );
}
