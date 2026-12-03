import React, { useState } from "react";
import {
  Mail,
  UserPlus,
  Shield,
  Key,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Copy,
  Trash2,
  Lock,
  Search,
  Building2,
  Share2,
  Clock,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Eye,
} from "lucide-react";
import type { EmailStudioUser, EmailStudioCampaign } from "../types";

interface EmailStudioUsersPageProps {
  users: EmailStudioUser[];
  campaigns: EmailStudioCampaign[];
  onAddUser: (user: Omit<EmailStudioUser, "id" | "createdAt">) => Promise<any>;
  onUpdateUser: (id: string, updates: Partial<EmailStudioUser>) => Promise<any>;
  onDeleteUser: (id: string) => Promise<any>;
  onDeleteCampaign?: (id: string) => Promise<any>;
}

export const EmailStudioUsersPage: React.FC<EmailStudioUsersPageProps> = ({
  users,
  campaigns,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onDeleteCampaign,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<"users" | "campaigns">("users");
  const [searchTerm, setSearchTerm] = useState("");

  // Modal State for New User
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "SPECIALIST" | "OPERATOR">("SPECIALIST");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Stats
  const activeUserCount = users.filter((u) => u.status === "ACTIVE").length;
  const totalCopies = campaigns.reduce((acc, c) => acc + (c.copyCount || 0), 0);

  const filteredUsers = users.filter((u) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const filteredCampaigns = campaigns.filter((c) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      c.companyName.toLowerCase().includes(q) ||
      c.seriesName.toLowerCase().includes(q) ||
      (c.recipientName || "").toLowerCase().includes(q) ||
      (c.createdByEmail || "").toLowerCase().includes(q)
    );
  });

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) return;

    setIsSubmitting(true);
    try {
      await onAddUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password: password.trim(),
        role,
        status,
        lastLogin: "Henüz Giriş Yapmadı",
      });

      setName("");
      setEmail("");
      setPassword("");
      setShowAddModal(false);
    } catch (err) {
      console.error("Add user error:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyLink = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const emailStudioUrl = import.meta.env.VITE_EMAIL_STUDIO_URL || "https://marineworld.city/email-studio";

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Mail Kullanıcıları &amp; Email Studio
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-100 border border-cyan-300 text-cyan-900 font-extrabold text-[10px] tracking-wider uppercase">
              Tanıtım Ekibi
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            <span className="font-mono text-cyan-700 font-semibold">{emailStudioUrl}</span> hazırlama aracına ve LinkedIn tanıtım şablonlarına erişebilen yetkili ekip üyelerini yönetin.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={emailStudioUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <span>Email Studio'yu Aç</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>Yeni Mail Kullanıcısı Ekle</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Toplam Kullanıcı
          </span>
          <div className="text-2xl font-black text-slate-900">{users.length}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Aktif Ekip Üyesi
          </span>
          <div className="text-2xl font-black text-emerald-600">{activeUserCount}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Hazırlanan Kampanyalar
          </span>
          <div className="text-2xl font-black text-cyan-600">{campaigns.length}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-1 shadow-sm">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            E-Posta Kopyalanma
          </span>
          <div className="text-2xl font-black text-blue-600">{totalCopies}</div>
        </div>
      </div>

      {/* Tabs & Search Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveSubTab("users")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === "users"
                  ? "bg-[#0a2540] text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Yetkili Mail Ekibi ({users.length})</span>
            </button>

            <button
              onClick={() => setActiveSubTab("campaigns")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === "campaigns"
                  ? "bg-[#0a2540] text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Hazırlanan LinkedIn / E-Posta Kampanyaları ({campaigns.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Ara (isim, e-posta, firma)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* TAB 1: USERS TABLE */}
        {activeSubTab === "users" && (
          <div className="overflow-x-auto">
            {filteredUsers.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Mail className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">Yetkili Mail Kullanıcısı Bulunamadı</div>
                <p className="text-xs text-slate-400">Yeni bir kullanıcı eklemek için yukarıdaki butonu kullanın.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3">Kullanıcı / Ad Soyad</th>
                    <th className="py-3 px-3">E-Posta (Giriş)</th>
                    <th className="py-3 px-3">Yetki Rolü</th>
                    <th className="py-3 px-3">Erişim Durumu</th>
                    <th className="py-3 px-3">Son Giriş</th>
                    <th className="py-3 px-3 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const isActive = u.status === "ACTIVE";

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/80 transition-all">
                        <td className="py-3 px-3 font-bold text-slate-900 flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-cyan-100 text-cyan-900 border border-cyan-200 flex items-center justify-center font-extrabold text-xs">
                            {u.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div>{u.name}</div>
                            <span className="text-[10px] text-slate-400 font-normal">ID: {u.id}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-mono font-medium text-slate-700">
                          {u.email}
                        </td>

                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] uppercase tracking-wider ${
                              u.role === "ADMIN"
                                ? "bg-purple-100 text-purple-900 border border-purple-200"
                                : u.role === "SPECIALIST"
                                ? "bg-cyan-100 text-cyan-900 border border-cyan-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <button
                            onClick={() =>
                              onUpdateUser(u.id, {
                                status: isActive ? "INACTIVE" : "ACTIVE",
                              })
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[10px] cursor-pointer transition-all ${
                              isActive
                                ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border border-emerald-300"
                                : "bg-rose-100 text-rose-800 hover:bg-rose-200 border border-rose-300"
                            }`}
                            title="Durumu değiştirmek için tıklayın"
                          >
                            {isActive ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Aktif</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                <span>Askıda</span>
                              </>
                            )}
                          </button>
                        </td>

                        <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                          {u.lastLogin || "Henüz Giriş Yapmadı"}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                const newPass = window.prompt(
                                  `${u.name} kullanıcısı için yeni parola belirleyin:`
                                );
                                if (newPass && newPass.trim()) {
                                  onUpdateUser(u.id, { password: newPass.trim() });
                                  alert("Parola başarıyla güncellendi.");
                                }
                              }}
                              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-all cursor-pointer"
                              title="Parola Değiştir"
                            >
                              <Key className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `${u.name} kullanıcısını silmek istediğinize emin misiniz?`
                                  )
                                ) {
                                  onDeleteUser(u.id);
                                }
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-all cursor-pointer"
                              title="Kullanıcıyı Sil"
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
        )}

        {/* TAB 2: CAMPAIGNS TABLE */}
        {activeSubTab === "campaigns" && (
          <div className="overflow-x-auto">
            {filteredCampaigns.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Share2 className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">Henüz Kampanya Oluşturulmadı</div>
                <p className="text-xs text-slate-400">
                  Email Studio üzerinden hazırlanan e-posta ve LinkedIn sayfaları burada listelenir.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3">Firma Adı &amp; Seri</th>
                    <th className="py-3 px-3">Alıcı Kişi</th>
                    <th className="py-3 px-3">LinkedIn / Intro Bağlantısı</th>
                    <th className="py-3 px-3">Hazırlayan Ekip Üyesi</th>
                    <th className="py-3 px-3">Kopyalanma</th>
                    <th className="py-3 px-3">Tarih</th>
                    <th className="py-3 px-3 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCampaigns.map((c) => {
                    const isCopied = copiedId === c.id;

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition-all">
                        <td className="py-3 px-3 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-cyan-600 shrink-0" />
                            <div>
                              <div>{c.companyName}</div>
                              <span className="text-[10px] text-slate-400 font-mono font-normal">
                                Seri: {c.seriesName || "business-url"}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-medium text-slate-700">
                          {c.recipientName || "—"}
                        </td>

                        <td className="py-3 px-3 font-mono text-[11px] text-cyan-700 max-w-xs truncate">
                          <a
                            href={c.introUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline flex items-center gap-1"
                          >
                            <span className="truncate">{c.introUrl}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 text-slate-400" />
                          </a>
                        </td>

                        <td className="py-3 px-3 text-slate-600">
                          <div>{c.createdByName || c.createdByEmail}</div>
                          {c.createdByName && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              {c.createdByEmail}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono font-bold text-slate-800">
                          {c.copyCount || 0} kez
                        </td>

                        <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                          {new Date(c.createdAt).toLocaleDateString("tr-TR")}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleCopyLink(c.introUrl, c.id)}
                              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 transition-all cursor-pointer"
                              title="Intro Bağlantısını Kopyala"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            <a
                              href={c.introUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg hover:bg-slate-200 text-cyan-600 transition-all cursor-pointer"
                              title="Sayfayı Canlı Aç"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </a>

                            {onDeleteCampaign && (
                              <button
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `"${c.companyName}" kampanyasını silmek istediğinize emin misiniz?`
                                    )
                                  ) {
                                    onDeleteCampaign(c.id);
                                  }
                                }}
                                className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-all cursor-pointer"
                                title="Kampanyayı Sil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-900 border border-cyan-200 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Yeni Mail Kullanıcısı Ekle</h3>
                  <p className="text-[11px] text-slate-500">Email Studio erişim yetkisi verilecek ekip üyesi</p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Ad Soyad
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Örn. Selin Yılmaz"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Giriş E-Posta Adresi
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="selin@marineworld.city"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Giriş Parolası
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    Yetki Rolü
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none focus:border-cyan-500"
                  >
                    <option value="SPECIALIST">SPECIALIST (Tanıtım Uzmanı)</option>
                    <option value="ADMIN">ADMIN (Yönetici)</option>
                    <option value="OPERATOR">OPERATOR (Operatör)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    Durum
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none focus:border-cyan-500"
                  >
                    <option value="ACTIVE">ACTIVE (Aktif Giriş)</option>
                    <option value="INACTIVE">INACTIVE (Askıda)</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? "Ekleniyor..." : "Kullanıcıyı Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
