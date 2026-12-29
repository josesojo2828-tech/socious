"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  User,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import {
  CARD,
  CTA_BRASS,
  EYEBROW,
  INPUT,
  LABEL_SM,
  PAGE_TITLE,
} from "@/shared/lib/maison-style";
import { StudioEndpoints } from "@/features/studio/services/studio.endpoints";
import {
  addMinutesToLocal,
  combineDateTimeLocal,
  durationLabel,
  formatBookingDate,
  formatBookingTime,
} from "@/features/studio/lib/booking";
import { todayISO } from "@/features/studio/lib/agenda";
import type {
  PublicBookingCreated,
  PublicBookingOptions,
} from "@/features/studio/types/studio.type";

function apiMessage(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;
  if (Array.isArray(message) && typeof message[0] === "string") {
    return message[0];
  }
  return typeof message === "string" && message ? message : fallback;
}

function whatsappHref(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}

export function PublicBooking({
  slug,
  storeName,
  whatsapp,
}: {
  slug: string;
  storeName: string;
  whatsapp: string | null;
}) {
  const [options, setOptions] = useState<PublicBookingOptions | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [serviceId, setServiceId] = useState<string>("");
  const [staffId, setStaffId] = useState<string>("");
  const [date, setDate] = useState<string>(() => todayISO());
  const [time, setTime] = useState<string>("09:00");
  const [clientName, setClientName] = useState<string>("");
  const [clientPhone, setClientPhone] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PublicBookingCreated | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const { data } = await apiClient.get<PublicBookingOptions>(
          StudioEndpoints.publicBookingOptions(slug),
        );
        if (cancelled) return;
        setOptions({
          services: data.services ?? [],
          staff: data.staff ?? [],
        });
      } catch (requestError) {
        if (cancelled) return;
        setLoadError(
          apiMessage(
            requestError,
            "No se pudo cargar la reserva de citas. Probá de nuevo en un momento.",
          ),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const selectedService = useMemo(
    () => options?.services.find((service) => service.id === serviceId) ?? null,
    [options, serviceId],
  );
  const selectedStaff = useMemo(
    () => options?.staff.find((member) => member.id === staffId) ?? null,
    [options, staffId],
  );

  const submit = async (): Promise<void> => {
    setError(null);
    if (!serviceId) {
      setError("Elegí un servicio.");
      return;
    }
    const startAt = combineDateTimeLocal(date, time);
    if (!startAt) {
      setError("Elegí una fecha y una hora válidas.");
      return;
    }
    if (new Date(startAt).getTime() <= Date.now()) {
      setError("La fecha y hora de la cita deben ser futuras.");
      return;
    }
    if (!clientName.trim()) {
      setError("Escribí tu nombre.");
      return;
    }
    if (!clientPhone.trim()) {
      setError("Escribí tu número de WhatsApp.");
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await apiClient.post<PublicBookingCreated>(
        StudioEndpoints.publicBookingRequests(slug),
        {
          serviceId,
          ...(staffId ? { staffId } : {}),
          startAt,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      );
      setCreated(data);
      setNotes("");
      setCopied(false);
    } catch (submitError) {
      setError(
        apiMessage(
          submitError,
          "No se pudo enviar la solicitud. Probá de nuevo en un momento.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-slate-400" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={`${CARD} mx-auto max-w-xl p-6 text-center`}>
        <CalendarDays className="mx-auto h-8 w-8 text-[#ef5f18]" />
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {loadError}
        </p>
      </div>
    );
  }

  if (created) {
    const serviceName = selectedService?.name ?? "Servicio";
    const trackingPath = `/cita/${created.token}`;
    const trackingUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${trackingPath}`
        : trackingPath;
    const waText = [
      `Hola ${storeName}, envié una solicitud de cita.`,
      `Servicio: ${serviceName}`,
      `Cuándo: ${formatBookingDate(created.startAt)} a las ${formatBookingTime(created.startAt)}`,
      `A nombre de: ${clientName.trim()}`,
    ].join("\n");

    const copyLink = async (): Promise<void> => {
      try {
        await navigator.clipboard.writeText(trackingUrl);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    };

    return (
      <div className={`${CARD} mx-auto max-w-xl p-6`}>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-300">
            <Clock className="h-6 w-6" />
          </span>
          <div>
            <p className={EYEBROW}>Solicitud enviada</p>
            <h2 className={PAGE_TITLE}>Pendiente de confirmación</h2>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {storeName} recibió tu solicitud y te va a confirmar o rechazar por
          WhatsApp. Podés seguir el estado con este enlace:
        </p>

        <div className="mt-4 rounded-xl border border-dashed border-[#261a66]/20 p-4 dark:border-white/15">
          <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            <CalendarDays className="h-3.5 w-3.5" /> Tu cita
          </p>
          <div className="mt-3 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
            <p className="font-semibold">{serviceName}</p>
            <p>
              {formatBookingDate(created.startAt)} ·{" "}
              {formatBookingTime(created.startAt)} –{" "}
              {formatBookingTime(created.endAt)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedStaff
                ? `Con ${selectedStaff.name}`
                : "Profesional a asignar por el salón"}
              {selectedService
                ? ` · ${durationLabel(selectedService.durationMinutes)}`
                : ""}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            href={trackingPath}
            className={`flex-1 text-center ${CTA_BRASS}`}
          >
            <CheckCircle2 className="h-4 w-4" /> Ver estado de mi cita
          </Link>
          <button
            type="button"
            onClick={() => void copyLink()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#261a66]/15 px-4 py-3 text-sm font-medium text-[#261a66]/80 hover:bg-[#261a66]/[0.05] dark:border-white/15 dark:text-slate-300"
          >
            <Copy className="h-4 w-4" /> {copied ? "Enlace copiado" : "Copiar enlace"}
          </button>
        </div>

        {whatsapp ? (
          <a
            href={whatsappHref(whatsapp, waText)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-semibold text-white transition-transform hover:scale-[1.01]"
          >
            <MessageCircle className="h-4 w-4" /> Avisar al salón por WhatsApp
          </a>
        ) : null}

        <button
          type="button"
          onClick={() => setCreated(null)}
          className="mt-3 w-full text-center text-xs font-medium text-slate-500 hover:text-[#ef5f18] dark:text-slate-400"
        >
          Pedir otra cita
        </button>
      </div>
    );
  }

  const services = options?.services ?? [];
  const staff = options?.staff ?? [];

  if (services.length === 0) {
    return (
      <div className={`${CARD} mx-auto max-w-xl p-6 text-center`}>
        <CalendarDays className="mx-auto h-8 w-8 text-[#ef5f18]" />
        <h2 className={`mt-3 ${PAGE_TITLE}`}>Reservar cita</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Este negocio todavía no publicó servicios para agendar.
        </p>
      </div>
    );
  }

  const endPreview =
    selectedService && date && time
      ? addMinutesToLocal(date, time, selectedService.durationMinutes)
      : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <section className={`${CARD} p-5`}>
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-[#ef5f18]" />
          <div>
            <p className={EYEBROW}>Reservar cita</p>
            <h2 className="font-display text-xl font-semibold text-[#0f0a26] dark:text-slate-50">
              Pedí tu horario en {storeName}
            </h2>
          </div>
        </div>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          El salón recibe tu solicitud y la acepta o rechaza. La cita queda
          confirmada cuando te avise.
        </p>

        {error ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={`${LABEL_SM} sm:col-span-2`}>
            Servicio *
            <select
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
              className={`mt-1 ${INPUT}`}
            >
              <option value="">Elegí un servicio</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} · ${Number(service.salePriceUSD || 0).toFixed(2)} ·{" "}
                  {durationLabel(service.durationMinutes)}
                </option>
              ))}
            </select>
          </label>

          {staff.length > 0 ? (
            <label className={LABEL_SM}>
              Profesional
              <select
                value={staffId}
                onChange={(event) => setStaffId(event.target.value)}
                className={`mt-1 ${INPUT}`}
              >
                <option value="">Cualquiera</option>
                {staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className={LABEL_SM}>
            Fecha *
            <input
              type="date"
              min={todayISO()}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={`mt-1 ${INPUT}`}
            />
          </label>

          <label className={LABEL_SM}>
            Hora *
            <input
              type="time"
              step={900}
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={`mt-1 ${INPUT}`}
            />
          </label>

          <label className={LABEL_SM}>
            Tu nombre *
            <input
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              maxLength={160}
              placeholder="Nombre y apellido"
              className={`mt-1 ${INPUT}`}
            />
          </label>

          <label className={LABEL_SM}>
            WhatsApp *
            <input
              value={clientPhone}
              onChange={(event) => setClientPhone(event.target.value)}
              maxLength={40}
              inputMode="tel"
              placeholder="584241234567"
              className={`mt-1 font-mono ${INPUT}`}
            />
          </label>

          <label className={`${LABEL_SM} sm:col-span-2`}>
            Notas (opcional)
            <textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={500}
              placeholder="Algo que el salón deba saber…"
              className={`mt-1 ${INPUT}`}
            />
          </label>
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void submit()}
          className={`mt-5 w-full py-3 text-sm ${CTA_BRASS} disabled:opacity-50`}
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CalendarDays className="h-4 w-4" />
          )}
          Solicitar cita
        </button>
        <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
          No se cobra nada ahora. El salón te confirmará el horario.
        </p>
      </section>

      <aside className={`${CARD} h-fit p-5`}>
        <p className={EYEBROW}>Resumen</p>
        {selectedService ? (
          <div className="mt-3 space-y-2 text-sm">
            <p className="flex items-start gap-2 font-medium text-[#0f0a26] dark:text-slate-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#ef5f18]" />
              {selectedService.name}
            </p>
            <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Clock className="h-4 w-4 shrink-0 text-slate-400" />
              {durationLabel(selectedService.durationMinutes)}
              {endPreview
                ? ` · ${formatBookingTime(
                    combineDateTimeLocal(endPreview.date, endPreview.time) ?? "",
                  )}`
                : ""}
            </p>
            <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <User className="h-4 w-4 shrink-0 text-slate-400" />
              {selectedStaff ? selectedStaff.name : "Cualquier profesional"}
            </p>
            {selectedService.description ? (
              <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">
                {selectedService.description}
              </p>
            ) : null}
            <p className="border-t border-[#150f2b]/8 pt-2 font-mono text-base font-semibold text-[#0f0a26] dark:border-white/10 dark:text-slate-100">
              ${Number(selectedService.salePriceUSD || 0).toFixed(2)}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Elegí un servicio para ver el resumen de tu cita.
          </p>
        )}
      </aside>
    </div>
  );
}
