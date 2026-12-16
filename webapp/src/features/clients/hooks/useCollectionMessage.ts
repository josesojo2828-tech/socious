"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/shared/api/api.client";
import { getTenantSettings } from "@/features/settings/services/settings.service";
import { PaymentMethodEndpoints } from "@/features/payment-method/services/payment-method.endpoints";
import { TenantPaymentMethodEndpoints } from "@/features/tenant-payment-methods/services/tenant-payment-methods.endpoints";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import {
  DEFAULT_COLLECTION_MESSAGE,
  renderCollectionMessage,
} from "@/features/settings/lib/collection-message";

interface PaymentOption {
  code: string;
  label: string;
  currency: string;
}

interface TenantMethod {
  code: string;
  name: string;
  active: boolean;
}

interface CollectionMessageConfig {
  template: string;
  methodLabel: string;
  rateBcv: number;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy path below.
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

/**
 * Loads the tenant's collection-message template and its primary payment
 * method once, then renders a ready-to-copy message per client. The amount is
 * rendered in USD and bolívares with the current BCV rate.
 */
export function useCollectionMessage() {
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<CollectionMessageConfig>({
    template: DEFAULT_COLLECTION_MESSAGE,
    methodLabel: "Pago Móvil",
    rateBcv: 0,
  });

  useEffect(() => {
    let alive = true;

    void (async () => {
      const [settings, optionsResponse, tenantResponse, ratesResponse] =
        await Promise.all([
          getTenantSettings().catch(() => null),
          apiClient
            .get<PaymentOption[]>(PaymentMethodEndpoints.options)
            .catch(() => null),
          apiClient
            .get<TenantMethod[]>(TenantPaymentMethodEndpoints.list)
            .catch(() => null),
          apiClient
            .get<{ rateBcv: number | string; rateUsdt: number | string }>(
              ExchangeEndpoints.latest,
            )
            .catch(() => null),
        ]);

      if (!alive) return;

      const payments = settings?.payments;
      const template =
        payments?.collectionMessage ?? DEFAULT_COLLECTION_MESSAGE;
      const primaryCode = (payments?.primaryCode || "PAGO_MOVIL").trim();
      const disabled = new Set(payments?.disabledCodes ?? []);

      const activeMethods = [
        ...(optionsResponse?.data ?? [])
          .filter(
            (method) => method.code !== "CASHEA" && !disabled.has(method.code),
          )
          .map((method) => ({ code: method.code, label: method.label })),
        ...(tenantResponse?.data ?? [])
          .filter((method) => method.active)
          .map((method) => ({ code: method.code, label: method.name })),
      ];

      const primary =
        activeMethods.find((method) => method.code === primaryCode) ??
        activeMethods.find((method) => method.code === "PAGO_MOVIL") ??
        activeMethods[0];

      const fallbackLabel =
        primaryCode === "PAGO_MOVIL" ? "Pago Móvil" : primaryCode;
      const rateBcv = Number(ratesResponse?.data?.rateBcv) || 0;

      setConfig({
        template,
        methodLabel: primary?.label ?? fallbackLabel,
        rateBcv,
      });
      setReady(true);
    })();

    return () => {
      alive = false;
    };
  }, []);

  const buildMessage = useCallback(
    (clientName: string, amountUSD: number): string =>
      renderCollectionMessage(config.template, {
        cliente: clientName,
        montoUSD: Number.isFinite(amountUSD) ? amountUSD : 0,
        tasaBcv: config.rateBcv,
        metodoPago: config.methodLabel,
      }),
    [config],
  );

  const copyMessage = useCallback(
    async (clientName: string, amountUSD: number): Promise<boolean> => {
      const message = buildMessage(clientName, amountUSD);
      return copyToClipboard(message);
    },
    [buildMessage],
  );

  return { ready, buildMessage, copyMessage };
}
