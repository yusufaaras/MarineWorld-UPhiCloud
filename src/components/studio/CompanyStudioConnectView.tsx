import React, { useState, useEffect, useMemo } from "react";
import {
  MessageSquare,
  Search,
  Filter,
  Send,
  ExternalLink,
  Building2,
  Package,
  User,
  Clock,
  CheckCircle2,
  XCircle,
  Mail,
  ShieldCheck,
  AlertCircle,
  FileText,
  ChevronRight,
  ArrowUpRight,
  Inbox,
  RefreshCw,
  Bell,
  Check,
  Tag,
  Briefcase,
  Users,
  BarChart3,
  Lock,
} from "lucide-react";
import type { InquiryEntity, InquiryStatus, InquiryPriority } from "@/lib/types";
import {
  subscribeToCompanyInquiries,
  addInquiryMessage as addFirestoreInquiryMessage,
  updateInquiryStatus as updateFirestoreInquiryStatus,
} from "@/services/inquiryService";
import {
  resolveCompanyContactRouting,
  getNotificationLogs,
  subscribeNotificationLogs,
  type CommercialNotificationLog,
} from "@/lib/services/commercialNotificationService";
import { getCompanyById } from "@/lib/services/companyService";
import { CompanyStudioContactsView } from "./CompanyStudioContactsView";

interface CompanyStudioConnectViewProps {
  companyId: string;
  memberRole?: string;
  userEmail?: string;
}

function renderStatusBadge(status: InquiryStatus | string) {
  switch (status) {
    case "NEW":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
          <Mail className="w-3.5 h-3.5 text-amber-600" />
          <span>New</span>
        </span>
      );
    case "IN_REVIEW":
    case "OPEN":
    case "IN_PROGRESS":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50/90 border border-blue-200/80 px-2.5 py-1 rounded-md">
          <Search className="w-3.5 h-3.5 text-blue-600" />
          <span>In Review</span>
        </span>
      );
    case "WAITING_FOR_COMPANY":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-md">
          <Users className="w-3.5 h-3.5 text-rose-600" />
          <span>Action Required</span>
        </span>
      );
    case "WAITING_FOR_REQUESTER":
    case "RESPONDED":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
          <Clock className="w-3.5 h-3.5 text-emerald-600" />
          <span>Waiting For Requester</span>
        </span>
      );
    case "RESOLVED":
    case "CLOSED":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
          <Lock className="w-3.5 h-3.5 text-slate-500" />
          <span>Closed</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
          <span>{status}</span>
        </span>
      );
  }
}

function renderPriorityBadge(priority?: InquiryPriority | string) {
  switch (priority) {
    case "URGENT":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-md">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
          <span>Urgent</span>
        </span>
      );
    case "HIGH":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-md">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
          <span>High</span>
        </span>
      );
    case "NORMAL":
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
          <span>Normal</span>
        </span>
      );
  }
}

