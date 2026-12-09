"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  Check,
  Minus,
  Package,
  Plus,
  Scissors,
  Truck,
  Wallet,
  Users,
  Receipt,
} from "lucide-react";

import { apiClient } from "@/shared/api/api.client";

/**
 * Sales landing — `Elige según tu operación`.
 *
 * The hero is a pricing configurator: the visitor says what the business does,
 * how many branches and how many extra employees run, and the monthly total
 * updates live. Plans come from `GET /api/subscription/public`, so the page can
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
 * Rendered before the API answers and kept if it fails: a sales page must never
 * print "desde USD 0.00". The real prices replace these on first response.
 */
const FALLBACK_PLANS: PublicPlan[] = [
  { id: "BASICO", name: "Básico", price: 7.99, currency: "USD", badge: null, description: null },
  { id: "STUDIO", name: "Studio", price: 9.99, currency: "USD", badge: null, description: null },
  { id: "AVANZADO", name: "Avanzado", price: 14.99, currency: "USD", badge: "Más elegido", description: null },
];

/** Add-on prices. No public add-on endpoint yet: this is the single knob. */
const BRANCH_ADDON_USD = 45;
const EMPLOYEE_ADDON_USD = 9.99;
const EMPLOYEES_PER_BRANCH = 4;

const PLAN_COPY: Record<string, { description: string; features: string }> = {
  BASICO: {
    description: "Lo esencial para vender, con caja y control de compras.",
    features: "Caja, ventas, compras a crédito",
  },
  STUDIO: {
    description:
      "Agenda y espacios para barberías, salones y estudios.",
    features: "Agenda diaria, espacios, servicios",
  },
  AVANZADO: {
    description: "Todo el Básico más la tienda, los pedidos y la logística.",
    features: "Pedidos, catálogo online, envíos",
  },
};

const NEEDS = [
  { key: "productos", label: "Vender productos", icon: Package },
  { key: "servicios", label: "Agendar servicios", icon: Scissors },
  { key: "pedidos", label: "Recibir pedidos", icon: Truck },
] as const;

