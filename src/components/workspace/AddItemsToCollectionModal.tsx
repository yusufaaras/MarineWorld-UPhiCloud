import React, { useState } from "react";
import {
  X,
  Search,
  Building2,
  Package,
  Layers,
  Check,
  Plus,
  CheckCircle2,
} from "lucide-react";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import {
  addItemToCollection,
  removeItemFromCollection,
} from "@/lib/services/personalWorkspaceService";
import type { PersonalCollection } from "@/lib/types";

export interface AddItemsToCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  collection: PersonalCollection;
  savedCompanies: Array<{ reference: any; entity: any; isAvailable: boolean }>;
  savedProducts: Array<{ reference: any; entity: any; isAvailable: boolean }>;
  savedServices: Array<{ reference: any; entity: any; isAvailable: boolean }>;
  onItemsUpdated: () => void;
}

export function AddItemsToCollectionModal({
  isOpen,
  onClose,
  collection,
  savedCompanies,
  savedProducts,
  savedServices,
  onItemsUpdated,
}: AddItemsToCollectionModalProps) {
  const [activeTab, setActiveTab] = useState<"companies" | "products" | "services">("companies");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const authSession = getCurrentAuthSession();

  const isItemInCollection = (type: "company" | "product" | "service", id: string) => {
    return collection.items.some(
      (i) => i.type.toLowerCase() === type.toLowerCase() && i.referenceId === id
    );
  };

  const handleToggleItem = async (
    type: "company" | "product" | "service",
    id: string,
    name: string,
    companyId?: string,
    businessId?: string
  ) => {
    if (!authSession.uid) return;
    setIsSubmitting(true);
    try {
      const existing = collection.items.find(
        (i) => i.type.toLowerCase() === type.toLowerCase() && i.referenceId === id
      );

      if (existing) {
        removeItemFromCollection(authSession.uid, collection.id, existing.id);
        setToastMessage(`Removed "${name}" from collection.`);
      } else {
        await addItemToCollection(authSession.uid, collection.id, {
          type,
          referenceId: id,
          companyId: companyId || id,
          businessId,
        });
        setToastMessage(`Added "${name}" to collection!`);
      }
      onItemsUpdated();
      setTimeout(() => setToastMessage(null), 2000);
    } catch (err: any) {
      setToastMessage(err?.message || "Failed to update item in collection.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCompanies = savedCompanies.filter(({ reference, entity }) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const name = (entity?.displayName || entity?.name || reference.companyId || "").toLowerCase();
    const city = (entity?.city || entity?.country || "").toLowerCase();
    return name.includes(q) || city.includes(q);
  });

  const filteredProducts = savedProducts.filter(({ reference, entity }) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const name = (entity?.name || reference.productId || "").toLowerCase();
    const cat = (entity?.category || "").toLowerCase();
    return name.includes(q) || cat.includes(q);
  });

  const filteredServices = savedServices.filter(({ reference, entity }) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const name = (entity?.name || reference.serviceId || "").toLowerCase();
    const cat = (entity?.category || "").toLowerCase();
    return name.includes(q) || cat.includes(q);
  });

  return (
    <div
      id="modal-add-items-to-collection-backdrop"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="modal-add-items-to-collection"
        className="bg-white border border-slate-200 rounded-3xl p-6 max-w-xl w-full shadow-2xl space-y-5 animate-in fade-in duration-200 flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900 tracking-tight">
              Add Items to &ldquo;{collection.name}&rdquo;
            </h3>
            <p className="text-xs text-slate-500">
              Pin items from your saved maritime portfolio into this collection.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 transition p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toast */}
        {toastMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Tab Selector & Search */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("companies")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "companies"
                  ? "bg-royal text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Companies ({savedCompanies.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "products"
                  ? "bg-royal text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Products ({savedProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("services")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "services"
                  ? "bg-royal text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Services ({savedServices.length})</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search saved ${activeTab}...`}
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-royal/50 shadow-2xs"
            />
          </div>
        </div>

        {/* Scrollable Items List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px]">
          {activeTab === "companies" && (
            filteredCompanies.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500">
                No saved companies found. Save companies from the directory to pin them here.
              </div>
            ) : (
              filteredCompanies.map(({ reference, entity }) => {
                const name = entity?.displayName || entity?.name || reference.companyId;
                const inCol = isItemInCollection("company", reference.companyId);
                return (
                  <div
                    key={reference.companyId}
                    onClick={() =>
                      handleToggleItem(
                        "company",
                        reference.companyId,
                        name,
                        reference.companyId,
                        reference.businessId
                      )
                    }
                    className={`p-3 rounded-2xl border transition flex items-center justify-between cursor-pointer group shadow-2xs ${
                      inCol
                        ? "bg-royal/5 border-royal/40"
                        : "bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4 text-royal" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-slate-900 group-hover:text-royal transition-colors truncate">
                          {name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {entity?.city || entity?.country || "Verified Marine Company"}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`w-6 h-6 rounded-lg flex items-center justify-center transition shrink-0 ${
                        inCol
                          ? "bg-royal text-white"
                          : "border border-slate-300 bg-white group-hover:border-slate-400"
                      }`}
                    >
                      {inCol && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </div>
                );
              })
            )
          )}

          {activeTab === "products" && (
            filteredProducts.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500">
                No saved products found.
              </div>
            ) : (
              filteredProducts.map(({ reference, entity }) => {
                const name = entity?.name || reference.productId;
                const inCol = isItemInCollection("product", reference.productId);
                return (
                  <div
                    key={reference.productId}
                    onClick={() =>
                      handleToggleItem(
                        "product",
                        reference.productId,
                        name,
                        reference.companyId,
                        reference.businessId
                      )
                    }
                    className={`p-3 rounded-2xl border transition flex items-center justify-between cursor-pointer group shadow-2xs ${
                      inCol
                        ? "bg-royal/5 border-royal/40"
                        : "bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                      <div className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4 text-sky-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-slate-900 group-hover:text-royal transition-colors truncate">
                          {name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {entity?.category || reference.companyId}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`w-6 h-6 rounded-lg flex items-center justify-center transition shrink-0 ${
                        inCol
                          ? "bg-royal text-white"
                          : "border border-slate-300 bg-white group-hover:border-slate-400"
                      }`}
                    >
                      {inCol && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </div>
                );
              })
            )
          )}

          {activeTab === "services" && (
            filteredServices.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500">
                No saved services found.
              </div>
            ) : (
              filteredServices.map(({ reference, entity }) => {
                const name = entity?.name || reference.serviceId;
                const inCol = isItemInCollection("service", reference.serviceId);
                return (
                  <div
                    key={reference.serviceId}
                    onClick={() =>
                      handleToggleItem(
                        "service",
                        reference.serviceId,
                        name,
                        reference.companyId,
                        reference.businessId
                      )
                    }
                    className={`p-3 rounded-2xl border transition flex items-center justify-between cursor-pointer group shadow-2xs ${
                      inCol
                        ? "bg-royal/5 border-royal/40"
                        : "bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4 text-emerald-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-slate-900 group-hover:text-royal transition-colors truncate">
                          {name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {entity?.category || reference.companyId}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`w-6 h-6 rounded-lg flex items-center justify-center transition shrink-0 ${
                        inCol
                          ? "bg-royal text-white"
                          : "border border-slate-300 bg-white group-hover:border-slate-400"
                      }`}
                    >
                      {inCol && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500 font-medium">
            {collection.items.length} items currently in collection
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-royal hover:bg-royal-dark text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
