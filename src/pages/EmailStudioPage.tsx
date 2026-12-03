import React, { useState, useEffect, useRef, useMemo } from "react";
import type { SectorConfig } from "@/lib/types";
import { getCompanies } from "@/lib/registry";
import {
  authenticateEmailStudioUser,
  getStoredEmailStudioSession,
  clearEmailStudioSession,
  saveEmailStudioCampaign,
  subscribeEmailStudioCampaigns,
  recordCampaignCopy,
  recordCampaignSend,
  sendStudioDirectEmail,
  type EmailStudioUser,
  type EmailStudioCampaign,
} from "@/lib/services/emailStudioService";
import {
  generateEmailHtml,
  getDefaultTemplateTexts,
  type EmailTemplateTexts,
} from "@/lib/services/emailTemplateBuilder";
import {
  Mail,
  Copy,
  Download,
  ExternalLink,
  Shield,
  Lock,
  User,
  LogOut,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Building2,
  Share2,
  Save,
  ArrowRight,
  Eye,
  RefreshCw,
  Search,
  KeyRound,
  Send,
  RotateCcw,
  FileText,
  Layers,
  Compass,
  LayoutGrid,
  Globe,
  Radio,
} from "lucide-react";
import { getReservedCompanyBySlug } from "@/lib/services/reservedCompanyService";

interface EmailStudioPageProps {
  config: SectorConfig;
  onNavigate?: (path: string) => void;
}

type EditorTab =
  | "SEND"
  | "HERO"
  | "RESERVED"
  | "TILES"
  | "JOURNEY"
  | "NEXT_STEPS"
  | "ECOSYSTEM";

