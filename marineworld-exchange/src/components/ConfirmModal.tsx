import React from 'react';
import { cls } from './ui';

interface ConfirmModalProps {
  open: boolean;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  message,
  confirmLabel = 'Onayla',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#182033]/25 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[#e0e5ec] rounded-[14px] p-6 w-full max-w-[460px] shadow-[0_24px_80px_rgba(16,36,95,0.14)]">
        <p className="text-[#182033] text-[14.5px] leading-[1.55] m-0">
          {message}
        </p>
        <div className="flex justify-end gap-2.5 mt-5 pt-3.5 border-t border-[#e0e5ec]">
          <button type="button" onClick={onCancel} className={cls.btn}>
            Vazgeç
          </button>
          <button type="button" onClick={onConfirm} className={cls.btnPrimary}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
