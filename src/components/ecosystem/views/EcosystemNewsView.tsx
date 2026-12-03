import React, { useState, useEffect, useRef } from "react";
import {
  Newspaper,
  Plus,
  Trash2,
  Edit3,
  Image as ImageIcon,
  FileText,
  Calendar,
  Building2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Upload,
  Sparkles,
  Download,
} from "lucide-react";
import {
  type EcosystemOrganizationSummary,
  type EcosystemNewsPublication,
  type EcosystemNewsDocument,
  MAX_NEWS_PUBLICATIONS_PER_ORG,
  getEcosystemNewsPublications,
  syncOrganizationPublicationsFromFirestore,
  saveEcosystemNewsPublication,
  deleteEcosystemNewsPublication,
  getEcosystemMembers,
} from "@/lib/services/ecosystemOrganizationService";
import {
  uploadFileToStorage,
  validateStorageFile,
  openOrDownloadStorageUrl,
} from "@/lib/services/storageService";

interface EcosystemNewsViewProps {
  organization: EcosystemOrganizationSummary;
  onOrganizationUpdated?: (updated: EcosystemOrganizationSummary) => void;
}

const NEWS_CATEGORIES = [
  "Corporate News",
  "Product Launch",
  "Event & Boat Show",
  "Press Release",
  "Dealer Network",
  "Innovation & Sustainability",
  "Regulatory & Standards",
];

function extractSafeUrl(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val === "object" && typeof val.url === "string") return val.url;
  return "";
}

