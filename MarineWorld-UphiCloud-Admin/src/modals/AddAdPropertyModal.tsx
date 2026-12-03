import React, { useState, useEffect, useMemo } from "react";
import { X, Megaphone, Plus, DollarSign, Globe2, Building2, Layers, Search, ShieldCheck } from "lucide-react";
import type { AdvertisementRecord, PropertySlotType } from "../types";
import { SECTOR_CITIES, CANONICAL_REGIONS, getStoredTariffs, type SectorCityOption, type CanonicalRegionOption } from "../constants/sectorData";

interface AddAdPropertyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddAd: (ad: Omit<AdvertisementRecord, "id" | "createdAt" | "updatedAt">) => void;
}

export const AddAdPropertyModal: React.FC<AddAdPropertyModalProps> = ({
  isOpen,
  onClose,
  onAddAd,
}) => {
  const [tariffs, setTariffs] = useState(() => getStoredTariffs());
  const [sponsorCompanyName, setSponsorCompanyName] = useState("");
  const [campaignTitle, setCampaignTitle] = useState("");
  const [sectorCitySearch, setSectorCitySearch] = useState("");
  
  const [selectedCity, setSelectedCity] = useState<SectorCityOption>(SECTOR_CITIES[0]);
  const [regionEdition, setRegionEdition] = useState<string>("GLOBAL");
  const [slotType, setSlotType] = useState<PropertySlotType>("DIGITAL_PROPERTY_FLAGSHIP");
  
  const [country, setCountry] = useState("Global");
  const [countryCode, setCountryCode] = useState("GL");

  // Sync tariffs when modal opens or tariffs update
  useEffect(() => {
    if (isOpen) {
      setTariffs(getStoredTariffs());
    }
  }, [isOpen]);

  useEffect(() => {
    const handleTariffsUpdated = () => {
      setTariffs(getStoredTariffs());
    };
    window.addEventListener("mw_admin_tariffs_updated", handleTariffsUpdated);
    return () => window.removeEventListener("mw_admin_tariffs_updated", handleTariffsUpdated);
  }, []);

  // Compute standard prices from active tariff configuration
  const tariffPrices = useMemo(() => {
    const flagshipAnnual = parseFloat(tariffs.flagshipAdPrice) || 45000;
    const districtsAnnual = parseFloat(tariffs.districtsAdPrice) || 18000;
    const presenceAnnual = parseFloat(tariffs.presenceAdPrice) || 4800;

    return {
      DIGITAL_PROPERTY_FLAGSHIP: {
        annual: flagshipAnnual,
        monthly: Math.round(flagshipAnnual / 12),
        name: "Landmark Frontage (Hero Digital Property)",
      },
      DIGITAL_PROPERTY_DISTRICTS: {
        annual: districtsAnnual,
        monthly: Math.round(districtsAnnual / 12),
        name: "Regional Showroom 01 (City Districts)",
      },
      DIGITAL_PROPERTY_COMPANY_PRESENCE: {
        annual: presenceAnnual,
        monthly: Math.round(presenceAnnual / 12),
        name: "Business District Slot 02 (Company Presence)",
      },
    };
  }, [tariffs]);

  const [monthlyPrice, setMonthlyPrice] = useState<number>(tariffPrices.DIGITAL_PROPERTY_FLAGSHIP.monthly);

  // Update monthly price when slot type or tariffs change
  useEffect(() => {
    const current = tariffPrices[slotType];
    if (current) {
      setMonthlyPrice(current.monthly);
    }
  }, [slotType, tariffPrices]);

  const filteredCities = useMemo(() => {
    if (!sectorCitySearch.trim()) return SECTOR_CITIES;
    const q = sectorCitySearch.toLowerCase().trim();
    return SECTOR_CITIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.domain.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [sectorCitySearch]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorCompanyName.trim() || !campaignTitle.trim() || !selectedCity) return;

    const currentSlot = tariffPrices[slotType];
    const annualVal = monthlyPrice * 12;

    const slotCode =
      slotType === "DIGITAL_PROPERTY_FLAGSHIP"
        ? "LM-01"
        : slotType === "DIGITAL_PROPERTY_DISTRICTS"
        ? "FS-01"
        : "PR-01";

    const canonicalPropertyKey = `${selectedCity.id}::${regionEdition}::${slotCode}`;

    onAddAd({
      sponsorCompanyName: sponsorCompanyName.trim(),
      campaignTitle: campaignTitle.trim(),
      sectorCityId: selectedCity.id,
      sectorCityName: `${selectedCity.name} (${selectedCity.domain})`,
      country: country.trim() || "Global",
      countryCode: countryCode.trim() || "GL",
      slotType,
      slotTypeName: currentSlot?.name || "DIGITAL PROPERTY FLAGSHIP",
      regionEdition,
      monthlyPrice: Number(monthlyPrice),
      monthlyPriceDisplay: `$${monthlyPrice.toLocaleString("en-US")}/ay`,
      annualPrice: annualVal,
      canonicalPropertyKey,
      status: "İNCELEMEDE",
      reservationNotes: `Admin Masasından doğrudan tanımlandı (${selectedCity.domain} - ${regionEdition}).`,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Yeni Şehir Reklam Alanı & Sponsorluk Tanımla
              </h2>
              <p className="text-xs text-slate-500 font-normal">
                MarineWorld sektör şehirleri ve bölgesel edisyonlarda yayınlanacak kurumsal reklam mülkü.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[580px] overflow-y-auto">
          {/* Sponsor Company & Campaign Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sponsor Şirket Adı <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={sponsorCompanyName}
                onChange={(e) => setSponsorCompanyName(e.target.value)}
                placeholder="Örn: Poseidon Advanced Propulsion"
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-sky-600 shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kampanya Başlığı & Reklam Mesajı <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                placeholder="Örn: Next-Gen Zero-Emission Propulsion Systems"
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-sky-600 shadow-2xs"
              />
            </div>
          </div>

          {/* Sektörel Şehir & Bölge Edisyonu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Sektörel Şehir (Tüm 82 Sektör Şehri) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Sektörel Şehir ({SECTOR_CITIES.length} Şehir) <span className="text-rose-500">*</span>
                </label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {selectedCity.code}
                </span>
              </div>
              <select
                value={selectedCity.id}
                onChange={(e) => {
                  const found = SECTOR_CITIES.find((c) => c.id === e.target.value);
                  if (found) setSelectedCity(found);
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-sky-600 shadow-2xs"
              >
                {SECTOR_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.domain} — {c.name} ({c.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Bölge Edisyonu (Tüm 8 Bölge) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Bölge Edisyonu ({CANONICAL_REGIONS.length} Bölge) <span className="text-rose-500">*</span>
              </label>
              <select
                value={regionEdition}
                onChange={(e) => setRegionEdition(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-sky-600 shadow-2xs"
              >
                {CANONICAL_REGIONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mülk / Slot Tipi (Tarifeye Göre Seçim Kartları) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700">
                Mülk / Slot Tipi & Tarife Fiyatı <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] font-medium text-slate-400">
                Tarife Yapılandırmasından senkronize edilmektedir
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Landmark Frontage */}
              <button
                type="button"
                onClick={() => {
                  setSlotType("DIGITAL_PROPERTY_FLAGSHIP");
                  setMonthlyPrice(tariffPrices.DIGITAL_PROPERTY_FLAGSHIP.monthly);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  slotType === "DIGITAL_PROPERTY_FLAGSHIP"
                    ? "border-amber-500/80 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                      Tier 1 · Mega Hero
                    </span>
                    {slotType === "DIGITAL_PROPERTY_FLAGSHIP" && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 ring-4 ring-amber-100" />
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">
                    Landmark Frontage
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Ana Şehir Vitrini & Prime Banner
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100">
                  <div className="text-xs font-extrabold text-slate-900">
                    ${tariffPrices.DIGITAL_PROPERTY_FLAGSHIP.annual.toLocaleString("en-US")} <span className="text-[10px] font-normal text-slate-500">/ yıl</span>
                  </div>
                  <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                    (${tariffPrices.DIGITAL_PROPERTY_FLAGSHIP.monthly.toLocaleString("en-US")} / ay)
                  </div>
                </div>
              </button>

              {/* Regional Showroom 01 */}
              <button
                type="button"
                onClick={() => {
                  setSlotType("DIGITAL_PROPERTY_DISTRICTS");
                  setMonthlyPrice(tariffPrices.DIGITAL_PROPERTY_DISTRICTS.monthly);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  slotType === "DIGITAL_PROPERTY_DISTRICTS"
                    ? "border-sky-500/80 bg-sky-50/40 ring-2 ring-sky-400/20 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">
                      Tier 2 · Showroom
                    </span>
                    {slotType === "DIGITAL_PROPERTY_DISTRICTS" && (
                      <span className="w-2 h-2 rounded-full bg-sky-500 ring-4 ring-sky-100" />
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">
                    Regional Showroom 01
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bölgesel Şovrum & Sektör Bölgesi
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100">
                  <div className="text-xs font-extrabold text-slate-900">
                    ${tariffPrices.DIGITAL_PROPERTY_DISTRICTS.annual.toLocaleString("en-US")} <span className="text-[10px] font-normal text-slate-500">/ yıl</span>
                  </div>
                  <div className="text-[10px] text-sky-700 font-semibold mt-0.5">
                    (${tariffPrices.DIGITAL_PROPERTY_DISTRICTS.monthly.toLocaleString("en-US")} / ay)
                  </div>
                </div>
              </button>

              {/* Business District Slot 02 */}
              <button
                type="button"
                onClick={() => {
                  setSlotType("DIGITAL_PROPERTY_COMPANY_PRESENCE");
                  setMonthlyPrice(tariffPrices.DIGITAL_PROPERTY_COMPANY_PRESENCE.monthly);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  slotType === "DIGITAL_PROPERTY_COMPANY_PRESENCE"
                    ? "border-indigo-500/80 bg-indigo-50/40 ring-2 ring-indigo-400/20 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800">
                      Tier 3 · Presence
                    </span>
                    {slotType === "DIGITAL_PROPERTY_COMPANY_PRESENCE" && (
                      <span className="w-2 h-2 rounded-full bg-indigo-500 ring-4 ring-indigo-100" />
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">
                    Business District Slot 02
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Standart İş Bölgesi ve Dizin Kartı
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100">
                  <div className="text-xs font-extrabold text-slate-900">
                    ${tariffPrices.DIGITAL_PROPERTY_COMPANY_PRESENCE.annual.toLocaleString("en-US")} <span className="text-[10px] font-normal text-slate-500">/ yıl</span>
                  </div>
                  <div className="text-[10px] text-indigo-700 font-semibold mt-0.5">
                    (${tariffPrices.DIGITAL_PROPERTY_COMPANY_PRESENCE.monthly.toLocaleString("en-US")} / ay)
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Fiyatlandırma ve Konum Detayı */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Aylık Tutar (USD)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">$</span>
                <input
                  type="number"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(Math.max(0, Number(e.target.value)))}
                  className="w-full h-10 pl-7 pr-3 rounded-xl border border-slate-200 text-xs font-extrabold text-slate-900 focus:outline-none focus:border-sky-600 shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ülke / Konum
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Örn: Monaco / Global"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-sky-600 shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ülke Kodu (ISO-2)
              </label>
              <input
                type="text"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                placeholder="MC / GL"
                maxLength={3}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold font-mono text-slate-800 uppercase focus:outline-none focus:border-sky-600 shadow-2xs"
              />
            </div>
          </div>

          {/* Tarife Özet Bilgisi Banner */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold text-slate-800">Seçili Mülk: </span>
                <span className="font-mono text-slate-600">{selectedCity.domain} · {regionEdition} · {slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? "LM-01" : slotType === "DIGITAL_PROPERTY_DISTRICTS" ? "FS-01" : "PR-01"}</span>
              </div>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span className="text-slate-500">Aylık: <strong className="text-slate-900">${monthlyPrice.toLocaleString("en-US")}</strong></span>
              <span className="text-slate-300">|</span>
              <span className="text-emerald-700 font-bold">1 Yıllık Toplam: ${(monthlyPrice * 12).toLocaleString("en-US")}</span>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] active:scale-[0.99] text-white text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Reklamı Kaydet & İncelemeye Al</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
