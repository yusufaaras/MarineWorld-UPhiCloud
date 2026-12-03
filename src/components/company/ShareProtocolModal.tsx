import { useState, useEffect } from "react";
import {
  X,
  MessageCircle,
  Linkedin,
  Mail,
  Copy,
  Check,
} from "lucide-react";

export function GeminiIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="-4.7 -1.3 34 34"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="gemini-share-grad" x1="-3" y1="0" x2="28" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B72E8" />
          <stop offset="45%" stopColor="#8E44AD" />
          <stop offset="85%" stopColor="#D93025" />
          <stop offset="100%" stopColor="#F9AB00" />
        </linearGradient>
      </defs>
      <path
        d="M11.04 1.572c.483-1.077 2.037-1.077 2.52 0l1.867 4.16a11.96 11.96 0 0 0 6.84 6.841l4.16 1.867c1.078.483 1.078 2.037 0 2.52l-4.16 1.868a11.96 11.96 0 0 0-6.841 6.84l-1.867 4.16c-.483 1.078-2.037 1.078-2.52 0l-1.868-4.16a11.96 11.96 0 0 0-6.84-6.841l-4.16-1.867c-1.078-.483-1.078-2.037 0-2.52l4.16-1.868a11.96 11.96 0 0 0 6.841-6.84l1.867-4.16Z"
        fill="url(#gemini-share-grad)"
      />
    </svg>
  );
}

interface ShareProtocolModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  url: string;
  description?: string;
  geminiPrompt?: string;
}

export function ShareProtocolModal({
  isOpen,
  onClose,
  title,
  url,
  description = "Anyone with this link can view this page.",
  geminiPrompt: customGeminiPrompt,
}: ShareProtocolModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState("Copied");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(url);
    setCopiedFeedback("Copied");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(`${title} — ${description}`);

  const cleanTitle = title.replace(/^Share\s+/i, "");
  const activeGeminiPrompt =
    customGeminiPrompt ||
    `Review and analyze the verified MarineWorld corporate profile of ${cleanTitle}: ${url}${description ? ` — ${description}` : ""}`;
  const encodedGeminiPrompt = encodeURIComponent(activeGeminiPrompt);

  const handleGeminiClick = () => {
    try {
      navigator.clipboard.writeText(activeGeminiPrompt);
      setCopiedFeedback("Gemini Prompt Copied!");
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setCopiedFeedback("Copied");
      }, 2500);
    } catch {
      // fallback
    }
  };

  const shareChannels = [
    {
      id: "whatsapp",
      label: "WhatsApp",
      icon: MessageCircle,
      href: `https://wa.me/?text=${encodedText}%20${encodedUrl}`,
      colorClass: "text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50/50",
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      icon: Linkedin,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      colorClass: "text-royal hover:border-royal/30 hover:bg-royal/5/50",
    },
    {
      id: "gemini",
      label: "Gemini",
      icon: GeminiIcon,
      href: `https://gemini.google.com/app?prompt=${encodedGeminiPrompt}`,
      colorClass: "text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/50",
      onClick: handleGeminiClick,
    },
    {
      id: "email",
      label: "Email",
      icon: Mail,
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodedText}%0A%0A${encodedUrl}`,
      colorClass: "text-royal hover:border-royal/30 hover:bg-royal/5",
    },
  ];

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-lg rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-slate-200/90 z-10 animate-in zoom-in-95 duration-200 font-sans">
        
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-6 top-6 w-9 h-9 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition flex items-center justify-center cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="space-y-1 mb-6 pr-10">
          <h3 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#0f172a] font-sans">
            {title.startsWith("Share ") ? title : `Share ${title}`}
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed font-sans">
            {description}
          </p>
        </div>

        {/* 4 Share Channels Grid */}
        <div className="grid grid-cols-4 gap-2.5 sm:gap-3 mb-6">
          {shareChannels.map((channel) => {
            const Icon = channel.icon;
            return (
              <a
                key={channel.id}
                href={channel.href}
                onClick={channel.onClick}
                target="_blank"
                rel="noreferrer"
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white py-3.5 px-3 text-center transition shadow-2xs hover:shadow-xs group ${channel.colorClass}`}
              >
                <div className="flex h-7 w-7 items-center justify-center">
                  <Icon className={`${channel.id === "gemini" ? "w-5 h-5" : "w-4 h-4"} transition-transform group-hover:scale-110`} />
                </div>
                <span className="text-xs sm:text-[13px] font-semibold font-sans">
                  {channel.label}
                </span>
              </a>
            );
          })}
        </div>

        {/* Link Section */}
        <div className="space-y-2">
          <div className="text-xs sm:text-[13px] font-bold text-[#0f172a] font-sans">
            Link
          </div>
          
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#f8fafc] p-3 pl-4 transition hover:border-slate-300">
            <div className="min-w-0 flex-1 pr-3">
              <div className="text-xs sm:text-[13px] font-medium text-[#0f172a] truncate font-mono">
                {url}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center justify-center py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0f172a] transition shadow-2xs shrink-0 text-xs font-semibold gap-1.5 cursor-pointer"
              title="Copy to clipboard"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-600 text-xs">{copiedFeedback}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
