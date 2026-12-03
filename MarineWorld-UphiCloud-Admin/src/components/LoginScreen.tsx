import React, { useState } from "react";
import {
  ShieldCheck,
  Lock,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  Activity,
  Sparkles,
  Layers,
  Building2,
  Globe2,
} from "lucide-react";
import type { AdminRole, AdminUser } from "../types";
import { loginWithCredentials, loginWithQuickTestRole } from "../services/authService";

interface LoginScreenProps {
  onLoginSuccess: (user: AdminUser) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState("admin@marineworld.city");
  const [password, setPassword] = useState("••••••••••••");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const user = await loginWithCredentials(email, password);
      onLoginSuccess(user);
    } catch (err: any) {
      setErrorMsg(err.message || "Giriş yapılırken bir hata oluştu.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickLogin = async (role: AdminRole, defaultEmail: string) => {
    setEmail(defaultEmail);
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const user = await loginWithQuickTestRole(role);
      onLoginSuccess(user);
    } catch (err: any) {
      setErrorMsg(err.message || "Test hesabına bağlanılamadı.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#f1f5f9] flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8 relative selection:bg-sky-500 selection:text-white">
      {/* Background Subtle Gradient Blobs */}
      <div className="absolute top-1/4 left-1/3 -translate-x-1/2 w-96 h-96 bg-sky-200/40 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/3 translate-x-1/2 w-96 h-96 bg-indigo-200/40 rounded-full blur-3xl pointer-events-none" />

      {/* Main Container matching Screenshot 1 */}
      <div className="w-full max-w-[560px] bg-white rounded-2xl shadow-[0_10px_35px_-5px_rgba(15,23,42,0.08),0_0_1px_1px_rgba(15,23,42,0.05)] border border-slate-200/80 overflow-hidden relative z-10 transition-all">
        
        {/* Card Header */}
        <div className="p-8 sm:p-10 pb-6 border-b border-slate-100">
          <div className="flex items-center justify-between gap-3 mb-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100/90 text-slate-700 border border-slate-200/70 tracking-wide uppercase">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
              Kurumsal Yönetim Girişi
            </span>
            <span className="text-xs font-mono font-medium text-slate-400">
              v2.4.0
            </span>
          </div>

          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight leading-snug">
            MarineWorld Operasyon Terminali
          </h1>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed font-normal">
            Şirket kurulumları, paket abonelikleri, 82 sektör reklamları ve destek operasyonlarını yönetin.
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleFormSubmit} className="p-8 sm:p-10 pt-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-lg text-xs bg-rose-50 text-rose-700 border border-rose-200 font-medium">
              {errorMsg}
            </div>
          )}

          {/* Email field */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
              YÖNETİCİ E-POSTA ADRESİ
            </label>
            <div className="relative">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@marineworld.city"
                required
                className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-all font-medium"
              />
            </div>
          </div>

          {/* Password field */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
              GÜVENLİK ANAHTARI / ŞİFRE
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                className="w-full h-12 px-4 pr-11 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-all font-medium"
              />
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 rounded-xl bg-[#0f3460] hover:bg-[#0c2a4d] active:scale-[0.99] text-white text-sm font-bold tracking-wide flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-70"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>YÖNETİM KONSOLUNA GİRİŞ YAP</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Quick Test Accounts Section matching Screenshot 1 */}
          <div className="pt-3">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                ROL BAZLI HAZIR TEST HESAPLARI
              </span>
              <KeyRound className="w-3.5 h-3.5 text-slate-400" />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {/* Superadmin Button */}
              <button
                type="button"
                onClick={() => handleQuickLogin("SUPERADMIN", "admin@mw.city")}
                className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/50 text-left transition-all group cursor-pointer focus:outline-none"
              >
                <div className="text-xs font-bold text-slate-900 group-hover:text-sky-700">
                  Superadmin
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  admin@mw.city
                </div>
              </button>

              {/* Operator Button */}
              <button
                type="button"
                onClick={() => handleQuickLogin("OPERATOR", "operations@mw")}
                className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/50 text-left transition-all group cursor-pointer focus:outline-none"
              >
                <div className="text-xs font-bold text-slate-900 group-hover:text-sky-700">
                  Operator
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  operations@mw
                </div>
              </button>

              {/* Support Button */}
              <button
                type="button"
                onClick={() => handleQuickLogin("SUPPORT", "support@mw.city")}
                className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/50 text-left transition-all group cursor-pointer focus:outline-none"
              >
                <div className="text-xs font-bold text-emerald-700 group-hover:text-emerald-800">
                  Support
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  support@mw.city
                </div>
              </button>
            </div>
          </div>
        </form>

        {/* Footer info bar matching Screenshot 1 */}
        <div className="px-8 sm:px-10 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2 text-emerald-600 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            <span>256-Bit TLS Şifreleme</span>
          </div>
          <div className="text-slate-500 font-medium">
            Audit Log: <span className="text-slate-800 font-semibold">Aktif</span>
          </div>
        </div>

      </div>

      {/* Footer Branding */}
      <div className="mt-8 text-center text-xs text-slate-400 font-medium">
        © 2026 MarineWorld Sovereign Oceanic Ecosystem. All Rights Reserved.
      </div>
    </div>
  );
};
