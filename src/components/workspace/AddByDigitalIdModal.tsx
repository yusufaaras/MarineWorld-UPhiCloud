import React, { useState } from "react";
import { X, Link2, ShieldCheck, Package, Building2, CheckCircle2, AlertCircle, Loader2, ArrowRight } from "lucide-react";
import {
  resolveEntityByDigitalIdAsync,
  getOfferingDigitalId,
  isPassiveOffering,
  type ResolvedDigitalIdEntity,
} from "@/lib/services/offeringEntityService";
import {
  saveProductReference,
  saveServiceReference,
  saveCompanyReference,
} from "@/lib/services/personalWorkspaceService";

interface AddByDigitalIdModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onAdded?: (addedType: "product" | "service" | "company", name: string) => void;
}

export const AddByDigitalIdModal: React.FC<AddByDigitalIdModalProps> = ({
  isOpen,
  onClose,
  userId,
  onAdded,
}) => {
  const [inputValue, setInputValue] = useState("");
  const [isResolving, setIsResolving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<ResolvedDigitalIdEntity | null>(null);
  const [addedSuccess, setAddedSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleResolve = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned) {
      setError("Please paste an Inventory URL or Digital ID (e.g. MW-ID-482913).");
      return;
    }

    setError(null);
    setAddedSuccess(null);
    setResolved(null);
    setIsResolving(true);

    try {
      const res = await resolveEntityByDigitalIdAsync(cleaned);
      if (!res) {
        setError("No matching product, service, or company was found for this URL or Digital ID.");
      } else {
        setResolved(res);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to resolve URL or Digital ID.");
    } finally {
      setIsResolving(false);
    }
  };

  const handleAddToShowroom = async () => {
    if (!resolved || !userId) return;
    setIsSaving(true);
    setError(null);

    try {
      if (resolved.kind === "OFFERING") {
        const { offering, parentCompany } = resolved.resolved;
        const isService = offering.type === "service";
        if (isService) {
          await saveServiceReference(userId, offering.id, parentCompany.id, (parentCompany as any).businessId);
          setAddedSuccess(`"${offering.name}" added to your Showroom (My Services).`);
          onAdded?.("service", offering.name);
        } else {
          await saveProductReference(userId, offering.id, parentCompany.id, (parentCompany as any).businessId);
          setAddedSuccess(`"${offering.name}" added to your Showroom (My Products).`);
          onAdded?.("product", offering.name);
        }
      } else {
        const comp = resolved.company;
        const compName = (comp as any).displayName || (comp as any).name || (comp as any).legalName || comp.id;
        await saveCompanyReference(userId, comp.id, (comp as any).businessId);
        setAddedSuccess(`"${compName}" added to your Showroom (My Companies).`);
        onAdded?.("company", compName);
      }

      setTimeout(() => {
        setInputValue("");
        setResolved(null);
        setAddedSuccess(null);
        onClose();
      }, 1100);
    } catch (err: any) {
      setError(err?.message || "Failed to add item to your showroom.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0f356c] border border-blue-100 flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Add to My Showroom by URL or Digital ID
              </h3>
              <p className="text-xs text-slate-500">
                Paste an Inventory URL or Digital ID (e.g. /digital-id/mw-857942-x9k2p)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <form onSubmit={handleResolve} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Inventory URL or Digital ID
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="https://marineworld.city/digital-id/mw-857942-x9k2p or mw-857942-x9k2p"
                  className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#0f356c] font-mono"
                />
                <button
                  type="submit"
                  disabled={isResolving || !inputValue.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  {isResolving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Checking...</span>
                    </>
                  ) : (
                    <>
                      <span>Lookup</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {addedSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{addedSuccess}</span>
            </div>
          )}

          {/* Resolved Entity Preview */}
          {resolved && (
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
              {resolved.kind === "OFFERING" ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-[#0f356c]">
                        <Package className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {getOfferingDigitalId(resolved.resolved.offering)}
                          </span>
                          {isPassiveOffering(resolved.resolved.offering) && (
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">
                              INVENTORY URL
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-extrabold text-slate-900 mt-1 truncate">
                          {resolved.resolved.offering.name}
                        </h4>
                        <p className="text-xs text-slate-600 truncate">
                          {(resolved.resolved.parentCompany as any).displayName ||
                            (resolved.resolved.parentCompany as any).name ||
                            resolved.resolved.parentCompany.id}
                          {resolved.resolved.offering.category ? ` · ${resolved.resolved.offering.category}` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-[#0f356c]">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{resolved.digitalId}</span>
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900 mt-1 truncate">
                      {(resolved.company as any).displayName || (resolved.company as any).name || resolved.company.id}
                    </h4>
                    <p className="text-xs text-slate-600">Verified Maritime Company</p>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isSaving}
                onClick={handleAddToShowroom}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] disabled:opacity-50 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Adding to My Showroom...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Add to My Showroom</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
