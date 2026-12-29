/** Studio plan routes (mesas/sillas + agenda + reservas públicas). */
export const StudioEndpoints = {
  stations: "/api/studio/stations",
  station: (stationId: string) => `/api/studio/stations/${stationId}`,
  appointments: "/api/studio/appointments",
  appointment: (appointmentId: string) =>
    `/api/studio/appointments/${appointmentId}`,
  // Merchant booking-request inbox (authenticated)
  bookingRequests: "/api/studio/booking-requests",
  pendingBookingCount: "/api/studio/booking-requests/pending-count",
  bookingStaff: "/api/studio/booking-requests/staff",
  acceptBookingRequest: (id: string) =>
    `/api/studio/booking-requests/${id}/accept`,
  rejectBookingRequest: (id: string) =>
    `/api/studio/booking-requests/${id}/reject`,
  // Public booking surface (no account)
  publicBookingOptions: (slug: string) =>
    `/api/studio/public/${slug}/options`,
  publicBookingRequests: (slug: string) =>
    `/api/studio/public/${slug}/requests`,
  publicBookingRequest: (token: string) =>
    `/api/studio/public/requests/${token}`,
};
