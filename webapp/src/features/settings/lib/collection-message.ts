/**
 * Collection message template: the three supported variables are
 * `{{cliente}}`, `{{monto}}` (rendered in USD and VES) and `{{metodo_pago}}`.
 * This mirrors the default stored by the backend in tenant settings.
 */
export const DEFAULT_COLLECTION_MESSAGE =
  "Hola {{cliente}}, te recordamos que tienes un pago pendiente de {{monto}} por {{metodo_pago}}. Si ya realizaste el pago, ignora este mensaje.";

export const COLLECTION_MESSAGE_MAX_LENGTH = 1000;

export const COLLECTION_MESSAGE_VARIABLES = [
  {
    key: "cliente",
    token: "{{cliente}}",
    label: "Cliente",
    hint: "Nombre del cliente",
  },
  {
    key: "monto",
    token: "{{monto}}",
    label: "Monto",
    hint: "Muestra el monto en dólares y bolívares",
  },
  {
    key: "metodo_pago",
    token: "{{metodo_pago}}",
    label: "Método de pago",
    hint: "Método con el que se cobra",
  },
] as const;

export type CollectionMessageVariableKey =
  (typeof COLLECTION_MESSAGE_VARIABLES)[number]["key"];

export interface CollectionMessageData {
  cliente: string;
  montoUSD: number;
  tasaBcv: number;
  metodoPago: string;
}

/** `2500` + rate `930` → `$2.50 (Bs 2.325,00)`. */
export function formatCollectionAmount(
  amountUSD: number,
  rateBcv: number,
): string {
  const usd = Number.isFinite(amountUSD) ? amountUSD : 0;
  const rate = Number.isFinite(rateBcv) ? rateBcv : 0;
  const ves = Math.round(usd * rate * 100) / 100;
  const vesFormatted = ves.toLocaleString("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `$${usd.toFixed(2)} (Bs ${vesFormatted})`;
}

/*
 * Accept both `{{variable}}` (the tokens inserted by the settings UI) and
 * `{variable}` so a merchant typing the single-brace form still gets a
 * rendered value.
 */
function replaceVariable(
  template: string,
  key: CollectionMessageVariableKey,
  value: string,
): string {
  const pattern = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}|\\{\\s*${key}\\s*\\}`, "gi");
  return template.replace(pattern, () => value);
}

export function renderCollectionMessage(
  template: string,
  data: CollectionMessageData,
): string {
  let rendered = template ?? "";
  rendered = replaceVariable(rendered, "cliente", data.cliente);
  rendered = replaceVariable(
    rendered,
    "monto",
    formatCollectionAmount(data.montoUSD, data.tasaBcv),
  );
  rendered = replaceVariable(rendered, "metodo_pago", data.metodoPago);
  return rendered;
}

/** Values used by the settings preview so the merchant sees the final text. */
export const COLLECTION_MESSAGE_PREVIEW_DATA: CollectionMessageData = {
  cliente: "María Pérez",
  montoUSD: 25,
  tasaBcv: 930,
  metodoPago: "Pago Móvil",
};
