import Link from "next/link";
import { SociusBulb } from "@/shared/components/atoms/SociusBulb";

/**
 * Example receipt rendered on the auth brand panel.
 *
 * It is decorative, not data: it shows what the product does (a sale, paid,
 * multi-currency, reconciled) instead of generic marketing copy. Kept as a
 * constant so the panel has no props and cannot drift between screens.
 */
const RECEIPT_LINES = [
  { name: "Café Especial 1 kg", calc: "3 × $12.00", amount: "$36.00" },
  { name: "Aceite de oliva 500 ml", calc: "1 × $11.00", amount: "$11.00" },
  { name: "Harina de trigo 25 kg", calc: "2 × $19.50", amount: "$39.00" },
] as const;

/**
 * Indigo brand side of the auth screens (login and register).
 *
 * Solid `secondary` panel — 60% of the palette — with the lockup, a sample
 * receipt and the footer. Hidden below `lg`, where the form takes the screen.
 */
export function AuthBrandPanel() {
  return (
    <aside
      aria-label="Socius"
      className="hidden w-[520px] shrink-0 flex-col justify-between bg-secondary px-12 py-12 text-secondary-content lg:flex"
    >
      {/* Lockup */}
      <div className="flex items-center gap-3">
        <SociusBulb size={40} className="shrink-0" />
        <span className="flex flex-col leading-none">
          <span className="font-display text-[24px] font-semibold">
            Socius
          </span>
          <span className="mt-1.5 font-mono text-[12px] uppercase tracking-[0.22em] text-secondary-content/60">
            ERP · POS
          </span>
        </span>
      </div>

      {/* Comprobante de ejemplo */}
      <article
        aria-label="Comprobante de venta de ejemplo"
        className="rounded-[6px] border border-secondary-content/15 bg-secondary-content/[0.07] p-[22px]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-mono text-[12px] text-secondary-content/70">
            Ticket #00487
          </p>
          <p className="text-[12px] text-secondary-content/70">Pagado</p>
        </div>
        <p className="mt-1.5 text-[13px] text-secondary-content/85">
          Sucursal Centro · Caja 1
        </p>
        <p className="font-mono text-[12px] text-secondary-content/50">
          09 dic 2026, 10:45
        </p>

        <div className="my-3.5 border-t border-dashed border-secondary-content/10" />

        <div className="space-y-3">
          {RECEIPT_LINES.map((line) => (
            <div
              key={line.name}
              className="flex items-baseline justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[13px] text-secondary-content/85">
                  {line.name}
                </p>
                <p className="mt-0.5 font-mono text-[12px] text-secondary-content/45">
                  {line.calc}
                </p>
              </div>
              <p className="font-mono text-[12px] text-secondary-content">
                {line.amount}
              </p>
            </div>
          ))}
        </div>

        <div className="my-3.5 border-t border-secondary-content/10" />

        <div className="flex items-end justify-between gap-3">
          <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-secondary-content/50">
            TOTAL USD
          </p>
          <div className="text-right">
            <p className="font-mono text-[30px] leading-none text-secondary-content">
              $86.00
            </p>
            <p className="mt-1.5 font-mono text-[12px] text-secondary-content/50">
              Bs 3,655.00 · tasa 42.50
            </p>
          </div>
        </div>

        <div className="my-3.5 border-t border-dashed border-secondary-content/10" />

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] text-secondary-content/85">
              Efectivo USD
            </span>
            <span className="font-mono text-[12px] text-secondary-content/70">
              $50.00
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] text-secondary-content/85">
              Transferencia Bs
            </span>
            <span className="font-mono text-[12px] text-secondary-content/70">
              $36.00
            </span>
          </div>
          <p className="font-mono text-[12px] text-secondary-content/45">
            Bs 1,530.00 a tasa 42.50
          </p>
          <div className="flex items-baseline justify-between gap-3 border-t border-secondary-content/10 pt-2">
            <span className="font-mono text-[12px] uppercase tracking-[0.12em] text-secondary-content/50">
              Saldo
            </span>
            <span className="font-mono text-[12px] text-secondary-content/70">
              $0.00
            </span>
          </div>
        </div>
      </article>

      {/* Alcance + pie */}
      <div className="space-y-5">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-[12px] text-secondary-content/50">
          <li>Kardex por SKU</li>
          <li>Caja multimoneda</li>
          <li>Turnos y arqueo</li>
        </ul>
        <div className="flex items-center justify-between">
          <p className="font-mono text-[12px] text-secondary-content/45">
            © 2026 Socius
          </p>
          <div className="flex items-center gap-5 text-[12px] text-secondary-content/45">
            <Link
              href="/terms"
              className="transition-colors hover:text-secondary-content/80"
            >
              Términos
            </Link>
            <Link
              href="/privacy"
              className="transition-colors hover:text-secondary-content/80"
            >
              Privacidad
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
