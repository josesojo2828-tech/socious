"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  User,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { TenantTheme } from "@/shared/components/TenantTheme";
import {
  CARD,
  EYEBROW,
  GLASS,
  PAGE_TITLE,
} from "@/shared/lib/maison-style";
import { resolveIdentityLogoSrc } from "@/features/identity/lib/identity-logo";
import { StudioEndpoints } from "@/features/studio/services/studio.endpoints";
import {
  formatBookingDate,
  formatBookingTime,
} from "@/features/studio/lib/booking";
import type {
  BookingStatus,
  PublicBookingRequestStatus,
} from "@/features/studio/types/studio.type";

const STATUS_META: Record<
  BookingStatus,
  { label: string; tone: string; icon: typeof Clock; title: string; hint: string }
> = {
  PENDING: {
    label: "Pendiente",
    tone: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    icon: Clock,
    title: "Tu solicitud está pendiente",
    hint: "El salón todavía no la acepta ni la rechaza. Te va a contactar por WhatsApp.",
  },
  ACCEPTED: {
    label: "Aceptada",
    tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    icon: CheckCircle2,
    title: "¡Tu cita fue aceptada!",
    hint: "El salón confirmó tu cita. Preséntate en el horario indicado.",
  },
  REJECTED: {
    label: "Rechazada",
    tone: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    icon: XCircle,
    title: "El salón no pudo tomar tu cita",
    hint: "Podés escribirle por WhatsApp para coordinar otro horario.",
  },
};

function whatsappHref(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}

export default function BookingRequestStatusPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const [request, setRequest] = useState<PublicBookingRequestStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [missing, setMissing] = useState<boolean>(false);

  useEffect(() => {
    if (!token) {
      setMissing(true);
      setLoading(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const { data } = await apiClient.get<PublicBookingRequestStatus>(
          StudioEndpoints.publicBookingRequest(token),
        );
        if (!cancelled) setRequest(data);
      } catch {
        if (!cancelled) setMissing(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#e5e8ef]/50 dark:bg-[#0b0718]">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (missing || !request) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#e5e8ef]/50 px-4 dark:bg-[#0b0718]">
        <div className={`${CARD} max-w-md p-8 text-center`}>
          <h1 className={PAGE_TITLE}>Solicitud no encontrada</h1>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            El enlace no corresponde a una solicitud de cita válida.
          </p>
        </div>
      </div>
    );
  }

  const org = request.organization;
  const meta = STATUS_META[request.status];
  const StatusIcon = meta.icon;
  const serviceName = request.service?.name ?? "Servicio";
  const when = `${formatBookingDate(request.startAt)} · ${formatBookingTime(
    request.startAt,
  )} – ${formatBookingTime(request.endAt)}`;
  const logo = resolveIdentityLogoSrc(org.logoUrl);
  const waText =
    request.status === "ACCEPTED"
      ? `Hola ${org.name}, confirmo mi cita de ${serviceName} el ${formatBookingDate(request.startAt)} a las ${formatBookingTime(request.startAt)}.`
      : `Hola ${org.name}, quiero consultar por mi solicitud de cita de ${serviceName} del ${formatBookingDate(request.startAt)} a las ${formatBookingTime(request.startAt)}.`;

  return (
    <TenantTheme accent={org.brandAccent}>
      <div className="min-h-screen bg-[#e5e8ef]/50 pb-16 dark:bg-[#0b0718]">
        <header
          className={`${GLASS} sticky top-0 z-30 border-b border-white/60 dark:border-white/10`}
        >
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt={org.name}
                className="h-10 w-10 rounded-xl object-cover"
              />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ef5f18] font-semibold text-[#0f0a26]">
                {org.name.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className={EYEBROW}>Estado de tu cita</p>
              <h1 className="truncate font-display text-lg font-semibold text-[#0f0a26] dark:text-slate-50">
                {org.name}
              </h1>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-xl px-4 py-6">
          <section className={`${CARD} p-6`}>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${meta.tone}`}
            >
              <StatusIcon className="h-3.5 w-3.5" /> {meta.label}
            </span>
            <h2 className={`mt-3 ${PAGE_TITLE}`}>{meta.title}</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {meta.hint}
            </p>

            <div className="mt-5 space-y-3 rounded-xl border border-dashed border-[#261a66]/20 p-4 text-sm dark:border-white/15">
              <div className="flex items-start gap-2">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#ef5f18]" />
                <div>
                  <p className="font-medium text-[#0f0a26] dark:text-slate-100">
                    {serviceName}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {when}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <User className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  {request.staff
                    ? `Con ${request.staff.name}`
                    : "Profesional a asignar por el salón"}
                </span>
              </div>
              <p className="border-t border-[#150f2b]/8 pt-2 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                A nombre de {request.clientName}
              </p>
              {request.notes ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nota enviada: {request.notes}
                </p>
              ) : null}
            </div>

            {request.responseNote ? (
              <div
                className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                  request.status === "REJECTED"
                    ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
                    : "border-[#261a66]/15 bg-[#261a66]/[0.04] text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                }`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] opacity-70">
                  Mensaje del salón
                </p>
                <p className="mt-1">{request.responseNote}</p>
              </div>
            ) : null}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              {org.whatsapp ? (
                <a
                  href={whatsappHref(org.whatsapp, waText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-semibold text-white transition-transform hover:scale-[1.02]"
                >
                  <MessageCircle className="h-4 w-4" />
                  {request.status === "REJECTED"
                    ? "Coordinar otro horario"
                    : "Escribir al salón"}
                </a>
              ) : null}
              {org.slug ? (
                <Link
                  href={`/${org.slug}`}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#261a66]/15 px-4 py-3 text-sm font-medium text-[#261a66]/80 hover:bg-[#261a66]/[0.05] dark:border-white/15 dark:text-slate-300"
                >
                  Ver página del salón
                </Link>
              ) : null}
            </div>
          </section>
        </main>
      </div>
    </TenantTheme>
  );
}
