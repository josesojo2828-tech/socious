"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  CalendarDays,
  Download,
  History,
  Loader2,
  Plus,
  Printer,
  TrendingDown,
  TrendingUp,
  Unlock,
  Wallet,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { SectionRow } from "@/shared/components/molecules/SectionCard";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { CTA_BRASS, GLASS } from "@/shared/lib/maison-style";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import { CasheaLogo } from "@/shared/components/atoms/CasheaLogo";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import { getTenantSettings } from "@/features/settings/services/settings.service";
import type { TenantSettings } from "@/features/settings/types/tenant-settings.type";
import { CashEndpoints } from "@/features/cash/services/cash.endpoints";
import { TenantPaymentMethodEndpoints } from "@/features/tenant-payment-methods/services/tenant-payment-methods.endpoints";
import type {
  CashDailySummary,
  CashMovement,
  CashRegister,
  CashShift,
} from "@/features/cash/types/cash.type";
import {
  arqueoPreview,
  buildCashMovementPayload,
  buildCloseShiftPayload,
  buildOpenShiftPayload,
  formatAmount,
  movementsToCsv,
  todayISO,
  type CashCurrency,
  type CashMovementKind,
} from "@/features/cash/lib/cash-form";

interface PaymentOption {
  code: string;
  label: string;
  currency: CashCurrency;
}

const FALLBACK_METHODS: PaymentOption[] = [
  { code: "CASH_USD", label: "Efectivo USD", currency: "USD" },
  { code: "CASH_VES", label: "Efectivo Bs", currency: "VES" },
  { code: "PAGO_MOVIL", label: "Pago Móvil", currency: "VES" },
  { code: "TRANSFER", label: "Transferencia", currency: "VES" },
  { code: "ZELLE", label: "Zelle", currency: "USD" },
  { code: "USDT_BINANCE", label: "USDT (Binance)", currency: "USDT" },
];

const VERDICT_LABEL = {
  CUADRA: { text: "Cuadra", className: "text-emerald-600" },
  SOBRANTE: { text: "Sobrante", className: "text-amber-600" },
  FALTANTE: { text: "Faltante", className: "text-red-600" },
} as const;

/** Panel de cristal del mockup de referencia (claro/oscuro). */
const DOT = (
  <span
    aria-hidden
    className="inline-block w-[3px] h-[3px] rounded-full bg-[#ef5f18] mx-2.5 align-middle"
  />
);

/**
 * Cash register screen (S5) — layout del mockup "Maison Lévrier":
 * eyebrow con puntos de latón, título display, reloj vivo, héroe navy con
 * barras reales, paneles de cristal y acciones en latón. Toda la lógica de
 * turnos/cuadre quedó intacta.
 *
 * Dos modos (`settings.cash.shiftControl`):
 * - ON  → turnos con arqueo (esperado vs contado)
 * - OFF → siempre activa, el día se cuadra con GET /api/cash/daily
 */
