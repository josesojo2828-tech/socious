"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { SociusBulb } from "@/shared/components/atoms/SociusBulb";
import { Sun, Moon, ArrowLeft } from "lucide-react";
import { useTranslation } from "@/context/i18n.context";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const useMounted = () =>
  useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

/**
 * Auth chrome: pearl field (light) / deep navy (dark), brass accents, the
 * same S mark as the landing header. Shared by all five auth screens.
 */
export const AuthHeader = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useTranslation();
  const mounted = useMounted();

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <header className="w-full bg-[#e5e8ef]/95 dark:bg-[#120c24]/95 backdrop-blur-md border-b border-[#261a66]/10 dark:border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between z-30 transition-colors">
      {/* Brand mark — Socius lightbulb pure vector (no background) */}
      <Link
        href="/"
        className="flex items-center gap-2.5 group transition-transform active:scale-95"
      >
        <SociusBulb
          size={32}
          className="text-[#261a66] dark:text-[#e5e8ef] shrink-0 group-hover:scale-105 transition-transform"
        />
        <span className="flex flex-col leading-none">
          <span className="font-display text-sm font-semibold tracking-tight text-[#0f0a26] dark:text-[#e5e8ef]">
            Socius
          </span>
          <span className="font-mono text-[8px] uppercase tracking-[0.22em] text-[#ef5f18] mt-0.5">
            ERP
          </span>
        </span>
      </Link>

      {/* Header Actions */}
      <div className="flex items-center gap-2 sm:gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-[#261a66]/70 dark:text-[#e5e8ef]/70 hover:text-[#0f0a26] dark:hover:text-[#e5e8ef] hover:bg-[#261a66]/[0.06] dark:hover:bg-white/[0.06] transition-all"
        >
          <ArrowLeft size={16} />
          <span className="hidden sm:inline">
            {t("common.nav.home") || "Volver al inicio"}
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className="p-2 rounded-xl text-[#261a66]/70 dark:text-[#e5e8ef]/70 hover:text-[#ef5f18] hover:bg-[#ef5f18]/10 transition-all border border-[#261a66]/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#ef5f18]/30"
          aria-label={
            isDark
              ? t("common.theme.activate_light") || "Activar modo claro"
              : t("common.theme.activate_dark") || "Activar modo oscuro"
          }
          title={isDark ? "Modo Claro" : "Modo Oscuro"}
        >
          {isDark ? (
            <Sun size={18} className="text-[#ef5f18] animate-in spin-in-90 duration-300" />
          ) : (
            <Moon size={18} className="text-[#261a66] animate-in spin-in-90 duration-300" />
          )}
        </button>
      </div>
    </header>
  );
};
