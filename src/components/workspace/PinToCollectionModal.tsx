import React, { useState, useEffect } from "react";
import {
  Bookmark,
  Plus,
  Check,
  FolderPlus,
  X,
  Building2,
  Package,
  Layers,
  Sparkles,
  Search,
  CheckCircle2,
} from "lucide-react";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import {
  getUserCollections,
  createCollection,
  addItemToCollection,
  removeItemFromCollection,
  subscribeToPersonalWorkspace,
} from "@/lib/services/personalWorkspaceService";
import type { PersonalCollection } from "@/lib/types";
import { GuestSavePromptModal } from "@/components/foundation/GuestSavePromptModal";

export interface PinItemTarget {
  type: "company" | "product" | "service";
  id: string;
  name: string;
  companyId?: string;
  businessId?: string;
  image?: string;
}

export interface PinToCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: PinItemTarget[];
  initialCreateMode?: boolean;
  onSuccess?: (collectionId: string, collectionName: string) => void;
}

export function PinToCollectionModal({
  isOpen,
  onClose,
  items,
  initialCreateMode = false,
  onSuccess,
}: PinToCollectionModalProps) {
  const [authSession, setAuthSession] = useState(() => getCurrentAuthSession());
  const [collections, setCollections] = useState<PersonalCollection[]>([]);
  const [isCreating, setIsCreating] = useState(initialCreateMode);
  const [newColName, setNewColName] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = () => {
    const session = getCurrentAuthSession();
    setAuthSession(session);
    if (session.uid) {
      setCollections(getUserCollections(session.uid));
    } else {
      setCollections([]);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      setIsCreating(initialCreateMode);
      setErrorMessage(null);
      setSuccessMessage(null);
      setNewColName("");
      setNewColDesc("");
      setSearchQuery("");
    }
  }, [isOpen, initialCreateMode]);

  useEffect(() => {
    const unsubscribe = subscribeToPersonalWorkspace(() => {
      loadData();
    });
    return () => unsubscribe();
  }, []);

  if (!isOpen) return null;

  if (!authSession.uid) {
    return (
      <GuestSavePromptModal
        isOpen={isOpen}
        onClose={onClose}
        entityType={items[0]?.type || "company"}
      />
    );
  }

  const isSingle = items.length === 1;
  const singleItem = items[0];

  const handleToggleSingleItem = async (col: PersonalCollection) => {
    if (!authSession.uid || !singleItem) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const existing = col.items.find(
        (i) =>
          i.type.toLowerCase() === singleItem.type.toLowerCase() &&
          i.referenceId === singleItem.id
      );

      if (existing) {
        removeItemFromCollection(authSession.uid, col.id, existing.id);
        setSuccessMessage(`"${singleItem.name}" removed from ${col.name}.`);
      } else {
        await addItemToCollection(authSession.uid, col.id, {
          type: singleItem.type,
          referenceId: singleItem.id,
          companyId: singleItem.companyId || singleItem.id,
          businessId: singleItem.businessId,
        });
        setSuccessMessage(`"${singleItem.name}" pinned to ${col.name}!`);
        onSuccess?.(col.id, col.name);
      }
      loadData();
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to update collection");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBatchPinToCollection = async (col: PersonalCollection) => {
    if (!authSession.uid || items.length === 0) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      let addedCount = 0;
      for (const item of items) {
        const alreadyIn = col.items.some(
          (i) =>
            i.type.toLowerCase() === item.type.toLowerCase() &&
            i.referenceId === item.id
        );
        if (!alreadyIn) {
          await addItemToCollection(authSession.uid, col.id, {
            type: item.type,
            referenceId: item.id,
            companyId: item.companyId || item.id,
            businessId: item.businessId,
          });
          addedCount++;
        }
      }
      loadData();
      setSuccessMessage(`${addedCount} item(s) successfully pinned to "${col.name}"!`);
      onSuccess?.(col.id, col.name);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to pin items to collection");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateAndPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSession.uid || !newColName.trim()) return;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const newCol = createCollection(authSession.uid, newColName.trim(), newColDesc.trim());
      for (const item of items) {
        await addItemToCollection(authSession.uid, newCol.id, {
          type: item.type,
          referenceId: item.id,
          companyId: item.companyId || item.id,
          businessId: item.businessId,
        });
      }

      setNewColName("");
      setNewColDesc("");
      setIsCreating(false);
      loadData();
      setSuccessMessage(`Created "${newCol.name}" and pinned ${items.length} item(s)!`);
      onSuccess?.(newCol.id, newCol.name);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to create collection");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCollections = collections.filter((col) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return col.name.toLowerCase().includes(q) || (col.description || "").toLowerCase().includes(q);
  });

  return (
    <div
      id="modal-pin-to-collection-backdrop"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="modal-pin-to-collection"
        className="bg-white border border-slate-200 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 animate-in fade-in duration-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-royal/10 text-royal flex items-center justify-center">
                <Bookmark className="w-4 h-4 fill-royal/20" />
              </span>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {isSingle ? "Pin to Collection" : `Pin ${items.length} Items to Collection`}
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Select an existing personal curation or create a new collection.
            </p>
          </div>
          <button
            type="button"
            id="btn-close-pin-modal"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 transition p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Items Chips / Previews */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 space-y-2 max-h-36 overflow-y-auto">
          <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">
            {isSingle ? "Selected Item" : `Selected Items (${items.length})`}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {items.map((item) => (
              <span
                key={`${item.type}-${item.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs"
              >
                {item.type === "company" && <Building2 className="w-3.5 h-3.5 text-royal shrink-0" />}
                {item.type === "product" && <Package className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                {item.type === "service" && <Layers className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                <span className="truncate max-w-[200px]">{item.name}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Notifications */}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
            {errorMessage}
          </div>
        )}
        {successMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Search & Actions Bar */}
        {!isCreating && collections.length > 3 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your collections..."
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-royal/50 shadow-2xs"
            />
          </div>
        )}

        {/* Collections List */}
        {!isCreating ? (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {filteredCollections.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200/80 rounded-2xl text-center space-y-2">
                <FolderPlus className="w-7 h-7 mx-auto text-slate-400" />
                <p className="text-xs text-slate-500 font-medium">
                  {collections.length === 0
                    ? "You haven't created any collections yet."
                    : "No matching collections found."}
                </p>
                <button
                  type="button"
                  onClick={() => setIsCreating(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-royal text-white text-xs font-bold hover:bg-royal-dark transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Collection</span>
                </button>
              </div>
            ) : (
              filteredCollections.map((col) => {
                const isItemInCol = isSingle
                  ? col.items.some(
                      (i) =>
                        i.type.toLowerCase() === singleItem.type.toLowerCase() &&
                        i.referenceId === singleItem.id
                    )
                  : col.items.filter((i) =>
                      items.some(
                        (target) =>
                          target.type.toLowerCase() === i.type.toLowerCase() &&
                          target.id === i.referenceId
                      )
                    ).length;

                return (
                  <div
                    key={col.id}
                    id={`collection-pin-row-${col.id}`}
                    onClick={() => {
                      if (isSubmitting) return;
                      if (isSingle) {
                        handleToggleSingleItem(col);
                      } else {
                        handleBatchPinToCollection(col);
                      }
                    }}
                    className={`w-full p-3 rounded-2xl border transition flex items-center justify-between text-left cursor-pointer group shadow-2xs ${
                      isSingle && isItemInCol
                        ? "bg-royal/5 border-royal/40"
                        : "bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0 flex-1 pr-3">
                      <div className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-royal transition-colors truncate">
                        {col.name}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <span>{col.items.length} items</span>
                        {col.description && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[200px]">{col.description}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isSingle ? (
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center transition ${
                            isItemInCol
                              ? "bg-royal text-white"
                              : "border border-slate-300 bg-white group-hover:border-slate-400"
                          }`}
                        >
                          {isItemInCol && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="px-3 py-1 rounded-lg bg-royal hover:bg-royal-dark text-white text-xs font-bold transition shadow-2xs"
                        >
                          Pin Here
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Inline New Collection Creation */
          <form
            id="form-pin-create-collection"
            onSubmit={handleCreateAndPin}
            className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5 animate-in fade-in"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Sparkles className="w-3.5 h-3.5 text-royal" />
              <span>Create New Collection</span>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Collection Name *
                </label>
                <input
                  id="input-new-pin-collection-name"
                  type="text"
                  required
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="e.g. 2026 Yacht Refit Suppliers"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-none focus:border-royal shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  id="input-new-pin-collection-desc"
                  type="text"
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  placeholder="e.g. Propulsion systems, bow thrusters & composite yards"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-none focus:border-royal shadow-2xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                id="btn-submit-new-pin-collection"
                disabled={isSubmitting || !newColName.trim()}
                className="px-4 py-1.5 bg-royal text-white text-xs font-bold rounded-xl hover:bg-royal-dark transition disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {isSubmitting ? "Creating..." : `Create & Pin ${items.length} Item(s)`}
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        {!isCreating && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              id="btn-open-create-collection-in-modal"
              onClick={() => setIsCreating(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-royal hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Collection</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer shadow-2xs"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
