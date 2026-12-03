import React, { useState, useMemo } from "react";
import {
  Maximize2,
  ShieldCheck,
  Camera,
  Layers,
} from "lucide-react";
import { type CompanyOffering, type OfferingMediaItem, hasActiveBlueprint } from "@/lib/types";
import { TechnicalBlueprint3DViewer } from "./TechnicalBlueprint3DViewer";

interface OfferingMediaHeroProps {
  offering: CompanyOffering;
  onOpenLightbox: (media: OfferingMediaItem) => void;
}

export function OfferingMediaHero({ offering, onOpenLightbox }: OfferingMediaHeroProps) {
  const canShowBlueprint = hasActiveBlueprint(offering);
  const [activeTab, setActiveTab] = useState<"media" | "blueprint">("media");
  const [selectedMediaIndex, setSelectedMediaIndex] = useState(0);

  const rawMediaList: OfferingMediaItem[] =
    offering.mediaReferences && offering.mediaReferences.length > 0
      ? offering.mediaReferences
      : offering.media && offering.media.length > 0
      ? offering.media
      : [
          {
            id: "m-default-1",
            url:
              offering.type === "product"
                ? "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1400&q=80"
                : "https://images.unsplash.com/photo-1505705694340-019e1e335916?auto=format&fit=crop&w=1400&q=80",
            title: `${offering.name} — Operational Marine Unit`,
            type: "cover",
            isCover: true,
          },
        ];

  // Filter pure operational imagery for the media tab and bottom thumbnail strip
  const operationalMediaList = useMemo(() => {
    const filtered = rawMediaList.filter((m) => {
      const isDrawing =
        m.type === "drawing" ||
        (m as any).type === "technical_drawing" ||
        m.title?.toLowerCase().includes("cad") ||
        m.title?.toLowerCase().includes("drawing") ||
        m.title?.toLowerCase().includes("blueprint");
      return !isDrawing;
    });
    return filtered.length > 0 ? filtered : rawMediaList;
  }, [rawMediaList]);

  const currentMedia = operationalMediaList[selectedMediaIndex] || operationalMediaList[0] || rawMediaList[0];

  return (
    <section className="bg-white rounded-xl border border-line overflow-hidden shadow-2xs font-sans">
      {/* Top Media Bar */}
      <div className="p-2.5 sm:p-4 border-b border-line bg-canvas flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-line bg-white p-0.5 sm:p-1 shadow-2xs text-[11px] sm:text-xs font-sans font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab("media")}
              className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-md transition cursor-pointer flex items-center gap-1 sm:gap-1.5 ${
                activeTab === "media"
                  ? "bg-slate-900 text-white font-bold"
                  : "text-stone hover:text-graphite hover:bg-canvas"
              }`}
            >
              <Camera className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>Visuals ({operationalMediaList.length})</span>
            </button>

            {canShowBlueprint && (
              <button
                type="button"
                onClick={() => setActiveTab("blueprint")}
                className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-md transition cursor-pointer flex items-center gap-1 sm:gap-1.5 ${
                  activeTab === "blueprint"
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-stone hover:text-graphite hover:bg-canvas"
                }`}
              >
                <Layers className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Technical Blueprint / Schematics</span>
                <span className="sm:hidden">Blueprint</span>
                <span className="ml-0.5 sm:ml-1 px-1 sm:px-1.5 py-0.5 text-[8.5px] sm:text-[9px] rounded font-sans font-bold bg-cyan-100 text-cyan-800 uppercase">
                  3D CAD
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wider text-stone">
          <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded border border-emerald-200">
            <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            <span className="hidden sm:inline">VERIFIED HARDWARE RECORD</span>
            <span className="sm:hidden">VERIFIED RECORD</span>
          </span>
          {activeTab === "media" && (
            <button
              type="button"
              onClick={() => onOpenLightbox(currentMedia)}
              className="p-1 sm:p-1.5 rounded-lg border border-line bg-white text-stone hover:text-royal hover:border-royal transition cursor-pointer"
              title="Expand Full Resolution Visual"
            >
              <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main View Area */}
      <div
        onClick={() => activeTab === "media" && onOpenLightbox(currentMedia)}
        className={`relative ${
          activeTab === "blueprint"
            ? "bg-slate-50 min-h-[440px] sm:min-h-[660px] h-auto"
            : "bg-slate-100 aspect-[16/10] sm:aspect-[21/9] min-h-[220px] sm:min-h-[380px] max-h-[540px]"
        } flex items-center justify-center overflow-hidden group ${
          activeTab === "media" ? "cursor-pointer" : ""
        }`}
        title={activeTab === "media" ? "Click to enlarge image" : undefined}
      >
        {activeTab === "media" ? (
          <img
            src={currentMedia.url}
            alt={currentMedia.title || offering.name}
            className="w-full h-full object-cover transition duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          /* Spacious 3D Technical Blueprint / Schematics Visualizer */
          <TechnicalBlueprint3DViewer
            offering={offering}
            onOpenLightbox={onOpenLightbox}
          />
        )}
      </div>

      {/* Gallery Selector: ONLY for operational images, never rendered under blueprint view */}
      {activeTab === "media" && operationalMediaList.length > 1 && (
        <div className="p-3 bg-canvas border-t border-line flex items-center gap-3 overflow-x-auto">
          {operationalMediaList.map((m, idx) => {
            return (
              <button
                key={m.id || idx}
                type="button"
                onClick={() => setSelectedMediaIndex(idx)}
                className={`relative h-14 w-20 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                  selectedMediaIndex === idx
                    ? "border-royal ring-2 ring-royal/20"
                    : "border-line opacity-70 hover:opacity-100"
                }`}
                title={m.title || "Operational Image"}
              >
                <img src={m.url} alt="" className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
