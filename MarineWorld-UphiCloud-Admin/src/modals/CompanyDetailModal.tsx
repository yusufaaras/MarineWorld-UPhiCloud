import React, { useState } from "react";
import { X, Building2, ShieldCheck, ExternalLink, Tag, Save, Check } from "lucide-react";
import type { AdminCompanyRecord, SetupPackageTier } from "../types";

interface CompanyDetailModalProps {
  company: AdminCompanyRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdatePackage: (companyId: string, tier: SetupPackageTier, price?: number) => void;
  onApproveCompany: (companyId: string) => void;
}

export const CompanyDetailModal: React.FC<CompanyDetailModalProps> = ({
  company,
  isOpen,
  onClose,
  onUpdatePackage,
  onApproveCompany,
}) => {
  if (!isOpen || !company) return null;

  const [packageTier, setPackageTier] = useState<SetupPackageTier>(company.packageTier);
  const [customPrice, setCustomPrice] = useState<number>(company.packagePriceMonthly);
  const [isSaved, setIsSaved] = useState(false);

  const publicPortalBase = import.meta.env.VITE_PUBLIC_PORTAL_URL || "https://marineworld.city";
  const studioBase = import.meta.env.VITE_STUDIO_URL || "https://marineworld.city/studio";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePackage(company.id, packageTier, customPrice);
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center font-extrabold text-slate-800">
              {company.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {company.name}
              </h2>
              <p className="text-xs text-slate-500">
                {company.sectorCityName} · {company.country}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Tüzel Unvan:</span>
              <span className="font-bold text-slate-800">{company.legalName || company.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Katılım Kodu / İskonto:</span>
              <span className="font-mono font-bold text-purple-700">
                {company.enrollmentCode ? `${company.enrollmentCode} (%${company.discountRate} İskonto)` : "Doğrudan Kayıt"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">İşletim Durumu:</span>
              <span className="font-bold text-slate-800">{company.operatingStatus}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kurulum Paketi
              </label>
              <select
                value={packageTier}
                onChange={(e) => {
                  const t = e.target.value as SetupPackageTier;
                  setPackageTier(t);
                  if (t === "ENTERPRISE") setCustomPrice(2499);
                  if (t === "GROWTH") setCustomPrice(599);
                  if (t === "STARTER") setCustomPrice(299);
                  if (t === "SOVEREIGN") setCustomPrice(11920);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-sky-600"
              >
                <option value="STARTER">Starter ($299/ay)</option>
                <option value="GROWTH">Growth ($599/ay)</option>
                <option value="ENTERPRISE">Enterprise ($2.499/ay)</option>
                <option value="SOVEREIGN">Sovereign Cluster ($14.900/ay)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Özel Fiyat (Aylık USD)
              </label>
              <input
                type="number"
                value={customPrice}
                onChange={(e) => setCustomPrice(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <a
              href={`${studioBase}?companyId=${company.id}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              <span>Studio'ya Git</span>
            </a>

            <a
              href={`${publicPortalBase}/city/${company.sectorCityId}/company/${company.slug}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              <span>Kamu Profilini Aç</span>
            </a>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            {company.operatingStatus === "ONAY_BEKLİYOR" && (
              <button
                type="button"
                onClick={() => {
                  onApproveCompany(company.id);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                Şirketi Onayla
              </button>
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Kapat
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold flex items-center gap-1.5"
              >
                {isSaved ? <Check className="w-4 h-4 text-emerald-400" /> : <Save className="w-4 h-4" />}
                <span>{isSaved ? "Güncellendi" : "Değişiklikleri Kaydet"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
