import type { Client, ClientBalance } from "../types/client.type";
import { formatMoneyUSD, formatMoneyVES } from "@/shared/lib/format";

/** Pure helpers behind the client ficha (S1 + S3). */

export interface DetailRow {
  label: string;
  value: string;
  mono?: boolean;
}

export type DetailSectionKey = "identity" | "contact" | "credit" | "notes";

export interface DetailSection {
  key: DetailSectionKey;
  title: string;
  rows: DetailRow[];
}

const DASH = "—";

function money(
  value: string | number | null | undefined,
  rateBcv?: number | null,
): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DASH;
  const usd = formatMoneyUSD(numeric);
  if (!rateBcv || !Number.isFinite(rateBcv) || rateBcv <= 0) return usd;
  return `${usd} · ${formatMoneyVES(numeric * rateBcv)}`;
}

function text(value: string | null | undefined): string {
  return value?.trim() ? value : DASH;
}

/** Sections rendered by the client ficha: identity, contact, credit, notes. */
export function clientSections(
  client: Client,
  balance: ClientBalance | null,
  rateBcv?: number | null,
): DetailSection[] {
  return [
    {
      key: "identity",
      title: "Identidad",
      rows: [
        { label: "Documento", value: text(client.taxId), mono: true },
        {
          label: "Estado",
          value: client.isActive ? "Activo" : "Inactivo",
        },
      ],
    },
    {
      key: "contact",
      title: "Contacto",
      rows: [
        { label: "Correo", value: text(client.email) },
        { label: "Teléfono", value: text(client.phone), mono: true },
        { label: "Dirección", value: text(client.address) },
        { label: "Ciudad", value: text(client.city) },
        { label: "Estado", value: text(client.state) },
      ],
    },
    {
      key: "credit",
      title: "Crédito",
      rows: [
        {
          label: "Límite de crédito",
          value: money(
            balance?.creditLimitUSD ?? client.creditLimitUSD,
            rateBcv,
          ),
          mono: true,
        },
        {
          label: "Saldo actual",
          value: money(
            balance?.currentBalanceUSD ?? client.currentBalanceUSD,
            rateBcv,
          ),
          mono: true,
        },
        {
          label: "Facturado",
          value: balance ? money(balance.totalUSD, rateBcv) : DASH,
          mono: true,
        },
        {
          label: "Cobrado",
          value: balance ? money(balance.paidUSD, rateBcv) : DASH,
          mono: true,
        },
        {
          label: "Disponible",
          value: balance ? money(balance.availableCreditUSD, rateBcv) : DASH,
          mono: true,
        },
      ],
    },
    {
      key: "notes",
      title: "Notas",
      rows: [{ label: "Notas", value: text(client.notes) }],
    },
  ];
}
