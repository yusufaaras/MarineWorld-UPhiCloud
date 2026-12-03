import React from 'react';
import { ExternalLink } from 'lucide-react';

export const cls = {
  panel: 'bg-white border border-[#e0e5ec] rounded-[12px] p-5',
  card: 'bg-white border border-[#e0e5ec] rounded-[12px] p-4',
  eyebrow:
    'block text-[11px] font-semibold tracking-[0.08em] uppercase text-[#657084]',
  input:
    'w-full border border-[#d8dfe8] rounded-[7px] px-3 py-[8.5px] bg-white text-[#182033] text-[14px] hover:border-[#91a1be] transition-colors disabled:bg-[#f8fafc] disabled:text-[#657084]',
  select:
    'w-full border border-[#d8dfe8] rounded-[7px] px-3 py-[8.5px] bg-white text-[#182033] text-[14px] hover:border-[#91a1be] transition-colors disabled:bg-[#f8fafc] disabled:text-[#657084]',
  btn: 'inline-flex items-center justify-center gap-1.5 border border-[#d8dfe8] rounded-[7px] px-3 py-[8px] bg-white text-[#182033] text-[13.5px] font-medium hover:border-[#91a1be] hover:bg-[#fafbfd] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed',
  btnSm:
    'inline-flex items-center justify-center gap-1 border border-[#d8dfe8] rounded-[6px] px-2.5 py-[5px] bg-white text-[#182033] text-[12px] font-medium hover:border-[#91a1be] hover:bg-[#fafbfd] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50',
  btnPrimary:
    'inline-flex items-center justify-center gap-1.5 border border-[#10245f] rounded-[7px] px-3.5 py-[8px] bg-[#10245f] text-white text-[13.5px] font-medium hover:bg-[#0c1b49] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed',
  btnDangerSm:
    'inline-flex items-center justify-center gap-1 border border-[#d8dfe8] rounded-[6px] px-2.5 py-[5px] bg-white text-[#a32c2c] text-[12px] font-medium hover:border-[#c98b8b] hover:bg-[#fdf7f7] transition-colors cursor-pointer whitespace-nowrap',
  tableWrap: 'overflow-x-auto border border-[#e0e5ec] rounded-[10px]',
  table: 'w-full border-collapse min-w-[920px] text-left',
  th: 'px-3.5 py-3 text-[11px] font-semibold tracking-[0.05em] uppercase text-[#657084] bg-[#f8fafc] border-b border-[#e0e5ec] align-middle',
  td: 'px-3.5 py-3.5 border-b border-[#e0e5ec] align-top text-[13.5px] text-[#182033]',
};

export function StatusBadge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'green' | 'amber';
}) {
  const palette =
    tone === 'green'
      ? 'bg-[#e8f5ee] text-[#14683d]'
      : tone === 'amber'
        ? 'bg-[#fff3db] text-[#875b08]'
        : 'bg-[#edf1f6] text-[#182033]';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-[6px] text-[12px] font-medium mr-1.5 mb-1 ${palette}`}
    >
      {children}
    </span>
  );
}

export function NoticeBox({
  children,
  variant = 'info',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'info' | 'warning' | 'success';
  className?: string;
}) {
  const palette =
    variant === 'warning'
      ? 'bg-[#fff5df] text-[#865d15]'
      : variant === 'success'
        ? 'bg-[#e8f5ee] text-[#14683d]'
        : 'bg-[#edf2f8] text-[#46536b]';

  return (
    <div
      className={`px-4 py-3 rounded-[8px] text-[13px] leading-[1.55] ${palette} ${className}`}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
}) {
  return (
    <div className="bg-white border border-[#e0e5ec] rounded-[12px] px-4 py-3.5 flex flex-col justify-between">
      <strong className="text-[26px] leading-[1.2] font-bold text-[#182033] tabular-nums">
        {value}
      </strong>
      <div className="mt-1">
        <span className="text-[12.5px] text-[#657084] font-medium block">
          {label}
        </span>
        {sublabel ? (
          <span className="text-[11.5px] text-[#657084] block mt-0.5">
            {sublabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function SafeExternalLink({
  url,
  label,
  compact = false,
}: {
  url?: string;
  label: string;
  compact?: boolean;
}) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
  } catch {
    return null;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 text-[#10245f] font-medium hover:underline ${
        compact ? 'text-[12px] mr-3' : 'text-[13px] mt-1.5'
      }`}
    >
      <span>{label}</span>
      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
    </a>
  );
}

export function CorporateFooter() {
  return (
    <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#e0e5ec] pt-5 pb-2 mt-8 text-[12px] text-[#657084]">
      <div>
        <strong className="block text-[11px] tracking-[0.06em] text-[#10245f] mb-0.5">
          MARINE EXCHANGE
        </strong>
        <span>Operated by ARGENTO Digital Marine City</span>
      </div>
      <div className="whitespace-nowrap">
        Powered by{' '}
        <a
          href="https://marineworld.city"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-[#10245f] no-underline hover:underline"
        >
          MarineWorld.City{' '}
          <span className="inline-block border-l border-[#bdc8db] ml-1.5 pl-2 tracking-[0.06em]">
            OS
          </span>
        </a>
      </div>
    </footer>
  );
}
