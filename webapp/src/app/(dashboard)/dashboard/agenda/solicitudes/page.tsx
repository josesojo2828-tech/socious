"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Loader2,
  MessageCircle,
  Phone,
  User,
  X,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import {
  BADGE,
  BTN_GHOST,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  EYEBROW,
  INPUT,
  LABEL_SM,
  PAGE_TITLE,
} from "@/shared/lib/maison-style";
import { StudioEndpoints } from "@/features/studio/services/studio.endpoints";
import { formatRange, toDateTimeLocal } from "@/features/studio/lib/agenda";
import {
  durationLabel,
  formatBookingDate,
} from "@/features/studio/lib/booking";
import {
  BOOKING_STATUS_LABELS,
  type BookingRequest,
  type BookingStaffOption,
  type BookingStatus,
  type StudioStation,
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

function staffName(member: BookingRequest["staff"]): string {
  if (!member) return "Cualquiera";
  const full = member.fullName?.trim();
  if (full) return full;
  const parts = [member.firstName, member.lastName]
    .map((part) => part?.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : (member.email ?? "Profesional");
}

const STATUS_TONES: Record<BookingStatus, string> = {
  PENDING: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  ACCEPTED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

interface AcceptForm {
  start: string;
  end: string;
  staffId: string;
  stationId: string;
  responseNote: string;
}

/**
 * Solicitudes de cita (Studio): bandeja de las reservas públicas. Aceptar
 * crea la cita confirmada en la Agenda; rechazar la cierra con motivo
 * opcional. Las pendientes no ocupan horario.
 */
export default function BookingRequestsPage() {
  const { addToast } = useToastStore();
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [staff, setStaff] = useState<BookingStaffOption[]>([]);
  const [stations, setStations] = useState<StudioStation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [accepting, setAccepting] = useState<BookingRequest | null>(null);
  const [acceptForm, setAcceptForm] = useState<AcceptForm>({
    start: "",
    end: "",
    staffId: "",
    stationId: "",
    responseNote: "",
  });
  const [rejecting, setRejecting] = useState<BookingRequest | null>(null);
  const [rejectNote, setRejectNote] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [requestRes, staffRes, stationRes] = await Promise.all([
        apiClient.get<BookingRequest[]>(StudioEndpoints.bookingRequests),
        apiClient
          .get<BookingStaffOption[]>(StudioEndpoints.bookingStaff)
          .catch(() => ({ data: [] as BookingStaffOption[] })),
        apiClient
          .get<StudioStation[]>(StudioEndpoints.stations)
          .catch(() => ({ data: [] as StudioStation[] })),
      ]);
      setRequests(Array.isArray(requestRes.data) ? requestRes.data : []);
      setStaff(Array.isArray(staffRes.data) ? staffRes.data : []);
      setStations(
        (Array.isArray(stationRes.data) ? stationRes.data : []).filter(
          (station) => station.isActive !== false,
        ),
      );
    } catch (error) {
      addToast({
        type: "error",
        title: "Solicitudes",
        message: apiMessage(error, "No se pudieron cargar las solicitudes."),
      });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = useMemo(
    () =>
      requests
        .filter((request) => request.status === "PENDING")
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [requests],
  );
  const history = useMemo(
    () =>
      requests
        .filter((request) => request.status !== "PENDING")
        .sort((a, b) =>
          (b.decidedAt ?? b.createdAt).localeCompare(
            a.decidedAt ?? a.createdAt,
          ),
        ),
    [requests],
  );

  const openAccept = (request: BookingRequest): void => {
    setModalError(null);
    setAccepting(request);
    setAcceptForm({
      start: toDateTimeLocal(request.startAt),
      end: toDateTimeLocal(request.endAt),
      staffId: request.staffId ?? "",
      stationId: "",
      responseNote: "",
    });
  };

  const changeAcceptStart = (value: string): void => {
    setAcceptForm((current) => {
      if (!accepting) return current;
      const duration =
        accepting.service?.durationMinutes && accepting.service.durationMinutes > 0
          ? accepting.service.durationMinutes
          : Math.max(
              5,
              Math.round(
                (new Date(accepting.endAt).getTime() -
                  new Date(accepting.startAt).getTime()) /
                  60_000,
              ),
            );
      const startDate = new Date(value);
      const end =
        !Number.isNaN(startDate.getTime()) && value
          ? toDateTimeLocal(
              new Date(startDate.getTime() + duration * 60_000).toISOString(),
            )
          : current.end;
      return { ...current, start: value, end };
    });
  };

  const submitAccept = async (): Promise<void> => {
    if (!accepting) return;
    const startDate = new Date(acceptForm.start);
    const endDate = new Date(acceptForm.end);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      acceptForm.start === "" ||
      acceptForm.end === ""
    ) {
      setModalError("Completá la fecha y hora de inicio y fin.");
      return;
    }
    if (endDate <= startDate) {
      setModalError("La hora de fin debe ser posterior al inicio.");
      return;
    }

    setSaving(true);
    setModalError(null);
    try {
      await apiClient.patch(StudioEndpoints.acceptBookingRequest(accepting.id), {
        startAt: startDate.toISOString(),
        endAt: endDate.toISOString(),
        staffId: acceptForm.staffId || null,
        stationId: acceptForm.stationId || null,
        ...(acceptForm.responseNote.trim()
          ? { responseNote: acceptForm.responseNote.trim() }
          : {}),
      });
      addToast({
        type: "success",
        title: "Solicitudes",
        message: "Solicitud aceptada. La cita quedó confirmada en la agenda.",
      });
      setAccepting(null);
      await load();
    } catch (error) {
      setModalError(apiMessage(error, "No se pudo aceptar la solicitud."));
    } finally {
      setSaving(false);
    }
  };

  const openReject = (request: BookingRequest): void => {
    setModalError(null);
    setRejectNote("");
    setRejecting(request);
  };

  const submitReject = async (): Promise<void> => {
    if (!rejecting) return;
    setSaving(true);
    setModalError(null);
    try {
      await apiClient.patch(StudioEndpoints.rejectBookingRequest(rejecting.id), {
        ...(rejectNote.trim() ? { responseNote: rejectNote.trim() } : {}),
      });
      addToast({
        type: "success",
        title: "Solicitudes",
        message: "Solicitud rechazada.",
      });
      setRejecting(null);
      await load();
    } catch (error) {
      setModalError(apiMessage(error, "No se pudo rechazar la solicitud."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className={EYEBROW}>
            <Link
              href="/dashboard/agenda"
              className="inline-flex items-center gap-1 hover:text-[#0f0a26] dark:hover:text-slate-100"
            >
              <ArrowLeft className="h-3 w-3" /> Agenda
            </Link>
          </div>
          <h1 className={PAGE_TITLE}>Solicitudes de cita</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Citas pedidas desde tu página pública. Aceptá o rechazá cada
            solicitud; al aceptar, la cita se crea confirmada en la agenda.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className={BTN_GHOST}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Clock className="h-4 w-4" />
          )}
          Actualizar
        </button>
      </header>

      <div className="inline-flex rounded-xl border border-[#261a66]/15 p-0.5 dark:border-white/15">
        {(
          [
            { key: "pending", label: `Pendientes (${pending.length})` },
            { key: "history", label: `Historial (${history.length})` },
          ] as const
        ).map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => setTab(option.key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === option.key
                ? "bg-[#261a66] text-[#e5e8ef] dark:bg-white/15 dark:text-slate-100"
                : "text-slate-600 hover:bg-[#261a66]/[0.05] dark:text-slate-300 dark:hover:bg-white/5"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : tab === "pending" ? (
        pending.length === 0 ? (
          <section className={`${CARD} p-8 text-center`}>
            <CalendarDays className="mx-auto h-8 w-8 text-[#ef5f18]" />
            <h2 className="mt-3 text-base font-semibold text-[#0f0a26] dark:text-slate-100">
              No hay solicitudes pendientes
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Cuando un cliente pida una cita desde tu página pública, aparece
              acá para que la aceptes o rechaces.
            </p>
          </section>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {pending.map((request) => (
              <BookingRequestCard
                key={request.id}
                request={request}
                onAccept={() => openAccept(request)}
                onReject={() => openReject(request)}
              />
            ))}
          </div>
        )
      ) : history.length === 0 ? (
        <section className={`${CARD} p-8 text-center`}>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Todavía no hay solicitudes procesadas.
          </p>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {history.map((request) => (
            <BookingRequestCard key={request.id} request={request} />
          ))}
        </div>
      )}

      {accepting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Aceptar solicitud de cita"
        >
          <div className={`${CARD} w-full max-w-lg max-h-[90vh] overflow-y-auto p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className={EYEBROW}>Aceptar solicitud</p>
                <h2 className="font-display text-lg font-semibold text-[#0f0a26] dark:text-slate-100">
                  {accepting.clientName}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {accepting.service?.name ?? "Servicio"} ·{" "}
                  {formatRange(accepting.startAt, accepting.endAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccepting(null)}
                className={BTN_GHOST}
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {modalError}
              </div>
            ) : null}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className={LABEL_SM}>
                Inicio
                <input
                  type="datetime-local"
                  value={acceptForm.start}
                  onChange={(event) => changeAcceptStart(event.target.value)}
                  className={`mt-1 ${INPUT}`}
                />
              </label>
              <label className={LABEL_SM}>
                Fin
                <input
                  type="datetime-local"
                  value={acceptForm.end}
                  onChange={(event) =>
                    setAcceptForm((current) => ({
                      ...current,
                      end: event.target.value,
                    }))
                  }
                  className={`mt-1 ${INPUT}`}
                />
              </label>
              <label className={LABEL_SM}>
                Profesional
                <select
                  value={acceptForm.staffId}
                  onChange={(event) =>
                    setAcceptForm((current) => ({
                      ...current,
                      staffId: event.target.value,
                    }))
                  }
                  className={`mt-1 ${INPUT}`}
                >
                  <option value="">Sin asignar</option>
                  {staff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName || member.email || member.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className={LABEL_SM}>
                Espacio
                <select
                  value={acceptForm.stationId}
                  onChange={(event) =>
                    setAcceptForm((current) => ({
                      ...current,
                      stationId: event.target.value,
                    }))
                  }
                  className={`mt-1 ${INPUT}`}
                >
                  <option value="">Sin asignar</option>
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${LABEL_SM} sm:col-span-2`}>
                Nota para el cliente (opcional)
                <textarea
                  rows={2}
                  maxLength={500}
                  value={acceptForm.responseNote}
                  onChange={(event) =>
                    setAcceptForm((current) => ({
                      ...current,
                      responseNote: event.target.value,
                    }))
                  }
                  placeholder="Ej. Te esperamos, llegá 5 minutos antes."
                  className={`mt-1 ${INPUT}`}
                />
              </label>
            </div>

            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Se crea la cita confirmada en la agenda y se vincula el cliente.
              Si el horario choca con otra cita del espacio o profesional, el
              sistema lo avisa.
            </p>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setAccepting(null)}
                className={BTN_GHOST}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void submitAccept()}
                disabled={saving}
                className={`${CTA_BRASS} disabled:opacity-50`}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Aceptar y crear cita
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {rejecting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rechazar solicitud de cita"
        >
          <div className={`${CARD} w-full max-w-md p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className={EYEBROW}>Rechazar solicitud</p>
                <h2 className="font-display text-lg font-semibold text-[#0f0a26] dark:text-slate-100">
                  {rejecting.clientName}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {rejecting.service?.name ?? "Servicio"} ·{" "}
                  {formatRange(rejecting.startAt, rejecting.endAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className={BTN_GHOST}
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {modalError}
              </div>
            ) : null}

            <label className={`${LABEL_SM} mt-4`}>
              Motivo / nota para el cliente (opcional)
              <textarea
                rows={3}
                maxLength={500}
                value={rejectNote}
                onChange={(event) => setRejectNote(event.target.value)}
                placeholder="Ej. Ese horario está ocupado; escribinos para otro día."
                className={`mt-1 ${INPUT}`}
              />
            </label>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className={BTN_GHOST}
                disabled={saving}
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => void submitReject()}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <X className="h-4 w-4" />
                )}
                Rechazar solicitud
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function BookingRequestCard({
  request,
  onAccept,
  onReject,
}: {
  request: BookingRequest;
  onAccept?: () => void;
  onReject?: () => void;
}) {
  const whatsapp = request.clientPhone
    ? whatsappHref(
        request.clientPhone,
        `Hola ${request.clientName}, te escribimos por tu solicitud de cita de ${
          request.service?.name ?? "servicio"
        } del ${formatBookingDate(request.startAt)}.`,
      )
    : null;

  return (
    <article className={`${CARD} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#0f0a26] dark:text-slate-100">
            <User className="h-4 w-4 shrink-0 text-[#ef5f18]" />
            <span className="truncate">{request.clientName}</span>
          </p>
          {request.clientPhone ? (
            <p className="mt-1 flex items-center gap-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
              <Phone className="h-3.5 w-3.5" /> {request.clientPhone}
            </p>
          ) : null}
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${STATUS_TONES[request.status]}`}
        >
          {BOOKING_STATUS_LABELS[request.status]}
        </span>
      </div>

      <div className="mt-3 space-y-1.5 rounded-xl border border-[#261a66]/10 p-3 text-sm dark:border-white/10">
        <p className="font-medium text-[#0f0a26] dark:text-slate-100">
          {request.service?.name ?? "Servicio"}
          {request.service?.durationMinutes ? (
            <span className="ml-2 font-mono text-xs font-normal text-slate-400">
              {durationLabel(request.service.durationMinutes)}
            </span>
          ) : null}
        </p>
        <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="capitalize">{formatBookingDate(request.startAt)}</span>
          <span className="font-mono text-xs">
            {formatRange(request.startAt, request.endAt)}
          </span>
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Profesional pedido: {staffName(request.staff)}
        </p>
        {request.notes ? (
          <p className="border-t border-[#150f2b]/8 pt-2 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
            “{request.notes}”
          </p>
        ) : null}
        {request.responseNote ? (
          <p className="border-t border-[#150f2b]/8 pt-2 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
            Nota enviada al cliente: {request.responseNote}
          </p>
        ) : null}
        {request.appointment ? (
          <p className="border-t border-[#150f2b]/8 pt-2 text-xs text-emerald-700 dark:border-white/10 dark:text-emerald-300">
            Cita confirmada: {formatBookingDate(request.appointment.startAt)} ·{" "}
            {formatRange(
              request.appointment.startAt,
              request.appointment.endAt,
            )}
          </p>
        ) : null}
      </div>

      {onAccept || onReject ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {onAccept ? (
            <button
              type="button"
              onClick={onAccept}
              className={`${CTA_BRASS} flex-1`}
            >
              <Check className="h-4 w-4" /> Aceptar
            </button>
          ) : null}
          {onReject ? (
            <button
              type="button"
              onClick={onReject}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
            >
              <X className="h-4 w-4" /> Rechazar
            </button>
          ) : null}
          {whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Escribir al cliente por WhatsApp"
              className={`${BTN_GHOST} px-3`}
            >
              <MessageCircle className="h-4 w-4" />
            </a>
          ) : null}
        </div>
      ) : whatsapp ? (
        <div className="mt-4">
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className={`${BADGE} inline-flex items-center gap-1.5 normal-case tracking-normal`}
          >
            <MessageCircle className="h-3.5 w-3.5" /> Escribir por WhatsApp
          </a>
        </div>
      ) : null}
    </article>
  );
}
