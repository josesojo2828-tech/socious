/** Pure date/time helpers for public booking (local business time). */

export interface DateParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** `YYYY-MM-DD` + `HH:mm` (both local) → ISO timestamp, or null if invalid. */
export function combineDateTimeLocal(
  dateISO: string,
  time: string,
): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!dateMatch || !timeMatch) return null;
  const [, y, m, d] = dateMatch.map(Number);
  const [, hh, mm] = timeMatch.map(Number);
  if (hh > 23 || mm > 59) return null;
  const date = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** ISO timestamp → local `YYYY-MM-DD` and `HH:mm` for the form inputs. */
export function splitDateTimeLocal(iso: string | Date): {
  date: string;
  time: string;
} {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: "", time: "" };
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/** Adds minutes to a local datetime and returns the new local parts. */
export function addMinutesToLocal(
  dateISO: string,
  time: string,
  minutes: number,
): { date: string; time: string } {
  const iso = combineDateTimeLocal(dateISO, time);
  if (!iso) return { date: dateISO, time };
  const next = new Date(new Date(iso).getTime() + minutes * 60_000);
  return splitDateTimeLocal(next);
}

/** `HH:mm` for an ISO timestamp in local time (24h). */
export function formatBookingTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** `lun 29 dic 2026` style short date in local time. */
export function formatBookingDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-VE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Visible duration label, e.g. `45 min` / `1 h 30 min`. */
export function durationLabel(minutes: number): string {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
