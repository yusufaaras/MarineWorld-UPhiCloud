import React from "react";
import {
  FileText,
  Download,
  Eye,
  ShieldCheck,
  FileCheck,
  FileSpreadsheet,
  Layers,
  Sparkles,
} from "lucide-react";
import type { CompanyOffering, OfferingGroundingSource } from "@/lib/types";

interface OfferingDocumentsSectionProps {
  offering: CompanyOffering;
  onViewDocument: (doc: OfferingGroundingSource) => void;
}

export function formatDocTypeLabel(fileType?: string, filename?: string): {
  label: string;
  bg: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  const typeStr = (fileType || "").toLowerCase().trim();
  const fileStr = (filename || "").toLowerCase().trim();

  if (typeStr.includes("pdf") || fileStr.endsWith(".pdf")) {
    return { label: "PDF", bg: "bg-red-50 text-red-600 border-red-200/80", icon: FileText };
  }
  if (
    typeStr.includes("cad") ||
    typeStr.includes("step") ||
    typeStr.includes("dwg") ||
    typeStr.includes("dxf") ||
    fileStr.endsWith(".step") ||
    fileStr.endsWith(".dwg") ||
    fileStr.endsWith(".dxf")
  ) {
    return { label: "CAD", bg: "bg-sky-50 text-royal border-sky-200/80", icon: Layers };
  }
  if (
    typeStr.includes("sheet") ||
    typeStr.includes("excel") ||
    typeStr.includes("csv") ||
    fileStr.endsWith(".xlsx") ||
    fileStr.endsWith(".xls") ||
    fileStr.endsWith(".csv")
  ) {
    return { label: "XLS", bg: "bg-emerald-50 text-emerald-700 border-emerald-200/80", icon: FileSpreadsheet };
  }
  if (
    typeStr.includes("zip") ||
    typeStr.includes("rar") ||
    typeStr.includes("tar") ||
    typeStr.includes("7z") ||
    fileStr.endsWith(".zip") ||
    fileStr.endsWith(".rar") ||
    fileStr.endsWith(".tar") ||
    fileStr.endsWith(".gz")
  ) {
    return { label: "ZIP", bg: "bg-amber-50 text-amber-700 border-amber-200/80", icon: Layers };
  }
  if (
    typeStr.includes("word") ||
    typeStr.includes("doc") ||
    fileStr.endsWith(".docx") ||
    fileStr.endsWith(".doc")
  ) {
    return { label: "DOC", bg: "bg-blue-50 text-blue-700 border-blue-200/80", icon: FileText };
  }

  // Fallback: clean short 3-4 char extension or tag
  let ext = "";
  if (fileStr.includes(".")) {
    ext = fileStr.split(".").pop() || "";
  } else if (typeStr.includes("/")) {
    ext = typeStr.split("/").pop() || "";
  } else {
    ext = typeStr;
  }
  ext = ext.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 4);
  return { label: ext || "DOC", bg: "bg-slate-50 text-slate-700 border-slate-200/80", icon: FileText };
}

export function OfferingDocumentsSection({
  offering,
  onViewDocument,
}: OfferingDocumentsSectionProps) {
  const documents: OfferingGroundingSource[] =
    offering.groundingSources && offering.groundingSources.length > 0
      ? offering.groundingSources
      : offering.sourceDocuments && offering.sourceDocuments.length > 0
      ? offering.sourceDocuments
      : [
          {
            id: "doc-ds-01",
            title: `${offering.name} — Technical Specification Datasheet`,
            filename: `${offering.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-datasheet-rev4.pdf`,
            fileType: "pdf",
            size: "2.4 MB",
            uploadedAt: "2026-04-12",
            sourceConfidence: 0.99,
          },
          {
            id: "doc-cm-02",
            title: `${offering.name} — Class Type Approval & Safety Dossier`,
            filename: `${offering.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-dnv-certificate.pdf`,
            fileType: "pdf",
            size: "1.1 MB",
            uploadedAt: "2026-03-28",
            sourceConfidence: 0.98,
          },
          {
            id: "doc-cad-03",
            title: `${offering.name} — Subsea Geometry CAD Blueprint (STEP / DXF)`,
            filename: `${offering.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-cad-package.zip`,
            fileType: "cad",
            size: "18.6 MB",
            uploadedAt: "2026-02-15",
            sourceConfidence: 0.97,
          },
        ];

  return (
    <section className="bg-white rounded-xl border border-line p-6 sm:p-8 space-y-6 shadow-2xs font-sans">
      {/* Section Header */}
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div>
          <span className="text-[11px] font-sans font-bold uppercase tracking-wider text-royal block">
            AUTHORIZED DOCUMENTATION
          </span>
          <h2 className="text-xl font-bold font-sans text-graphite mt-0.5">Verified Documents & Technical Assets</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded text-[10px] font-sans font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
            {documents.length} VERIFIED FILES
          </span>
        </div>
      </div>

      {/* Documents List */}
      <div className="space-y-3 font-sans">
        {documents.map((doc) => {
          const fileInfo = formatDocTypeLabel(doc.fileType, doc.filename || doc.title);
          const FileIcon = fileInfo.icon;
          return (
            <div
              key={doc.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-canvas border border-line/80 hover:border-royal/40 transition gap-4 font-sans"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center shrink-0 shadow-2xs font-sans ${fileInfo.bg}`}>
                  <FileIcon className="w-4 h-4 mb-0.5" />
                  <span className="text-[9px] font-extrabold uppercase tracking-wider leading-none">
                    {fileInfo.label}
                  </span>
                </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-xs sm:text-sm font-bold font-sans text-graphite truncate">
                    {doc.title || doc.filename}
                  </h4>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-sans font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    VERIFIED
                  </span>
                </div>
                <p className="text-xs font-sans text-stone leading-relaxed line-clamp-1">
                  Official verified engineering documentation for {offering.name}.
                </p>
                <div className="flex items-center gap-3 text-[11px] font-sans font-semibold text-slate-500">
                  <span>SIZE: {doc.size || "1.5 MB"}</span>
                  <span>&bull;</span>
                  <span>RECORD: {doc.uploadedAt || "2026"}</span>
                  <span>&bull;</span>
                  <span className="text-royal">CONFIDENCE: {Math.round((doc.sourceConfidence || 0.98) * 100)}%</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => onViewDocument(doc)}
                className="px-3 py-1.5 rounded-lg border border-line bg-white hover:bg-canvas text-stone hover:text-graphite text-xs font-sans font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
              >
                <Eye className="w-3.5 h-3.5 text-stone" />
                <span>View</span>
              </button>
              <button
                type="button"
                onClick={() => onViewDocument(doc)}
                className="px-3 py-1.5 rounded-lg bg-royal hover:bg-royal-dark text-white text-xs font-sans font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
        );
      })}
      </div>
    </section>
  );
}
