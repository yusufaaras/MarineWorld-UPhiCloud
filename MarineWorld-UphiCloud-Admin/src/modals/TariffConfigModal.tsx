import React, { useState, useEffect } from "react";
import { X, Tag, DollarSign, Check, ShieldCheck, Sparkles } from "lucide-react";
import { getStoredTariffs, saveStoredTariffs, type AdminTariffsConfig } from "../constants/sectorData";

interface TariffConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveTariffs?: (tariffs: AdminTariffsConfig) => void;
}

export const TariffConfigModal: React.FC<TariffConfigModalProps> = ({
  isOpen,
  onClose,
  onSaveTariffs,
}) => {
  const initialTariffs = getStoredTariffs();
  const [starterPrice, setStarterPrice] = useState(initialTariffs.starterPrice);
  const [growthPrice, setGrowthPrice] = useState(initialTariffs.growthPrice);
  const [enterprisePrice, setEnterprisePrice] = useState(initialTariffs.enterprisePrice);
  const [sovereignPrice, setSovereignPrice] = useState(initialTariffs.sovereignPrice);

  const [flagshipAdPrice, setFlagshipAdPrice] = useState(initialTariffs.flagshipAdPrice);
  const [districtsAdPrice, setDistrictsAdPrice] = useState(initialTariffs.districtsAdPrice);
  const [presenceAdPrice, setPresenceAdPrice] = useState(initialTariffs.presenceAdPrice);

  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const t = getStoredTariffs();
      setStarterPrice(t.starterPrice);
      setGrowthPrice(t.growthPrice);
      setEnterprisePrice(t.enterprisePrice);
      setSovereignPrice(t.sovereignPrice);
      setFlagshipAdPrice(t.flagshipAdPrice);
      setDistrictsAdPrice(t.districtsAdPrice);
      setPresenceAdPrice(t.presenceAdPrice);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: AdminTariffsConfig = {
      starterPrice,
      growthPrice,
      enterprisePrice,
      sovereignPrice,
      flagshipAdPrice,
      districtsAdPrice,
      presenceAdPrice,
    };
    saveStoredTariffs(payload);
    if (onSaveTariffs) {
      onSaveTariffs(payload);
    }
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Paket & Reklam Fiyat Tarifelerini Yapılandır
              </h2>
              <p className="text-xs text-slate-500 font-normal">
                MarineWorld platformu genelindeki aylık abonelik ve mülk taban fiyatları.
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

        <form onSubmit={handleSave} className="p-6 space-y-6 max-h-[500px] overflow-y-auto">
          {/* Company Package Tiers */}
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
              ŞİRKET KURULUM PAKETLERİ (AYLIK USD)
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Starter Paketi
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={starterPrice}
                    onChange={(e) => setStarterPrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Growth Paketi
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={growthPrice}
                    onChange={(e) => setGrowthPrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Enterprise Paketi
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={enterprisePrice}
                    onChange={(e) => setEnterprisePrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sovereign Cluster Network
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={sovereignPrice}
                    onChange={(e) => setSovereignPrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Digital Property Ad Slots */}
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
              DİJİTAL MÜLK VE ŞEHİR REKLAM ALANLARI (YILLIK USD)
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Landmark Frontage
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={flagshipAdPrice}
                    onChange={(e) => setFlagshipAdPrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Regional Showroom 01
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={districtsAdPrice}
                    onChange={(e) => setDistrictsAdPrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Business District Slot 02
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">$</span>
                  <input
                    type="number"
                    value={presenceAdPrice}
                    onChange={(e) => setPresenceAdPrice(e.target.value)}
                    className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Tarife değişiklikleri tüm yeni kurulumlarda anında yürürlüğe girer ve denetim izine kaydedilir.</span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Kapat
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold shadow-sm flex items-center gap-1.5"
            >
              {isSaved ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Kaydedildi!</span>
                </>
              ) : (
                <span>Tarifeleri Kaydet & Güncelle</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
