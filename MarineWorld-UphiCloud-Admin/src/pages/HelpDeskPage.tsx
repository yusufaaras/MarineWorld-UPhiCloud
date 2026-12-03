import React, { useState } from "react";
import {
  HelpCircle,
  Mail,
  CheckCircle2,
  AlertCircle,
  Clock,
  ExternalLink,
  Search,
  Filter,
  Trash2,
  Building2,
  Send,
  Eye,
  MessageSquare,
  FileText,
  User,
  Check,
  ChevronRight,
} from "lucide-react";
import type { HelpRequest } from "../types";

interface HelpDeskPageProps {
  requests: HelpRequest[];
  onUpdateStatus: (id: string, status: HelpRequest["status"], adminNotes?: string) => Promise<any>;
  onDeleteRequest: (id: string) => Promise<any>;
}

export const HelpDeskPage: React.FC<HelpDeskPageProps> = ({
  requests,
  onUpdateStatus,
  onDeleteRequest,
}) => {
  const [filterStatus, setFilterStatus] = useState<"ALL" | "NEW" | "IN_PROGRESS" | "RESOLVED">("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<HelpRequest | null>(null);
  const [notesInput, setNotesInput] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  // Stats
  const newCount = requests.filter((r) => r.status === "NEW").length;
  const inProgressCount = requests.filter((r) => r.status === "IN_PROGRESS").length;
  const resolvedCount = requests.filter((r) => r.status === "RESOLVED").length;

  const filteredRequests = requests.filter((r) => {
    if (filterStatus !== "ALL" && r.status !== filterStatus) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q) ||
      (r.organization || "").toLowerCase().includes(q) ||
      r.topic.toLowerCase().includes(q) ||
      r.message.toLowerCase().includes(q)
    );
  });

  const handleOpenDetail = (ticket: HelpRequest) => {
    setSelectedTicket(ticket);
    setNotesInput(ticket.adminNotes || "");
  };

  const handleStatusChange = async (newStatus: HelpRequest["status"]) => {
    if (!selectedTicket) return;
    setIsUpdating(true);
    try {
      await onUpdateStatus(selectedTicket.id, newStatus, notesInput);
      setSelectedTicket((prev) => (prev ? { ...prev, status: newStatus, adminNotes: notesInput } : null));
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedTicket) return;
    setIsUpdating(true);
    try {
      await onUpdateStatus(selectedTicket.id, selectedTicket.status, notesInput);
      setSelectedTicket((prev) => (prev ? { ...prev, adminNotes: notesInput } : null));
      alert("Yönetici notları kaydedildi.");
    } finally {
      setIsUpdating(false);
    }
  };

  const helpCenterUrl = import.meta.env.VITE_HELP_CENTER_URL || "https://marineworld.city/help";

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Yardım Masası &amp; Başvurular
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-100 border border-cyan-300 text-cyan-900 font-extrabold text-[10px] tracking-wider uppercase">
              Help Center Desk
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            MarineWorld Help Center (<span className="font-mono text-cyan-700 font-semibold">{helpCenterUrl}</span>) üzerinden iletilen destek talepleri ve başvurular.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={helpCenterUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <span>Help Center'ı Aç</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Toplam Başvuru
          </span>
          <div className="text-2xl font-black text-slate-900">{requests.length}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Yeni (İnceleme Bekleyen)
          </span>
          <div className="text-2xl font-black text-sky-600">{newCount}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            İşlemde
          </span>
          <div className="text-2xl font-black text-amber-600">{inProgressCount}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Çözüldü / Tamamlandı
          </span>
          <div className="text-2xl font-black text-emerald-600">{resolvedCount}</div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "ALL", label: `Tümü (${requests.length})` },
              { id: "NEW", label: `Yeni (${newCount})` },
              { id: "IN_PROGRESS", label: `İşlemde (${inProgressCount})` },
              { id: "RESOLVED", label: `Çözüldü (${resolvedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === tab.id
                    ? "bg-[#0a2540] text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Ara (isim, e-posta, kurum, konu)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Tickets Table */}
        <div className="overflow-x-auto">
          {filteredRequests.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">Talebe Rastlanmadı</div>
              <p className="text-xs text-slate-400">
                Seçili filtreye uygun yardım masası başvurusu bulunmamaktadır.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-3">Başvuran Kişi &amp; Kurum</th>
                  <th className="py-3 px-3">E-Posta</th>
                  <th className="py-3 px-3">Yardım Konusu</th>
                  <th className="py-3 px-3">İlgili Ekran</th>
                  <th className="py-3 px-3">Mesaj Özeti</th>
                  <th className="py-3 px-3">Durum</th>
                  <th className="py-3 px-3">Tarih</th>
                  <th className="py-3 px-3 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((r) => {
                  const isNew = r.status === "NEW";
                  const isInProgress = r.status === "IN_PROGRESS";

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-all">
                      <td className="py-3 px-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-extrabold text-[11px] shrink-0">
                            {r.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div>{r.name}</div>
                            {r.organization && (
                              <span className="text-[10px] text-slate-400 font-normal block">
                                {r.organization}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                        {r.email}
                      </td>

                      <td className="py-3 px-3 font-medium text-slate-800">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                          {r.topic}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-slate-500 text-[11px]">
                        {r.pageOrScreen || "—"}
                      </td>

                      <td className="py-3 px-3 text-slate-600 max-w-xs truncate" title={r.message}>
                        {r.message}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] uppercase tracking-wider ${
                            isNew
                              ? "bg-sky-100 text-sky-800 border border-sky-300"
                              : isInProgress
                              ? "bg-amber-100 text-amber-800 border border-amber-300"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          }`}
                        >
                          {r.status === "NEW" ? "YENİ" : r.status === "IN_PROGRESS" ? "İŞLEMDE" : "ÇÖZÜLDÜ"}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                        {new Date(r.createdAt).toLocaleDateString("tr-TR")}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenDetail(r)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3 text-slate-500" />
                            <span>İncele</span>
                          </button>

                          <button
                            onClick={() => {
                              if (window.confirm("Bu destek talebini silmek istediğinize emin misiniz?")) {
                                onDeleteRequest(r.id);
                              }
                            }}
                            className="p-1 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-all cursor-pointer"
                            title="Talebi Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Ticket Detail Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl p-6 sm:p-7 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-100 text-cyan-900 border border-cyan-200 flex items-center justify-center font-extrabold text-sm">
                  {selectedTicket.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {selectedTicket.name}
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    ID: {selectedTicket.id} · {new Date(selectedTicket.createdAt).toLocaleString("tr-TR")}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedTicket(null)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Ticket Key Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                  E-Posta
                </span>
                <span className="font-mono font-semibold text-slate-800 break-all">
                  {selectedTicket.email}
                </span>
              </div>

              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                  Kurum / Şirket
                </span>
                <span className="font-semibold text-slate-800">
                  {selectedTicket.organization || "Belirtilmedi"}
                </span>
              </div>

              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                  Konu
                </span>
                <span className="font-bold text-cyan-800">
                  {selectedTicket.topic}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-3">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                  İlgili Sayfa / Ekran
                </span>
                <span className="font-mono text-slate-700">
                  {selectedTicket.pageOrScreen || "Genel"}
                </span>
              </div>
            </div>

            {/* Message Body */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Kullanıcı Mesajı:
              </span>
              <div className="p-4 bg-white border border-slate-200 rounded-2xl text-xs text-slate-800 leading-relaxed whitespace-pre-wrap shadow-inner font-sans">
                {selectedTicket.message}
              </div>
            </div>

            {/* Admin Notes */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Yönetici Notları (İç İletişim):
              </span>
              <textarea
                rows={3}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Bu başvuru ile ilgili operasyonel notlar ekleyin..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={isUpdating}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Notları Kaydet
              </button>
            </div>

            {/* Status Change Buttons & Quick Email Reply */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Durumu Değiştir:</span>
                <button
                  type="button"
                  onClick={() => handleStatusChange("NEW")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    selectedTicket.status === "NEW"
                      ? "bg-sky-500 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Yeni
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusChange("IN_PROGRESS")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    selectedTicket.status === "IN_PROGRESS"
                      ? "bg-amber-500 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  İşlemde
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusChange("RESOLVED")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    selectedTicket.status === "RESOLVED"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Çözüldü
                </button>
              </div>

              <a
                href={`mailto:${selectedTicket.email}?subject=RE: [${selectedTicket.id}] MarineWorld Support — ${encodeURIComponent(selectedTicket.topic)}&body=Sayın ${encodeURIComponent(selectedTicket.name)},%0D%0A%0D%0AMarineWorld Help Center üzerinden iletmiş olduğunuz destek talebiniz incelenmiştir.%0D%0A%0D%0A`}
                className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>E-Posta ile Yanıtla</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
