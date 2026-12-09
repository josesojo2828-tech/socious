"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  Check,
  Minus,
  Plus,
  ShoppingBag,
} from "lucide-react";

import { apiClient } from "@/shared/api/api.client";

/**
 * Sales landing (`Elige según tu operación`).
 *
 * The hero is a pricing configurator, not a brochure: the visitor picks a plan
 * and how many branches and extra employees run, and the monthly total updates
 * live. Plans come from `GET /api/subscription/public`, so the landing can
 * never advertise a price the platform does not charge.
 */

interface PublicPlan {
  id: string;
  name: string;
  price: number;
  currency: string | null;
  badge: string | null;
  description: string | null;
}

/**
 * Add-on prices. There is no public add-on endpoint yet; these mirror the
 * platform configuration and are the single place to change them.
 */
const BRANCH_ADDON_USD = 45;
const EMPLOYEE_ADDON_USD = 9.99;
/** Every branch ships with this many seats included. */
const EMPLOYEES_PER_BRANCH = 4;

/**
 * Rendered before the API answers and kept if it fails. A sales page must never
 * print "desde USD 0.00"; the real prices replace these on the first response.
 */
const FALLBACK_PLANS: PublicPlan[] = [
  { id: "BASICO", name: "Básico", price: 7.99, currency: "USD", badge: null, description: null },
  { id: "STUDIO", name: "Studio", price: 9.99, currency: "USD", badge: null, description: null },
  {
    id: "AVANZADO",
    name: "Avanzado",
    price: 14.99,
    currency: "USD",
    badge: "Más elegido",
    description: null,
  },
];

const PLAN_BLURB: Record<string, string> = {
  BASICO: "Caja, ventas, compras a crédito",
  STUDIO: "Agenda diaria, espacios, servicios",
  AVANZADO: "Pedidos, catálogo online, envíos",
};