export default function CashPage() {
  const { addToast } = useToastStore();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [shift, setShift] = useState<CashShift | null>(null);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [dayMovements, setDayMovements] = useState<CashMovement[]>([]);
  const [closedShifts, setClosedShifts] = useState<CashShift[]>([]);
  const [daily, setDaily] = useState<CashDailySummary | null>(null);
  const [methods, setMethods] = useState<PaymentOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);

  const [registerName, setRegisterName] = useState<string>("");
  const [floatAmount, setFloatAmount] = useState<string>("0");
  const [countedAmount, setCountedAmount] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [day, setDay] = useState<string>(() => todayISO());

  // Manual cash movement form (income / expense / withdrawal).
  const [movementType, setMovementType] = useState<CashMovementKind>("EXPENSE");
  const [movementAmount, setMovementAmount] = useState<string>("");
  const [movementCurrency, setMovementCurrency] = useState<CashCurrency>("USD");
  const [movementMethod, setMovementMethod] = useState<string>("CASH_USD");
  const [movementReason, setMovementReason] = useState<string>("");
  const [movementReference, setMovementReference] = useState<string>("");

  // Reloj vivo para el chip del encabezado (se actualiza cada30s en effect).
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const loadRegisters = useCallback(async () => {
    const { data } = await apiClient.get<CashRegister[]>(CashEndpoints.registers);
    setRegisters(data);
    return data;
  }, []);

  const loadDaily = useCallback(async (date: string) => {
    const { data } = await apiClient.get<CashDailySummary>(CashEndpoints.daily, {
      params: { date },
    });
    setDaily(data);
  }, []);

  const loadDayMovements = useCallback(async (date: string) => {
    const { data } = await apiClient.get<CashMovement[]>(
      CashEndpoints.organizationMovements,
      { params: { date } },
    );
    setDayMovements(data);
  }, []);

  const loadClosedShifts = useCallback(async () => {
    const { data } = await apiClient
      .get<{ list: CashShift[] }>(CashEndpoints.shifts, {
        params: { status: "CLOSED", limit: 10 },
      })
      .catch(() => ({ data: { list: [] as CashShift[] } }));
    setClosedShifts(data.list ?? []);
  }, []);

  const loadMethods = useCallback(async () => {
    const { data } = await apiClient
      .get<PaymentOption[]>(TenantPaymentMethodEndpoints.posOptions)
      .catch(() => ({ data: [] as PaymentOption[] }));
    setMethods(Array.isArray(data) ? data : []);
    if (Array.isArray(data) && data[0]) {
      setMovementMethod(data[0].code);
      setMovementCurrency(data[0].currency);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const [currentSettings, rawShift] = await Promise.all([
        getTenantSettings(),
        apiClient
          .get<CashShift | null>(CashEndpoints.currentShift)
          .then((response) => response.data),
      ]);
      // The current shift endpoint returns the bare row; the detail endpoint
      // computes the live cash/digital expectation for the open turn.
      const currentShift = rawShift
        ? (
            await apiClient
              .get<CashShift>(CashEndpoints.shift(rawShift.id))
              .then((response) => response.data)
              .catch(() => rawShift)
          )
        : null;
      setSettings(currentSettings);
      setShift(currentShift);
      await Promise.all([
        loadRegisters(),
        loadMethods(),
        loadClosedShifts(),
        !currentSettings.cash.shiftControl
          ? Promise.all([loadDaily(day), loadDayMovements(day)])
          : Promise.resolve(),
      ]);
    } catch {
      addToast({
        type: "error",
        title: "Caja",
        message: "No se pudo cargar la información de la caja.",
      });
    } finally {
      setLoading(false);
    }
  }, [
    addToast,
    loadRegisters,
    loadDaily,
    loadDayMovements,
    loadMethods,
    loadClosedShifts,
    day,
  ]);

  useEffect(() => {
    void bootstrap();
    // The initial load only; day changes are handled by their own effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!settings || settings.cash.shiftControl) return;
    void Promise.all([loadDaily(day), loadDayMovements(day)]).catch(
      () => undefined,
    );
  }, [day, settings, loadDaily, loadDayMovements]);

  useEffect(() => {
    if (!shift) {
      setMovements([]);
      return;
    }
    void apiClient
      .get<CashMovement[]>(CashEndpoints.movements(shift.id))
      .then((response) => setMovements(response.data))
      .catch(() => setMovements([]));
  }, [shift]);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRegister = () =>
    run(async () => {
      if (!registerName.trim()) return;
      await apiClient.post(CashEndpoints.registers, {
        name: registerName.trim(),
      });
      setRegisterName("");
      await loadRegisters();
      addToast({ type: "success", title: "Caja", message: "Caja creada." });
    });

  const handleOpenShift = (registerId: string) =>
    run(async () => {
      const payload = buildOpenShiftPayload(Number(floatAmount), notes);
      const { data } = await apiClient.post<CashShift>(
        CashEndpoints.openShift(registerId),
        payload,
      );
      setShift(data);
      setNotes("");
      await loadRegisters();
      addToast({
        type: "success",
        title: "Turno",
        message: "Turno abierto correctamente.",
      });
    });

  const handleCloseShift = () =>
    run(async () => {
      if (!shift) return;
      const payload = buildCloseShiftPayload(Number(countedAmount), notes);
      await apiClient.post(CashEndpoints.closeShift(shift.id), payload);
      setShift(null);
      setCountedAmount("");
      setNotes("");
      await Promise.all([loadRegisters(), loadClosedShifts()]);
      addToast({
        type: "success",
        title: "Turno",
        message: "Turno cerrado y cuadrado.",
      });
    });

  const handleAddMovement = () =>
    run(async () => {
      const payload = buildCashMovementPayload({
        type: movementType,
        amount: Number(movementAmount),
        currency: movementCurrency,
        paymentMethod: movementMethod,
        reason: movementReason,
        reference: movementReference,
        ...(shiftControl && shift ? { cashShiftId: shift.id } : {}),
      });
      if (!payload) return;

      await apiClient.post(CashEndpoints.organizationMovements, payload);
      setMovementAmount("");
      setMovementReason("");
      setMovementReference("");

      if (shiftControl && shift) {
        const [{ data: refreshed }, { data: rows }] = await Promise.all([
          apiClient.get<CashShift>(CashEndpoints.shift(shift.id)),
          apiClient.get<CashMovement[]>(CashEndpoints.movements(shift.id)),
        ]);
        setShift(refreshed);
        setMovements(rows);
      } else {
        await Promise.all([loadDaily(day), loadDayMovements(day)]);
      }
      addToast({
        type: "success",
        title: "Caja",
        message:
          movementType === "INCOME"
            ? "Ingreso registrado."
            : "Egreso registrado.",
      });
    });

  const downloadMovementsCsv = () => {
    const rows = shiftControl ? movements : dayMovements;
    const csv = movementsToCsv(
      rows.map((movement) => ({
        createdAt: movement.createdAt,
        type: movement.type,
        paymentMethod: movement.paymentMethod,
        amount: Number(movement.amount),
        currency: movement.currency,
        amountUSD: Number(movement.amountUSD ?? 0),
        reason: movement.reason,
        reference: movement.reference ?? null,
      })),
    );
    const blob = new Blob([`\ufeff${csv}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `movimientos-caja-${day}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !settings) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const shiftControl = settings.cash.shiftControl;
  const expected = Number(shift?.expectedAmountUSD ?? 0);
  const counted = Number(countedAmount || 0);
  const preview = arqueoPreview(expected, counted);
  const verdict = VERDICT_LABEL[preview.verdict];

  // Barras reales: los últimos movimientos del turno (altura = |monto|).
  const recentBars = movements.slice(-7);
  const maxMovement = Math.max(
    1,
    ...recentBars.map((movement) => Math.abs(Number(movement.amount))),
  );

  // Misma fuente de verdad que la lista: turno activo = _count.shifts > 0.
  const openRegisters = registers.filter(
    (register) => (register._count?.shifts ?? 0) > 0,
  );
  const isOpen = Boolean(shift);

  const clockTime = now.toLocaleTimeString("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const clockDay = now.toLocaleDateString("es-VE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

  /** Lista de cajas (panel de cristal compartido por los modos). */
  const registersCard = (
    <div className={`rounded-3xl p-6 ${GLASS}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
          Cajas
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {registers.length} en total
        </span>
      </div>

      <div className="space-y-1.5">
        {registers.map((register) => {
          const hasOpenShift = (register._count?.shifts ?? 0) > 0;
          return (
            <div
              key={register.id}
              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-white/60 dark:hover:bg-white/5 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#0f0a26] dark:text-slate-100 truncate">
                  {register.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {hasOpenShift ? "Con turno abierto" : "Sin turno abierto"}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] border ${
                  hasOpenShift
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-slate-300 dark:border-slate-600 bg-white/60 text-slate-500 dark:text-slate-400"
                }`}
              >
                {hasOpenShift ? "Abierta" : "Cerrada"}
              </span>
            </div>
          );
        })}
        {registers.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
            Todavía no hay cajas: creá la primera para abrir turnos.
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-[#261a66]/10 dark:border-white/10 pt-4">
        <input
          type="text"
          value={registerName}
          onChange={(event) => setRegisterName(event.target.value)}
          placeholder="Nombre de la nueva caja"
          className="flex-1 rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={busy || !registerName.trim()}
          onClick={() => void handleCreateRegister()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#261a66] px-4 py-2 text-sm font-semibold text-[#e5e8ef] hover:bg-[#33237f] disabled:opacity-50 transition-colors"
        >
          <Plus className="h-4 w-4" /> Crear
        </button>
      </div>
    </div>
  );

  const paymentOptions = methods.length > 0 ? methods : FALLBACK_METHODS;
  const visibleMovements = shiftControl ? movements : dayMovements;
  const movementPayloadPreview = buildCashMovementPayload({
    type: movementType,
    amount: Number(movementAmount),
    currency: movementCurrency,
    paymentMethod: movementMethod,
    reason: movementReason,
    reference: movementReference,
    ...(shiftControl && shift ? { cashShiftId: shift.id } : {}),
  });

  const movementFormCard = (
    <div className={`rounded-3xl p-6 ${GLASS}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
          Registrar movimiento
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {shiftControl ? "turno abierto" : "caja siempre activa"}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-slate-500 dark:text-slate-400">
          Tipo
          <select
            value={movementType}
            onChange={(event) =>
              setMovementType(event.target.value as CashMovementKind)
            }
            className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
          >
            <option value="EXPENSE">Egreso / retiro</option>
            <option value="INCOME">Ingreso</option>
          </select>
        </label>
        <label className="block text-xs text-slate-500 dark:text-slate-400">
          Monto ({movementCurrency})
          <DecimalInput
            mode="money"
            allowEmpty
            value={movementAmount}
            onValueChange={setMovementAmount}
            placeholder="0.00"
            className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 font-mono text-sm tabular-nums text-[#0f0a26] dark:text-slate-100"
          />
        </label>
        <label className="block text-xs text-slate-500 dark:text-slate-400">
          Moneda
          <select
            value={movementCurrency}
            onChange={(event) =>
              setMovementCurrency(event.target.value as CashCurrency)
            }
            className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
          >
            <option value="USD">USD</option>
            <option value="VES">VES</option>
            <option value="USDT">USDT</option>
          </select>
        </label>
        <label className="block text-xs text-slate-500 dark:text-slate-400">
          Método
          <select
            value={movementMethod}
            onChange={(event) => {
              const code = event.target.value;
              setMovementMethod(code);
              const option = paymentOptions.find((item) => item.code === code);
              if (option?.currency) setMovementCurrency(option.currency);
            }}
            className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
          >
            {paymentOptions.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-slate-500 dark:text-slate-400 sm:col-span-2">
          Motivo
          <input
            type="text"
            value={movementReason}
            onChange={(event) => setMovementReason(event.target.value)}
            placeholder="Ej: pago de luz, retiro a banco, fondo extra"
            className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
          />
        </label>
        <label className="block text-xs text-slate-500 dark:text-slate-400 sm:col-span-2">
          Referencia (opcional)
          <input
            type="text"
            value={movementReference}
            onChange={(event) => setMovementReference(event.target.value)}
            placeholder="Recibo, factura o nota"
            className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
          />
        </label>
      </div>
      <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
        El monto se convierte con la tasa del día del movimiento.
      </p>
      <button
        type="button"
        disabled={busy || !movementPayloadPreview}
        onClick={() => void handleAddMovement()}
        className={`mt-4 w-full h-11 text-sm ${CTA_BRASS} disabled:opacity-50`}
      >
        <Plus className="h-4 w-4" /> Registrar movimiento
      </button>
    </div>
  );

  /** Tabla de movimientos manuales del turno o del día (siempre activa). */
  const movementsCard = (
    <div className={`rounded-3xl p-6 ${GLASS}`}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Movimientos
          </h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {shiftControl ? "turno actual" : `día ${day}`}
          </span>
        </div>
        <button
          type="button"
          onClick={downloadMovementsCsv}
          disabled={visibleMovements.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 dark:border-white/15 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </button>
      </div>

      {visibleMovements.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
          {shiftControl
            ? "Sin movimientos en este turno todavía."
            : "Sin movimientos manuales para este día."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="h-9 font-mono text-[12px] font-medium uppercase tracking-[0.07em] text-base-content/55 border-b border-base-300">
                <th scope="col" className="py-2 font-medium pr-3">Hora</th>
                <th scope="col" className="py-2 font-medium pr-3">Motivo</th>
                <th scope="col" className="py-2 font-medium pr-3">Método</th>
                <th scope="col" className="py-2 font-medium text-right">Monto</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {visibleMovements.map((movement) => (
                <tr
                  key={movement.id}
                  className="border-b border-base-300/70 last:border-0 hover:bg-secondary/[0.02] transition-colors"
                >
                  <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {new Date(movement.createdAt).toLocaleTimeString("es-VE", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {movement.cashShift?.cashRegister?.name ? (
                      <span className="block text-[10px] opacity-70">
                        {movement.cashShift.cashRegister.name}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-3 text-[#0f0a26] dark:text-slate-100">
                    {movement.reason}
                    {movement.reference ? (
                      <span className="block font-mono text-[10px] text-slate-400">
                        {movement.reference}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1.5">
                      {movement.paymentMethod === "CASHEA" ? (
                        <CasheaLogo size="sm" />
                      ) : null}
                      {movement.paymentMethod}
                    </span>
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono text-sm tabular-nums font-medium ${
                      movement.type === "INCOME"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-300"
                    }`}
                  >
                    {movement.type === "INCOME" ? "+" : "−"}
                    {Number(movement.amount).toLocaleString("es-VE", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    {movement.currency}
                    {movement.currency !== "USD" &&
                    Number(movement.amountUSD ?? 0) > 0 ? (
                      <span className="block text-[10px] font-normal text-slate-400">
                        ≈ {formatAmount(Number(movement.amountUSD))}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const historyCard = (
    <div className={`rounded-3xl p-6 ${GLASS}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="flex items-center gap-2 font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
          <History className="h-4 w-4 text-[#ef5f18]" /> Turnos cerrados
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          últimos {closedShifts.length}
        </span>
      </div>
      {closedShifts.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
          Todavía no hay turnos cerrados.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="h-9 font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-base-content/55 border-b border-base-300">
                <th scope="col" className="py-2 font-medium pr-3">Cierre</th>
                <th scope="col" className="py-2 font-medium pr-3">Caja</th>
                <th scope="col" className="py-2 font-medium text-right">Efectivo</th>
                <th scope="col" className="py-2 font-medium text-right">Digital</th>
                <th scope="col" className="py-2 font-medium text-right">Contado</th>
                <th scope="col" className="py-2 font-medium text-right">Diferencia</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {closedShifts.map((row) => {
                const diff = Number(row.differenceUSD ?? 0);
                return (
                  <tr key={row.id} className="border-b border-base-300/70 last:border-0">
                    <td className="py-2 pr-3 font-mono text-slate-500 dark:text-slate-400">
                      {row.closedAt
                        ? new Date(row.closedAt).toLocaleDateString("es-VE")
                        : "—"}
                    </td>
                    <td className="py-2 pr-3 text-[#0f0a26] dark:text-slate-100">
                      {row.cashRegister?.name ?? "—"}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatAmount(Number(row.expectedAmountUSD ?? 0))}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatAmount(Number(row.expectedDigitalUSD ?? 0))}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatAmount(Number(row.actualAmountUSD ?? 0))}
                    </td>
                    <td
                      className={`py-2 text-right font-mono tabular-nums font-semibold ${
                        Math.abs(diff) <= 0.01
                          ? "text-emerald-600 dark:text-emerald-400"
                          : diff > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {diff >= 0 ? "+" : ""}
                      {formatAmount(diff)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="px-4 py-6 space-y-6">
      {/* ===== Encabezado estilo mockup: eyebrow + título + reloj ===== */}
      <PageHeader
        eyebrow={
          <>
            <span className="truncate max-w-[180px]">
              {activeWorkspace?.name ?? "Socius ERP"}
            </span>
            {DOT}
            <span>{shiftControl ? "Turnos" : "Siempre activa"}</span>
            {DOT}
            <span className="truncate">
              {isOpen && shift?.cashRegister?.name
                ? shift.cashRegister.name
                : openRegisters.length > 0
                  ? `${openRegisters.length} caja(s) libres`
                  : "Sin cajas"}
            </span>
          </>
        }
        title="Caja"
        description={
          shiftControl
            ? "Cada turno se abre con un fondo y se cierra con el cuadre."
            : "El control de turnos está apagado: el cuadre se hace por día."
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#261a66]/15 dark:border-white/15 px-4 h-11 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5"
            >
              <Printer className="h-4 w-4" /> Imprimir cuadre
            </button>
            <div
              className={`flex items-center gap-2.5 rounded-full px-4 h-11 ${GLASS}`}
              title="Hora local"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#ef5f18] opacity-60 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#ef5f18]" />
              </span>
              <span className="font-mono text-sm tabular-nums text-[#0f0a26] dark:text-slate-100">
                {clockTime}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                · {clockDay}
              </span>
            </div>
          </>
        }
      />

      {shiftControl ? (
        isOpen && shift ? (
          <>
            {/* ===== Turno abierto: héroe navy + arqueo ===== */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-[#261a66] p-6 sm:p-7 text-[#e5e8ef]">
                <div
                  aria-hidden
                  className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#ef5f18]/20 blur-3xl"
                />
                <div className="flex items-center justify-between mb-6 relative">
                  <span className="text-[10px] uppercase tracking-[0.24em] text-[#e5e8ef]/60">
                    Esperado por sistema
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#ef5f18]/25 text-[#ffb594]">
                    {shift.cashRegister?.name ?? "Turno"}
                  </span>
                </div>
                <div className="font-mono text-4xl sm:text-5xl leading-none tabular-nums">
                  {formatAmount(expected)}
                </div>
                <p className="mt-2 font-mono text-xs text-[#e5e8ef]/70">
                  Efectivo en caja · Digital del turno{" "}
                  {formatAmount(Number(shift.expectedDigitalUSD ?? 0))}
                </p>

                <div className="flex items-end justify-between mt-6 relative gap-4">
                  <div className="flex items-end gap-1.5 h-14">
                    {recentBars.length > 0 ? (
                      recentBars.map((movement, index) => {
                        const amount = Math.abs(Number(movement.amount));
                        const height = Math.max(
                          8,
                          Math.round((amount / maxMovement) * 100),
                        );
                        const isLast = index === recentBars.length - 1;
                        return (
                          <div
                            key={movement.id}
                            title={`${movement.reason}: ${formatAmount(Number(movement.amount))}`}
                            className={`w-2.5 rounded-sm ${
                              isLast
                                ? "bg-[#ef5f18]"
                                : movement.type === "EXPENSE"
                                  ? "bg-[#d9544f]/80"
                                  : "bg-[#e5e8ef]/40"
                            }`}
                            style={{ height: `${height}%` }}
                          />
                        );
                      })
                    ) : (
                      <span className="text-xs text-[#e5e8ef]/50 self-end">
                        Sin movimientos aún
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm tabular-nums">
                      {movements.length} movimiento
                      {movements.length === 1 ? "" : "s"}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.2em] text-[#e5e8ef]/50 mt-1">
                      Fondo {formatAmount(Number(shift.initialAmountUSD))}
                    </div>
                  </div>
                </div>
              </div>

              <div className={`lg:col-span-5 rounded-3xl p-6 ${GLASS}`}>
                <div className="flex items-center justify-between mb-5">
                  <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                    Arqueo y cierre
                  </h3>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-[#ef5f18] font-semibold">
                    Paso final
                  </span>
                </div>

                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Conteo real (USD)
                </label>
                <DecimalInput
                  mode="money"
                  allowEmpty
                  value={countedAmount}
                  onValueChange={setCountedAmount}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2.5 font-mono text-lg tabular-nums"
                />

                <label className="block text-xs text-slate-500 dark:text-slate-400 mt-3 mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm"
                />

                <div className="mt-4 flex items-center justify-between border-t border-[#261a66]/10 dark:border-white/10 pt-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                      Diferencia
                    </p>
                    <p className="font-mono text-xl tabular-nums text-[#0f0a26] dark:text-slate-100">
                      {preview.differenceUSD >= 0 ? "+" : ""}
                      {formatAmount(preview.differenceUSD)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${
                      preview.verdict === "CUADRA"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : preview.verdict === "SOBRANTE"
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                    }`}
                  >
                    {verdict.text}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={busy || !countedAmount}
                  onClick={() => void handleCloseShift()}
                  className={`mt-5 w-full h-12 text-sm ${CTA_BRASS}`}
                >
                  <Unlock className="h-4 w-4" /> Cerrar turno
                </button>
              </div>
            </div>

            {/* ===== Cajas + registro manual ===== */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {registersCard}
              {movementFormCard}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {movementsCard}
              {historyCard}
            </div>
          </>
        ) : (
          <>
            {/* ===== Abrir turno ===== */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className={`lg:col-span-7 rounded-3xl p-6 sm:p-7 ${GLASS}`}>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400 mb-1">
                      Sin turno abierto
                    </p>
                    <h3 className="text-2xl font-semibold tracking-tight text-[#0f0a26] dark:text-slate-50">
                      Abrir turno
                    </h3>
                  </div>
                  <Wallet className="h-6 w-6 text-[#ef5f18]" />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 mb-5">
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Caja
                    <select
                      className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2.5 text-sm text-[#0f0a26] dark:text-slate-100"
                      defaultValue=""
                      id="open-register"
                    >
                      <option value="" disabled>
                        Elegí una caja
                      </option>
                      {registers.map((register) => (
                        <option key={register.id} value={register.id}>
                          {register.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Fondo inicial (USD)
                    <DecimalInput
                      mode="money"
                      allowEmpty
                      value={floatAmount}
                      onValueChange={setFloatAmount}
                      className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2.5 font-mono tabular-nums text-[#0f0a26] dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Notas
                  <input
                    type="text"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Opcional"
                    className="mt-1 w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm"
                  />
                </label>

                <button
                  type="button"
                  disabled={busy || registers.length === 0}
                  onClick={() => {
                    const select = document.getElementById(
                      "open-register",
                    ) as HTMLSelectElement | null;
                    const registerId = select?.value;
                    if (registerId) void handleOpenShift(registerId);
                  }}
                  className={`w-full h-12 text-sm ${CTA_BRASS}`}
                >
                  <Unlock className="h-4 w-4" /> Abrir turno
                </button>
                {registers.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                    Creá una caja en el panel de la derecha para poder abrir.
                  </p>
                ) : null}
              </div>

              <div className="lg:col-span-5">{registersCard}</div>
            </div>
          </>
        )
      ) : (
        <>
          {/* ===== Siempre activa: cuadre del día ===== */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 relative overflow-hidden rounded-3xl bg-[#261a66] p-6 sm:p-7 text-[#e5e8ef]">
              <div
                aria-hidden
                className="absolute -right-16 -bottom-20 w-64 h-64 rounded-full bg-[#d9544f]/20 blur-3xl"
              />
              <div className="flex items-center justify-between mb-6 relative">
                <span className="text-[10px] uppercase tracking-[0.24em] text-[#e5e8ef]/60">
                  Neto del día
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#ef5f18]/25 text-[#ffb594]">
                  {day}
                </span>
              </div>
              <div className="font-mono text-4xl sm:text-5xl leading-none tabular-nums">
                {daily ? formatAmount(daily.netUSD) : "—"}
              </div>
              <div className="flex items-end justify-between mt-6 relative gap-4">
                <div className="space-y-1 text-sm">
                  <p className="flex items-center gap-2 text-[#e5e8ef]/80">
                    <TrendingUp className="h-4 w-4 text-[#ffb594]" />
                    Entradas {daily ? formatAmount(daily.movementsIncomeUSD) : "—"}
                  </p>
                  <p className="flex items-center gap-2 text-[#e5e8ef]/80">
                    <TrendingDown className="h-4 w-4 text-[#d9544f]" />
                    Salidas{" "}
                    {daily ? formatAmount(daily.movementsExpenseUSD) : "—"}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm tabular-nums">
                    {daily
                      ? `${daily.collectedByMethod.reduce(
                          (sum, method) => sum + method.count,
                          0,
                        )} cobros`
                      : "—"}
                  </div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#e5e8ef]/50 mt-1">
                    Por medio de cobro
                  </div>
                </div>
              </div>
            </div>

            <div className={`lg:col-span-7 rounded-3xl p-6 ${GLASS}`}>
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                  Cuadre del día
                </h3>
                <label className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  <CalendarDays className="h-4 w-4" />
                  <input
                    type="date"
                    value={day}
                    onChange={(event) => setDay(event.target.value)}
                    className="bg-transparent border border-[#261a66]/15 dark:border-white/15 rounded-lg px-2 py-1 text-xs"
                  />
                </label>
              </div>

              {!daily ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Cargando el resumen…
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    {[
                      {
                        label: "Cobrado a clientes",
                        value: formatAmount(daily.collectedUSD),
                        tone: "text-emerald-600 dark:text-emerald-400",
                      },
                      {
                        label: "Pagado a proveedores",
                        value: formatAmount(daily.paidToSuppliersUSD),
                        tone: "text-red-600 dark:text-red-400",
                      },
                      {
                        label: "Entradas de caja",
                        value: formatAmount(daily.movementsIncomeUSD),
                        tone: "text-emerald-600 dark:text-emerald-400",
                      },
                      {
                        label: "Salidas de caja",
                        value: formatAmount(daily.movementsExpenseUSD),
                        tone: "text-red-600 dark:text-red-400",
                      },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl bg-white/60 dark:bg-slate-950/30 border border-[#261a66]/8 dark:border-white/10 p-4"
                      >
                        <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                          {stat.label}
                        </p>
                        <p
                          className={`mt-2 font-mono text-lg tabular-nums font-medium ${stat.tone}`}
                        >
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[#261a66]/10 dark:border-white/10 pt-4 space-y-1">
                    <SectionRow
                      label="Neto del día"
                      hint={
                        daily.collectedByMethod.length > 0
                          ? `${daily.collectedByMethod.length} medio(s) de cobro`
                          : "Sin cobros registrados"
                      }
                    >
                      <span className="font-mono text-base font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
                        {formatAmount(daily.netUSD)}
                      </span>
                    </SectionRow>
                    {daily.collectedByMethod.map((method) => (
                      <SectionRow
                        key={method.paymentMethod}
                        label={
                          <span className="flex items-center gap-1.5">
                            {method.paymentMethod === "CASHEA" ? (
                              <CasheaLogo size="sm" />
                            ) : null}
                            {method.paymentMethod}
                          </span>
                        }
                        hint={`${method.count} cobro(s)`}
                      >
                        <span className="font-mono text-sm tabular-nums">
                          {formatAmount(method.amountUSD)}
                        </span>
                      </SectionRow>
                    ))}
                    <p className="pt-2 text-[11px] text-slate-500 dark:text-slate-400">
                      Cobrado en efectivo{" "}
                      {formatAmount(
                        Number(
                          daily.collectedCashUSD ??
                            daily.collectedByMethod
                              .filter((m) => m.paymentMethod.startsWith("CASH_"))
                              .reduce((sum, m) => sum + m.amountUSD, 0),
                        ),
                      )}{" "}
                      · digital{" "}
                      {formatAmount(
                        Number(
                          daily.collectedDigitalUSD ??
                            daily.collectedByMethod
                              .filter((m) => !m.paymentMethod.startsWith("CASH_"))
                              .reduce((sum, m) => sum + m.amountUSD, 0),
                        ),
                      )}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {movementFormCard}
            {movementsCard}
          </div>
          {historyCard}
        </>
      )}

      {/* ===== Pie de estado ===== */}
      <footer className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[#261a66]/10 dark:border-white/10 text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <Banknote className="h-3.5 w-3.5" />
          <span>Socius · Caja</span>
          <span className="hidden sm:inline">
            {shiftControl ? "Turnos con cuadre" : "Siempre activa"}
          </span>
        </div>
        <div className="flex items-center gap-4 font-mono">
          <span>
            {registers.length} caja(s) · {openRegisters.length} con turno
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOpen ? "bg-emerald-500" : "bg-slate-400"
              }`}
            />
            {isOpen ? "Turno abierto" : "Sin turno"}
          </span>
        </div>
      </footer>
    </div>
  );
}