const usd = (value: number): string =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function LandingPage() {
  const [plans, setPlans] = useState<PublicPlan[]>(FALLBACK_PLANS);
  const [planId, setPlanId] = useState("AVANZADO");
  const [needs, setNeeds] = useState<string[]>(["productos"]);
  const [extraBranches, setExtraBranches] = useState(0);
  const [extraEmployees, setExtraEmployees] = useState(0);

  useEffect(() => {
    let alive = true;
    apiClient
      .get<PublicPlan[]>("/api/subscription/public")
      .then(({ data }) => {
        if (!alive || !Array.isArray(data) || data.length === 0) return;
        setPlans(data);
        setPlanId((current) =>
          data.some((plan) => plan.id === current) ? current : data[0].id,
        );
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const selected = useMemo(
    () => plans.find((plan) => plan.id === planId) ?? plans[0],
    [plans, planId],
  );

  const branchesTotal = extraBranches * BRANCH_ADDON_USD;
  const employeesTotal = extraEmployees * EMPLOYEE_ADDON_USD;
  const monthlyTotal = (selected?.price ?? 0) + branchesTotal + employeesTotal;
  const includedEmployees = 1 + extraBranches * EMPLOYEES_PER_BRANCH;
  const minimum = Math.min(...plans.map((plan) => plan.price));

  const toggleNeed = (key: string) =>
    setNeeds((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );

  return (
    <div className="min-h-screen bg-base-200 font-sans text-base-content antialiased">
      {/* ================= NAV ================= */}
      <header className="sticky top-0 z-30 border-b border-base-300 bg-base-100/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-display text-lg font-semibold">Socius</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-base-content/50">
              ERP · POS
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-[13px] text-base-content/70 lg:flex">
            <a href="#vistas" className="hover:text-base-content">
              Ver el sistema
            </a>
            <a href="#planes" className="hover:text-base-content">
              Planes
            </a>
            <a href="#prueba" className="hover:text-base-content">
              Prueba y pago
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-[4px] px-3 py-2 text-[13px] font-medium text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content"
            >
              Ingresar
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-primary px-3.5 py-2 text-[13px] font-semibold text-base-content transition-colors hover:bg-primary/90"
            >
              Crear cuenta gratis
            </Link>
          </div>
        </div>
      </header>

      {/* ================= HERO + CONFIGURADOR ================= */}
      <section id="planes" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid items-start gap-10 lg:grid-cols-[1fr_480px]">
          <div>
            <h1 className="max-w-2xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.02em] sm:text-[48px]">
              Caja e inventario desde USD {usd(minimum)} al mes.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-base-content/70">
              Cobra en USD, Bs y USDT; registra tus ventas, compras y clientes
              en el mismo sistema.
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

            <ul className="mt-8 grid gap-2 text-[13px] text-base-content/65">
              {[
                "14 días de prueba",
                "Sin tarjeta al registrarte",
                "Pago por transferencia, Pago Móvil, PayPal o Binance",
              ].map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <Check size={14} className="shrink-0 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Configurador */}
          <div className="rounded-md border border-base-300 bg-base-100 p-4">
            <p className="font-display text-[15px] font-semibold">
              Qué necesitas
            </p>

            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Qué necesitas">
              {NEEDS.map(({ key, label, icon: Icon }) => {
                const active = needs.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleNeed(key)}
                    className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? "border-secondary bg-secondary text-secondary-content"
                        : "border-base-300 text-base-content/70 hover:border-secondary/40"
                    }`}
                  >
                    <Icon size={13} aria-hidden />
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 space-y-2">
              <Stepper
                label="Sucursales"
                hint="1 incluida"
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

            <p className="mt-2 text-[11px] leading-relaxed text-base-content/55">
              Cada sucursal adicional cuesta USD {usd(BRANCH_ADDON_USD)} al mes e
              incluye {EMPLOYEES_PER_BRANCH} empleados. El plan incluye 1
              sucursal y 1 empleado.
            </p>

            {/* Planes */}
            <div className="mt-3 space-y-2" role="radiogroup" aria-label="Plan">
              {plans.map((plan) => {
                const active = plan.id === selected?.id;
                const copy = PLAN_COPY[plan.id];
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
                      <span className="mt-0.5 block text-[11px] leading-snug text-base-content/55">
                        {copy?.description ?? plan.description ?? ""}
                      </span>
                      <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-base-content/45">
                        {copy?.features ?? ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-[13px] font-semibold tabular-nums">
                        USD {usd(plan.price)}
                      </span>
                      <span className="block font-mono text-[10px] text-base-content/50">
                        /mes
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Ejemplo trabajado */}
            <p className="mt-3 rounded-[4px] border border-dashed border-base-300 px-3 py-2 text-[11px] leading-relaxed text-base-content/60">
              <strong className="text-base-content">Avanzado</strong> con una
              sucursal adicional: {usd(14.99)} + {usd(BRANCH_ADDON_USD)} ={" "}
              <strong className="text-base-content">
                USD {usd(14.99 + BRANCH_ADDON_USD)}
              </strong>{" "}
              al mes, con los {EMPLOYEES_PER_BRANCH} empleados de esa sucursal
              incluidos.
            </p>

            {/* Resumen */}
            <dl className="mt-3 space-y-1 border-t border-base-300 pt-3 text-[12px]">
              <div className="flex justify-between gap-3">
                <dt className="text-base-content/60">Plan {selected?.name}</dt>
                <dd className="font-mono tabular-nums">
                  USD {usd(selected?.price ?? 0)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-base-content/60">Sucursales adicionales</dt>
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
              <div className="flex justify-between gap-3">
                <dt className="text-base-content/60">
                  Empleados incluidos en la cuenta
                </dt>
                <dd className="font-mono tabular-nums">{includedEmployees}</dd>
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

            <Link
              href="/register"
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-primary text-[14px] font-semibold text-base-content transition-colors hover:bg-primary/90"
            >
              Crear cuenta gratis <ArrowRight size={15} />
            </Link>
            <p className="mt-2 text-center text-[11px] text-base-content/50">
              14 días de prueba. Sin tarjeta.
            </p>
          </div>
        </div>
      </section>

      {/* ================= VISTAS ================= */}
      <section id="vistas" className="border-t border-base-300 bg-base-100">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="font-display text-[30px] font-semibold tracking-[-0.015em]">
            Ventas, servicios y pedidos
          </h2>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-base-content/65">
            Cada venta, cita o pedido queda registrado en el mismo sistema, con
            su movimiento de stock y su estado.
          </p>
          <SystemViews />
        </div>
      </section>

      {/* ================= MULTIMONEDA ================= */}
      <section className="border-t border-base-300 bg-base-200">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[28px] font-semibold tracking-[-0.015em]">
              Caja multimoneda
            </h2>
            <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-base-content/70">
              Una misma venta puede recibir abonos en las tres monedas. La tasa
              se guarda en el comprobante y el arqueo del día cuadra por método
              de pago.
            </p>
            <ul className="mt-5 space-y-2 text-[13px] text-base-content/70">
              {[
                "Tasa del día guardada al abrir la venta.",
                "Efectivo, Pago Móvil, PayPal o Binance.",
                "Cada abono queda con su moneda y su importe.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="#planes"
              className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-secondary underline underline-offset-4"
            >
              Ver los planes <ArrowRight size={14} />
            </Link>
          </div>

          <div className="rounded-md border border-base-300 bg-base-100 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-mono text-[12px] text-base-content/60">
                Comprobante de venta
              </p>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-primary">
                Ejemplo
              </span>
            </div>

            <div className="mt-2 flex justify-between text-[12px]">
              <span className="text-base-content/60">V-1043</span>
              <span className="text-base-content/60">Total de la venta</span>
            </div>
            <p className="mt-1 text-right font-mono text-2xl leading-none tabular-nums">
              USD 42.00
            </p>

            {/* Tasas del día: las dos que usa el comprobante, con la de USDT
                marcada como aproximada porque el cambio de USDT a bolívares
                se mueve aparte del dólar oficial. */}
            <div className="mt-3 rounded-[4px] border border-base-300 bg-base-200/60 px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-base-content/50">
                Tasas del día
              </p>
              <dl className="mt-1.5 space-y-1 text-[12px]">
                <div className="flex justify-between">
                  <dt className="text-base-content/70">Dólar → bolívares</dt>
                  <dd className="font-mono tabular-nums">36.50 Bs/USD</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-base-content/70">
                    USDT → bolívares{" "}
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-base-content/45">
                      aprox.
                    </span>
                  </dt>
                  <dd className="font-mono tabular-nums">38.20 Bs/USDT</dd>
                </div>
              </dl>
            </div>

            <dl className="mt-3 space-y-1 text-[12px]">
              <div className="flex justify-between">
                <dt className="text-base-content/60">
                  Equivalente en bolívares
                </dt>
                <dd className="font-mono tabular-nums">Bs 1.533,00</dd>
              </div>
            </dl>

            <dl className="mt-3 space-y-1 border-t border-base-300 pt-3 text-[12px]">
              <div className="flex justify-between">
                <dt className="text-base-content/80">Efectivo USD</dt>
                <dd className="font-mono tabular-nums">USD 15.00</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-base-content/80">
                  Pago Móvil · Bs 657,00
                </dt>
                <dd className="font-mono tabular-nums">USD 18.00</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-base-content/80">USDT</dt>
                <dd className="font-mono tabular-nums">≈ 9.00 USDT</dd>
              </div>
            </dl>

            <div className="mt-3 flex items-end justify-between border-t border-base-300 pt-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-base-content/50">
                Total cobrado
              </span>
              <span className="font-mono text-[18px] tabular-nums">
                USD 42.00
              </span>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-base-content/45">
              Tasas ilustrativas. El monto en USDT es un aproximado: se calcula
              con la tasa del día y puede variar al momento del cobro.
            </p>
          </div>
        </div>
      </section>

      {/* ================= LO QUE QUEDA CONECTADO ================= */}
      <section className="border-t border-base-300 bg-base-100">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="font-display text-[30px] font-semibold tracking-[-0.015em]">
            Lo que queda conectado
          </h2>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-base-content/65">
            No son módulos sueltos: lo que cobrás, lo que comprás y lo que
            tenés en depósito salen del mismo movimiento.
          </p>
          <ScopeAccordion />
        </div>
      </section>

      {/* ================= PRUEBA ================= */}
      <section id="prueba" className="border-t border-base-300 bg-base-200">
        <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[30px] font-semibold tracking-[-0.015em]">
              Empieza con 14 días de prueba
            </h2>
            <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-base-content/70">
              La prueba no pide tarjeta. Los pagos de la suscripción se hacen por
              transferencia o referencia.
            </p>

            <dl className="mt-6 space-y-4 text-[13px]">
              <div>
                <dt className="font-semibold text-base-content">Duración</dt>
                <dd className="mt-0.5 text-base-content/65">
                  14 días desde que creas la cuenta.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-base-content">
                  Medios de pago
                </dt>
                <dd className="mt-0.5 text-base-content/65">
                  Transferencia, Pago Móvil, PayPal o Binance. Socius no guarda
                  datos de tarjeta y el cobro no es automático.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-base-content">
                  Adicionales
                </dt>
                <dd className="mt-0.5 text-base-content/65">
                  Empleado adicional: USD {usd(EMPLOYEE_ADDON_USD)} al mes.
                  Sucursal adicional: USD {usd(BRANCH_ADDON_USD)} al mes, con{" "}
                  {EMPLOYEES_PER_BRANCH} empleados incluidos.
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-md border border-base-300 bg-base-100 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display text-lg font-semibold">Socius</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-base-content/50">
                ERP · POS · KARDEX
              </span>
            </div>
            <p className="mt-4 text-[13px] text-base-content/70">
              Plan {selected?.name}, pago mensual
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
            <Link
              href="/login"
              className="mt-2 block text-center text-[12px] font-medium text-secondary underline underline-offset-4"
            >
              Ya tengo cuenta, ingresar
            </Link>
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-display text-[15px] font-semibold">
              Socius
            </span>
            <span className="text-[12px] text-base-content/50">
              © 2026 · Gestión comercial, inventario y caja.
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-5 text-[12px] text-base-content/55">
            <Link href="/terms" className="hover:text-base-content">
              Términos
            </Link>
            <Link href="/privacy" className="hover:text-base-content">
              Aviso de privacidad
            </Link>
            <Link href="/login" className="hover:text-base-content">
              Ingresar
            </Link>
            <Link href="/register" className="hover:text-base-content">
              Crear cuenta gratis
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */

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

/** Three real tables behind tabs, with the design's example data. */
function SystemViews() {
  const [tab, setTab] = useState<"inventario" | "agenda" | "pedidos">(
    "inventario",
  );

  const tabs = [
    { key: "inventario", label: "Inventario", icon: Boxes },
    { key: "agenda", label: "Agenda", icon: CalendarDays },
    { key: "pedidos", label: "Pedidos", icon: Truck },
  ] as const;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Vistas del sistema">
        {tabs.map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                active
                  ? "border-secondary bg-secondary text-secondary-content"
                  : "border-base-300 text-base-content/70 hover:border-secondary/40"
              }`}
            >
              <Icon size={13} aria-hidden />
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 overflow-hidden rounded-md border border-base-300">
        <div className="flex items-center justify-between gap-2 border-b border-base-300 px-3.5 py-2.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-base-content/55">
            {tab === "inventario"
              ? "Movimientos de inventario"
              : tab === "agenda"
                ? "Agenda del día"
                : "Bandeja de pedidos"}
          </p>
          <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-primary">
            Datos de ejemplo
          </span>
        </div>

        <div className="overflow-x-auto">
          {tab === "inventario" ? (
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="h-9 border-b border-base-300 font-mono text-[11px] uppercase tracking-[0.07em] text-base-content/55">
                  <th className="px-3.5 font-medium">Artículo</th>
                  <th className="px-3.5 font-medium">SKU</th>
                  <th className="px-3.5 font-medium">Movimiento</th>
                  <th className="px-3.5 text-right font-medium">Entrada</th>
                  <th className="px-3.5 text-right font-medium">Salida</th>
                  <th className="px-3.5 text-right font-medium">Existencia</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Harina de maíz 1 kg", "HAR-1000", "Compra C-204", "+48", "—", "132"],
                  ["Harina de maíz 1 kg", "HAR-1000", "Venta V-1043", "—", "−6", "126"],
                  ["Aceite de girasol 1 L", "ACE-1001", "Venta V-1044", "—", "−3", "24"],
                  ["Café molido 500 g", "CAF-0500", "Ajuste de inventario", "—", "−2", "17"],
                ].map((row, index) => (
                  <tr
                    key={`${row[1]}-${index}`}
                    className="border-b border-base-300/70 text-[13px] last:border-b-0 hover:bg-secondary/[0.02]"
                  >
                    <td className="px-3.5 py-2.5">{row[0]}</td>
                    <td className="px-3.5 py-2.5 font-mono text-[12px] text-base-content/60">
                      {row[1]}
                    </td>
                    <td className="px-3.5 py-2.5 text-base-content/70">{row[2]}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-base-content/70">
                      {row[3]}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-base-content/70">
                      {row[4]}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      {row[5]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === "agenda" ? (
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="h-9 border-b border-base-300 font-mono text-[11px] uppercase tracking-[0.07em] text-base-content/55">
                  <th className="px-3.5 font-medium">Servicio</th>
                  <th className="px-3.5 font-medium">Espacio</th>
                  <th className="px-3.5 font-medium">Profesional</th>
                  <th className="px-3.5 font-medium">Horario</th>
                  <th className="px-3.5 text-right font-medium">Precio</th>
                  <th className="px-3.5 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Corte de cabello", "Silla 2", "Luis Pérez", "10:30", "USD 8.00", "Confirmada"],
                  ["Corte y barba", "Silla 1", "Andrea Rivas", "11:15", "USD 12.00", "Confirmada"],
                  ["Barba", "Silla 3", "Luis Pérez", "12:00", "USD 5.00", "En espera"],
                  ["Tinte", "Cabina 1", "Andrea Rivas", "13:30", "USD 25.00", "Confirmada"],
                ].map((row) => (
                  <tr
                    key={`${row[0]}-${row[3]}`}
                    className="border-b border-base-300/70 text-[13px] last:border-b-0 hover:bg-secondary/[0.02]"
                  >
                    <td className="px-3.5 py-2.5">{row[0]}</td>
                    <td className="px-3.5 py-2.5 text-base-content/70">{row[1]}</td>
                    <td className="px-3.5 py-2.5 text-base-content/70">{row[2]}</td>
                    <td className="px-3.5 py-2.5 font-mono text-[12px] tabular-nums text-base-content/70">
                      {row[3]}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      {row[4]}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                          row[5] === "Confirmada"
                            ? "bg-success/12 text-success"
                            : "bg-warning/15 text-warning"
                        }`}
                      >
                        {row[5]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="h-9 border-b border-base-300 font-mono text-[11px] uppercase tracking-[0.07em] text-base-content/55">
                  <th className="px-3.5 font-medium">Pedido</th>
                  <th className="px-3.5 font-medium">Cliente</th>
                  <th className="px-3.5 font-medium">Entrega</th>
                  <th className="px-3.5 font-medium">Agencia</th>
                  <th className="px-3.5 text-right font-medium">Importe</th>
                  <th className="px-3.5 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["P-0184", "Bodega La Esquina", "Encomienda", "MRW", "USD 126.40", "Despachado"],
                  ["P-0185", "Abastos El Trigal", "Delivery", "Zoom Envíos", "USD 58.00", "En camino"],
                  ["P-0186", "Mercado San José", "Retiro en tienda", "—", "USD 92.75", "Preparando"],
                  ["P-0187", "Bodega Los Pinos", "Encomienda", "MRW", "USD 41.20", "Despachado"],
                ].map((row) => (
                  <tr
                    key={row[0]}
                    className="border-b border-base-300/70 text-[13px] last:border-b-0 hover:bg-secondary/[0.02]"
                  >
                    <td className="px-3.5 py-2.5 font-mono text-[12px]">{row[0]}</td>
                    <td className="px-3.5 py-2.5">{row[1]}</td>
                    <td className="px-3.5 py-2.5 text-base-content/70">{row[2]}</td>
                    <td className="px-3.5 py-2.5 text-base-content/70">{row[3]}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      {row[4]}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/[0.08] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-secondary">
                        {row[5]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/** The `Lo que queda conectado` accordion, with the design's copy. */
function ScopeAccordion() {
  const items = [
    {
      icon: Wallet,
      title: "Caja y arqueo por turnos",
      summary:
        "Cada cajero abre y cierra su turno; el arqueo queda con el detalle de cobros y retiros.",
      detail:
        "La caja se abre con un fondo inicial y se cierra con el conteo del turno. Los cobros en cada moneda y los retiros quedan en el mismo registro.",
      chips: [
        "Apertura",
        "Fondo inicial",
        "Cobros por moneda",
        "Retiros",
        "Arqueo del turno",
        "Diferencia",
      ],
    },
    {
      icon: Users,
      title: "Clientes y crédito",
      summary: "Estado de cuenta por cliente, con saldo y límite de crédito.",
      detail:
        "La cartera guarda los datos del cliente y su estado de cuenta. Las ventas a crédito descuentan del límite y quedan como saldo pendiente.",
      chips: [
        "Nombre",
        "Cédula o RIF",
        "Teléfono",
        "Límite de crédito",
        "Saldo",
        "Estado de cuenta",
      ],
    },
    {
      icon: Package,
      title: "Proveedores y cuentas por pagar",
      summary:
        "Las compras suben el stock y, si son a crédito, quedan como saldo con el proveedor.",
      detail:
        "Al recibir una compra sube el stock del producto. Si la compra es a crédito, el saldo queda pendiente con el proveedor y se consulta en cuentas por pagar.",
      chips: ["Proveedor", "RIF", "Compras", "Vencimientos", "Saldo pendiente"],
    },
    {
      icon: Boxes,
      title: "Catálogo online y pedidos",
      summary:
        "Tienda pública por enlace, con carrito; el pedido se convierte en venta.",
      detail:
        "El catálogo publica los productos con su precio. Cada pedido entra a una bandeja con su estado y, al confirmarse, pasa a ser una venta con su movimiento de stock.",
      chips: [
        "Enlace de la tienda",
        "Productos publicados",
        "Pedidos",
        "Estados",
        "Conversión a venta",
      ],
    },
    {
      icon: Truck,
      title: "Rutas de entrega y agencias",
      summary:
        "Pedidos del día en una ruta, con Zoom Envíos y MRW como agencias.",
      detail:
        "Los pedidos de una jornada se agrupan por ruta y cada entrega se marca al salir. En encomiendas se registra la agencia y el número de guía.",
      chips: ["Ruta", "Chofer", "Pedidos", "Agencia", "Guía", "Entregado"],
    },
    {
      icon: Receipt,
      title: "Sucursales",
      summary:
        "Cada sucursal se maneja aparte, con su caja, su inventario y su gente.",
      detail:
        "La suscripción incluye una sucursal. Cada sucursal adicional se paga aparte y llega con 4 empleados incluidos, sin cargo por asiento.",
      chips: ["Sucursal", "Empleados", "Caja", "Inventario", "Capacidad del plan"],
    },
  ];

  return (
    <div className="mt-6 divide-y divide-base-300 overflow-hidden rounded-md border border-base-300">
      {items.map(({ icon: Icon, title, summary, detail, chips }) => (
        <details key={title} className="group bg-base-100">
          <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 hover:bg-secondary/[0.02]">
            <span className="mt-0.5 shrink-0 text-primary">
              <Icon size={16} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold">{title}</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-base-content/60">
                {summary}
              </span>
            </span>
            <Plus
              size={14}
              aria-hidden
              className="mt-1 shrink-0 text-base-content/40 transition-transform group-open:rotate-45"
            />
          </summary>
          <div className="px-4 pb-4 pl-[52px]">
            <p className="text-[12px] leading-relaxed text-base-content/65">
              {detail}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {chips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-base-300 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-base-content/55"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
