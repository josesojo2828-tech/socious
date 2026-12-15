import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Zap,
} from "lucide-react";

import { SociusBulb } from "@/shared/components/atoms/SociusBulb";

const DEMO_ITEMS = [
  { name: "Café especial 1 kg", qty: 2, price: "$24.00", icon: ShoppingBag },
  { name: "Aceite de oliva 500 ml", qty: 1, price: "$11.00", icon: Package },
  { name: "Harina de trigo 25 kg", qty: 1, price: "$19.50", icon: Package },
] as const;

const FEATURES = [
  { label: "Cobro rápido", icon: Zap },
  { label: "Seguro y confiable", icon: ShieldCheck },
  { label: "Reportes claros", icon: BarChart3 },
] as const;

/**
 * Decorative point-of-sale preview shown on the brand side of the auth
 * screens. It is a static illustration, not live data.
 */
function PosPreview() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto mt-10 w-full max-w-[520px] flex-1 select-none"
    >
      <div className="absolute -left-6 top-8 h-40 w-40 rounded-full bg-secondary/10 blur-3xl" />
      <div className="absolute -right-4 bottom-2 h-44 w-44 rounded-full bg-primary/10 blur-3xl" />

      {/* Floating success pill */}
      <div className="absolute -top-2 right-6 z-20 flex rotate-[3deg] items-center gap-2 rounded-[16px] border border-white/80 bg-white/90 px-3.5 py-2.5 shadow-[0_16px_35px_-18px_rgba(15,23,42,0.35)] backdrop-blur">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 size={15} />
        </span>
        <span className="text-[12px] font-semibold text-slate-700">
          Venta completada
        </span>
      </div>

      {/* Main POS terminal */}
      <div className="relative z-10 -rotate-[1.5deg] rounded-[26px] border border-white/90 bg-white/90 p-4 shadow-[0_34px_70px_-32px_rgba(38,26,102,0.45)] backdrop-blur sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-secondary text-secondary-content">
              <Store size={18} />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-brand-ink">
                Punto de venta
              </p>
              <p className="text-[11px] text-slate-400">Sucursal Centro</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-600">
            Turno abierto
          </span>
        </div>

        <div className="mt-4 space-y-2">
          {DEMO_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.name}
                className="flex items-center gap-3 rounded-[16px] border border-slate-100 bg-slate-50/70 px-3 py-2.5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white text-secondary shadow-sm">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium text-slate-700">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {item.qty} × unidad
                  </p>
                </div>
                <p className="text-[13px] font-semibold text-brand-ink">
                  {item.price}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-secondary/[0.06] px-4 py-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
              Total
            </p>
            <p className="text-[24px] font-semibold leading-tight text-brand-ink">
              $86.00
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-[12px] bg-primary px-4 py-2.5 text-[12px] font-semibold text-base-content shadow-[0_10px_24px_-12px_rgba(239,95,24,0.65)]">
            <CreditCard size={15} />
            Cobrar
          </span>
        </div>
      </div>

      {/* Small floating stock card */}
      <div className="absolute -bottom-7 left-4 z-20 flex rotate-[-3deg] items-center gap-2.5 rounded-[16px] border border-white/80 bg-white/90 px-3.5 py-2.5 shadow-[0_16px_35px_-18px_rgba(15,23,42,0.35)] backdrop-blur">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary/10 text-secondary">
          <Package size={15} />
        </span>
        <div>
          <p className="text-[11px] font-semibold text-slate-700">
            Stock actualizado
          </p>
          <p className="text-[10px] text-slate-400">Kardex en tiempo real</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Light brand side of the auth screens (login and register).
 *
 * Hidden below `lg`, where the card takes the whole screen.
 */
export function AuthBrandPanel() {
  return (
    <aside
      aria-label="Socius"
      className="relative hidden w-[52%] max-w-[760px] shrink-0 overflow-hidden bg-gradient-to-br from-[#eef2ff] via-[#f7f9ff] to-white px-12 py-11 text-base-content lg:flex lg:flex-col xl:px-16"
    >
      {/* Soft background decoration */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-[340px] w-[340px] rounded-full bg-secondary/10 blur-3xl" />
      <div className="pointer-events-none absolute right-[-80px] top-1/3 h-[280px] w-[280px] rounded-full bg-primary/10 blur-3xl" />

      {/* Lockup */}
      <div className="relative z-10 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white text-secondary shadow-[0_10px_24px_-14px_rgba(38,26,102,0.45)]">
          <SociusBulb size={27} className="shrink-0" />
        </span>
        <span className="flex flex-col leading-none">
          <span className="text-[23px] font-semibold tracking-tight text-secondary">
            Socius
          </span>
          <span className="mt-1.5 text-[12px] font-medium text-slate-500">
            Gestión inteligente para tu negocio
          </span>
        </span>
      </div>

      {/* Headline */}
      <div className="relative z-10 mt-12 max-w-[460px]">
        <h1 className="text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] text-brand-ink xl:text-[48px]">
          Ventas más simples.
          <br />
          <span className="text-secondary">Negocios que crecen.</span>
        </h1>
        <p className="mt-4 max-w-[410px] text-[15px] leading-relaxed text-slate-600">
          Punto de venta, inventario y caja en una sola plataforma, pensada
          para tu día a día.
        </p>
      </div>

      <PosPreview />

      {/* Feature strip */}
      <div className="relative z-10 mt-9 grid grid-cols-3 gap-3">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.label}
              className="flex items-center gap-2 rounded-[16px] border border-white/80 bg-white/70 px-3.5 py-3 text-[12px] font-medium text-slate-600 shadow-[0_12px_30px_-22px_rgba(15,23,42,0.45)] backdrop-blur"
            >
              <Icon size={16} className="shrink-0 text-secondary" />
              <span className="leading-tight">{feature.label}</span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
