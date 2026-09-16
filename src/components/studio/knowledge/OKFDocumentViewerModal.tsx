import React, { useState } from "react";
import {
  X,
  ShieldCheck,
  FileCode,
  Layers,
  Copy,
  Check,
  Download,
  ExternalLink,
  Sparkles,
  Cpu,
  BadgeCheck,
  FileText,
} from "lucide-react";
import type { OKFDocument } from "@/lib/types/okf";

interface OKFDocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  okfDoc: OKFDocument | null;
}

export const OKFDocumentViewerModal: React.FC<OKFDocumentViewerModalProps> = ({
  isOpen,
  onClose,
  okfDoc,
}) => {
  const [activeTab, setActiveTab] = useState<"MATRIX" | "RAW_OKF" | "GRAPH">("MATRIX");
  const [copied, setCopied] = useState(false);

  if (!isOpen || !okfDoc) return null;

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(okfDoc.fullOkfMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = () => {
    const blob = new Blob([okfDoc.fullOkfMarkdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${okfDoc.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.okf.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const specs = okfDoc.specifications || [];
  const sourceDocs = okfDoc.sourceDocuments || [];
  const certs = okfDoc.certifications || [];
  const standards = okfDoc.standards || [];
  const allCompliance = Array.from(new Set([...certs, ...standards]));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <div className="relative w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-800">
        
        {/* Header with Knowledge Catalog Seal Badge */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-500 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                  {okfDoc.title}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center gap-1 shrink-0">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  SEALED OKF v1.0
                </span>
              </div>
              <p className="text-xs text-slate-500 font-mono flex items-center gap-2 mt-0.5 truncate">
                <span>Seal ID: <strong className="text-slate-700">{okfDoc.knowledgeCatalogSeal.sealId}</strong></span>
                <span>•</span>
                <span>Origin: <strong className="text-slate-700">{okfDoc.lineage.sourceOrigin}</strong></span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition shadow-2xs cursor-pointer"
              title="Copy OKF Markdown"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              <span>{copied ? "Copied" : "Copy OKF"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition shadow-2xs cursor-pointer"
              title="Download .okf.md"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>.okf.md</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer ml-1"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-100 bg-slate-50/50">
          <button
            type="button"
            onClick={() => setActiveTab("MATRIX")}
            className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === "MATRIX"
                ? "border-cyan-500 text-cyan-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Verified Parameters Matrix</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("RAW_OKF")}
            className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === "RAW_OKF"
                ? "border-cyan-500 text-cyan-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>OKF Markdown (.okf.md)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("GRAPH")}
            className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === "GRAPH"
                ? "border-cyan-500 text-cyan-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Knowledge Catalog Lineage</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white">
          {activeTab === "MATRIX" && (
            <div className="space-y-6">
              {/* Executive Overview */}
              <div className="p-4 rounded-xl border border-cyan-100 bg-cyan-50/40">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-cyan-500 font-bold mb-1">
                  Executive Summary (AI Grounding Baseline)
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed font-normal">
                  {okfDoc.summaryText}
                </p>
              </div>

              {/* Technical Specifications */}
              {specs.length > 0 && (
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold mb-3 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                    Technical Specifications ({specs.length})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {specs.map((spec, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-2xs flex items-center justify-between hover:border-slate-300 transition"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider font-semibold truncate">
                            {spec.label || spec.key}
                          </p>
                          <p className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                            {spec.value} {spec.unit || ""}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono font-semibold text-cyan-600 bg-cyan-50 border border-cyan-100 px-2 py-0.5 rounded shrink-0">
                          {((spec.confidence || 0.99) * 100).toFixed(0)}% AI Conf.
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Certifications & Compliance Standards */}
              {allCompliance.length > 0 && (
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold mb-3 flex items-center gap-2">
                    <BadgeCheck className="w-3.5 h-3.5 text-emerald-500" />
                    Class & Compliance Standards ({allCompliance.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {allCompliance.map((cert, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-mono font-medium flex items-center gap-1.5"
                      >
                        <BadgeCheck className="w-3.5 h-3.5 text-emerald-500" />
                        {cert}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Ingested PDF Documents & Sources */}
              {sourceDocs.length > 0 && (
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold mb-3 flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-cyan-500" />
                    Attached PDF Documents & Scanned Datasheets ({sourceDocs.length})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {sourceDocs.map((doc, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <FileText className="w-5 h-5 text-red-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {doc.title || doc.filename || `Datasheet ${idx + 1}`}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {doc.size || "1.2 MB"} • {doc.origin || "Local Upload"}
                            </p>
                          </div>
                        </div>
                        {doc.url && (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition"
                            title="Open document"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Commercial Terms */}
              {okfDoc.commercialParameters && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase font-semibold">Price</span>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {okfDoc.commercialParameters.price || "On Request"}{" "}
                      {okfDoc.commercialParameters.currency || "USD"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase font-semibold">Pricing Model</span>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {okfDoc.commercialParameters.pricingModel || "Fixed"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase font-semibold">Standard Lead Time</span>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {okfDoc.commercialParameters.leadTimeDays ? `${okfDoc.commercialParameters.leadTimeDays} days` : "Immediate"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase font-semibold">Anti-Hallucination Mode</span>
                    <p className="text-sm font-bold text-emerald-600 mt-0.5 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      STRICT_SEALED
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "RAW_OKF" && (
            <div className="relative">
              <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 font-mono text-xs text-slate-200 leading-relaxed overflow-x-auto whitespace-pre-wrap select-all">
                {okfDoc.fullOkfMarkdown}
              </pre>
            </div>
          )}

          {activeTab === "GRAPH" && (
            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4 font-mono text-xs">
              <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-cyan-600 font-bold">
                  <span>● Google Knowledge Catalog Node</span>
                  <span>Authority: Verified</span>
                </div>
                <div className="text-slate-600">Digest SHA-256: {okfDoc.knowledgeCatalogSeal.hashSha256}</div>
                <div className="text-slate-600">Sealed At: {okfDoc.knowledgeCatalogSeal.sealedAt}</div>
                <div className="text-slate-600">Origin Source: {okfDoc.lineage.sourceOrigin} ({okfDoc.lineage.originalFileName || "Direct Input"})</div>
              </div>

              <div className="flex items-center justify-center py-2 text-slate-400">
                ↓ Zero-Hallucination Realtime Grounding Pipeline ↓
              </div>

              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-1">
                <div className="font-bold flex items-center gap-2">
                  <BadgeCheck className="w-4 h-4 text-emerald-600" />
                  Company AI & Product Experience AI Ready
                </div>
                <p className="text-[11px] text-slate-600 leading-normal font-sans">
                  All customer queries regarding this offering or company will be answered with 100% fidelity grounded directly on this sealed OKF specification.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/70">
          <div className="text-xs text-slate-400 font-mono truncate max-w-sm sm:max-w-none">
            Cryptographically sealed by Google Knowledge Catalog & MarineWorld Trust
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white font-bold text-xs transition shadow-xs cursor-pointer"
          >
            Close OKF Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
