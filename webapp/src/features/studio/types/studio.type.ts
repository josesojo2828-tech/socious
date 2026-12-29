/** Studio plan: mesas/sillas and the daily agenda. */

export type StationKind = "TABLE" | "CHAIR";

export type AppointmentStatus =
  | "SCHEDULED"
  | "CONFIRMED"
  | "DONE"
  | "CANCELED"
  | "NO_SHOW";

export interface StudioStation {
  id: string;
  organizationId: string;
  name: string;
  kind: StationKind;
  capacity: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudioAppointment {
  id: string;
  organizationId: string;
  clientId: string | null;
  serviceId: string | null;
  stationId: string | null;
  staffId: string | null;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  client: { id: string; name: string; phone?: string | null } | null;
  service: { id: string; name: string; salePriceUSD?: string | number } | null;
  station: { id: string; name: string; kind: StationKind } | null;
  staff: { id: string; fullName?: string | null; email: string } | null;
}

export const STATION_KIND_LABELS: Record<StationKind, string> = {
  TABLE: "Mesa",
  CHAIR: "Silla",
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: "Agendada",
  CONFIRMED: "Confirmada",
  DONE: "Atendida",
  CANCELED: "Cancelada",
  NO_SHOW: "No asistió",
};

/** Minimal shapes of the pickers the agenda form consumes. */
export interface AgendaClientOption {
  id: string;
  name: string;
}

export interface AgendaServiceOption {
  id: string;
  name: string;
  salePriceUSD?: string | number;
}

// --- Public booking requests ------------------------------------------------

export type BookingStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: "Pendiente",
  ACCEPTED: "Aceptada",
  REJECTED: "Rechazada",
};

export interface BookingStaffOption {
  id: string;
  fullName: string;
  email?: string | null;
}

export interface BookingRequestStaff {
  id: string;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}

export interface BookingRequestAppointment {
  id: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
}

export interface BookingRequest {
  id: string;
  organizationId: string;
  token: string;
  clientName: string;
  clientPhone: string;
  serviceId: string | null;
  staffId: string | null;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  notes: string | null;
  responseNote: string | null;
  appointmentId: string | null;
  clientId: string | null;
  decidedById: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  service: {
    id: string;
    name: string;
    salePriceUSD?: string | number;
    durationMinutes?: number;
  } | null;
  staff: BookingRequestStaff | null;
  appointment: BookingRequestAppointment | null;
}

export interface PublicBookingService {
  id: string;
  name: string;
  description: string | null;
  salePriceUSD: string | number;
  durationMinutes: number;
  imageUrl: string | null;
}

export interface PublicBookingStaff {
  id: string;
  name: string;
}

export interface PublicBookingOptions {
  services: PublicBookingService[];
  staff: PublicBookingStaff[];
}

export interface PublicBookingCreated {
  token: string;
  status: BookingStatus;
  startAt: string;
  endAt: string;
}

export interface PublicBookingRequestStatus {
  token: string;
  status: BookingStatus;
  clientName: string;
  service: {
    id: string;
    name: string;
    durationMinutes: number;
  } | null;
  staff: { id: string; name: string } | null;
  startAt: string;
  endAt: string;
  notes: string | null;
  responseNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  organization: {
    name: string;
    slug: string | null;
    logoUrl: string | null;
    brandPrimary: string | null;
    brandAccent: string | null;
    whatsapp: string | null;
  };
}
