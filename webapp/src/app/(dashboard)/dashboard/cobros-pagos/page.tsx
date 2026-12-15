import {
  CobrosPagosTabs,
  isCobrosPagosTabKey,
  type CobrosPagosTabKey,
} from "@/features/finanzas/components/CobrosPagosTabs";

export default async function CobrosPagosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab: CobrosPagosTabKey = isCobrosPagosTabKey(rawTab)
    ? rawTab
    : "cobros";

  return <CobrosPagosTabs initialTab={initialTab} />;
}