function formatDate(isoString?: string): string {
  if (!isoString) return "—";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function CompanyStudioConnectView({
  companyId,
  memberRole = "OWNER",
  userEmail = "commercial@marineworld.city",
}: CompanyStudioConnectViewProps) {
  const [inquiries, setInquiries] = useState<InquiryEntity[]>([]);
  const [activeConnectTab, setActiveConnectTab] = useState<"INBOX" | "CONTACTS">("INBOX");
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [kindFilter, setKindFilter] = useState<string>("ALL");
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [notificationLogs, setNotificationLogs] = useState<CommercialNotificationLog[]>([]);

  const company = useMemo(() => getCompanyById(companyId), [companyId]);
  const contactRouting = useMemo(() => resolveCompanyContactRouting(companyId), [companyId]);

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!companyId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    // Realtime Firestore subscription
    const unsubInquiries = subscribeToCompanyInquiries(companyId, (fetched) => {
      setInquiries(fetched);
      setIsLoading(false);
    });

    const unsubLogs = subscribeNotificationLogs(() => setNotificationLogs(getNotificationLogs()));

    return () => {
      unsubInquiries();
      unsubLogs();
    };
  }, [companyId]);

  // Selected Inquiry entity
  const activeInquiry = useMemo(() => {
    if (!selectedInquiryId) return null;
    return inquiries.find((i) => i.id === selectedInquiryId) || null;
  }, [inquiries, selectedInquiryId]);

  // Open detail handler & status transition rule (NEW -> OPEN)
  const handleSelectInquiry = async (inquiry: InquiryEntity) => {
    setSelectedInquiryId(inquiry.id);
    if (inquiry.status === "NEW") {
      await updateFirestoreInquiryStatus(inquiry.id, "OPEN").catch(console.error);
    }
  };

  // Filtered inbox list
  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const req = (inq.requesterName || "").toLowerCase();
        const org = (inq.requesterCompany || "").toLowerCase();
        const prod = (inq.productName || inq.serviceName || inq.subject || "").toLowerCase();
        const id = (inq.id || "").toLowerCase();
        const msg = (inq.message || "").toLowerCase();
        if (!req.includes(q) && !org.includes(q) && !prod.includes(q) && !id.includes(q) && !msg.includes(q)) {
          return false;
        }
      }

      if (statusFilter !== "ALL") {
        if (statusFilter === "NEW" && inq.status !== "NEW") return false;
        if (statusFilter === "IN_REVIEW" && (inq.status !== "OPEN" && inq.status !== "IN_PROGRESS")) return false;
        if (statusFilter === "WAITING_FOR_COMPANY" && inq.status !== "WAITING_FOR_COMPANY") return false;
        if (statusFilter === "WAITING_FOR_REQUESTER" && inq.status !== "WAITING_FOR_REQUESTER") return false;
        if (statusFilter === "CLOSED" && (inq.status !== "CLOSED" && inq.status !== "RESOLVED" && inq.status !== "ARCHIVED")) return false;
      }

      if (kindFilter !== "ALL") {
        if (kindFilter === "OFFICIAL_OFFER" && inq.inquiryKind !== "OFFICIAL_OFFER") return false;
        if (kindFilter === "INQUIRY" && inq.inquiryKind === "OFFICIAL_OFFER") return false;
      }

      return true;
    });
  }, [inquiries, searchQuery, statusFilter, kindFilter]);

  // Metric counts
  const counts = useMemo(() => {
    let newCount = 0;
    let waitingCompanyCount = 0;
    let waitingRequesterCount = 0;
    let closedCount = 0;

    inquiries.forEach((inq) => {
      if (inq.status === "NEW") newCount++;
      else if (inq.status === "WAITING_FOR_COMPANY") waitingCompanyCount++;
      else if (inq.status === "WAITING_FOR_REQUESTER") waitingRequesterCount++;
      else if (inq.status === "CLOSED" || inq.status === "RESOLVED" || inq.status === "ARCHIVED") closedCount++;
      else waitingCompanyCount++; // OPEN or IN_PROGRESS
    });

    return {
      total: inquiries.length,
      newCount,
      waitingCompanyCount,
      waitingRequesterCount,
      closedCount,
    };
  }, [inquiries]);

  // Reply submission
  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInquiry || !replyText.trim() || isSending) return;

    setIsSending(true);
    try {
      const compName = (company as any)?.displayName || (company as any)?.legalName || (company as any)?.name || "Company";
      const repName = `${compName} Commercial Team`;
      await addFirestoreInquiryMessage(activeInquiry.id, {
        senderId: "emp-cg-01",
        senderName: repName,
        senderRole: "COMPANY_MEMBER",
        body: replyText.trim(),
      });
      setReplyText("");
    } catch (err) {
      console.error("Failed to post company reply:", err);
    } finally {
      setIsSending(false);
    }
  };

  // Close or reopen inquiry
  const handleToggleClose = async () => {
    if (!activeInquiry) return;
    const newStatus: InquiryStatus = activeInquiry.status === "CLOSED" ? "OPEN" : "CLOSED";
    await updateFirestoreInquiryStatus(activeInquiry.id, newStatus).catch(console.error);
  };

  // Canonical Offering URL helper
  const getOfferingUrl = (inq: InquiryEntity): string => {
    if (inq.canonicalUrl) return inq.canonicalUrl;
    const compSlug = inq.companySlug || inq.companyId;
    if (inq.productId) return `/companies/${compSlug}/products/${inq.productId}`;
    if (inq.serviceId) return `/companies/${compSlug}/services/${inq.serviceId}`;
    return `/companies/${compSlug}`;
  };

  const handleOpenOffering = (inq: InquiryEntity) => {
    const url = getOfferingUrl(inq);
    window.history.pushState({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const companyTitle = (company as any)?.displayName || (company as any)?.legalName || (company as any)?.name || companyId;

  return (
    <div id="section-company-studio-connect" className="space-y-6">
      {/* 1. SECTION HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-line">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-royal">
            <MessageSquare className="w-4 h-4" />
            <span>Commercial Operations</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-graphite tracking-tight mt-0.5">
            Connect & RFQs Workspace
          </h1>
          <p className="text-xs sm:text-sm text-stone mt-1">
            Receive, review, and manage customer inquiries, official RFQs, and configure direct reach contacts for{" "}
            <strong className="text-graphite">{companyTitle}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={() => setShowLogDrawer(true)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-line bg-white hover:bg-slate-50 text-stone hover:text-graphite font-mono text-[11px] font-bold transition shadow-2xs cursor-pointer"
            title="View simulated email notifications dispatched by the platform"
          >
            <Bell className="w-3.5 h-3.5 text-amber-800" />
            <span>Notification Logs ({notificationLogs.length})</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB SELECTOR: INBOX vs CONTACTS CONFIG */}
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setActiveConnectTab("INBOX")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeConnectTab === "INBOX"
              ? "bg-royal text-white shadow-2xs"
              : "bg-canvas text-stone hover:text-graphite hover:bg-slate-100"
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>RFQs &amp; Inquiries Inbox ({inquiries.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveConnectTab("CONTACTS")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeConnectTab === "CONTACTS"
              ? "bg-royal text-white shadow-2xs"
              : "bg-canvas text-stone hover:text-graphite hover:bg-slate-100"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Company Contacts &amp; Direct Reach</span>
        </button>
      </div>

      {/* IF CONTACTS TAB ACTIVE */}
      {activeConnectTab === "CONTACTS" ? (
        <CompanyStudioContactsView companyId={companyId} />
      ) : (
        <>
          {/* 2. CANONICAL CONTACT ROUTING BANNER */}
      <div className="rounded-xl border border-line bg-gradient-to-r from-slate-50 via-white to-sky-50/30 p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-royal/10 text-royal border border-royal/20 flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-stone">
              Official Commercial Routing
            </div>
            <div className="font-bold text-graphite flex items-center gap-2">
              <span>{contactRouting.recipientName}</span>
              <span className="font-mono font-normal text-slate-500">({contactRouting.email})</span>
            </div>
          </div>
        </div>

        <div className="font-mono text-[10px] text-stone bg-white border border-line px-2.5 py-1 rounded-md shrink-0 self-start sm:self-auto">
          Rule: <strong className="text-royal">{contactRouting.sourceRule}</strong>
        </div>
      </div>

      {/* 3. METRICS STRIP (4 COUNTERS) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          onClick={() => setStatusFilter("NEW")}
          className={`p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === "NEW"
              ? "bg-amber-50/70 border-amber-400 ring-1 ring-amber-400/50"
              : "bg-white border-line hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-800 text-xs font-bold">
              <Mail className="w-4 h-4 text-slate-600 shrink-0" />
              <span>New Inquiries</span>
            </div>
            {counts.newCount > 0 && <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />}
          </div>
          <div className="text-2xl font-extrabold text-graphite mt-2">{counts.newCount}</div>
        </div>

        <div
          onClick={() => setStatusFilter("WAITING_FOR_COMPANY")}
          className={`p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === "WAITING_FOR_COMPANY"
              ? "bg-rose-50/70 border-rose-300 ring-1 ring-rose-300/60"
              : "bg-white border-line hover:border-slate-300"
          }`}
        >
          <div className="flex items-center gap-2 text-slate-800 text-xs font-bold">
            <Users className="w-4 h-4 text-slate-600 shrink-0" />
            <span>Waiting For Company</span>
          </div>
          <div className="text-2xl font-extrabold text-rose-700 mt-2">{counts.waitingCompanyCount}</div>
        </div>

        <div
          onClick={() => setStatusFilter("WAITING_FOR_REQUESTER")}
          className={`p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === "WAITING_FOR_REQUESTER"
              ? "bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300/60"
              : "bg-white border-line hover:border-slate-300"
          }`}
        >
          <div className="flex items-center gap-2 text-slate-800 text-xs font-bold">
            <Clock className="w-4 h-4 text-slate-600 shrink-0" />
            <span>Waiting For Requester</span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-2">{counts.waitingRequesterCount}</div>
        </div>

        <div
          onClick={() => setStatusFilter("ALL")}
          className={`p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === "ALL"
              ? "bg-slate-50/90 border-slate-400/70 ring-1 ring-slate-300/60"
              : "bg-white border-line hover:border-slate-300"
          }`}
        >
          <div className="flex items-center gap-2 text-slate-800 text-xs font-bold">
            <BarChart3 className="w-4 h-4 text-slate-600 shrink-0" />
            <span>Total Inquiries</span>
          </div>
          <div className="text-2xl font-extrabold text-graphite mt-2">{counts.total}</div>
        </div>
      </div>

      {/* 4. FILTER & SEARCH CONTROL BAR */}
      <div className="p-3.5 rounded-xl border border-line bg-white shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by requester, company, offering, or reference ID..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-line bg-white focus:outline-none focus:border-royal transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 text-stone hover:text-graphite text-xs font-bold"
              >
                ×
              </button>
            )}
          </div>

          {/* Status Filter Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 text-xs font-bold rounded-lg border border-line bg-white text-slate-900 focus:outline-none focus:border-royal cursor-pointer"
          >
            <option value="ALL">All Statuses ({counts.total})</option>
            <option value="NEW">New ({counts.newCount})</option>
            <option value="WAITING_FOR_COMPANY">Waiting For Company ({counts.waitingCompanyCount})</option>
            <option value="WAITING_FOR_REQUESTER">Waiting For Requester ({counts.waitingRequesterCount})</option>
            <option value="CLOSED">Closed ({counts.closedCount})</option>
          </select>

          {/* Kind Filter Dropdown */}
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value)}
            className="px-3.5 py-2 text-xs font-bold rounded-lg border border-line bg-white text-slate-900 focus:outline-none focus:border-royal cursor-pointer"
          >
            <option value="ALL">All Request Types</option>
            <option value="INQUIRY">Standard Inquiries / RFQs</option>
            <option value="OFFICIAL_OFFER">Official Offer Requests</option>
          </select>
        </div>
      </div>

      {/* 5. INBOX TABLE / CARD LIST */}
      {filteredInquiries.length === 0 ? (
        <div className="p-12 bg-white border border-line rounded-2xl text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-stone flex items-center justify-center mx-auto">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-graphite">No Inquiries Found</h3>
          <p className="text-xs text-stone max-w-sm mx-auto">
            {searchQuery || statusFilter !== "ALL"
              ? "No commercial inquiries match your active filters. Try clearing search or status filters."
              : "When customers submit inquiries or RFQs for your products and services, they will appear in this workspace."}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-line rounded-2xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 border-b border-line text-xs font-bold text-slate-800">
                <tr>
                  <th className="py-3.5 px-5">Offering / Subject</th>
                  <th className="py-3.5 px-4">Requester</th>
                  <th className="py-3.5 px-4">Organization</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Last Activity</th>
                  <th className="py-3.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredInquiries.map((inq) => {
                  const isSelected = selectedInquiryId === inq.id;
                  const offeringTitle = inq.productName || inq.serviceName || inq.subject;
                  return (
                    <tr
                      key={inq.id}
                      onClick={() => handleSelectInquiry(inq)}
                      className={`cursor-pointer transition hover:bg-slate-50/80 ${
                        isSelected ? "bg-royal/5" : ""
                      }`}
                    >
                      <td className="py-4 px-5 max-w-[260px]">
                        <div className="font-bold text-sm text-slate-900 truncate">{offeringTitle}</div>
                        <div className="text-xs text-slate-600 truncate mt-0.5">{inq.subject}</div>
                        <div className="text-[11px] font-mono text-slate-400 truncate mt-1">#{inq.id}</div>
                      </td>

                      <td className="py-4 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {inq.requesterName}
                      </td>

                      <td className="py-4 px-4 text-slate-700 whitespace-nowrap font-medium">
                        {inq.requesterCompany || "Individual Member"}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        {inq.inquiryKind === "OFFICIAL_OFFER" ? (
                          <span className="inline-flex items-center text-xs font-semibold text-purple-800 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-md">
                            Official Offer
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-md">
                            Inquiry / RFQ
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        {renderStatusBadge(inq.status)}
                      </td>

                      <td className="py-4 px-4 text-slate-600 text-xs whitespace-nowrap font-medium">
                        {formatDate(inq.updatedAt || inq.createdAt)}
                      </td>

                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectInquiry(inq);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl border border-slate-300 bg-white hover:border-royal hover:text-royal text-xs font-bold text-slate-900 transition shadow-2xs cursor-pointer"
                        >
                          <span>Review</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. OPEN INQUIRY DETAIL MODAL / DRAWER */}
      {activeInquiry && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-end p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white border border-line rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-line bg-white flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                  {activeInquiry.subject}
                </h2>
                <div className="font-mono text-xs text-slate-500 mt-1">
                  #{activeInquiry.id}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {renderStatusBadge(activeInquiry.status)}
                {renderPriorityBadge(activeInquiry.priority)}
                <button
                  type="button"
                  onClick={() => setSelectedInquiryId(null)}
                  className="p-1.5 ml-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition font-bold cursor-pointer"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
              {/* 1. Original Request Message (Top Priority) */}
              <div className="p-4 sm:p-5 rounded-xl border border-slate-200/80 bg-slate-50/80 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700">Original Request Message</span>
                  <span className="text-slate-500 font-medium">{formatDate(activeInquiry.createdAt)}</span>
                </div>
                <p className="text-sm sm:text-[15px] font-medium text-slate-900 whitespace-pre-wrap leading-relaxed">
                  {activeInquiry.message}
                </p>
              </div>

              {/* 2. Unified 3-Column Metadata Card: Requester | Offering | Commercial Specs */}
              <div className="rounded-xl border border-slate-200/90 bg-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
                {/* Col 1: Requester Profile */}
                <div className="p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-600">
                    Requester Profile
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {activeInquiry.requesterName}
                  </div>
                  <div className="text-xs text-slate-700 font-medium">
                    {activeInquiry.requesterCompany || "Individual Member"}
                  </div>
                  <div className="text-xs text-[#0f4bb8] font-medium pt-1 flex items-center gap-1.5 truncate">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{activeInquiry.requesterEmail || "Contact via Platform"}</span>
                  </div>
                </div>

                {/* Col 2: Offering Reference */}
                <div className="p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-600">
                    Offering Reference
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {activeInquiry.productName || activeInquiry.serviceName || activeInquiry.subject}
                  </div>
                  <div className="text-xs text-slate-600">
                    Sector City: <strong className="text-slate-900">{activeInquiry.sectorCityId || "Southampton"}</strong>
                  </div>
                  <div className="pt-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenOffering(activeInquiry)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#0f4bb8] hover:bg-[#0d3f9c] text-white font-bold text-xs transition shadow-2xs cursor-pointer"
                    >
                      <span>Open Offering</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Col 3: Commercial & Technical Specification */}
                <div className="p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-600 leading-snug">
                    Commercial &amp; Technical Specification
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-700">
                    {activeInquiry.quantityOrScope && (
                      <div>
                        <span className="text-slate-600">Quantity / Scope: </span>
                        <strong className="text-slate-900">{activeInquiry.quantityOrScope}</strong>
                      </div>
                    )}
                    {activeInquiry.deliveryPort && (
                      <div>
                        <span className="text-slate-600">Delivery Port: </span>
                        <strong className="text-slate-900">{activeInquiry.deliveryPort}</strong>
                      </div>
                    )}
                    {activeInquiry.incoterms && (
                      <div>
                        <span className="text-slate-600">Incoterms: </span>
                        <strong className="text-slate-900">{activeInquiry.incoterms}</strong>
                      </div>
                    )}
                    {activeInquiry.deliveryTimeline && (
                      <div>
                        <span className="text-slate-600">Timeline: </span>
                        <strong className="text-slate-900">{activeInquiry.deliveryTimeline}</strong>
                      </div>
                    )}
                    {activeInquiry.engineeringRequirements && (
                      <div>
                        <span className="text-slate-600">Engineering: </span>
                        <strong className="text-slate-900">{activeInquiry.engineeringRequirements}</strong>
                      </div>
                    )}
                    {activeInquiry.commercialRequirements && (
                      <div>
                        <span className="text-slate-600">Terms: </span>
                        <strong className="text-slate-900">{activeInquiry.commercialRequirements}</strong>
                      </div>
                    )}
                    {!activeInquiry.quantityOrScope &&
                      !activeInquiry.deliveryPort &&
                      !activeInquiry.incoterms &&
                      !activeInquiry.deliveryTimeline &&
                      !activeInquiry.engineeringRequirements &&
                      !activeInquiry.commercialRequirements && (
                        <span className="text-slate-400">Standard commercial inquiry</span>
                      )}
                  </div>
                </div>
              </div>

              {/* 3. Conversation History */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between border-b border-line pb-2.5">
                  <span className="text-sm font-extrabold text-slate-900">
                    Conversation History ({activeInquiry.messages?.length || 0})
                  </span>
                  <span className="text-xs font-medium text-slate-500">P2P Encrypted Loop</span>
                </div>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {activeInquiry.messages && activeInquiry.messages.length > 0 ? (
                    activeInquiry.messages.map((msg) => {
                      const isCompany = msg.senderRole === "COMPANY_MEMBER";
                      return (
                        <div
                          key={msg.id}
                          className={`p-4 rounded-xl border space-y-2 ${
                            isCompany
                              ? "bg-slate-50/90 border-slate-200/80"
                              : "bg-white border-slate-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-900 flex items-center gap-2">
                              {isCompany ? (
                                <span className="px-2.5 py-0.5 rounded-md bg-[#0f4bb8] text-white font-bold text-[11px]">
                                  Company
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-md bg-slate-200 text-slate-800 font-bold text-[11px]">
                                  Requester
                                </span>
                              )}
                              <span>{msg.senderName}</span>
                            </span>
                            <span className="text-slate-500 font-medium">{formatDate(msg.createdAt)}</span>
                          </div>
                          <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {msg.body}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-4 text-center text-slate-500 text-xs bg-slate-50 rounded-xl">
                      No replies posted yet. Send a response below to initiate negotiation.
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Company Reply Form */}
              <form onSubmit={handleSendReply} className="space-y-3 pt-4 border-t border-line">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="replyText" className="text-sm font-extrabold text-slate-900">
                    Reply to {activeInquiry.requesterName}
                  </label>
                  <span className="text-xs text-slate-500">Notifies customer via business email</span>
                </div>

                <textarea
                  id="replyText"
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Provide commercial terms, availability, pricing, or request clarification..."
                  className="w-full p-3.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-royal transition"
                  required
                />

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleToggleClose}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
                  >
                    {activeInquiry.status === "CLOSED" ? "Reopen Inquiry" : "Close Inquiry"}
                  </button>

                  <button
                    type="submit"
                    disabled={isSending || !replyText.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f4bb8] text-white font-bold text-xs hover:bg-[#0d3f9c] disabled:bg-slate-400/70 disabled:cursor-not-allowed transition shadow-2xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSending ? "Sending..." : "Send Reply"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 7. SIMULATED EMAIL NOTIFICATION LOG DRAWER */}
      {showLogDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-end p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-line rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-800" />
                <h3 className="text-base font-bold text-graphite">Commercial Email Notifications</h3>
              </div>
              <button
                onClick={() => setShowLogDrawer(false)}
                className="text-stone hover:text-graphite font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-stone">
              The platform dispatches real-time email notifications whenever an inquiry or reply is generated.
            </p>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {notificationLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone font-mono bg-slate-50 rounded-xl">
                  No notifications recorded in this session.
                </div>
              ) : (
                notificationLogs.map((log) => (
                  <div key={log.id} className="p-3.5 rounded-xl border border-line bg-slate-50 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-bold text-royal">{log.type}</span>
                      <span className="text-stone">{formatDate(log.sentAt)}</span>
                    </div>
                    <div className="font-bold text-graphite">{log.subject}</div>
                    <div className="text-slate-600 font-mono text-[11px]">
                      To: <strong>{log.recipientName}</strong> ({log.recipientEmail})
                    </div>
                    <div className="text-stone italic text-[11px] bg-white p-2 rounded border border-line/60">
                      "{log.preview}"
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
