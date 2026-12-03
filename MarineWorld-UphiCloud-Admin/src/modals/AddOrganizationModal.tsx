import React, { useState } from "react";
import { X, Landmark, Plus, ShieldCheck, Globe2 } from "lucide-react";
import type { OfficialOrganizationRecord, OrganizationAccreditation } from "../types";
import {
  generateUniqueEnrollmentCode,
  generateUniqueReservationCode,
  generateUniqueSetupEmail,
} from "../services/firebaseService";

interface AddOrganizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddOrganization: (org: Omit<OfficialOrganizationRecord, "id" | "createdAt" | "updatedAt">) => void;
}

export const AddOrganizationModal: React.FC<AddOrganizationModalProps> = ({
  isOpen,
  onClose,
  onAddOrganization,
}) => {
  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [codeId, setCodeId] = useState("");
  const [category, setCategory] = useState<OfficialOrganizationRecord["category"]>("DEVLET_LIMAN");
  const [orgTypeDisplay, setOrgTypeDisplay] = useState("LİMAN BAŞKANLIĞI / OTORİTE");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [region, setRegion] = useState("MEDITERRANEAN");
  const [enrollmentCode, setEnrollmentCode] = useState("");
  const [discountRate, setDiscountRate] = useState(20);
  const [accreditation, setAccreditation] = useState<OrganizationAccreditation>("SOVEREIGN_PARTNER");
  const [officialWebsite, setOfficialWebsite] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [reservationCode, setReservationCode] = useState("");
  const [isReserved, setIsReserved] = useState(true);
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("Marine#2026!");
  const [tagline, setTagline] = useState("B2B Ecosystem & Digital Showroom");
  const [aboutDescription, setAboutDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");

  const resetForm = () => {
    setName("");
    setLegalName("");
    setCodeId(`ORG-${Math.random().toString(36).substring(2, 6).toUpperCase()}`);
    setCategory("DEVLET_LIMAN");
    setOrgTypeDisplay("LİMAN BAŞKANLIĞI / OTORİTE");
    setCity("");
    setCountry("");
    setCountryCode("");
    setRegion("MEDITERRANEAN");
    setEnrollmentCode("");
    setDiscountRate(20);
    setAccreditation("SOVEREIGN_PARTNER");
    setOfficialWebsite("");
    setContactEmail("");
    setReservationCode("");
    setIsReserved(true);
    setSetupEmail("");
    setSetupPassword("Marine#2026!");
    setTagline("B2B Ecosystem & Digital Showroom");
    setAboutDescription("");
    setLogoUrl("");
  };

  React.useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleGenerateEnrollmentCode = () => {
    const code = generateUniqueEnrollmentCode(name || city || "ORG");
    setEnrollmentCode(code);
  };

  const handleGenerateCode = () => {
    const code = generateUniqueReservationCode();
    setReservationCode(code);
  };

  const handleGenerateCredentials = () => {
    const email = generateUniqueSetupEmail(name || city || "org");
    setSetupEmail(email);
    setSetupPassword("Marine#2026!");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    // Guaranteed collision-free auto generation if empty
    const finalEnrollmentCode = (
      enrollmentCode.trim() || generateUniqueEnrollmentCode(name || city)
    ).toUpperCase();

    const finalReservationCode = (
      reservationCode.trim() || generateUniqueReservationCode()
    ).toUpperCase();

    const finalSetupEmail = (
      setupEmail.trim() || generateUniqueSetupEmail(name || city || "org")
    ).toLowerCase();
    const finalSetupPassword = setupPassword.trim() || "Marine#2026!";

    onAddOrganization({
      name: name.trim(),
      legalName: (legalName || name).trim(),
      codeId: codeId.trim() || `ORG-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      category,
      orgTypeDisplay,
      city: city.trim() || "Global Hub",
      country: country.trim() || "International",
      countryCode: countryCode.trim() || "GL",
      region,
      enrollmentCode: finalEnrollmentCode,
      discountRate: Number(discountRate) || 20,
      memberCompanyCount: 1,
      accreditation,
      status: "AKREDİTE",
      officialWebsite: officialWebsite.trim(),
      contactEmail: contactEmail.trim(),
      reservationCode: finalReservationCode,
      isReserved: isReserved !== false,
      reservationStatus: isReserved !== false ? "RESERVED" : "CLAIMED",
      setupEmail: finalSetupEmail,
      setupPassword: finalSetupPassword,
      tagline: tagline.trim() || "B2B Ecosystem & Digital Showroom",
      heroTitle: tagline.trim() || "B2B Ecosystem & Digital Showroom",
      ecosystemSubtitle: tagline.trim() || "B2B Ecosystem & Digital Showroom",
      aboutDescription: aboutDescription.trim() || `Connecting companies, dealers, and partners across ${city || country || "the Mediterranean"}.`,
      description: aboutDescription.trim() || `Connecting companies, dealers, and partners across ${city || country || "the Mediterranean"}.`,
      logo: logoUrl.trim(),
      logoUrl: logoUrl.trim(),
    });

    resetForm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Yeni Resmi Ekosistem Kuruluşu Ekle
              </h2>
              <p className="text-xs text-slate-500 font-normal">
                Liman Otoritesi, Birlik, Deniz Ticaret Odası veya Özel Konsorsiyum tanımlayın.
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[520px] overflow-y-auto">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kuruluş Adı
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn: Istanbul Maritime Port Authority"
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Resmi / Tüzel Unvan
              </label>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Örn: İstanbul Liman Başkanlığı A.Ş."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const cat = e.target.value as any;
                  setCategory(cat);
                  if (cat === "DEVLET_LIMAN") setOrgTypeDisplay("LİMAN BAŞKANLIĞI / OTORİTE");
                  if (cat === "ODA_FEDERASYON") setOrgTypeDisplay("DENİZ TİCARET ODASI");
                  if (cat === "OZEL_EKOSISTEM") setOrgTypeDisplay("ÖZEL EKOSİSTEM KONSORSİYUMU");
                  if (cat === "AKADEMI_ARASTIRMA") setOrgTypeDisplay("AKADEMİ & ARAŞTIRMA");
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
              >
                <option value="DEVLET_LIMAN">Devlet & Liman Otoritesi</option>
                <option value="ODA_FEDERASYON">Oda & Federasyon</option>
                <option value="OZEL_EKOSISTEM">Özel Konsorsiyum</option>
                <option value="AKADEMI_ARASTIRMA">Akademi & Araştırma</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Şehir
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Örn: Istanbul"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ülke & Kod
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Turkey"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none"
                />
                <input
                  type="text"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  placeholder="TR"
                  className="w-14 h-10 px-2 rounded-xl border border-slate-200 text-xs text-center font-bold focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Kurumsal Katılım Kodu (Enrollment Code)
                </label>
                <span className="text-[10px] text-purple-600 font-bold">
                  Boş ise oto-üretilir
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={enrollmentCode}
                  onChange={(e) => setEnrollmentCode(e.target.value.toUpperCase())}
                  placeholder="Örn: MW-ISTAN (veya boş bırakın)"
                  className="flex-1 h-10 px-3 rounded-xl border border-purple-200 bg-purple-50/40 text-xs font-mono font-bold text-purple-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateEnrollmentCode}
                  className="px-3 h-10 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-900 text-xs font-bold cursor-pointer transition-colors shrink-0"
                >
                  Kod Üret
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Boş bırakılırsa diğer kodlarla çakışmayacak benzersiz katılım kodu otomatik üretilir.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Üye Şirket İskonto Oranı (%)
              </label>
              <input
                type="number"
                value={discountRate}
                onChange={(e) => setDiscountRate(Number(e.target.value))}
                min="0"
                max="50"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Akreditasyon Seviyesi
              </label>
              <select
                value={accreditation}
                onChange={(e) => setAccreditation(e.target.value as OrganizationAccreditation)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none"
              >
                <option value="SOVEREIGN_PARTNER">SOVEREIGN_PARTNER</option>
                <option value="STATUTORY_AUTHORITY">STATUTORY_AUTHORITY</option>
                <option value="GLOBAL_ALLIANCE">GLOBAL_ALLIANCE</option>
                <option value="ACCREDITED_BODY">ACCREDITED_BODY</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Resmi Web Sitesi
              </label>
              <input
                type="url"
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* Headline & Description for Public Display */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
              CANLI SAYFA BAŞLIK &amp; AÇIKLAMA (REVİZYON ALANI)
            </span>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Birincil Başlık / Slogan
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Örn: B2B Ecosystem & Digital Showroom"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ekosistem Açıklaması / Alt Başlık
              </label>
              <textarea
                rows={2}
                value={aboutDescription}
                onChange={(e) => setAboutDescription(e.target.value)}
                placeholder="Örn: Connecting companies, dealers, and partners across Türkiye."
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:border-sky-600 leading-relaxed"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Logo Görsel URL Adresi
              </label>
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://firebasestorage.../logo.png"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono bg-white focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          {/* Demo / Yetki Kodu (Opsiyonel) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-800">
                  Demo / Yetki Kodu (Claim Code) - Opsiyonel
                </label>
                <span className="text-[10px] text-sky-600 font-bold">
                  Boş ise oto-üretilir
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={reservationCode}
                  onChange={(e) => setReservationCode(e.target.value.toUpperCase())}
                  placeholder="Örn: MW-9X4K veya A7X9K2 (veya boş bırakın)"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 font-mono text-xs uppercase font-bold focus:outline-none focus:border-sky-600 bg-white"
                />
                <button
                  type="button"
                  onClick={handleGenerateCode}
                  className="px-3 h-10 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer transition-colors shrink-0"
                >
                  Kod Üret
                </button>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                Boş bırakılırsa diğer kodlarla çakışmayacak benzersiz 6 haneli yetki kodu otomatik üretilir ve hesap rezerve edilir.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="addChkReserved"
                checked={isReserved}
                onChange={(e) => setIsReserved(e.target.checked)}
                className="rounded text-sky-600 cursor-pointer"
              />
              <label htmlFor="addChkReserved" className="text-xs text-slate-700 cursor-pointer">
                Demo / Rezerve Ekosistem olarak işaretle (yetkili kullanıcı kodu girip devralana kadar demo kalır)
              </label>
            </div>

            {/* Demo Credentials Inputs */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-800">
                  Demo Giriş Bilgileri (E-posta & Şifre)
                </span>
                <button
                  type="button"
                  onClick={handleGenerateCredentials}
                  className="px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-800 text-[10px] font-bold cursor-pointer transition-colors"
                >
                  Mail & Şifre Üret
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Demo Giriş E-posta
                  </label>
                  <input
                    type="email"
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="Örn: setup.kurulus@marineworld.city"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:border-sky-600"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Boş ise benzersiz oto-üretilir.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Demo Giriş Şifresi
                  </label>
                  <input
                    type="text"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Marine#2026!"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:border-sky-600"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Varsayılan: Marine#2026!
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              İptal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold shadow-sm"
            >
              Kuruluşu Kaydet & Kodu Aktifleştir
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