export const EcosystemNewsView: React.FC<EcosystemNewsViewProps> = ({
  organization,
  onOrganizationUpdated,
}) => {
  const [publications, setPublications] = useState<EcosystemNewsPublication[]>(
    () => getEcosystemNewsPublications(organization.id)
  );
  const [isLoadingSync, setIsLoadingSync] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState("");
  const [companyId, setCompanyId] = useState(organization.id);
  const [companyName, setCompanyName] = useState(organization.name);
  const [category, setCategory] = useState("Corporate News");
  const [publishedAt, setPublishedAt] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [showCoverUrlInput, setShowCoverUrlInput] = useState(false);
  const [manualCoverUrlDraft, setManualCoverUrlDraft] = useState("");
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [documents, setDocuments] = useState<EcosystemNewsDocument[]>([]);

  // Upload & Save state
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [coverUploadProgress, setCoverUploadProgress] = useState(0);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [isUploadingDocument, setIsUploadingDocument] = useState(false);
  const [docUploadProgress, setDocUploadProgress] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);

  const members = getEcosystemMembers(organization.id);

  // Sync from Firebase on mount or org change
  useEffect(() => {
    let active = true;
    setPublications(getEcosystemNewsPublications(organization.id));
    setIsLoadingSync(true);
    syncOrganizationPublicationsFromFirestore(organization.id)
      .then((liveList) => {
        if (active) {
          setPublications(liveList);
        }
      })
      .finally(() => {
        if (active) setIsLoadingSync(false);
      });
    return () => {
      active = false;
    };
  }, [organization.id, organization.newsPublications?.length]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setCompanyId(organization.id);
    setCompanyName(organization.name);
    setCategory("Corporate News");
    setPublishedAt(new Date().toISOString().slice(0, 10));
    setSummary("");
    setContent("");
    setExternalUrl("");
    setImageUrl("");
    setShowCoverUrlInput(false);
    setManualCoverUrlDraft("");
    setGalleryUrls([]);
    setDocuments([]);
  };

  const handleOpenNew = () => {
    resetForm();
    setFeedback(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (pub: EcosystemNewsPublication) => {
    setEditingId(pub.id);
    setTitle(pub.title || "");
    setCompanyId(pub.companyId || organization.id);
    setCompanyName(pub.companyName || organization.name);
    setCategory(pub.category || "Corporate News");
    setPublishedAt(
      pub.publishedAt
        ? pub.publishedAt.slice(0, 10)
        : new Date().toISOString().slice(0, 10)
    );
    setSummary(pub.summary || "");
    setContent(pub.content || "");
    setExternalUrl(pub.externalUrl || "");
    setImageUrl(extractSafeUrl(pub.imageUrl));
    setShowCoverUrlInput(false);
    setManualCoverUrlDraft("");
    setGalleryUrls(
      Array.isArray(pub.galleryUrls)
        ? pub.galleryUrls.map(extractSafeUrl).filter(Boolean)
        : []
    );
    const existingDocs: EcosystemNewsDocument[] = Array.isArray(pub.documents)
      ? pub.documents
          .map((d) => ({
            name: d.name || "Document.pdf",
            url: extractSafeUrl(d.url),
            sizeBytes: d.sizeBytes,
            contentType: d.contentType,
          }))
          .filter((d) => Boolean(d.url))
      : pub.documentUrl
      ? [
          {
            name: pub.documentName || "Attached Document.pdf",
            url: extractSafeUrl(pub.documentUrl),
          },
        ]
      : [];
    setDocuments(existingDocs);
    setFeedback(null);
    setIsFormOpen(true);
  };

  const handleCompanySelect = (selectedId: string) => {
    setCompanyId(selectedId);
    if (selectedId === organization.id) {
      setCompanyName(organization.name);
      return;
    }
    const found = members.find(
      (m) => m.companyId === selectedId || m.memberId === selectedId
    );
    if (found) {
      setCompanyName(found.companyName);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateStorageFile(file, "IMAGE", 15);
    if (!validation.valid) {
      setFeedback({
        type: "error",
        text: validation.error || "Invalid image file.",
      });
      if (coverInputRef.current) coverInputRef.current.value = "";
      return;
    }

    setIsUploadingCover(true);
    setCoverUploadProgress(10);
    setFeedback(null);

    try {
      const uploadRes = await uploadFileToStorage(file, {
        companyId: organization.id,
        categoryFolder: "documents",
        subFolder: "news-covers",
        fileRole: "news-cover",
        onProgress: (pct) => setCoverUploadProgress(Math.round(pct)),
      });
      setImageUrl(uploadRes.url);
      setShowCoverUrlInput(false);
      setManualCoverUrlDraft("");
      setFeedback({
        type: "success",
        text: "Cover image uploaded successfully.",
      });
    } catch (err: any) {
      console.error("[EcosystemNewsView] Cover image upload error:", err);
      setFeedback({
        type: "error",
        text: err?.message || "Failed to upload cover image.",
      });
    } finally {
      setIsUploadingCover(false);
      setCoverUploadProgress(0);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  };

  const handleGalleryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (galleryUrls.length + files.length > 6) {
      setFeedback({
        type: "error",
        text: "You can attach up to 6 gallery images per news item.",
      });
      if (galleryInputRef.current) galleryInputRef.current.value = "";
      return;
    }

    setIsUploadingGallery(true);
    setFeedback(null);

    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const validation = validateStorageFile(file, "IMAGE", 15);
        if (!validation.valid) {
          throw new Error(validation.error || "Invalid image file.");
        }
        const uploadRes = await uploadFileToStorage(file, {
          companyId: organization.id,
          categoryFolder: "documents",
          subFolder: "news-gallery",
          fileRole: "news-gallery",
        });
        if (uploadRes.url) {
          uploaded.push(uploadRes.url);
        }
      }
      setGalleryUrls((prev) => [...prev, ...uploaded]);
      setFeedback({
        type: "success",
        text: `${uploaded.length} gallery photo(s) uploaded successfully.`,
      });
    } catch (err: any) {
      console.error("[EcosystemNewsView] Gallery upload error:", err);
      setFeedback({
        type: "error",
        text: err?.message || "Failed to upload gallery image(s).",
      });
    } finally {
      setIsUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const handleDocumentUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (documents.length + files.length > 5) {
      setFeedback({
        type: "error",
        text: "You can attach up to 5 PDF/document files per news publication.",
      });
      if (documentInputRef.current) documentInputRef.current.value = "";
      return;
    }

    setIsUploadingDocument(true);
    setDocUploadProgress(10);
    setFeedback(null);

    try {
      const uploadedDocs: EcosystemNewsDocument[] = [];
      for (const file of files) {
        const validation = validateStorageFile(file, "DOCUMENT", 25);
        if (!validation.valid) {
          throw new Error(validation.error || "Unsupported document format.");
        }
        const uploadRes = await uploadFileToStorage(file, {
          companyId: organization.id,
          categoryFolder: "documents",
          subFolder: "news-files",
          fileRole: "news-document",
          onProgress: (pct) => setDocUploadProgress(Math.round(pct)),
        });
        if (uploadRes.url) {
          uploadedDocs.push({
            name: file.name,
            url: uploadRes.url,
            sizeBytes: file.size,
            contentType: file.type || "application/pdf",
          });
        }
      }
      setDocuments((prev) => [...prev, ...uploadedDocs]);
      setFeedback({
        type: "success",
        text: `${uploadedDocs.length} document/PDF file(s) uploaded successfully.`,
      });
    } catch (err: any) {
      console.error("[EcosystemNewsView] Document upload error:", err);
      setFeedback({
        type: "error",
        text: err?.message || "Failed to upload PDF/document file.",
      });
    } finally {
      setIsUploadingDocument(false);
      setDocUploadProgress(0);
      if (documentInputRef.current) documentInputRef.current.value = "";
    }
  };

  const handleSavePublication = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFeedback({
        type: "error",
        text: "Please enter a news headline/title.",
      });
      return;
    }

    const cleanSummary =
      summary.trim() || content.trim().slice(0, 240) || cleanTitle;
    const cleanContent = content.trim() || cleanSummary;

    setIsSaving(true);
    setFeedback(null);

    try {
      const safeCoverUrl = extractSafeUrl(imageUrl).trim();
      const safeGallery = galleryUrls.map(extractSafeUrl).filter(Boolean);
      const safeDocs = documents
        .map((d) => ({
          name: d.name || "Document.pdf",
          url: extractSafeUrl(d.url),
          sizeBytes: d.sizeBytes,
          contentType: d.contentType,
        }))
        .filter((d) => Boolean(d.url));

      const res = await saveEcosystemNewsPublication(organization.id, {
        id: editingId || undefined,
        companyId,
        companyName: companyName.trim() || organization.name,
        title: cleanTitle,
        summary: cleanSummary,
        content: cleanContent,
        category,
        imageUrl: safeCoverUrl,
        galleryUrls: safeGallery,
        documents: safeDocs,
        documentUrl: safeDocs[0]?.url || "",
        documentName: safeDocs[0]?.name || "",
        externalUrl: externalUrl.trim(),
        publishedAt: publishedAt
          ? new Date(publishedAt).toISOString()
          : new Date().toISOString(),
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      if (res.organization) {
        setPublications(res.organization.newsPublications || []);
        onOrganizationUpdated?.(res.organization);
      } else {
        setPublications(getEcosystemNewsPublications(organization.id));
      }

      setFeedback({ type: "success", text: res.message });
      setIsFormOpen(false);
      resetForm();
    } catch (err: any) {
      console.error("[EcosystemNewsView] Save error:", err);
      setFeedback({
        type: "error",
        text: err?.message || "Failed to save news publication.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePublication = async (pubId: string) => {
    setDeletingId(pubId);
    setFeedback(null);
    try {
      const res = await deleteEcosystemNewsPublication(organization.id, pubId);
      if (res.organization) {
        setPublications(res.organization.newsPublications || []);
        onOrganizationUpdated?.(res.organization);
      } else {
        setPublications(getEcosystemNewsPublications(organization.id));
      }
      setFeedback({
        type: "success",
        text: "News publication deleted from Firebase.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to delete news publication.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const isAtCapacity =
    publications.length >= MAX_NEWS_PUBLICATIONS_PER_ORG && !editingId;

  return (
    <div className="space-y-6">
      {/* Top Banner / Header */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
                <Newspaper className="w-4 h-4 text-teal-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                    New News &amp; Ecosystem Publications
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                    {publications.length} / {MAX_NEWS_PUBLICATIONS_PER_ORG} Active Slots
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Publish official organization announcements and member company news with visuals and PDF documents directly to the Public Publications feed (stored in Firebase).
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!isFormOpen ? (
              <button
                type="button"
                onClick={handleOpenNew}
                disabled={publications.length >= MAX_NEWS_PUBLICATIONS_PER_ORG}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold transition-all shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4 text-teal-400" />
                New News Publication
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  resetForm();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Editor
              </button>
            )}
          </div>
        </div>

        {/* Capacity Progress Bar */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Sparkles className="w-3.5 h-3.5 text-teal-600" />
            <span>
              Member companies and executive authorities can publish up to{" "}
              <strong className="text-slate-700">
                {MAX_NEWS_PUBLICATIONS_PER_ORG} curated news releases
              </strong>{" "}
              with high-resolution visuals and PDF documents synced to Firebase.
            </span>
          </div>
          <div className="w-full sm:w-48 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-600 rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    (publications.length / MAX_NEWS_PUBLICATIONS_PER_ORG) * 100
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50/90 border-emerald-200 text-emerald-800"
              : "bg-rose-50/90 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* New / Edit News Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSavePublication}
          className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {editingId
                  ? "Edit News Publication"
                  : "Create New News Publication"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                All fields, uploaded images, and PDF documents are stored permanently in Firebase.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              FIREBASE SYNC: ACTIVE
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* News Headline */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                News Headline / Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sirena Yachts Unveils Next-Generation Hybrid Superyacht Series at Cannes"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Publishing Company / Member Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Publishing Organization / Member Company
              </label>
              <select
                value={companyId}
                onChange={(e) => handleCompanySelect(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
              >
                <option value={organization.id}>
                  {organization.name} (Executive Hub)
                </option>
                {members.map((m) => (
                  <option key={m.memberId || m.companyId} value={m.companyId || m.memberId}>
                    {m.companyName} ({m.city || m.country})
                  </option>
                ))}
              </select>
            </div>

            {/* Custom Publisher / Author Name Override */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Displayed Company / Author Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={organization.name}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Publication Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
              >
                {NEWS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Publish Date */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Publication Date
              </label>
              <input
                type="date"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Executive Summary */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Short Summary / Lead Paragraph
              </label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Concise 1-2 sentence overview displayed on the Publications card..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Full News Article Content */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full News Story / Press Release Details
              </label>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the complete news release, technical milestones, event details, or official announcement..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Cover Image Upload & Preview */}
            <div className="md:col-span-2 space-y-2.5 p-4 rounded-xl border border-slate-200/80 bg-slate-50/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-800">
                    Featured Cover Image (JPG, PNG, WEBP)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Upload an image from your computer or add via image URL.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={isUploadingCover}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-all cursor-pointer shrink-0"
                  >
                    {isUploadingCover ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-400" />
                        Uploading ({coverUploadProgress}%)
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-teal-400" />
                        Upload from Computer
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCoverUrlInput((prev) => !prev);
                      setManualCoverUrlDraft("");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                    {showCoverUrlInput ? "Close URL" : "Use Image URL"}
                  </button>
                </div>
              </div>

              {showCoverUrlInput && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={manualCoverUrlDraft}
                    onChange={(e) => setManualCoverUrlDraft(e.target.value)}
                    placeholder="Paste image URL (https://...)"
                    className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (manualCoverUrlDraft.trim()) {
                        setImageUrl(manualCoverUrlDraft.trim());
                        setManualCoverUrlDraft("");
                        setShowCoverUrlInput(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Apply URL
                  </button>
                </div>
              )}

              {imageUrl && (
                <div className="relative mt-2 w-full max-w-md h-48 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs">
                  <img
                    src={extractSafeUrl(imageUrl)}
                    alt="Cover preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl("");
                      setManualCoverUrlDraft("");
                    }}
                    className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-slate-900 cursor-pointer"
                    title="Remove image"
                  >
                    <X className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Additional Gallery Images */}
            <div className="md:col-span-2 space-y-2 p-4 rounded-xl border border-slate-200/80 bg-slate-50/40">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-xs font-semibold text-slate-800">
                    Additional News Gallery Photos (Up to 6 images)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Optional multi-photo gallery displayed inside the news reader.
                  </p>
                </div>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={handleGalleryUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={isUploadingGallery || galleryUrls.length >= 6}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-teal-700 disabled:text-slate-400 cursor-pointer"
                >
                  {isUploadingGallery ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Uploading gallery...
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-3.5 h-3.5" />
                      + Add Gallery Photos ({galleryUrls.length}/6)
                    </>
                  )}
                </button>
              </div>

              {galleryUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-2">
                  {galleryUrls.map((gUrl, idx) => (
                    <div
                      key={`gal-${idx}`}
                      className="relative h-20 rounded-lg overflow-hidden border border-slate-200 bg-white group"
                    >
                      <img
                        src={extractSafeUrl(gUrl)}
                        alt={`Gallery ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryUrls((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PDF & Document Attachments */}
            <div className="md:col-span-2 space-y-2.5 p-4 rounded-xl border border-slate-200/80 bg-slate-50/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-800">
                    PDF &amp; Official Document Attachments (PDF, Word, Excel, Brochure)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Attach press release PDFs, technical bulletins, brochures, or official circulars (up to 5 files).
                  </p>
                </div>
                <div>
                  <input
                    ref={documentInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    multiple
                    onChange={handleDocumentUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => documentInputRef.current?.click()}
                    disabled={isUploadingDocument || documents.length >= 5}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 disabled:text-slate-400 cursor-pointer shrink-0"
                  >
                    {isUploadingDocument ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                        Uploading PDF ({docUploadProgress}%)
                      </>
                    ) : (
                      <>
                        <FileText className="w-3.5 h-3.5 text-teal-600" />
                        + Upload PDF / Document ({documents.length}/5)
                      </>
                    )}
                  </button>
                </div>
              </div>

              {documents.length > 0 && (
                <div className="space-y-2 pt-1">
                  {documents.map((docItem, idx) => (
                    <div
                      key={`doc-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">
                          {docItem.name}
                        </span>
                        {docItem.sizeBytes && (
                          <span className="text-[10.5px] text-slate-400 shrink-0">
                            ({(docItem.sizeBytes / 1024).toFixed(0)} KB)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openOrDownloadStorageUrl(docItem.url, docItem.name)
                          }
                          className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDocuments((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                          title="Remove document"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional External Link */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                External Press Link / Official Article URL (Optional)
              </label>
              <input
                type="text"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                resetForm();
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSaving ||
                isUploadingCover ||
                isUploadingGallery ||
                isUploadingDocument ||
                isAtCapacity
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-semibold transition-all shadow-sm cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-teal-400" />
                  Saving to Firebase...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-teal-400" />
                  {editingId
                    ? "Update News in Firebase"
                    : "Publish News to Firebase"}
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Published News List */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Published Ecosystem &amp; Member News ({publications.length})
            </h3>
            <p className="text-xs text-slate-500">
              Displayed live under the Public Organization Profile &ldquo;Publications&rdquo; tab.
            </p>
          </div>
          {isLoadingSync && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Syncing Firebase...
            </span>
          )}
        </div>

        {publications.length === 0 ? (
          <div className="text-center py-12 px-4 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            <Newspaper className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
            <h4 className="text-sm font-bold text-slate-800 mb-1">
              No News Publications Yet
            </h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
              Click &ldquo;New News Publication&rdquo; above to publish the first official news release or member announcement with photos and PDF documents.
            </p>
            <button
              type="button"
              onClick={handleOpenNew}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-teal-400" />
              Create First News Item
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {publications.map((pub) => {
              const coverSrc = extractSafeUrl(pub.imageUrl);
              const pubDocs: EcosystemNewsDocument[] = Array.isArray(
                pub.documents
              )
                ? pub.documents.filter((d) => Boolean(extractSafeUrl(d?.url)))
                : pub.documentUrl
                ? [
                    {
                      name: pub.documentName || "Attached Document.pdf",
                      url: extractSafeUrl(pub.documentUrl),
                    },
                  ]
                : [];

              return (
                <div
                  key={pub.id}
                  className="group border border-slate-200/90 rounded-2xl overflow-hidden bg-white hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    {coverSrc ? (
                      <div className="relative h-48 w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                        <img
                          src={coverSrc}
                          alt={pub.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-900/85 text-white backdrop-blur-sm">
                          {pub.category || "Corporate News"}
                        </span>
                      </div>
                    ) : (
                      <div className="px-5 pt-5 flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                          {pub.category || "Corporate News"}
                        </span>
                      </div>
                    )}

                    <div className="p-5">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mb-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                          <Building2 className="w-3.5 h-3.5" />
                          {pub.companyName || organization.name}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {pub.publishedAt
                            ? new Date(pub.publishedAt).toLocaleDateString(
                                "en-US",
                                {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                }
                              )
                            : "Recent"}
                        </span>
                      </div>

                      <h4 className="text-base font-bold text-slate-900 mb-2 line-clamp-2">
                        {pub.title}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {pub.summary || pub.content}
                      </p>

                      {pub.galleryUrls && pub.galleryUrls.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-3">
                          {pub.galleryUrls.slice(0, 4).map((g, i) => (
                            <img
                              key={i}
                              src={extractSafeUrl(g)}
                              alt=""
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                            />
                          ))}
                          {pub.galleryUrls.length > 4 && (
                            <span className="text-[10px] font-semibold text-slate-500 pl-1">
                              +{pub.galleryUrls.length - 4} more
                            </span>
                          )}
                        </div>
                      )}

                      {pubDocs.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-2">
                          {pubDocs.map((docItem, dIdx) => (
                            <button
                              key={dIdx}
                              type="button"
                              onClick={() =>
                                openOrDownloadStorageUrl(
                                  extractSafeUrl(docItem.url),
                                  docItem.name
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              <FileText className="w-3 h-3 text-teal-600" />
                              <span className="truncate max-w-[180px]">
                                {docItem.name}
                              </span>
                              <Download className="w-3 h-3 text-slate-500" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {pub.externalUrl && (
                        <a
                          href={pub.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
                        >
                          Source Link
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(pub)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePublication(pub.id)}
                        disabled={deletingId === pub.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 cursor-pointer"
                      >
                        {deletingId === pub.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
