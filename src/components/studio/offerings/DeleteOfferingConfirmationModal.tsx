import React, { useEffect, useState } from "react";
import { Trash2, AlertTriangle, X, Loader2 } from "lucide-react";

export interface DeleteOfferingConfirmationModalProps {
  isOpen: boolean;
  offeringName?: string;
  offeringType?: "product" | "service" | "capability" | string;
  offeringCode?: string;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

export const DeleteOfferingConfirmationModal: React.FC<DeleteOfferingConfirmationModalProps> = ({
  isOpen,
  offeringName = "this offering",
  offeringType = "offering",
  offeringCode,
  onClose,
  onConfirm,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    try {
      setIsDeleting(true);
      await onConfirm();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      id="delete-offering-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
    >
      <div
        id="delete-offering-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-offering-title"
        className="relative w-full max-w-md bg-white border border-rose-200/80 rounded-2xl p-6 sm:p-7 text-center space-y-5 shadow-2xl animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          id="btn-close-delete-modal"
          onClick={onClose}
          disabled={isDeleting}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Warning Icon Badge */}
        <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-inner">
          <Trash2 className="w-7 h-7" />
        </div>

        {/* Modal Header */}
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-mono text-[10px] font-bold uppercase tracking-wider">
            <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
            <span>Permanent Deletion</span>
          </span>

          <h2
            id="delete-offering-title"
            className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight"
          >
            Are you sure you want to delete this {offeringType}?
          </h2>

          <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
            This will permanently remove the offering, including all associated photos, documents, and technical specifications from the network.
          </p>
        </div>

        {/* Target Offering Card Preview */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-left space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-600">
              {offeringType.toUpperCase()}
            </span>
            {offeringCode && (
              <span className="text-[10px] font-mono text-slate-400 font-semibold">
                {offeringCode}
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-slate-800 line-clamp-2">
            {offeringName}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
          <button
            type="button"
            id="btn-cancel-delete"
            onClick={onClose}
            disabled={isDeleting}
            className="w-full sm:flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-50 order-2 sm:order-1"
          >
            Cancel
          </button>

          <button
            type="button"
            id="btn-confirm-delete"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-bold text-xs uppercase tracking-wider transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 order-1 sm:order-2"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                <span>Delete Permanently</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
