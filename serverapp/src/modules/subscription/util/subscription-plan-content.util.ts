/**
 * Normalizer for `SubscriptionPlan.content`.
 *
 * Historical plans store `content` as a `string[]` of display bullets. The
 * entitlements engine needs structured machine keys, so the canonical shape is:
 *
 *   { features: string[]; grants: string[]; modules: string[] }
 *
 * This helper is BACKWARD-COMPATIBLE: it accepts either the legacy `string[]`
 * (mapped to `features`) or the new object shape, and always returns the
 * canonical object. Unknown/partial input degrades to empty arrays — it never
 * throws.
 *
 * Grants and modules are NEVER inferred from the plan name or id: they come
 * only from the plan's explicit `content`. A plan that declares none grants
 * nothing.
 */

export interface NormalizedSubscriptionPlanContent {
  /** Human-readable feature bullets (legacy `content`). */
  features: string[];
  /** Machine permission keys granted by the plan. */
  grants: string[];
  /** Module keys unlocked by the plan (sidebar/route registry). */
  modules: string[];
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function normalizePlanKey(nameOrId?: string | null): string {
  if (!nameOrId) return "";
  return nameOrId
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();
}

export function normalizeSubscriptionPlanContent(
  content: unknown,
): NormalizedSubscriptionPlanContent {
  // Wrapper shape: an object with `content` (and/or id/name) around the real
  // payload. Unwrap it before reading the canonical fields.
  let actualContent = content;
  if (
    actualContent &&
    typeof actualContent === "object" &&
    !Array.isArray(actualContent) &&
    ("content" in actualContent || "id" in actualContent || "name" in actualContent) &&
    !("features" in actualContent || "grants" in actualContent || "modules" in actualContent)
  ) {
    const record = actualContent as Record<string, unknown>;
    if ("content" in record) {
      actualContent = record.content;
    }
  }

  // Legacy shape: string[] of display bullets.
  if (Array.isArray(actualContent)) {
    return {
      features: toStringArray(actualContent),
      grants: [],
      modules: [],
    };
  }

  // Canonical shape (or any object): coerce each field defensively.
  if (actualContent && typeof actualContent === "object") {
    const record = actualContent as Record<string, unknown>;

    return {
      features: toStringArray(record.features),
      grants: toStringArray(record.grants),
      modules: toStringArray(record.modules),
    };
  }

  return {
    features: [],
    grants: [],
    modules: [],
  };
}

/** True when the value is already the canonical object shape. */
export function isNormalizedSubscriptionPlanContent(content: unknown): boolean {
  return !!content && typeof content === "object" && !Array.isArray(content);
}
