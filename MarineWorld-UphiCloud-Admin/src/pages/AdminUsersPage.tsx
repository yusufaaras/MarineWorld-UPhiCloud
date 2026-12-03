import React, { useState } from "react";
import {
  Users,
  Plus,
  Shield,
  Key,
  Mail,
  CheckCircle2,
  Lock,
  UserCheck,
  UserPlus,
} from "lucide-react";
import type { AdminUser, AdminRole } from "../types";

interface AdminUsersPageProps {
  users: AdminUser[];
  onAddUser: (user: Omit<AdminUser, "id" | "createdAt">) => void;
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({ users, onAddUser }) => {
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<AdminRole>("OPERATOR");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email) return;
    onAddUser({
      name,
      email,
      title: title || "Operations Officer",
      role,
      status: "ACTIVE",
      lastLogin: "Henüz Giriş Yapmadı",
    });
    setName("");
    setEmail("");
    setTitle("");
    setShowInviteModal(false);
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Kullanıcılar & Rol Yetkilendirme (Admin Staff)
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            MarineWorld Operasyon Terminali üzerinde işlem yetkisi bulunan Superadmin, Operatör ve Destek personellerini yönetin.
          </p>
        </div>

        <button
          onClick={() => setShowInviteModal(true)}
          className="px-4 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Yeni Yönetici Davet Et</span>
        </button>
      </div>

      {/* Users Grid */}
      {users.length === 0 ? (
        <div className="p-16 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
          <Shield className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-700">Henüz Yönetici Kullanıcı Bulunamadı</div>
          <p className="text-xs text-slate-400">Firebase `adminUsers` koleksiyonunda kayıt bulunmamaktadır.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {users.map((u) => {
            const isSuper = u.role === "SUPERADMIN";
            const isOp = u.role === "OPERATOR";

            return (
              <div
                key={u.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4 relative overflow-hidden flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center font-extrabold text-sm text-slate-700">
                      {u.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider ${
                        isSuper
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : isOp
                          ? "bg-sky-100 text-sky-900 border border-sky-300"
                          : "bg-emerald-100 text-emerald-900 border border-emerald-300"
                      }`}
                    >
                      {u.role}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      {u.name}
                    </h3>
                    <div className="text-xs text-slate-500 font-medium">
                      {u.title}
                    </div>
                    <div className="text-xs text-slate-600 font-mono mt-1">
                      {u.email}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Son Giriş:</span>
                  <span className="font-bold text-slate-700">{u.lastLogin || "Aktif"}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              Yeni Yönetici / Operatör Davet Et
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ad Soyad
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Örn: Serdar Kaya"
                  required
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  E-Posta Adresi
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@marineworld.city"
                  required
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Unvan / Görev
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Sektör Şehirleri Koordinatörü"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rol & Yetki Seviyesi
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as AdminRole)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
                >
                  <option value="OPERATOR">Operator (Onay & Destek İşlemleri)</option>
                  <option value="SUPERADMIN">Superadmin (Tam Sistem & Fiyatlandırma Yetkisi)</option>
                  <option value="SUPPORT">Support (Yalnızca Mesajlaşma & Destek)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold shadow-sm"
                >
                  Kullanıcıyı Kaydet & Yetkilendir
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
