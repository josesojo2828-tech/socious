import {
  CobrosPagosTabs,
  type CobrosPagosTabKey,
} from "@/features/finanzas/components/CobrosPagosTabs";

/**
 * Validate on the server. `CobrosPagosTabs` is a Client Component, so its
 * exported helpers cannot be called during SSR — only rendered.
 */
function resolveTab(rawTab: string | undefined): CobrosPagosTabKey {
  return rawTab === "pagos" ? "pagos" : "cobros";
}

export default async function CobrosPagosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;

  return <CobrosPagosTabs initialTab={resolveTab(rawTab)} />;
}
