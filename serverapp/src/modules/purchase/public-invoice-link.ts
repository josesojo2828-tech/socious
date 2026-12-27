/**
 * Extracts the opaque public invoice id from a shared invoice link.
 * Accepts the friendly `/f/<id>` URL, the API path, or a bare id.
 * Returns null when the input does not look like a valid link/id.
 */
const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

export function extractPublicInvoiceId(input: string): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  if (PUBLIC_ID_PATTERN.test(raw)) return raw;

  let pathname = raw;
  try {
    pathname = new URL(raw).pathname;
  } catch {
    // Not a full URL: still allow a path like /f/<id>.
  }

  const match =
    /\/f\/([A-Za-z0-9_-]{6,64})\/?$/.exec(pathname) ??
    /\/public\/invoices\/([A-Za-z0-9_-]{6,64})\/?$/.exec(pathname);
  return match?.[1] ?? null;
}
