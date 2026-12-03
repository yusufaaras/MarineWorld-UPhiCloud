import React, { useState, useRef } from "react";
import {
  Box,
  X,
  UploadCloud,
  FileText,
  Trash2,
  Check,
  Eye,
  Maximize2,
  ZoomIn,
  Move,
  Layers,
  Layout,
  Crosshair,
  Sliders,
  Compass,
  Search,
  MoreHorizontal,
  Info,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import type {
  CompanyOffering,
  TechnicalDrawingItem,
  DrawingTypeCode,
} from "@/lib/types";
import { uploadFileToStorage } from "@/lib/services/storageService";
import { saveCanonicalOffering, saveCanonicalOfferingAsync } from "@/lib/services/offeringEntityService";

export interface AddProductBlueprintModalProps {
  isOpen: boolean;
  offering: CompanyOffering;
  onClose: () => void;
  onSaved?: (updatedOffering: CompanyOffering) => void;
}

interface DrawingTypeOption {
  id: DrawingTypeCode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultCategory: string;
  defaultScale: string;
}

const DRAWING_TYPE_OPTIONS: DrawingTypeOption[] = [
  {
    id: "general_arrangement",
    label: "General Arrangement",
    icon: Layers,
    defaultCategory: "GENERAL ARRANGEMENT // MAIN LAYOUT",
    defaultScale: "1:25 Metric",
  },
  {
    id: "layout_plan",
    label: "Layout Plan",
    icon: Layout,
    defaultCategory: "PLAN & ARRANGEMENT // INTERIOR & COMPONENT LAYOUT",
    defaultScale: "1:25 Metric",
  },
  {
    id: "section_view",
    label: "Section View",
    icon: Crosshair,
    defaultCategory: "SECTION VIEW // INTERNAL CROSS-SECTION",
    defaultScale: "1:20 Metric",
  },
  {
    id: "side_view",
    label: "Side View",
    icon: Sliders,
    defaultCategory: "ELEVATION // SIDE PROFILE & PORT ELEVATION",
    defaultScale: "1:25 Metric",
  },
  {
    id: "top_view",
    label: "Top View",
    icon: Compass,
    defaultCategory: "PLAN VIEW // TOP OVERHEAD PROFILE",
    defaultScale: "1:25 Metric",
  },
  {
    id: "isometric_view",
    label: "Isometric View",
    icon: Box,
    defaultCategory: "3D CAD PROJECTION // ISOMETRIC AXONOMETRIC",
    defaultScale: "1:25 Metric",
  },
  {
    id: "detail_drawing",
    label: "Detail Drawing",
    icon: Search,
    defaultCategory: "DETAIL SPECIFICATION // COMPONENT & FLANGE ASSEMBLY",
    defaultScale: "1:10 Metric",
  },
  {
    id: "other",
    label: "Other",
    icon: MoreHorizontal,
    defaultCategory: "TECHNICAL SCHEMATICS // AUXILIARY & CERTIFICATES",
    defaultScale: "Reference Scale",
  },
];

export function AddProductBlueprintModal({
  isOpen,
  offering,
  onClose,
  onSaved,
}: AddProductBlueprintModalProps) {
  if (!isOpen) return null;

  const [selectedType, setSelectedType] = useState<DrawingTypeCode>("general_arrangement");
  const [drawingTitle, setDrawingTitle] = useState<string>("General Arrangement");
  const [customerNote, setCustomerNote] = useState<string>(
    "Overall layout showing main components and dimensions."
  );

  // File upload state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [uploadedFileSize, setUploadedFileSize] = useState<string>("");
  const [uploadedFileFormat, setUploadedFileFormat] = useState<string>("");
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Preview controls
  const [activePreviewTab, setActivePreviewTab] = useState<"view" | "fit" | "zoom" | "fullscreen">("view");
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // When selecting drawing type, update title if it matched previous default
  const handleSelectType = (typeId: DrawingTypeCode) => {
    setSelectedType(typeId);
    const opt = DRAWING_TYPE_OPTIONS.find((o) => o.id === typeId);
    if (opt) {
      setDrawingTitle(opt.label);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await processSelectedFile(files[0]);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const processSelectedFile = async (file: File) => {
    setErrorMsg(null);
    const ext = file.name.split(".").pop()?.toUpperCase() || "PDF";
    const validExts = ["PNG", "JPG", "JPEG", "SVG", "PDF", "CAD", "DWG"];
    if (!validExts.includes(ext)) {
      setErrorMsg("Supported file formats: PNG, JPG, SVG, PDF, CAD. Max 50 MB.");
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setErrorMsg("File size exceeds 50 MB limit.");
      return;
    }

    setUploadedFile(file);
    setUploadedFileName(file.name);
    setUploadedFileSize(`${(file.size / (1024 * 1024)).toFixed(1)} MB`);
    setUploadedFileFormat(ext);

    // Create local preview immediately for fast feedback
    const localUrl = URL.createObjectURL(file);
    setUploadedFileUrl(localUrl);

    // If title is just the type label, suggest filename base if helpful
    const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
    if (drawingTitle === "General Arrangement" && baseName) {
      setDrawingTitle(baseName.charAt(0).toUpperCase() + baseName.slice(1));
    }
  };

  const handleRemoveFile = () => {
    setUploadedFile(null);
    setUploadedFileUrl("");
    setUploadedFileName("");
    setUploadedFileSize("");
    setUploadedFileFormat("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSaveBlueprint = async () => {
    if (!drawingTitle.trim()) {
      setErrorMsg("Please enter a drawing title.");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      let finalFileUrl = uploadedFileUrl;
      let finalFileName = uploadedFileName || `${selectedType}.pdf`;
      let finalFileSize = uploadedFileSize || "2.4 MB";
      let finalFileFormat = uploadedFileFormat || "PDF";

      // If user provided a real File object, upload to Firebase Storage
      if (uploadedFile) {
        setIsUploading(true);
        try {
          const res = await uploadFileToStorage(uploadedFile, {
            companyId: offering.companyId,
            categoryFolder: "offerings",
            subFolder: offering.id,
            fileRole: "drawing",
          });
          finalFileUrl = res.url;
        } catch (uploadErr) {
          console.warn("Firebase Storage upload note, using object URL:", uploadErr);
          // Fallback to existing uploadedFileUrl or blob
        } finally {
          setIsUploading(false);
        }
      }

      // If no file uploaded, require the user to provide a valid technical drawing file
      if (!finalFileUrl) {
        setErrorMsg("Please upload a technical drawing or schematic file (PDF, PNG, JPG, or CAD).");
        setIsSaving(false);
        return;
      }

      const opt = DRAWING_TYPE_OPTIONS.find((o) => o.id === selectedType);

      const newDrawingItem: TechnicalDrawingItem = {
        id: `dwg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: selectedType,
        label: drawingTitle.trim(),
        category: opt?.defaultCategory || "TECHNICAL DRAWING",
        scale: opt?.defaultScale || "1:25 Metric",
        pageCount: totalPages || 1,
        fileFormat: finalFileFormat,
        fileName: finalFileName,
        fileSize: finalFileSize,
        fileUrl: finalFileUrl,
        previewImages: [finalFileUrl],
        description: customerNote.trim(),
      };

      const currentTb = offering.technicalBlueprint || {};
      const existingDrawings = currentTb.drawings || [];

      // Replace if same drawing type exists, otherwise append
      const updatedDrawings = existingDrawings.filter((d) => d.type !== selectedType);
      updatedDrawings.push(newDrawingItem);

      const updatedOffering: CompanyOffering = {
        ...offering,
        technicalBlueprint: {
          ...currentTb,
          enabled: true,
          drawings: updatedDrawings,
          verifiedDrawings: true,
          cadFileUrl: selectedType === "general_arrangement" ? (finalFileUrl || currentTb.cadFileUrl) : currentTb.cadFileUrl,
          cadFileName: selectedType === "general_arrangement" ? (finalFileName || currentTb.cadFileName) : currentTb.cadFileName,
          cadFileSize: selectedType === "general_arrangement" ? (finalFileSize || currentTb.cadFileSize) : currentTb.cadFileSize,
          cadFileType: selectedType === "general_arrangement" ? (finalFileFormat || currentTb.cadFileType) : currentTb.cadFileType,
        },
      };

      // Persist to Firestore / Canonical store
      const saveRes = await saveCanonicalOfferingAsync(updatedOffering);
      if (!saveRes.success) {
        throw new Error(saveRes.error || "Failed to save offering blueprint");
      }

      if (onSaved) {
        onSaved(saveRes.offering || updatedOffering);
      }
      onClose();
    } catch (err: any) {
      console.error("Save blueprint error:", err);
      setErrorMsg(err?.message || "Failed to save blueprint. Please try again.");
    } finally {
      setIsSaving(false);
      setIsUploading(false);
    }
  };

  // Preview source image: strictly user uploaded, no static fallbacks
  const displayPreviewUrl = uploadedFileUrl || "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-xs font-sans animate-fade-in"
    >
      <div className="relative w-full max-w-6xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* HEADER BAR */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4 shrink-0 bg-white">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-2xs">
                <Box className="w-3.5 h-3.5" />
              </div>
              <span className="text-[11px] font-mono font-bold tracking-wider text-slate-500 uppercase">
                3D BLUEPRINT
              </span>
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Add Product Blueprint
            </h2>
            <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
              Upload layout, plan or section drawings to present your product visually to customers.
              This works for all product types — vessels, equipment, machinery, systems and more.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Info Pill */}
            <div className="hidden md:flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50/60 border border-blue-100 text-slate-700 text-xs shadow-2xs max-w-xs">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="leading-tight text-[11px]">
                <strong className="font-semibold text-slate-800 block">Supported file formats: PNG, JPG, SVG, PDF</strong>
                <span className="text-slate-500">Use clear, high-resolution drawings for the best results.</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900 transition cursor-pointer shadow-2xs"
              title="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2-COLUMN MAIN BODY */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          {/* LEFT COLUMN: 4 STEPS FORM (6 cols) */}
          <div className="lg:col-span-6 p-6 overflow-y-auto space-y-6 scrollbar-thin">
            {/* STEP 1: Select Drawing Type */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                  1
                </span>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Select Drawing Type
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Choose the drawing type that best describes your file.
                  </p>
                </div>
              </div>

              {/* 8 Grid Options */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {DRAWING_TYPE_OPTIONS.map((opt) => {
                  const isSelected = selectedType === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectType(opt.id)}
                      className={`relative flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all cursor-pointer ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/80"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                      <Icon
                        className={`w-5 h-5 mb-1.5 ${
                          isSelected ? "text-blue-600" : "text-slate-500"
                        }`}
                      />
                      <span className="text-[11px] font-semibold leading-tight line-clamp-2">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2: Upload Drawing */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                  2
                </span>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Upload Drawing
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Upload your drawing file (image or PDF).
                  </p>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.svg,.pdf,.cad,.dwg"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="group border-2 border-dashed border-blue-200 rounded-xl p-6 bg-blue-50/20 hover:bg-blue-50/40 hover:border-blue-400 transition-all flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-2 shadow-2xs group-hover:scale-105 transition-transform">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div className="text-xs font-semibold text-slate-800">
                  <span>Drop your file here or </span>
                  <span className="text-blue-600 hover:underline">choose file</span>
                </div>
                <p className="text-[10.5px] text-slate-400 font-mono mt-1">
                  PNG, JPG, SVG, PDF • Max 50 MB
                </p>
              </div>

              {/* Uploaded File Item Preview Card */}
              {(uploadedFileName || uploadedFileUrl) && (
                <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-10 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      {uploadedFileFormat === "PDF" ? (
                        <FileText className="w-5 h-5 text-rose-500" />
                      ) : (
                        <img
                          src={displayPreviewUrl}
                          alt="Thumbnail preview"
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {uploadedFileName || "GA_Main.jpg"}
                      </div>
                      <div className="flex items-center gap-2 text-[10.5px] text-slate-500 font-mono mt-0.5">
                        <span>{uploadedFileFormat || "JPG"}</span>
                        <span>•</span>
                        <span>{uploadedFileSize || "2.4 MB"}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                          Uploaded
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* STEP 3: Drawing Title */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                    3
                  </span>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Drawing Title
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Give a clear name for this drawing. This will be shown to your customers.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {drawingTitle.length}/100
                </span>
              </div>

              <input
                type="text"
                maxLength={100}
                value={drawingTitle}
                onChange={(e) => setDrawingTitle(e.target.value)}
                placeholder="e.g. General Arrangement"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-1 focus:ring-blue-600 shadow-2xs"
              />
            </div>

            {/* STEP 4: Customer Note (Optional) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                    4
                  </span>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Customer Note <span className="text-slate-400 font-normal">(Optional)</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Add a short note to help customers understand this drawing.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {customerNote.length}/500
                </span>
              </div>

              <textarea
                rows={2}
                maxLength={500}
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="Overall layout showing main components and dimensions."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-1 focus:ring-blue-600 shadow-2xs resize-none"
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: DRAWING PREVIEW (6 cols) */}
          <div className="lg:col-span-6 p-6 flex flex-col bg-slate-50/40 min-h-[360px] overflow-hidden">
            {/* Preview Header & Toolbar */}
            <div className="flex items-center justify-between gap-4 pb-3 shrink-0">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Eye className="w-4 h-4 text-blue-600" />
                  <span>Drawing Preview</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  This is how the drawing will appear on the product page.
                </p>
              </div>

              {/* Page Counter */}
              <div className="flex items-center gap-2 text-xs font-mono text-slate-600 bg-white border border-slate-200 px-2 py-1 rounded-lg shadow-2xs shrink-0">
                <span className="font-bold text-slate-900">
                  {currentPage} / {totalPages}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-0.5 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-slate-600 cursor-pointer"
                  >
                    &lt;
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-0.5 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-slate-600 cursor-pointer"
                  >
                    &gt;
                  </button>
                </div>
              </div>
            </div>

            {/* Toolbar Buttons: View / Fit / Zoom / Fullscreen */}
            <div className="flex items-center gap-1.5 pb-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActivePreviewTab("view");
                  setZoomLevel(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activePreviewTab === "view"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActivePreviewTab("fit");
                  setZoomLevel(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activePreviewTab === "fit"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs"
                }`}
              >
                <Move className="w-3.5 h-3.5" />
                <span>Fit</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActivePreviewTab("zoom");
                  setZoomLevel((z) => (z >= 1.75 ? 1 : z + 0.35));
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activePreviewTab === "zoom"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs"
                }`}
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Zoom {zoomLevel > 1 ? `(${Math.round(zoomLevel * 100)}%)` : ""}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs transition cursor-pointer ml-auto"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </button>
            </div>

            {/* Drawing Preview Canvas */}
            <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-center overflow-hidden relative shadow-2xs min-h-[300px]">
              {/* Technical Schematic Grid Background */}
              <div
                className="absolute inset-0 pointer-events-none opacity-25"
                style={{
                  backgroundImage: `
                    linear-gradient(to right, #e2e8f0 1px, transparent 1px),
                    linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)
                  `,
                  backgroundSize: "24px 24px",
                }}
              />

              <div
                className="relative z-10 w-full h-full flex items-center justify-center transition-transform duration-200"
                style={{ transform: `scale(${zoomLevel})` }}
              >
                {displayPreviewUrl ? (
                  <img
                    src={displayPreviewUrl}
                    alt={drawingTitle || "Drawing Preview"}
                    className="max-h-[380px] w-auto max-w-full object-contain select-none drop-shadow-xs"
                  />
                ) : (
                  <div className="text-center space-y-2 text-slate-400">
                    <Box className="w-12 h-12 mx-auto stroke-1" />
                    <p className="text-xs">No drawing selected</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* FOOTER BAR */}
        <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving || isUploading}
            className="px-5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSaveBlueprint}
            disabled={isSaving || isUploading}
            className="inline-flex items-center gap-2 px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider transition shadow-md hover:shadow-lg cursor-pointer disabled:opacity-50"
          >
            {isSaving || isUploading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Add Blueprint</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
