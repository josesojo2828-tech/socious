/**
 * Pure helpers for the home dashboard (real data only — no forecasts):
 * day keys for the queries, the sales heat grid (weeks × weekday) and
 * simple day-over-day deltas.
 */

export interface DatedRow {
  issueDate: string;
}

export interface WeekHeat {
  /** Monday labels oldest → current, e.g. "21 oct". */
  labels: string[];
  /** Weekday headers, Monday first. */
  weekdays: string[];
  /** rows[week][weekday] — null for days that have not happened yet. */
  cells: (number | null)[][];
  max: number;
}

const WEEKDAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Local YYYY-MM-DD (business day, not UTC). */
export function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Query-friendly date `days` ago in local time. */
export function isoDaysAgo(days: number, from: Date = new Date()): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  date.setDate(date.getDate() - days);
  return localDayKey(date);
}

/**
 * Start of the local day as a full ISO instant. A report that receives
 * `YYYY-MM-DD` on both edges only matches midnight, so the dashboard sends the
 * exact boundaries of the user's day instead.
 */
export function dayStartIso(dayKey: string): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0).toISOString();
}

/** End of the local day as a full ISO instant (inclusive). */
export function dayEndIso(dayKey: string): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 23, 59, 59, 999).toISOString();
}

/** Monday (local) of the week containing `date`. */
function mondayOf(date: Date): Date {
  const day = date.getDay(); // 0 domingo
  const offset = day === 0 ? 6 : day - 1;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset);
}

/**
 * Sales heat: the last `weeks` local weeks (oldest first), Monday→Sunday.
 * Future days are null so they render blank instead of a fake "0".
 */
export function buildWeekHeat(
  rows: DatedRow[],
  weeks = 4,
  now: Date = new Date(),
): WeekHeat {
  const currentMonday = mondayOf(now);
  const monthFmt = (date: Date) =>
    date.toLocaleDateString("es-VE", { day: "numeric", month: "short" });

  const labels: string[] = [];
  const starts: Date[] = [];
  for (let w = weeks - 1; w >= 0; w -= 1) {
    const start = new Date(currentMonday);
    start.setDate(start.getDate() - w * 7);
    labels.push(monthFmt(start));
    starts.push(start);
  }

  const cells: (number | null)[][] = starts.map(() =>
    Array.from({ length: 7 }, () => 0),
  );

  const indexByDay = new Map<string, { week: number; weekday: number }>();
  starts.forEach((start, week) => {
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = new Date(start);
      date.setDate(date.getDate() + weekday);
      indexByDay.set(localDayKey(date), { week, weekday });
    }
  });

  for (const row of rows) {
    const parsed = new Date(row.issueDate);
    if (Number.isNaN(parsed.getTime())) continue;
    const slot = indexByDay.get(localDayKey(parsed));
    if (!slot) continue;
    cells[slot.week][slot.weekday] = (cells[slot.week][slot.weekday] ?? 0) + 1;
  }

  // Blank out days that have not happened yet in the current week.
  const todayKey = localDayKey(now);
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const date = new Date(starts[starts.length - 1]);
    date.setDate(date.getDate() + weekday);
    if (localDayKey(date) > todayKey) {
      cells[cells.length - 1][weekday] = null;
    }
  }

  const max = Math.max(
    1,
    ...cells.flat().map((value) => value ?? 0),
  );

  return { labels, weekdays: WEEKDAY_LABELS, cells, max };
}

export interface StudioWeekHeat {
  labels: string[];
  weekdays: string[];
  /** Sales per cell — null for days that have not happened yet. */
  sales: (number | null)[][];
  /** Appointments per cell — same grid as `sales`. */
  agenda: (number | null)[][];
  maxSales: number;
  maxAgenda: number;
}

/**
 * STUDIO dashboard heat: sales and agenda share one calendar grid, so a day
 * that has both can render as a split cell with two independent intensities.
 * Reusing `buildWeekHeat` for each series keeps the axes aligned cell by cell.
 */
export function buildStudioHeat(
  salesRows: DatedRow[],
  agendaRows: DatedRow[],
  weeks = 4,
  now: Date = new Date(),
): StudioWeekHeat {
  const sales = buildWeekHeat(salesRows, weeks, now);
  const agenda = buildWeekHeat(agendaRows, weeks, now);

  return {
    labels: sales.labels,
    weekdays: sales.weekdays,
    sales: sales.cells,
    agenda: agenda.cells,
    maxSales: sales.max,
    maxAgenda: agenda.max,
  };
}

/** Day-over-day percent; null when there is no meaningful baseline. */
export function percentDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export function usd(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `$${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * How many columns the "Tasa del día" card takes in the KPI grid.
 *
 * The card is rendered after the KPI cards. An ODD number of KPIs leaves it as
 * the fourth cell of the `xl` row (one column). An EVEN number means the row is
 * already full, so a single-column card would sit alone next to an empty cell —
 * the caller widens it to the whole row (`sm:col-span-2 xl:col-span-4`).
 */
export function ratesCardSpan(kpiCount: number): 1 | 2 {
  return kpiCount % 2 === 0 ? 2 : 1;
}
