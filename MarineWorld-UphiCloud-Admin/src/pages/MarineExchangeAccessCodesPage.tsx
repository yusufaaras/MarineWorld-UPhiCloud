import React, { useState, useEffect, useMemo } from "react";
import {
  KeyRound,
  Shield,
  Plus,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  Search,
  CheckCircle2,
  XCircle,
  Users,
  Sparkles,
  ArrowRightLeft,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import type { AdminUser, ExchangeInviteCode, ExchangeUser } from "../types";
import {
  subscribeExchangeInviteCodes,
  createExchangeInviteCode,
  deleteExchangeInviteCode,
  subscribeExchangeUsers,
  deleteExchangeUser,
  updateExchangeUser,
  getInitialExchangeInviteCodes,
  getInitialExchangeUsers,
} from "../services/firebaseService";

interface MarineExchangeAccessCodesPageProps {
  currentUser: AdminUser;
}

export const MarineExchangeAccessCodesPage: React.FC<MarineExchangeAccessCodesPageProps> = ({
  currentUser,
}) => {
  const [subTab, setSubTab] = useState<"all" | "users" | "codes">("all");
  const [inviteCodes, setInviteCodes] = useState<ExchangeInviteCode[]>(getInitialExchangeInviteCodes);
  const [exchangeUsers, setExchangeUsers] = useState<ExchangeUser[]>(getInitialExchangeUsers);
  const [loading, setLoading] = useState<boolean>(() => inviteCodes.length === 0 && exchangeUsers.length === 0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>(() => new Date().toLocaleTimeString("tr-TR"));

  // Generator form state
  const [role, setRole] = useState("operations");
  const [note, setNote] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastGenerated, setLastGenerated] = useState<ExchangeInviteCode | null>(null);

  // Copy feedbacks
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // Filters & search
  const [codeFilter, setCodeFilter] = useState<"all" | "available" | "used">("all");
  const [codeSearch, setCodeSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");

  // Draft roles/statuses for users
  const [draftRoles, setDraftRoles] = useState<Record<string, string>>({});
  const [draftStatuses, setDraftStatuses] = useState<Record<string, 'active' | 'pending' | 'disabled'>>({});

  const exchangeLiveUrl = "https://marineworld-exchange.web.app";

  useEffect(() => {
    setLoading(true);
    const unsubCodes = subscribeExchangeInviteCodes((codes) => {
      setInviteCodes(codes);
      setLoading(false);
    });

    const unsubUsers = subscribeExchangeUsers((users) => {
      setExchangeUsers(users);
      const nextRoles: Record<string, string> = {};
      const nextStatuses: Record<string, 'active' | 'pending' | 'disabled'> = {};
      for (const u of users) {
        nextRoles[u.email] = u.role;
        nextStatuses[u.email] = u.status;
      }
      setDraftRoles(nextRoles);
      setDraftStatuses(nextStatuses);
    });

    return () => {
      unsubCodes();
      unsubUsers();
    };
  }, []);

  // Generate code
  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setCopiedCode(null);
    setCopiedLink(null);

    let finalCode = customCode.trim().toUpperCase();
    if (!finalCode) {
      const p1 = Math.random().toString(36).substring(2, 6).toUpperCase();
      const p2 = Math.random().toString(36).substring(2, 6).toUpperCase();
      finalCode = `MX-${p1}-${p2}`;
    }

    try {
      await createExchangeInviteCode(
        finalCode,
        role,
        currentUser.email || currentUser.name || "Superadmin",
        note.trim()
      );

      const generatedObj: ExchangeInviteCode = {
        code: finalCode,
        role,
        createdAt: new Date().toISOString(),
        createdBy: currentUser.email || currentUser.name || "Superadmin",
        note: note.trim(),
        used: false,
        usedAt: null,
        usedBy: null,
      };

      setLastGenerated(generatedObj);
      setNote("");
      setCustomCode("");
    } catch (err: any) {
      alert(err?.message || "Yetki kodu oluşturulamadı.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete invite code
  const handleDeleteCode = async (code: string) => {
    if (!window.confirm(`${code} yetki kodunu kalıcı olarak silmek istediğinize emin misiniz?`)) {
      return;
    }
    try {
      await deleteExchangeInviteCode(code);
    } catch {
      alert("Kod silinemedi.");
    }
  };

  // Delete exchange user
  const handleDeleteUser = async (u: ExchangeUser) => {
    if (
      !window.confirm(
        `"${u.name}" (${u.email}) kullanıcısını ve Exchange erişimini tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
      )
    ) {
      return;
    }
    try {
      await deleteExchangeUser(u.email);
    } catch {
      alert("Kullanıcı silinemedi.");
    }
  };

  // Save user changes
  const handleSaveUser = async (email: string) => {
    try {
      await updateExchangeUser(
        email,
        draftRoles[email] || "operations",
        draftStatuses[email] || "active"
      );
      alert("Kullanıcı rolü ve durumu güncellendi.");
    } catch {
      alert("Güncelleme başarısız.");
    }
  };

  // Copy code
  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 3000);
    } catch {
      alert("Kopyalanamadı.");
    }
  };

  // Copy registration link
  const handleCopyLink = async (code: string) => {
    try {
      const url = `${exchangeLiveUrl}/?code=${encodeURIComponent(code)}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(code);
      setTimeout(() => setCopiedLink(null), 3000);
    } catch {
      alert("Bağlantı kopyalanamadı.");
    }
  };

  // Stats
  const availableCount = inviteCodes.filter((c) => !c.used).length;
  const usedCount = inviteCodes.filter((c) => Boolean(c.used)).length;

  // Filtered codes
  const filteredCodes = useMemo(() => {
    return inviteCodes.filter((c) => {
      const isUsed = Boolean(c.used);
      if (codeFilter === "available" && isUsed) return false;
      if (codeFilter === "used" && !isUsed) return false;
      if (codeSearch.trim()) {
        const q = codeSearch.toLowerCase().trim();
        return (
          c.code.toLowerCase().includes(q) ||
          (c.note || "").toLowerCase().includes(q) ||
          (c.usedBy || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inviteCodes, codeFilter, codeSearch]);

  // Filtered users
  const filteredUsers = useMemo(() => {
    if (!userSearch.trim()) return exchangeUsers;
    const q = userSearch.toLowerCase().trim();
    return exchangeUsers.filter(
      (u) =>
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.codeUsed || "").toLowerCase().includes(q)
    );
  }, [exchangeUsers, userSearch]);

  const roleLabels: Record<string, string> = {
    admin: "Admin (Tam Yetkili)",
    operations: "Operatör (Kurulum & Stok)",
    finance: "Finans (Fiyatlandırma & Satış)",
    viewer: "Görüntüleyici (Salt Okunur)",
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-bold mb-2">
            <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
            <span>MarineWorld Exchange Entegrasyonu</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Exchange Tek Kullanımlık Yetki Kodları & Üye Yönetimi
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            MarineWorld Exchange platformuna kayıt olmak için geçerli olan tek kullanımlık (single-use) kodları sadece buradan üretin.
            Kullanılan kodlar otomatik kapanır ve kayıt olan üyeler anında listelenir.
          </p>
        </div>

        <a
          href={exchangeLiveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm shrink-0"
        >
          <span>Canlı Exchange Portalı</span>
          <ExternalLink className="w-3.5 h-3.5 text-sky-300" />
        </a>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setSubTab("users")}
          className="bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-xs text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 group-hover:text-slate-800">Kayıtlı Exchange Üyeleri</span>
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{exchangeUsers.length}</div>
          <div className="text-[11px] text-indigo-600 font-semibold mt-1">Üyeleri Göster →</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab("codes");
            setCodeFilter("available");
          }}
          className="bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200 rounded-2xl p-4 shadow-xs text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">Kullanılabilir Kodlar</span>
            <KeyRound className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{availableCount}</div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-1">Aktif Kodlar →</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab("codes");
            setCodeFilter("used");
          }}
          className="bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200 rounded-2xl p-4 shadow-xs text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">Kullanılmış Kodlar</span>
            <CheckCircle2 className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-1">{usedCount}</div>
          <div className="text-[11px] text-amber-700 font-semibold mt-1">Geçmiş Kullanımlar →</div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("codes")}
          className="bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200 rounded-2xl p-4 shadow-xs text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-800">Toplam Üretilen Kod</span>
            <Sparkles className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-indigo-700 mt-1">{inviteCodes.length}</div>
          <div className="text-[11px] text-indigo-700 font-semibold mt-1">Kod Listesi →</div>
        </button>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("all")}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer ${
              subTab === "all"
                ? "border-[#0a2540] text-[#0a2540]"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <span>📋 Tümü (Genel Bakış)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("users")}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer ${
              subTab === "users"
                ? "border-[#0a2540] text-[#0a2540]"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Kayıtlı Exchange Üyeleri</span>
            <span className="px-2 py-0.5 text-[11px] rounded-full bg-indigo-100 text-indigo-800 font-black">
              {exchangeUsers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("codes")}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer ${
              subTab === "codes"
                ? "border-[#0a2540] text-[#0a2540]"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Yetki Kodları & Üretici</span>
            <span className="px-2 py-0.5 text-[11px] rounded-full bg-slate-100 text-slate-700 font-bold">
              {inviteCodes.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold">Firebase Canlı Senkronizasyon Aktif</span>
          <span className="text-emerald-600">({lastRefreshedAt})</span>
        </div>
      </div>

      {/* BÖLÜM 1: KAYITLI EXCHANGE ÜYELERİ TABLOSU */}
      {(subTab === "all" || subTab === "users") && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900 m-0">
                  MarineWorld Exchange Kayıtlı Üyeleri & Operatörleri
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-100 text-indigo-900">
                  {exchangeUsers.length} Üye
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 mb-0">
                Exchange platformuna kayıt olan tüm kullanıcılar Firebase üzerinde (<code>marineworld_exchange_users</code>) anlık listelenir. Yetkilerini değiştirebilir veya kalıcı olarak silebilirsiniz.
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="İsim, e-posta veya kod ile ara…"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="pl-8.5 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-full focus:outline-none focus:ring-1 focus:ring-[#0a2540]"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">ÜYE / OPERATÖR</th>
                  <th className="py-3 px-4">KAYIT YETKİ KODU</th>
                  <th className="py-3 px-4">ROLÜ</th>
                  <th className="py-3 px-4">DURUM</th>
                  <th className="py-3 px-4">KAYIT TARİHİ</th>
                  <th className="py-3 px-4 text-right">İŞLEMLER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {exchangeUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      Henüz Exchange platformuna kayıtlı üye bulunmamaktadır.
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      Arama kriterlerine uygun üye bulunamadı.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.email} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-900">{u.name || u.email.split("@")[0]}</div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">{u.email}</div>
                      </td>

                      <td className="py-3 px-4">
                        {u.codeUsed ? (
                          <span className="font-mono text-[11px] font-bold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            {u.codeUsed}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <select
                          value={draftRoles[u.email] || u.role}
                          onChange={(e) =>
                            setDraftRoles((prev) => ({
                              ...prev,
                              [u.email]: e.target.value,
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="operations">Operatör</option>
                          <option value="admin">Admin</option>
                          <option value="finance">Finans</option>
                          <option value="viewer">Görüntüleyici</option>
                        </select>
                      </td>

                      <td className="py-3 px-4">
                        <select
                          value={draftStatuses[u.email] || u.status}
                          onChange={(e) =>
                            setDraftStatuses((prev) => ({
                              ...prev,
                              [u.email]: e.target.value as 'active' | 'pending' | 'disabled',
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="active">Aktif</option>
                          <option value="pending">Bekliyor</option>
                          <option value="disabled">Kapalı</option>
                        </select>
                      </td>

                      <td className="py-3 px-4 text-slate-500 text-[11px] whitespace-nowrap">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString("tr-TR") : "—"}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSaveUser(u.email)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-all cursor-pointer"
                            title="Rol ve durum değişikliklerini kaydet"
                          >
                            Kaydet
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(u)}
                            className="px-2 py-1 rounded-md text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1 transition-all cursor-pointer"
                            title="Kullanıcıyı ve erişimini tamamen sil"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Sil</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BÖLÜM 2: YETKİ KODLARI & KOD ÜRETİCİ */}
      {(subTab === "all" || subTab === "codes") && (
        <div className="space-y-6">
          {/* Kod Üretici Kartı */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-700 grid place-items-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 m-0">
                  Yeni Tek Kullanımlık Yetki Kayıt Kodu Üret
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Üretilen her kod sisteme yalnız <strong>1 kereliğine</strong> kayıt olmak için geçerlidir.
                  Kullanıcı kayıt olduğu anda mühürlenir ve bir daha asla kullanılamaz.
                </p>
              </div>
            </div>

            <form onSubmit={handleGenerateCode} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Atanacak Yetki Rolü
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0a2540]"
                  >
                    <option value="operations">Operatör (Operasyon, Kurulum, Stok Yetkisi)</option>
                    <option value="admin">Admin (Tam Sistem & Kullanıcı Yetkisi)</option>
                    <option value="finance">Finans (Fiyatlandırma, Satış, Tahsilat)</option>
                    <option value="viewer">Görüntüleyici (Salt Okunur)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Açıklama / Kime Verildi (Not)
                  </label>
                  <input
                    type="text"
                    placeholder="Örn: Bodrum Bölge Operatörü - Ahmet Bey"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={150}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0a2540]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Özel Kod (İsteğe bağlı)
                  </label>
                  <input
                    type="text"
                    placeholder="Boş bırakılırsa MX-XXXX-XXXX üretilir"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                    maxLength={30}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-[#0a2540]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isSubmitting ? "Kod Üretiliyor…" : "Tek Kullanımlık Yetki Kodu Üret"}</span>
                </button>
              </div>
            </form>

            {/* Generated Success Alert */}
            {lastGenerated && (
              <div className="mt-5 p-4 rounded-xl bg-emerald-50 border border-emerald-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Kod Başarıyla Üretildi! (1 Kereliğine Kullanılabilir)</span>
                    </div>
                    <div className="text-xs text-emerald-800 mt-1">
                      Yetki: <strong>{roleLabels[lastGenerated.role] || lastGenerated.role}</strong>
                      {lastGenerated.note ? ` · Not: ${lastGenerated.note}` : ""}
                    </div>
                    <div className="mt-2 inline-flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-lg border border-emerald-300 font-mono text-base font-black text-slate-900 tracking-wider">
                      {lastGenerated.code}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(lastGenerated.code)}
                      className="px-3.5 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      {copiedCode === lastGenerated.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Kopyalandı</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Kodu Kopyala</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyLink(lastGenerated.code)}
                      className="px-3.5 py-2 rounded-lg bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                    >
                      {copiedLink === lastGenerated.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-white" />
                          <span>Link Kopyalandı</span>
                        </>
                      ) : (
                        <>
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Doğrudan Kayıt Linkini Kopyala</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Üretilen Kodlar Listesi Tablosu */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 m-0">
                  Üretilen Yetki Kodları Listesi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Kullanılan kodlar anında kapatılır ve hangi kullanıcı tarafından ne zaman kullanıldığı mühürlenir.
                </p>
              </div>

              {/* Filtre ve Arama */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Kod veya not ara…"
                    value={codeSearch}
                    onChange={(e) => setCodeSearch(e.target.value)}
                    className="pl-8.5 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-44 focus:outline-none focus:ring-1 focus:ring-[#0a2540]"
                  />
                </div>

                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
                  <button
                    onClick={() => setCodeFilter("all")}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                      codeFilter === "all" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    Tümü ({inviteCodes.length})
                  </button>
                  <button
                    onClick={() => setCodeFilter("available")}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                      codeFilter === "available"
                        ? "bg-white text-emerald-700 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    Kullanılabilir ({availableCount})
                  </button>
                  <button
                    onClick={() => setCodeFilter("used")}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                      codeFilter === "used" ? "bg-white text-amber-700 shadow-xs" : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    Kullanılmış ({usedCount})
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">YETKİ KODU</th>
                    <th className="py-3 px-4">ATANAN ROL</th>
                    <th className="py-3 px-4">OLUŞTURAN & NOT</th>
                    <th className="py-3 px-4">DURUM</th>
                    <th className="py-3 px-4 text-right">İŞLEMLER</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">
                        Kodlar yükleniyor…
                      </td>
                    </tr>
                  ) : filteredCodes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">
                        Kriterlere uygun yetki kodu bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    filteredCodes.map((c) => {
                      const isUsed = Boolean(c.used);
                      return (
                        <tr key={c.code} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                                {c.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyCode(c.code)}
                                title="Kodu Kopyala"
                                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded transition-all"
                              >
                                {copiedCode === c.code ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-900 border border-indigo-200">
                              {roleLabels[c.role] || c.role}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-800">{c.note || "—"}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {c.createdBy} · {new Date(c.createdAt).toLocaleString("tr-TR")}
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            {isUsed ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                  <XCircle className="w-3 h-3 text-slate-400" />
                                  <span>Kullanıldı (Kapalı)</span>
                                </span>
                                {c.usedBy && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 font-medium">
                                    Kullanan: <strong>{c.usedBy}</strong>
                                    {c.usedAt ? ` (${new Date(c.usedAt).toLocaleDateString("tr-TR")})` : ""}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Kullanılabilir (Tek Seferlik)</span>
                                </span>
                                <div className="text-[11px] text-slate-400 mt-0.5">Kayıt bekliyor</div>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isUsed && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyLink(c.code)}
                                  className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center gap-1 transition-all cursor-pointer"
                                  title="Doğrudan kayıt linkini kopyala"
                                >
                                  {copiedLink === c.code ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>Kopyalandı</span>
                                    </>
                                  ) : (
                                    <>
                                      <ExternalLink className="w-3 h-3 text-slate-500" />
                                      <span>Kayıt Linki</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {!isUsed && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCode(c.code)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md transition-all cursor-pointer"
                                  title="Yetki kodunu iptal et / sil"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
