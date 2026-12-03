import React, { useState, useEffect } from "react";
import { Search, Building2, Landmark, Megaphone, X, ArrowRight, Globe } from "lucide-react";
import type { AdminCompanyRecord, OfficialOrganizationRecord, AdvertisementRecord } from "../types";
import type { AdminTab } from "./Sidebar";

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies: AdminCompanyRecord[];
  organizations: OfficialOrganizationRecord[];
  ads: AdvertisementRecord[];
  onNavigate: (tab: AdminTab) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  companies,
  organizations,
  ads,
  onNavigate,
}) => {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredCompanies = companies
    .filter((c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.sectorCityName.toLowerCase().includes(query.toLowerCase()) ||
      (c.enrollmentCode && c.enrollmentCode.toLowerCase().includes(query.toLowerCase()))
    )
    .slice(0, 5);

  const filteredOrgs = organizations
    .filter((o) =>
      o.name.toLowerCase().includes(query.toLowerCase()) ||
      o.enrollmentCode.toLowerCase().includes(query.toLowerCase()) ||
      o.city.toLowerCase().includes(query.toLowerCase())
    )
    .slice(0, 3);

  const filteredAds = ads
    .filter((a) =>
      a.sponsorCompanyName.toLowerCase().includes(query.toLowerCase()) ||
      a.campaignTitle.toLowerCase().includes(query.toLowerCase())
    )
    .slice(0, 3);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center pt-24 p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Search Header */}
        <div className="p-4 border-b border-slate-100 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Şirket, şehir, resmi kuruluş veya reklam ara..."
            className="flex-1 bg-transparent border-none outline-none text-sm text-slate-800 placeholder:text-slate-400 font-medium"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Body */}
        <div className="p-3 max-h-[380px] overflow-y-auto space-y-4">
          {/* Companies */}
          {filteredCompanies.length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> Şirketler ({filteredCompanies.length})
              </div>
              <div className="space-y-1">
                {filteredCompanies.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      onNavigate("companies");
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-all text-left group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-sky-600">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.sectorCityName} • {c.country}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {c.packageTier}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Organizations */}
          {filteredOrgs.length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" /> Resmi Kuruluşlar ({filteredOrgs.length})
              </div>
              <div className="space-y-1">
                {filteredOrgs.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => {
                      onNavigate("organizations");
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-all text-left group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-sky-600">
                        {o.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {o.city}, {o.country} • Katılım Kodu: <span className="font-mono font-bold text-purple-700">{o.enrollmentCode}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                      %{o.discountRate} İskonto
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Ads */}
          {filteredAds.length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5" /> Reklam Kampanyaları ({filteredAds.length})
              </div>
              <div className="space-y-1">
                {filteredAds.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      onNavigate("ads");
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-all text-left group"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-sky-600">
                        {a.sponsorCompanyName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.campaignTitle}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-800">
                      {a.monthlyPriceDisplay}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredCompanies.length === 0 && filteredOrgs.length === 0 && filteredAds.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400">
              Sonuç bulunamadı.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Hızlı arama için yazmaya devam edin</span>
          <kbd className="px-1.5 py-0.5 rounded bg-white border text-[10px] font-mono">ESC kapatır</kbd>
        </div>
      </div>
    </div>
  );
};
