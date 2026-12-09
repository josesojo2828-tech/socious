"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { BTN_GHOST, CARD, CTA_BRASS } from "@/shared/lib/maison-style";
import { useTranslation } from "@/context/i18n.context";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  /** Extra content under the description (e.g. a reason field). */
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const DANGER_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-50";

/**
 * Single confirmation dialog for destructive/irreversible actions. Replaces
 * `window.confirm` so the confirmation follows the Maison language.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  tone = "primary",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  if (!open) return null;

  const resolvedConfirm = confirmLabel ?? t("common.ux.confirm");
  const resolvedCancel = cancelLabel ?? t("common.ux.cancel");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full max-w-md p-6 ${CARD}`}>
        <h2 className="text-lg font-semibold tracking-tight text-[#0f0a26] dark:text-slate-100">
          {title}
        </h2>
        {description ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {description}
          </p>
        ) : null}
        {children ? <div className="mt-4">{children}</div> : null}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className={BTN_GHOST}
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={
              tone === "danger" ? DANGER_BUTTON : `px-4 py-2 text-sm ${CTA_BRASS}`
            }
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {resolvedConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}