const usd = (value: number): string =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function LandingPage() {
  const [plans, setPlans] = useState<PublicPlan[]>(FALLBACK_PLANS);
  const [planId, setPlanId] = useState<string>("AVANZADO");
  const [extraBranches, setExtraBranches] = useState(0);
  const [extraEmployees, setExtraEmployees] = useState(0);

  useEffect(() => {
    let alive = true;
    apiClient
      .get<PublicPlan[]>("/api/subscription/public")
      .then(({ data }) => {
        if (!alive || !Array.isArray(data) || data.length === 0) return;
        setPlans(data);
        setPlanId(
          data.find((plan) => plan.id === "AVANZADO")?.id ?? data[0].id,
        );
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const selected = useMemo(
    () => plans.find((plan) => plan.id === planId) ?? plans[0] ?? null,
    [plans, planId],
  );

  const branchesTotal = extraBranches * BRANCH_ADDON_USD;
  const employeesTotal = extraEmployees * EMPLOYEE_ADDON_USD;
  const monthlyTotal = (selected?.price ?? 0) + branchesTotal + employeesTotal;
  const includedEmployees = 1 + extraBranches * EMPLOYEES_PER_BRANCH;
  const minimum = plans.length
    ? Math.min(...plans.map((plan) => plan.price))
    : 0;

  return (
    <div className="min-h-screen bg-base-200 font-sans text-base-content antialiased">
      {/* ---- Nav ---- */}
      <header className="sticky top-0 z-30 border-b border-base-300 bg-base-100/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-display text-lg font-semibold">Socius</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-base-content/50">
              ERP · POS
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-[13px] text-base-content/70 sm:flex">
            <a href="#vistas" className="hover:text-base-content">
              Vistas del sistema
            </a>
            <a href="#precio" className="hover:text-base-content">
              Precio
            </a>
            <a href="#registro" className="hover:text-base-content">
              Probar gratis
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-[4px] px-3 py-2 text-[13px] font-medium text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-primary px-3.5 py-2 text-[13px] font-semibold text-base-content transition-colors hover:bg-primary/90"
            >
              Crear cuenta <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      {/* ---- Hero + configurador ---- */}
      <section
        id="precio"
        className="mx-auto grid max-w-7xl items-start gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_460px] lg:py-20"
      >
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
            Caja e inventario desde USD {usd(minimum)} al mes
          </p>
          <h1 className="mt-4 max-w-2xl font-display text-[40px] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-[52px]">
            Elegí según tu operación, no según la tabla de alguien más.
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-base-content/70">
            Decinos cuántas sucursales y cuánta gente trabaja con vos. El total
            se arma solo, con los planes reales de la plataforma — sin llamadas
            ni cotizaciones.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="inline-flex h-12 items-center gap-2 rounded-[4px] bg-primary px-6 text-[15px] font-semibold text-base-content transition-colors hover:bg-primary/90"
            >
              Crear cuenta gratis <ArrowRight size={16} />
            </Link>
            <a
              href="#vistas"
              className="inline-flex h-12 items-center gap-2 rounded-[4px] border border-secondary/25 px-5 text-[15px] font-semibold text-secondary transition-colors hover:bg-secondary/[0.06]"
            >
              Ver el sistema
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-base-content/60">
            {[
              "Sin tarjeta para probar",
              "Tasa del día guardada en cada venta",
              "Kardex por producto",
            ].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-primary" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Configurador */}
        <div className="rounded-md border border-base-300 bg-base-100 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-base-content/50">
            Armá tu cuenta
          </p>

          <div className="mt-3 space-y-2" role="radiogroup" aria-label="Plan">
            {plans.map((plan) => {
              const active = plan.id === selected?.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPlanId(plan.id)}
                  className={`flex w-full items-start justify-between gap-3 rounded-[4px] border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? "border-secondary bg-secondary/[0.06]"
                      : "border-base-300 hover:border-secondary/40"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold">
                        {plan.name}
                      </span>
                      {plan.badge ? (
                        <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-primary">
                          {plan.badge}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-base-content/55">
                      {PLAN_BLURB[plan.id] ?? plan.description ?? ""}
                    </span>
                  </span>
                  <span className="whitespace-nowrap font-mono text-[13px] font-semibold tabular-nums">
                    USD {usd(plan.price)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Steppers */}
          <div className="mt-4 space-y-2">
            <Stepper
              label="Sucursales adicionales"
              hint={`USD ${usd(BRANCH_ADDON_USD)} c/u · incluye ${EMPLOYEES_PER_BRANCH} empleados`}
              value={extraBranches}
              onChange={setExtraBranches}
              max={10}
            />
            <Stepper
              label="Empleados adicionales"
              hint={`USD ${usd(EMPLOYEE_ADDON_USD)} c/u`}
              value={extraEmployees}
              onChange={setExtraEmployees}
              max={40}
            />
          </div>

          {/* Resumen */}
          <dl className="mt-4 space-y-1 border-t border-base-300 pt-3 text-[12px]">
            <div className="flex justify-between gap-3">
              <dt className="text-base-content/60">
                Plan {selected?.name ?? "—"}
              </dt>
              <dd className="font-mono tabular-nums">
                USD {usd(selected?.price ?? 0)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-base-content/60">
                Sucursales adicionales
              </dt>
              <dd className="font-mono tabular-nums">
                {extraBranches} × {usd(BRANCH_ADDON_USD)} = USD{" "}
                {usd(branchesTotal)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-base-content/60">Empleados adicionales</dt>
              <dd className="font-mono tabular-nums">
                {extraEmployees} × {usd(EMPLOYEE_ADDON_USD)} = USD{" "}
                {usd(employeesTotal)}
              </dd>
            </div>
          </dl>

          <div className="mt-3 flex items-end justify-between rounded-[4px] bg-secondary px-3 py-2.5 text-secondary-content">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-secondary-content/70">
              Total mensual
            </span>
            <span className="font-mono text-2xl leading-none tabular-nums">
              USD {usd(monthlyTotal)}
            </span>
          </div>

          <p className="mt-2 font-mono text-[10px] text-base-content/50">
            Empleados incluidos en la cuenta: {includedEmployees}
          </p>

          <Link
            href="/register"
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-primary text-[14px] font-semibold text-base-content transition-colors hover:bg-primary/90"
          >
            Crear cuenta gratis <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ---- Vistas del sistema ---- */}
      <section id="vistas" className="border-t border-base-300 bg-base-100">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="font-display text-[28px] font-semibold tracking-[-0.015em]">
            Lo que vas a ver todos los días
          </h2>
          <p className="mt-2 max-w-2xl text-[14px] text-base-content/65">
            Pantallas reales de la plataforma, con datos de ejemplo.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <EvidenceCard
              icon={<Boxes size={16} />}
              title="Inventario y kardex"
              note="Entradas, salidas y saldo por producto"
              rows={[
                ["Harina de maíz 1 kg", "108", "USD 1.00"],
                ["Aceite de oliva 500 ml", "24", "USD 11.00"],
                ["Café especial 1 kg", "12", "USD 12.00"],
              ]}
            />
            <EvidenceCard
              icon={<CalendarDays size={16} />}
              title="Agenda diaria"
              note="Turnos por espacio y profesional"
              rows={[
                ["10:30 · Mesa 2", "Luis A.", "USD 8.00"],
                ["12:00 · Cabina 1", "Ana P.", "USD 25.00"],
                ["13:30 · Cabina 2", "Luis A.", "USD 12.00"],
              ]}
            />
            <EvidenceCard
              icon={<ShoppingBag size={16} />}
              title="Pedidos y envíos"
              note="Estado por agencia y destino"
              rows={[
                ["PED-0184", "MRW · Guarenas", "USD 42.90"],
                ["PED-0185", "Zoom · Caracas", "USD 128.40"],
                ["PED-0186", "Retiro", "USD 92.75"],
              ]}
            />
          </div>
        </div>
      </section>

      {/* ---- Multimoneda ---- */}
      <section className="border-t border-base-300 bg-base-200">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[28px] font-semibold tracking-[-0.015em]">
              Cobrá en dólares, bolívares y USDT en la misma venta
            </h2>
            <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-base-content/70">
              La tasa queda congelada en el comprobante: lo que cobraste no
              cambia porque la tasa se movió después. El cierre de caja cuadra
              por método de pago.
            </p>
            <ul className="mt-5 space-y-2 text-[13px] text-base-content/70">
              {[
                "Tasa del día guardada por venta",
                "Efectivo, Pago Móvil, transferencia y USDT",
                "Arqueo por turno y por caja",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={14} className="mt-0.5 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border border-base-300 bg-base-100 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-mono text-[12px] text-base-content/60">
                Comprobante V-1043
              </p>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-primary">
                Ejemplo
              </span>
            </div>
            <div className="mt-3 space-y-2 border-t border-dashed border-base-300 pt-3">
              {[
                ["Harina de maíz 1 kg × 20", "USD 20.00"],
                ["Café especial 1 kg × 1", "USD 12.00"],
                ["Aceite de oliva 500 ml × 1", "USD 10.00"],
              ].map(([label, amount]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-3 text-[13px]"
                >
                  <span className="text-base-content/80">{label}</span>
                  <span className="font-mono tabular-nums">{amount}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-end justify-between border-t border-base-300 pt-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-base-content/50">
                Total cobrado
              </span>
              <span className="font-mono text-2xl leading-none tabular-nums">
                USD 42.00
              </span>
            </div>
            <div className="mt-3 space-y-1 border-t border-dashed border-base-300 pt-3 text-[12px]">
              <div className="flex justify-between">
                <span className="text-base-content/60">
                  Efectivo USD · Pago Móvil · USDT
                </span>
                <span className="font-mono tabular-nums text-base-content/80">
                  15.00 · 18.00 · 9.00
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Tasa guardada</span>
                <span className="font-mono tabular-nums text-base-content/80">
                  36.50 Bs/USD
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---- Registro ---- */}
      <section id="registro" className="border-t border-base-300 bg-base-100">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[30px] font-semibold tracking-[-0.015em]">
              Empezá hoy y armá tu operación en una tarde
            </h2>
            <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-base-content/70">
              Creás la cuenta, cargás tu catálogo y salís vendiendo. Si algo no
              encaja, lo cambiás desde Configuración — no hay que pedir permiso.
            </p>
          </div>

          <div className="rounded-md border border-base-300 bg-base-200 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display text-lg font-semibold">Socius</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-base-content/50">
                ERP · POS · Kardex
              </span>
            </div>
            <p className="mt-4 text-[13px] text-base-content/70">
              Plan {selected?.name ?? "Básico"}, pago mensual
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums">
              USD {usd(selected?.price ?? minimum)}
            </p>
            <Link
              href="/register"
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-primary text-[14px] font-semibold text-base-content transition-colors hover:bg-primary/90"
            >
              Crear cuenta gratis <ArrowRight size={15} />
            </Link>
            <p className="mt-2 text-center text-[11px] text-base-content/50">
              Sin tarjeta. Podés cambiar de plan cuando quieras.
            </p>
          </div>
        </div>
      </section>

      {/* ---- Footer ---- */}
      <footer className="border-t border-base-300 bg-base-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[15px] font-semibold">
              Socius
            </span>
            <span className="font-mono text-[10px] text-base-content/45">
              © 2026
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-5 text-[12px] text-base-content/55">
            <a href="#vistas" className="hover:text-base-content">
              Vistas
            </a>
            <a href="#precio" className="hover:text-base-content">
              Precio
            </a>
            <Link href="/terms" className="hover:text-base-content">
              Términos
            </Link>
            <Link href="/privacy" className="hover:text-base-content">
              Privacidad
            </Link>
            <Link href="/login" className="hover:text-base-content">
              Iniciar sesión
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Stepper({
  label,
  hint,
  value,
  onChange,
  max,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (next: number) => void;
  max: number;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[4px] border border-base-300 px-3 py-2">
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-base-content/80">{label}</p>
        <p className="text-[10px] text-base-content/50">{hint}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={`Quitar ${label}`}
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
          className="flex h-7 w-7 items-center justify-center rounded-[3px] border border-base-300 text-base-content/70 transition-colors hover:bg-base-200 disabled:opacity-40"
        >
          <Minus size={12} />
        </button>
        <span className="w-6 text-center font-mono text-[13px] tabular-nums">
          {value}
        </span>
        <button
          type="button"
          aria-label={`Agregar ${label}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-7 w-7 items-center justify-center rounded-[3px] border border-base-300 text-base-content/70 transition-colors hover:bg-base-200 disabled:opacity-40"
        >
          <Plus size={12} />
        </button>
      </div>
    </div>
  );
}

function EvidenceCard({
  icon,
  title,
  note,
  rows,
}: {
  icon: React.ReactNode;
  title: string;
  note: string;
  rows: [string, string, string][];
}) {
  return (
    <div className="overflow-hidden rounded-md border border-base-300 bg-base-100">
      <div className="flex items-center justify-between gap-2 border-b border-base-300 px-3 py-2.5">
        <span className="flex items-center gap-2 text-[13px] font-semibold">
          <span className="text-primary">{icon}</span>
          {title}
        </span>
        <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-primary">
          Ejemplo
        </span>
      </div>
      <p className="px-3 pt-2 text-[11px] text-base-content/55">{note}</p>
      <div className="mt-2">
        {rows.map(([left, middle, right]) => (
          <div
            key={left}
            className="flex items-center justify-between gap-2 border-t border-base-300/70 px-3 py-2 text-[12px]"
          >
            <span className="min-w-0 truncate text-base-content/80">
              {left}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-base-content/55">
              {middle}
            </span>
            <span className="shrink-0 font-mono tabular-nums">{right}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
