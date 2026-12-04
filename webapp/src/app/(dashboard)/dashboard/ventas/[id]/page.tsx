"use client";

import { useParams } from "next/navigation";
import { SaleDetailView } from "@/features/sales/components/SaleDetailView";

/**
 * Sale ficha route: reads the `id` param and renders the shared detail view,
 * which loads the sale, its payments and its returns on mount.
 */
export default function SaleDetailPage() {
  const params = useParams();
  const saleId = params?.id as string | undefined;

  return <SaleDetailView saleId={saleId} />;
}