export const EmailStudioPage: React.FC<EmailStudioPageProps> = ({ config }) => {
  // Session State
  const [currentUser, setCurrentUser] = useState<EmailStudioUser | null>(getStoredEmailStudioSession);

  // Login Form States
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Editor Form States - Identity & Links
  const [company, setCompany] = useState("Northstar Marine");
  const [companySlug, setCompanySlug] = useState("northstar-marine");
  const [seriesName, setSeriesName] = useState("business-url");
  const [recipient, setRecipient] = useState("");
  const [companyUrl, setCompanyUrl] = useState("https://marineworld.city/intro/northstar-marine/business-url");
  const [ecosystemUrl, setEcosystemUrl] = useState("https://marineworld.city/ecosystem/access");
  const [institutionalUrl, setInstitutionalUrl] = useState("https://marineworld.city/ecosystem/access");
  const [reservedAccountCode, setReservedAccountCode] = useState("");

  // Direct Send States
  const [recipientEmails, setRecipientEmails] = useState("");
  const [emailSubject, setEmailSubject] = useState("Northstar Marine | MarineWorld.City — Your AI-Native Company & Business Twin");
  const [isSending, setIsSending] = useState(false);

  // Active Tab for Editor
  const [activeTab, setActiveTab] = useState<EditorTab>("SEND");

  // Template Texts Customization
  const [customTexts, setCustomTexts] = useState<Partial<EmailTemplateTexts>>({});

  // Autocomplete & Company suggestions
  const [companySearch, setCompanySearch] = useState("");
  const [showCompanySuggestions, setShowCompanySuggestions] = useState(false);

  // Status & UI States
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [recentCampaigns, setRecentCampaigns] = useState<EmailStudioCampaign[]>([]);

  // Preview Iframe Ref
  const previewRef = useRef<HTMLIFrameElement>(null);

  // All registered companies in MarineWorld for quick suggestion
  const allCompanies = useMemo(() => {
    try {
      return getCompanies(config);
    } catch {
      return [];
    }
  }, [config]);

  const filteredCompanies = useMemo(() => {
    if (!companySearch.trim()) return allCompanies.slice(0, 8);
    const q = companySearch.toLowerCase();
    return allCompanies.filter((c) => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)).slice(0, 8);
  }, [allCompanies, companySearch]);

  // Derived LinkedIn Intro URL
  const calculatedIntroUrl = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://marineworld.city";
    return `${origin}/intro/${companySlug}/${seriesName}`;
  }, [companySlug, seriesName]);

  // Default Template Texts for current company
  const defaultTexts = useMemo(() => {
    return getDefaultTemplateTexts(company, recipient);
  }, [company, recipient]);

  // Helper to read current text (custom text if edited, else default)
  const getTextValue = (key: keyof EmailTemplateTexts): string => {
    if (customTexts[key] !== undefined) {
      return customTexts[key] as string;
    }
    return (defaultTexts[key] as string) || "";
  };

  // Helper to update a custom text field
  const updateCustomText = (key: keyof EmailTemplateTexts, val: string) => {
    setCustomTexts((prev) => ({
      ...prev,
      [key]: val,
    }));
  };

  // Reset all custom texts back to template defaults
  const handleResetToDefaults = () => {
    setCustomTexts({});
    setEmailSubject(defaultTexts.emailSubject);
    setStatusMessage({
      text: "Tüm şablon metinleri orijinal varsayılanlarına sıfırlandı.",
      type: "info",
    });
  };

  // Sync companySlug when company changes
  const updateCompanySelection = (name: string, customSlug?: string) => {
    const slug =
      customSlug ||
      name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    setCompany(name);
    setCompanySlug(slug);
    const origin = typeof window !== "undefined" ? window.location.origin : "https://marineworld.city";
    const newIntroUrl = `${origin}/intro/${slug}/${seriesName}`;
    setCompanyUrl(newIntroUrl);
    setShowCompanySuggestions(false);

    // Update subject if unchanged from default pattern
    setEmailSubject(`${name} | MarineWorld.City — Your AI-Native Company & Business Twin`);

    // Auto-check if this company has a reserved code
    getReservedCompanyBySlug(slug).then((rc) => {
      if (rc && rc.reservationCode && rc.reservationStatus !== "CLAIMED") {
        setReservedAccountCode(rc.reservationCode);
      }
    });
  };

  const updateSeriesSelection = (newSeries: string) => {
    const cleanSeries =
      newSeries
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, "-")
        .replace(/^-|-$/g, "") || "business-url";
    setSeriesName(cleanSeries);
    const origin = typeof window !== "undefined" ? window.location.origin : "https://marineworld.city";
    setCompanyUrl(`${origin}/intro/${companySlug}/${cleanSeries}`);
  };

  // Generate Current HTML
  const currentEmailHtml = useMemo(() => {
    return generateEmailHtml({
      company,
      recipient,
      companyUrl,
      ecosystemUrl,
      institutionalUrl,
      reservationCode: reservedAccountCode.trim() || undefined,
      claimUrl: `${typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/${companySlug}/claim`,
      texts: {
        ...customTexts,
        emailSubject,
      },
    });
  }, [
    company,
    recipient,
    companyUrl,
    ecosystemUrl,
    institutionalUrl,
    reservedAccountCode,
    companySlug,
    customTexts,
    emailSubject,
  ]);

  // Update Preview iframe
  useEffect(() => {
    if (previewRef.current && currentUser) {
      previewRef.current.srcdoc = currentEmailHtml;
    }
  }, [currentEmailHtml, currentUser]);

  // Subscribe to recent campaigns from Firestore
  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeEmailStudioCampaigns((list) => {
      setRecentCampaigns(list);
    });
    return () => unsub();
  }, [currentUser]);

  // Handle Login
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");

    const res = await authenticateEmailStudioUser(loginEmail, loginPassword);
    setLoginLoading(false);

    if (res.success && res.user) {
      setCurrentUser(res.user);
      setStatusMessage({ text: `Hoş geldiniz, ${res.user.name}.`, type: "success" });
    } else {
      setLoginError(res.error || "Giriş başarısız. Lütfen bilgilerinizi kontrol edin.");
    }
  };

  const handleLogout = () => {
    clearEmailStudioSession();
    setCurrentUser(null);
  };

  // Direct Send Action: Sends via authenticated SMTP (contact@marineworld.city)
  const handleSendDirectEmail = async () => {
    if (!currentUser) return;
    const raw = recipientEmails.trim();
    if (!raw) {
      setStatusMessage({
        text: "Lütfen en az bir geçerli alıcı e-posta adresi yazınız.",
        type: "error",
      });
      return;
    }

    const list = raw
      .split(/[,;\n\r]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

    if (list.length === 0) {
      setStatusMessage({
        text: "Yazdığınız adresler arasında geçerli bir e-posta formatı bulunamadı.",
        type: "error",
      });
      return;
    }

    setIsSending(true);
    try {
      const res = await sendStudioDirectEmail({
        recipients: list,
        subject: emailSubject || `${company} | MarineWorld.City`,
        html: currentEmailHtml,
        fromName: "MarineWorld.City",
      });

      if (res.success) {
        setStatusMessage({
          text: `✓ E-posta başarıyla gönderildi: ${list.join(", ")} (Gönderen: contact@marineworld.city)`,
          type: "success",
        });

        // Save campaign and record send
        const saved = await saveEmailStudioCampaign({
          companyName: company,
          companySlug,
          seriesName,
          recipientName: recipient || undefined,
          recipientEmails: list,
          subject: emailSubject,
          companyUrl,
          ecosystemUrl,
          institutionalUrl,
          introUrl: calculatedIntroUrl,
          createdByEmail: currentUser.email,
          createdByName: currentUser.name,
          customTexts: customTexts as Record<string, string>,
        });

        if (saved.id) {
          await recordCampaignSend(saved.id, list, emailSubject);
        }
      } else {
        setStatusMessage({
          text: `Gönderim başarısız: ${res.error || "Bilinmeyen hata"}`,
          type: "error",
        });
      }
    } catch (err: any) {
      setStatusMessage({
        text: `Gönderim sırasında hata oluştu: ${err.message || ""}`,
        type: "error",
      });
    } finally {
      setIsSending(false);
    }
  };

  // Copy Email Body to Clipboard (HTML + Plain text)
  const handleCopyEmailBody = async () => {
    try {
      const doc = new DOMParser().parseFromString(currentEmailHtml, "text/html");
      const htmlBody = doc.body.innerHTML;
      const plainText = doc.body.innerText;

      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([htmlBody], { type: "text/html" }),
            "text/plain": new Blob([plainText], { type: "text/plain" }),
          }),
        ]);
      } else {
        const frame = previewRef.current;
        if (frame && frame.contentDocument) {
          const d = frame.contentDocument;
          d.body.contentEditable = "true";
          const range = d.createRange();
          range.selectNodeContents(d.body);
          const sel = d.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
          d.execCommand("copy");
          sel?.removeAllRanges();
          d.body.contentEditable = "false";
        }
      }

      setStatusMessage({
        text: "Biçimlendirilmiş e-posta gövdesi panoya kopyalandı! Yeni e-postanızın içine yapıştırabilirsiniz.",
        type: "success",
      });

      handleSaveCampaign(true);
    } catch (err: any) {
      console.warn("Copy error:", err);
      setStatusMessage({
        text: "Kopyalama izni alınamadı. Lütfen önizleme alanını seçip kopyalayınız.",
        type: "error",
      });
    }
  };

  // Copy LinkedIn Intro Link
  const handleCopyIntroLink = () => {
    navigator.clipboard.writeText(calculatedIntroUrl);
    setStatusMessage({
      text: `LinkedIn Intro bağlantısı panoya kopyalandı: ${calculatedIntroUrl}`,
      type: "success",
    });
  };

  // Download HTML File
  const handleDownloadHtml = () => {
    const filename = `${companySlug || "company"}-marineworld-intro.html`;
    const blob = new Blob([currentEmailHtml], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);

    setStatusMessage({
      text: `${filename} indirildi. (E-posta gönderirken bu dosyayı eklemeyiniz; gövdeyi kopyalayınız veya doğrudan gönderiniz).`,
      type: "info",
    });
  };

  // Save Campaign to Firebase
  const handleSaveCampaign = async (silent = false) => {
    if (!currentUser) return;
    setIsSaving(true);
    try {
      const saved = await saveEmailStudioCampaign({
        companyName: company,
        companySlug,
        seriesName,
        recipientName: recipient || undefined,
        recipientEmails: recipientEmails
          ? recipientEmails.split(/[,;\n\r]+/).map((e) => e.trim()).filter(Boolean)
          : undefined,
        subject: emailSubject,
        companyUrl,
        ecosystemUrl,
        institutionalUrl,
        introUrl: calculatedIntroUrl,
        createdByEmail: currentUser.email,
        createdByName: currentUser.name,
        customTexts: customTexts as Record<string, string>,
      });

      if (saved.id) {
        recordCampaignCopy(saved.id);
      }

      if (!silent) {
        setStatusMessage({
          text: `Kampanya Firebase'e kaydedildi (${saved.id}). Admin panelinde görüntülenebilir.`,
          type: "success",
        });
      }
    } catch (err: any) {
      if (!silent) {
        setStatusMessage({
          text: "Kaydedilirken hata oluştu: " + (err.message || ""),
          type: "error",
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  // ─── Render: Login Gate (If not logged in) ──────────────────────────
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#0b1424] text-slate-100 flex flex-col justify-center items-center p-4">
        {/* Top Brand Logo */}
        <div className="flex items-center gap-2.5 mb-8">
          <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 100 100" role="img" aria-label="MarineWorld.City">
            <rect x="43" y="2" width="14" height="14" fill="#1E93B3" />
            <rect x="32" y="24" width="36" height="7" fill="#0F2651" />
            <rect x="22" y="38" width="56" height="7" fill="#0F2651" />
            <rect x="9" y="52" width="82" height="7" fill="#0F2651" />
            <rect x="22" y="66" width="56" height="7" fill="#0F2651" />
            <rect x="32" y="80" width="36" height="7" fill="#0F2651" />
          </svg>
          <div className="text-left">
            <div className="font-extrabold text-white text-base tracking-wider leading-none">MARINEWORLD.CITY</div>
            <div className="text-[10px] font-bold text-cyan-400 tracking-widest uppercase">E-MAIL STUDIO · EKİP GİRİŞİ</div>
          </div>
        </div>

        <div className="w-full max-w-md bg-[#111f38] border border-cyan-500/20 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1 text-center">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 mx-auto flex items-center justify-center mb-3">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">Yetkili Ekip Girişi</h1>
            <p className="text-xs text-slate-400">
              Bu alan yalnızca yetkili MarineWorld tanıtım ekibine özeldir.
            </p>
          </div>

          {loginError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 tracking-wide uppercase">E-Posta Adresi</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="email"
                  required
                  placeholder="admin@marineworld.city"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 tracking-wide uppercase">Parola</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loginLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              <span>{loginLoading ? "Doğrulanıyor..." : "Studio'ya Giriş Yap"}</span>
            </button>
          </form>

          <div className="p-3 bg-white/5 rounded-xl border border-white/10 text-[11px] text-slate-400 space-y-1">
            <span className="font-bold text-slate-300 block">Kullanıcı Bilgileri Hakkında:</span>
            <p>
              Mail kullanıcıları Admin Panelindeki <strong>“Mail Kullanıcıları &amp; Studio”</strong> bölümünden eklenip yönetilmektedir.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ─── Render: Email Studio Workspace (Authenticated) ─────────────────
  return (
    <div className="min-h-screen bg-[#0b1424] text-slate-100 flex flex-col font-sans">
      {/* Top Header Bar */}
      <header className="bg-[#0f1d35] border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-3">
          <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 100 100" role="img" aria-label="MarineWorld.City">
            <rect x="43" y="2" width="14" height="14" fill="#1E93B3" />
            <rect x="32" y="24" width="36" height="7" fill="#0F2651" />
            <rect x="22" y="38" width="56" height="7" fill="#0F2651" />
            <rect x="9" y="52" width="82" height="7" fill="#0F2651" />
            <rect x="22" y="66" width="56" height="7" fill="#0F2651" />
            <rect x="32" y="80" width="36" height="7" fill="#0F2651" />
          </svg>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm sm:text-base text-white tracking-wider">MARINEWORLD.CITY</span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-400/10 border border-cyan-400/30 text-cyan-300 font-extrabold text-[9px] uppercase tracking-wider">
                E-MAIL STUDIO
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Müşteriye Özel Tanıtım · Tüm Şablon Metinlerini Düzenle &amp; Doğrudan Resmi E-Posta Gönder
            </p>
          </div>
        </div>

        {/* User Badge & Actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-200 font-semibold">{currentUser.name}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold uppercase">
              {currentUser.role}
            </span>
          </div>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 transition-all border border-slate-700"
          >
            <span>Canlı Portal</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>

          <button
            onClick={handleLogout}
            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
            title="Oturumu Kapat"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Status Bar */}
      {statusMessage && (
        <div
          className={`py-2 px-4 text-xs font-semibold text-center flex items-center justify-center gap-2 border-b ${
            statusMessage.type === "success"
              ? "bg-emerald-950/80 border-emerald-500/30 text-emerald-300"
              : statusMessage.type === "error"
              ? "bg-rose-950/80 border-rose-500/30 text-rose-300"
              : "bg-sky-950/80 border-sky-500/30 text-sky-300"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : statusMessage.type === "error" ? (
            <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="ml-2 text-slate-400 hover:text-white font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Workspace: Left Controls + Right Live Preview */}
      <div className="flex-1 max-w-[1700px] w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls Panel */}
        <aside className="lg:col-span-5 bg-[#111f38] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl lg:sticky lg:top-16 max-h-[calc(100vh-80px)] overflow-y-auto">
          {/* Top Panel Bar */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-cyan-400">
                  Şablon Editörü &amp; Gönderici
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[9px] font-bold border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Canlı Önizleme
                </span>
              </div>
              <h1 className="text-lg font-black text-white tracking-tight mt-0.5">
                {company}
              </h1>
            </div>

            <button
              type="button"
              onClick={handleResetToDefaults}
              className="text-[10px] text-slate-400 hover:text-white px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-slate-700 flex items-center gap-1 transition-all cursor-pointer"
              title="Tüm düzenlenmiş metinleri orijinal varsayılanlarına sıfırla"
            >
              <RotateCcw className="w-3 h-3 text-cyan-400" />
              <span>Varsayılana Dön</span>
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 p-1 bg-[#0c1626] rounded-xl border border-slate-800 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setActiveTab("SEND")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "SEND"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Gönder</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("HERO")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "HERO"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Giriş</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("RESERVED")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "RESERVED"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Kod</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("TILES")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "TILES"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>3 Kart</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("JOURNEY")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "JOURNEY"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Adımlar</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("NEXT_STEPS")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "NEXT_STEPS"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Sonraki</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ECOSYSTEM")}
              className={`py-2 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === "ECOSYSTEM"
                  ? "bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Alt Bilgi</span>
            </button>
          </div>

          {/* TAB 1: Gönderim & Alıcılar (Direct Send & Core Link Controls) */}
          {activeTab === "SEND" && (
            <div className="space-y-4 pt-1">
              {/* Direct SMTP Send Callout */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-cyan-950/40 to-blue-950/40 border border-cyan-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Send className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-black text-white uppercase tracking-wider">
                      Doğrudan E-Posta Gönder
                    </span>
                  </div>
                  <span className="text-[9px] font-mono font-bold text-cyan-300 px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/30 flex items-center gap-1">
                    <Radio className="w-2.5 h-2.5 text-cyan-400 animate-pulse" />
                    contact@marineworld.city
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-200 uppercase tracking-wider flex items-center justify-between">
                    <span>Hedef Alıcı E-Postaları</span>
                    <span className="text-[10px] text-cyan-300 font-normal lowercase">(virgül veya yeni satırla çoklu yazabilirsiniz)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={recipientEmails}
                    onChange={(e) => setRecipientEmails(e.target.value)}
                    placeholder="ornek@sirket.com, yonetim@sirket.com"
                    className="w-full bg-[#0c1626] border border-cyan-500/40 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 font-mono transition-all"
                  />
                  <p className="text-[10px] text-slate-400">
                    Sistemde kayıtlı şifre gönderdiğimiz resmi <strong>contact@marineworld.city</strong> hesabı üzerinden doğrudan alıcı kutusuna iletilir.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                    E-Posta Konusu (Subject)
                  </label>
                  <input
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Konu başlığı..."
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-semibold"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSendDirectEmail}
                  disabled={isSending}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-400/25 cursor-pointer disabled:opacity-50"
                >
                  {isSending ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 stroke-[2.5]" />
                  )}
                  <span>{isSending ? "E-Posta İletiliyor..." : "E-Postayı Şimdi Gönder"}</span>
                </button>
              </div>

              {/* Company Selection / Autocomplete */}
              <div className="space-y-1.5 relative">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                    Firma Adı
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCompanySuggestions(!showCompanySuggestions)}
                    className="text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
                  >
                    {showCompanySuggestions ? "Kapat" : "Dizinden Seç (348+)"}
                  </button>
                </div>

                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => {
                      updateCompanySelection(e.target.value);
                      setCompanySearch(e.target.value);
                    }}
                    onFocus={() => setShowCompanySuggestions(true)}
                    placeholder="Örn. Northstar Marine"
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-semibold"
                  />
                </div>

                {showCompanySuggestions && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-[#0c1626] border border-cyan-500/30 rounded-xl shadow-2xl max-h-56 overflow-y-auto z-40 p-1 divide-y divide-slate-800">
                    <div className="p-2 text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1.5 bg-[#0e1b30]">
                      <Search className="w-3 h-3 text-cyan-400" />
                      <span>MarineWorld Kayıtlı Şirketleri</span>
                    </div>
                    {filteredCompanies.map((c) => (
                      <button
                        key={c.id || c.slug}
                        type="button"
                        onClick={() => updateCompanySelection(c.name, c.slug)}
                        className="w-full text-left p-2 hover:bg-cyan-500/10 rounded-lg text-xs text-slate-200 hover:text-cyan-300 flex items-center justify-between transition-all cursor-pointer"
                      >
                        <span className="font-semibold truncate">{c.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-2">
                          {c.cityIds?.[0] || (c as any).cityId || "shipyard"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Series Name & Presets */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  Seri Adı (URL Uzantısı)
                </label>
                <input
                  type="text"
                  value={seriesName}
                  onChange={(e) => updateSeriesSelection(e.target.value)}
                  placeholder="business-url"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 font-mono transition-all"
                />

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {["business-url", "executive-brief", "maritime-network", "digital-twin"].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => updateSeriesSelection(chip)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-all ${
                        seriesName === chip
                          ? "bg-cyan-400 text-slate-950 font-bold"
                          : "bg-white/5 hover:bg-white/10 text-slate-400"
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reserved Account Code Field */}
              <div className="space-y-1.5 p-3 rounded-xl bg-amber-950/20 border border-amber-500/30">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Rezerve Hesap Kodu (Claim)</span>
                  </label>
                  {reservedAccountCode && (
                    <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30">
                      E-POSTAYA EKLENDİ
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={6}
                  value={reservedAccountCode}
                  onChange={(e) => setReservedAccountCode(e.target.value.toUpperCase())}
                  placeholder="Örn. A7X9K2 (Firma için tanımlanmış 6 haneli kod)"
                  className="w-full bg-[#0c1626] border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-amber-300 placeholder-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 font-mono font-bold uppercase tracking-widest transition-all"
                />
              </div>

              {/* Recipient Name */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                  <span>Alıcı Kişi Hitabı</span>
                  <span className="text-[10px] text-slate-500 font-normal lowercase">(isteğe bağlı)</span>
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Örn. Alex Morgan"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                />
              </div>

              {/* Main CTA Destination URL */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  E-Postadaki Ana CTA Adresi
                </label>
                <input
                  type="text"
                  value={companyUrl}
                  onChange={(e) => setCompanyUrl(e.target.value)}
                  placeholder="https://marineworld.city/intro/..."
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono text-[11px] transition-all"
                />
              </div>

              {/* Quick Actions (Copy, Save, Download) */}
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={handleCopyEmailBody}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 border border-white/10 cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-cyan-400" />
                  <span>E-Posta Gövdesini Panoya Kopyala</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyIntroLink}
                    className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-[11px] tracking-wide transition-all flex items-center justify-center gap-1.5 border border-white/5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Link Kopyala</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveCampaign(false)}
                    disabled={isSaving}
                    className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-[11px] tracking-wide transition-all flex items-center justify-center gap-1.5 border border-white/5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isSaving ? "Kaydediliyor..." : "Kaydet"}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="w-full py-2 rounded-xl bg-transparent hover:bg-white/5 text-slate-400 hover:text-slate-200 text-[10px] font-medium tracking-wider uppercase border border-slate-800 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-slate-500" />
                  <span>HTML Yedeğini İndir</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Giriş & Başlıklar (Hero Section Text Customizer) */}
          {activeTab === "HERO" && (
            <div className="space-y-3.5 pt-1">
              <div className="text-[11px] text-cyan-300 font-bold flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Giriş Alanı ve Başlık Metinleri</span>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Rozet Metni (Pre-header Badge)</label>
                <input
                  type="text"
                  value={getTextValue("badgeText")}
                  onChange={(e) => updateCustomText("badgeText", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">Ana Başlık (1. Satır)</label>
                  <input
                    type="text"
                    value={getTextValue("heroHeadingLine1")}
                    onChange={(e) => updateCustomText("heroHeadingLine1", e.target.value)}
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">Vurgulu Başlık (2. Satır)</label>
                  <input
                    type="text"
                    value={getTextValue("heroHeadingLine2")}
                    onChange={(e) => updateCustomText("heroHeadingLine2", e.target.value)}
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-cyan-300 font-bold focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Alt Başlık (Subheading)</label>
                <input
                  type="text"
                  value={getTextValue("heroSubheading")}
                  onChange={(e) => updateCustomText("heroSubheading", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Alıcı Hitap Satırı</label>
                <input
                  type="text"
                  value={getTextValue("greetingText")}
                  onChange={(e) => updateCustomText("greetingText", e.target.value)}
                  placeholder="Prepared for {recipient}"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Ana Tanıtım Paragrafı</label>
                <textarea
                  rows={5}
                  value={getTextValue("heroParagraph")}
                  onChange={(e) => updateCustomText("heroParagraph", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white leading-relaxed focus:outline-none focus:border-cyan-400"
                />
                <p className="text-[10px] text-slate-500">
                  İpucu: Şirket adını dinamik olarak yerleştirmek için <code>{`{company}`}</code> yazabilirsiniz.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">Ana Buton Yazısı</label>
                  <input
                    type="text"
                    value={getTextValue("primaryButtonText")}
                    onChange={(e) => updateCustomText("primaryButtonText", e.target.value)}
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">Dijital Adres Etiketi</label>
                  <input
                    type="text"
                    value={getTextValue("digitalAddressLabel")}
                    onChange={(e) => updateCustomText("digitalAddressLabel", e.target.value)}
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Rezerve & Claim Kutusu */}
          {activeTab === "RESERVED" && (
            <div className="space-y-3.5 pt-1">
              <div className="text-[11px] text-amber-300 font-bold flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Rezerve Hesap &amp; Kod Kutusu Metinleri</span>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Kutu Başlığı / Rozet</label>
                <input
                  type="text"
                  value={getTextValue("reservationBadge")}
                  onChange={(e) => updateCustomText("reservationBadge", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-amber-300 font-bold focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Açıklama / Yönerge Metni</label>
                <textarea
                  rows={3}
                  value={getTextValue("reservationMessage")}
                  onChange={(e) => updateCustomText("reservationMessage", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white leading-relaxed focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Claim Bağlantı Etiketi</label>
                <input
                  type="text"
                  value={getTextValue("reservationClaimLabel")}
                  onChange={(e) => updateCustomText("reservationClaimLabel", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          {/* TAB 4: 3 Temel Kart (Pillar Tiles) */}
          {activeTab === "TILES" && (
            <div className="space-y-3.5 pt-1">
              <div className="text-[11px] text-cyan-300 font-bold flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <LayoutGrid className="w-3.5 h-3.5 text-cyan-400" />
                <span>3 Temel Kart (Pillar Tiles) Metinleri</span>
              </div>

              {/* Tile 1 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">1. Kart</span>
                <input
                  type="text"
                  value={getTextValue("tile1Title")}
                  onChange={(e) => updateCustomText("tile1Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <textarea
                  rows={2}
                  value={getTextValue("tile1Desc")}
                  onChange={(e) => updateCustomText("tile1Desc", e.target.value)}
                  placeholder="Açıklama"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>

              {/* Tile 2 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">2. Kart</span>
                <input
                  type="text"
                  value={getTextValue("tile2Title")}
                  onChange={(e) => updateCustomText("tile2Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <textarea
                  rows={2}
                  value={getTextValue("tile2Desc")}
                  onChange={(e) => updateCustomText("tile2Desc", e.target.value)}
                  placeholder="Açıklama"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>

              {/* Tile 3 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">3. Kart</span>
                <input
                  type="text"
                  value={getTextValue("tile3Title")}
                  onChange={(e) => updateCustomText("tile3Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <textarea
                  rows={2}
                  value={getTextValue("tile3Desc")}
                  onChange={(e) => updateCustomText("tile3Desc", e.target.value)}
                  placeholder="Açıklama"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>
            </div>
          )}

          {/* TAB 5: Adımlar (Journey Section) */}
          {activeTab === "JOURNEY" && (
            <div className="space-y-3.5 pt-1">
              <div className="text-[11px] text-cyan-300 font-bold flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <Compass className="w-3.5 h-3.5 text-cyan-400" />
                <span>Yolculuk &amp; Aktivasyon Adımları</span>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Bölüm Başlığı</label>
                <input
                  type="text"
                  value={getTextValue("journeyTitle")}
                  onChange={(e) => updateCustomText("journeyTitle", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Bölüm Açıklaması</label>
                <textarea
                  rows={2}
                  value={getTextValue("journeyDesc")}
                  onChange={(e) => updateCustomText("journeyDesc", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300"
                />
              </div>

              {/* Step 1 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-cyan-400">Adım 01</span>
                  <input
                    type="text"
                    value={getTextValue("step1Badge")}
                    onChange={(e) => updateCustomText("step1Badge", e.target.value)}
                    className="w-24 bg-[#0c1626] border border-slate-700 rounded px-2 py-0.5 text-[10px] text-cyan-300 text-right font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={getTextValue("step1Title")}
                  onChange={(e) => updateCustomText("step1Title", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("step1Desc")}
                  onChange={(e) => updateCustomText("step1Desc", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>

              {/* Step 2 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-cyan-400">Adım 02</span>
                  <input
                    type="text"
                    value={getTextValue("step2Badge")}
                    onChange={(e) => updateCustomText("step2Badge", e.target.value)}
                    className="w-24 bg-[#0c1626] border border-slate-700 rounded px-2 py-0.5 text-[10px] text-cyan-300 text-right font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={getTextValue("step2Title")}
                  onChange={(e) => updateCustomText("step2Title", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("step2Desc")}
                  onChange={(e) => updateCustomText("step2Desc", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>

              {/* Step 3 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-cyan-400">Adım 03</span>
                  <input
                    type="text"
                    value={getTextValue("step3Badge")}
                    onChange={(e) => updateCustomText("step3Badge", e.target.value)}
                    className="w-24 bg-[#0c1626] border border-slate-700 rounded px-2 py-0.5 text-[10px] text-cyan-300 text-right font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={getTextValue("step3Title")}
                  onChange={(e) => updateCustomText("step3Title", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("step3Desc")}
                  onChange={(e) => updateCustomText("step3Desc", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>
            </div>
          )}

          {/* TAB 6: Sonraki Adımlar (6 Cards) */}
          {activeTab === "NEXT_STEPS" && (
            <div className="space-y-3.5 pt-1">
              <div className="text-[11px] text-cyan-300 font-bold flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>Next Steps in MarineWorld (6 Kart Alanı)</span>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Ana Başlık</label>
                <input
                  type="text"
                  value={getTextValue("nextStepsTitle")}
                  onChange={(e) => updateCustomText("nextStepsTitle", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Alt Açıklama</label>
                <input
                  type="text"
                  value={getTextValue("nextStepsDesc")}
                  onChange={(e) => updateCustomText("nextStepsDesc", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300"
                />
              </div>

              {/* Card 1 & 2 */}
              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Kart 01: Private Company Studio</span>
                <input
                  type="text"
                  value={getTextValue("card1Title")}
                  onChange={(e) => updateCustomText("card1Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("card1Button")}
                  onChange={(e) => updateCustomText("card1Button", e.target.value)}
                  placeholder="Buton Yazısı"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-cyan-300 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Kart 02: Register &amp; Activate</span>
                <input
                  type="text"
                  value={getTextValue("card2Title")}
                  onChange={(e) => updateCustomText("card2Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("card2Button")}
                  onChange={(e) => updateCustomText("card2Button", e.target.value)}
                  placeholder="Buton Yazısı"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-cyan-300 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Kart 03: Platform Guide</span>
                <input
                  type="text"
                  value={getTextValue("card3Title")}
                  onChange={(e) => updateCustomText("card3Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("card3Button")}
                  onChange={(e) => updateCustomText("card3Button", e.target.value)}
                  placeholder="Buton Yazısı"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-cyan-300 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Kart 04: U-Commerce</span>
                <input
                  type="text"
                  value={getTextValue("card4Title")}
                  onChange={(e) => updateCustomText("card4Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("card4Button")}
                  onChange={(e) => updateCustomText("card4Button", e.target.value)}
                  placeholder="Buton Yazısı"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-cyan-300 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Kart 05: EaaS Hub</span>
                <input
                  type="text"
                  value={getTextValue("card5Title")}
                  onChange={(e) => updateCustomText("card5Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("card5Button")}
                  onChange={(e) => updateCustomText("card5Button", e.target.value)}
                  placeholder="Buton Yazısı"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-cyan-300 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Kart 06: Institutional Portal</span>
                <input
                  type="text"
                  value={getTextValue("card6Title")}
                  onChange={(e) => updateCustomText("card6Title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <input
                  type="text"
                  value={getTextValue("card6Button")}
                  onChange={(e) => updateCustomText("card6Button", e.target.value)}
                  placeholder="Buton Yazısı"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-cyan-300 font-bold"
                />
              </div>
            </div>
          )}

          {/* TAB 7: Ekosistem, Döküman & Alt Bilgiler */}
          {activeTab === "ECOSYSTEM" && (
            <div className="space-y-3.5 pt-1">
              <div className="text-[11px] text-cyan-300 font-bold flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                <span>Mikro-Ekosistem, Döküman ve Alt Bilgiler</span>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Mikro-Ekosistem Başlığı</label>
                <input
                  type="text"
                  value={getTextValue("microEcosystemTitle")}
                  onChange={(e) => updateCustomText("microEcosystemTitle", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Ekosistem Açıklaması</label>
                <input
                  type="text"
                  value={getTextValue("microEcosystemDesc")}
                  onChange={(e) => updateCustomText("microEcosystemDesc", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300"
                />
              </div>

              {/* 5 Capabilities */}
              <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-slate-800">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">5 Temel Yetenek Maddesi</span>
                <textarea
                  rows={2}
                  value={getTextValue("capability1")}
                  onChange={(e) => updateCustomText("capability1", e.target.value)}
                  placeholder="Madde 1"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-300"
                />
                <textarea
                  rows={2}
                  value={getTextValue("capability2")}
                  onChange={(e) => updateCustomText("capability2", e.target.value)}
                  placeholder="Madde 2"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-300"
                />
                <textarea
                  rows={2}
                  value={getTextValue("capability3")}
                  onChange={(e) => updateCustomText("capability3", e.target.value)}
                  placeholder="Madde 3"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-300"
                />
                <textarea
                  rows={2}
                  value={getTextValue("capability4")}
                  onChange={(e) => updateCustomText("capability4", e.target.value)}
                  placeholder="Madde 4"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-300"
                />
                <textarea
                  rows={2}
                  value={getTextValue("capability5")}
                  onChange={(e) => updateCustomText("capability5", e.target.value)}
                  placeholder="Madde 5"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-300"
                />
              </div>

              {/* Attached Overview */}
              <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-slate-800">
                <span className="text-[10px] font-bold text-cyan-400 uppercase">Ek Döküman (Overview) Alanı</span>
                <input
                  type="text"
                  value={getTextValue("overviewTitle")}
                  onChange={(e) => updateCustomText("overviewTitle", e.target.value)}
                  placeholder="Başlık"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                />
                <textarea
                  rows={3}
                  value={getTextValue("overviewBody")}
                  onChange={(e) => updateCustomText("overviewBody", e.target.value)}
                  placeholder="Döküman açıklaması"
                  className="w-full bg-[#0c1626] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-300"
                />
              </div>

              {/* Footer info */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">Footer Ağ Başlığı</label>
                <input
                  type="text"
                  value={getTextValue("footerNetworkTitle")}
                  onChange={(e) => updateCustomText("footerNetworkTitle", e.target.value)}
                  className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">Partner Metni</label>
                  <input
                    type="text"
                    value={getTextValue("footerPartnerText")}
                    onChange={(e) => updateCustomText("footerPartnerText", e.target.value)}
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">Operatör Metni</label>
                  <input
                    type="text"
                    value={getTextValue("footerOperatorText")}
                    onChange={(e) => updateCustomText("footerOperatorText", e.target.value)}
                    className="w-full bg-[#0c1626] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Recent Campaigns History */}
          {recentCampaigns.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Son Hazırlanan Kampanyalar ({recentCampaigns.length})
              </span>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {recentCampaigns.slice(0, 5).map((camp) => (
                  <button
                    key={camp.id}
                    type="button"
                    onClick={() => {
                      setCompany(camp.companyName);
                      setCompanySlug(camp.companySlug);
                      setSeriesName(camp.seriesName || "business-url");
                      setRecipient(camp.recipientName || "");
                      setCompanyUrl(camp.companyUrl || camp.introUrl);
                      if (camp.subject) setEmailSubject(camp.subject);
                      if (camp.recipientEmails && camp.recipientEmails.length > 0) {
                        setRecipientEmails(camp.recipientEmails.join(", "));
                      }
                      if (camp.customTexts) {
                        setCustomTexts(camp.customTexts);
                      }
                    }}
                    className="w-full text-left p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 hover:text-white flex items-center justify-between transition-all cursor-pointer"
                  >
                    <div className="truncate mr-2">
                      <span className="font-bold block truncate">{camp.companyName}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {camp.seriesName} {camp.sendCount ? `· ${camp.sendCount} gönderim` : ""}
                      </span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Right Live Preview Panel */}
        <section className="lg:col-span-7 bg-[#111f38] border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-bold text-white tracking-wide uppercase">
                  Canlı E-Posta Önizlemesi
                </h2>
                <span className="text-[10px] text-cyan-400 font-mono">({company})</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Sol panelde yapılan tüm metin değişiklikleri anında buraya yansır · Satır içi stiller uyumludur
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyEmailBody}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Gövdeyi Kopyala</span>
              </button>
            </div>
          </div>

          {/* Iframe Preview Container */}
          <div className="w-full rounded-xl overflow-hidden border border-slate-700/80 bg-white shadow-inner">
            <iframe
              ref={previewRef}
              title="Personalized Email Body Preview"
              className="w-full h-[960px] border-0 bg-white"
            />
          </div>
        </section>
      </div>
    </div>
  );
};
