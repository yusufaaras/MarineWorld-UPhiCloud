import React, { useState } from "react";
import {
  Headphones,
  Search,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Shield,
  User,
  Building2,
  ChevronRight,
  Mail,
} from "lucide-react";
import type { SupportMessageRecord, AdminUser } from "../types";

interface SupportDeskPageProps {
  messages: SupportMessageRecord[];
  currentUser: AdminUser;
  onReplyMessage: (id: string, text: string) => void;
  onUpdateStatus: (id: string, status: SupportMessageRecord["status"]) => void;
}

export const SupportDeskPage: React.FC<SupportDeskPageProps> = ({
  messages,
  currentUser,
  onReplyMessage,
  onUpdateStatus,
}) => {
  const [selectedMessageId, setSelectedMessageId] = useState<string>(messages[0]?.id || "");
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [replyText, setReplyText] = useState("");

  const filteredMessages = messages.filter((m) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        m.senderName.toLowerCase().includes(q) ||
        m.companyName.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q);
      if (!match) return false;
    }
    if (priorityFilter !== "ALL" && m.priority !== priorityFilter) return false;
    return true;
  });

  const selectedMessage = messages.find((m) => m.id === selectedMessageId) || filteredMessages[0];

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedMessage) return;
    onReplyMessage(selectedMessage.id, replyText.trim());
    setReplyText("");
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Destek & İletişim Masası
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
              Canlı İstasyon
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            Platformdaki kurumsal müşterilerden ve ekosistem üyelerinden gelen resmi destek, faturalandırma ve teknik entegrasyon talepleri.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
            Toplam: {messages.length} Talep
          </span>
        </div>
      </div>

      {/* Main Support Split Screen */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[600px]">
        {/* Left: Message List (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-sm flex flex-col overflow-hidden">
          {/* Search & Filter */}
          <div className="p-3.5 border-b border-slate-100 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Mesaj veya şirket ara..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50 text-xs placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none"
              >
                <option value="ALL">Tüm Öncelikler</option>
                <option value="URGENT">URGENT (Acil)</option>
                <option value="HIGH">HIGH (Yüksek)</option>
                <option value="NORMAL">NORMAL</option>
              </select>
            </div>
          </div>

          {/* List items */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[520px]">
            {filteredMessages.length === 0 ? (
              <div className="py-16 text-center text-slate-400 p-4">
                <Mail className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <div className="text-xs font-bold text-slate-700">Henüz Destek Mesajı Bulunmuyor</div>
                <p className="text-[11px] text-slate-400 mt-1">Firebase `inquiries` koleksiyonu boş.</p>
              </div>
            ) : (
              filteredMessages.map((m) => {
              const isSelected = selectedMessage?.id === m.id;
              const isUrgent = m.priority === "URGENT";
              const isHigh = m.priority === "HIGH";

              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedMessageId(m.id)}
                  className={`p-4 transition-all cursor-pointer ${
                    isSelected
                      ? "bg-sky-50/70 border-l-4 border-l-sky-600"
                      : "hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {m.senderName}
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        isUrgent
                          ? "bg-rose-100 text-rose-800"
                          : isHigh
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {m.priority}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500 truncate mt-0.5 font-medium">
                    {m.companyName}
                  </div>

                  <div className="text-xs font-bold text-slate-800 mt-1 truncate">
                    {m.subject}
                  </div>

                  <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {m.timestamp}
                    </span>
                    <span
                      className={`font-semibold ${
                        m.status === "OPEN"
                          ? "text-rose-600"
                          : m.status === "IN_PROGRESS"
                          ? "text-amber-600"
                          : "text-emerald-600"
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                </div>
              );
            }))}
          </div>
        </div>

        {/* Right: Message Detail & Reply Box (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-sm flex flex-col justify-between overflow-hidden">
          {selectedMessage ? (
            <>
              {/* Detail Header */}
              <div className="p-5 border-b border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      {selectedMessage.subject}
                    </h2>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Gönderen: <span className="font-bold text-slate-700">{selectedMessage.senderName}</span> ({selectedMessage.companyName}) · <span className="font-mono text-slate-400">{selectedMessage.email}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={selectedMessage.status}
                      onChange={(e) => onUpdateStatus(selectedMessage.id, e.target.value as any)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="OPEN">Durum: Açık</option>
                      <option value="IN_PROGRESS">Durum: İşlemde</option>
                      <option value="RESOLVED">Durum: Çözüldü</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Message Body & Thread */}
              <div className="p-5 space-y-4 flex-1 overflow-y-auto max-h-[380px]">
                {/* Original customer message */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold text-slate-800">{selectedMessage.senderName}</span>
                    <span>{selectedMessage.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap font-normal">
                    {selectedMessage.body}
                  </p>
                </div>

                {/* Replies Thread */}
                {selectedMessage.replies?.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-xl bg-sky-50/60 border border-sky-200 space-y-2 ml-4"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-sky-900">
                        <span>{rep.sender}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-200 text-sky-800">
                          {rep.role}
                        </span>
                      </div>
                      <span className="text-slate-400 text-[10px]">{rep.timestamp}</span>
                    </div>
                    <p className="text-xs text-slate-800 leading-relaxed font-normal">
                      {rep.body}
                    </p>
                  </div>
                ))}
              </div>

              {/* Reply Form */}
              <form onSubmit={handleSendReply} className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Müşteriye yanıt yazın..."
                  className="flex-1 h-10 px-4 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 font-medium"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  className="px-4 h-10 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Yanıtla</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center text-xs text-slate-400">
              Görüntülemek için soldaki listeden bir mesaj seçin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
