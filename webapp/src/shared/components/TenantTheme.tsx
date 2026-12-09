"use client";

import { useMemo, type CSSProperties, type ReactNode } from "react";
import { useTheme } from "next-themes";
import {
  deriveDarkVariant,
  deriveReadableText,
  normalizeBrandHex,
  shiftLightness,
} from "@/shared/lib/brand-theme";

interface TenantThemeProps {
  /** The only color a business can override. Structural palette is fixed. */
  accent?: string | null;
  children?: ReactNode;
}

/** Lightness deltas for the hover/soft variants. */
const HOVER_LIGHTNESS = 0.08;
const SOFT_LIGHTNESS = -0.1;

/**
 * Scopes the tenant ACCENT to its subtree.
 *
 * Only the accent is tenant-controlled. The structural half of the palette —
 * the indigo chrome, the neutral surfaces, the ink — is fixed by the theme in
 * `globals.css`, so every tenant shares the same shell and the product stays
 * recognisable no matter whose logo is in the sidebar.
 *
 * The tenant accent drives the ACTION family, because that is where a brand
 * actually shows: CTAs, active navigation, links and focus rings. It maps to
 * `--brand-primary` (consumed by `maison-style.ts`) and to daisyUI's
 * `--color-primary`, and nothing else.
 *
 * No valid color means no variable at all, so a tenant without an accent looks
 * exactly like the default app. The wrapper uses `display: contents`
 * (layout-neutral) and every variable lives in the inline `style`, so React
 * removes the whole set on unmount or when the prop changes.
 */
export function TenantTheme({ accent, children }: TenantThemeProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const style = useMemo<CSSProperties>(() => {
    const normalized = normalizeBrandHex(accent);
    if (!normalized) return {} as CSSProperties;

    const daisyPrimary = isDark ? deriveDarkVariant(normalized) : normalized;

    return {
      "--brand-primary": normalized,
      "--brand-primary-hover": shiftLightness(normalized, HOVER_LIGHTNESS),
      "--brand-primary-soft": shiftLightness(normalized, SOFT_LIGHTNESS),
      "--brand-primary-on-dark": deriveDarkVariant(normalized),
      "--brand-primary-contrast": deriveReadableText(normalized),
      "--color-primary": daisyPrimary,
      "--color-primary-content": deriveReadableText(daisyPrimary),
    } as CSSProperties;
  }, [accent, isDark]);

  return (
    <div className="contents" style={style}>
      {children}
    </div>
  );
}
