/// Pure helpers for the home dashboard (real data only — no forecasts):
/// local day keys for the queries, the sales heat grid (weeks × weekday) and
/// day-over-day deltas. Mirrors `webapp/src/features/dashboard/lib/home-metrics.ts`.
library;

const List<String> weekHeatWeekdays = [
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
  'Dom',
];

const List<String> _monthLabels = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

class WeekHeat {
  const WeekHeat({
    required this.labels,
    required this.weekdays,
    required this.cells,
    required this.max,
  });

  /// Monday labels oldest → current, e.g. `21 oct`.
  final List<String> labels;

  /// Weekday headers, Monday first.
  final List<String> weekdays;

  /// `cells[week][weekday]` — null for days that have not happened yet.
  final List<List<int?>> cells;

  final int max;

  /// Non-null cells in reading order (what the line chart plots).
  List<int> get series => [
    for (final row in cells)
      for (final value in row) ?value,
  ];
}

/// Local `YYYY-MM-DD` (business day, not UTC).
String localDayKey(DateTime date) {
  final y = date.year.toString().padLeft(4, '0');
  final m = date.month.toString().padLeft(2, '0');
  final d = date.day.toString().padLeft(2, '0');
  return '$y-$m-$d';
}

/// Query-friendly date `days` ago in local time.
String isoDaysAgo(int days, [DateTime? from]) {
  final now = from ?? DateTime.now();
  final date = DateTime(now.year, now.month, now.day - days);
  return localDayKey(date);
}

DateTime _parseDayKey(String dayKey) {
  final parts = dayKey.split('-').map(int.parse).toList();
  return DateTime(parts[0], parts[1], parts[2]);
}

/// Start of the local day as a full ISO instant (in UTC). A report that
/// receives `YYYY-MM-DD` on both edges only matches midnight, so the dashboard
/// sends the exact boundaries of the user's day instead.
String dayStartIso(String dayKey) =>
    _parseDayKey(dayKey).toUtc().toIso8601String();

/// End of the local day as a full ISO instant (inclusive).
String dayEndIso(String dayKey) {
  final d = _parseDayKey(dayKey);
  return DateTime(d.year, d.month, d.day, 23, 59, 59, 999)
      .toUtc()
      .toIso8601String();
}

/// Monday (local) of the week containing [date].
DateTime _mondayOf(DateTime date) {
  final offset = date.weekday == DateTime.sunday ? 6 : date.weekday - 1;
  return DateTime(date.year, date.month, date.day - offset);
}

/// Sales heat: the last [weeks] local weeks (oldest first), Monday→Sunday.
/// Future days are null so they render blank instead of a fake "0".
WeekHeat buildWeekHeat(
  Iterable<DateTime> issueDates, {
  int weeks = 4,
  DateTime? now,
}) {
  final reference = now ?? DateTime.now();
  final todayKey = localDayKey(reference);
  final currentMonday = _mondayOf(reference);

  final labels = <String>[];
  final starts = <DateTime>[];
  for (var w = weeks - 1; w >= 0; w -= 1) {
    final start = DateTime(
      currentMonday.year,
      currentMonday.month,
      currentMonday.day - w * 7,
    );
    labels.add('${start.day} ${_monthLabels[start.month - 1]}');
    starts.add(start);
  }

  final cells = [
    for (var w = 0; w < weeks; w += 1) List<int?>.filled(7, 0),
  ];

  final indexByDay = <String, List<int>>{};
  for (var week = 0; week < starts.length; week += 1) {
    final start = starts[week];
    for (var weekday = 0; weekday < 7; weekday += 1) {
      final date = DateTime(start.year, start.month, start.day + weekday);
      indexByDay[localDayKey(date)] = [week, weekday];
    }
  }

  for (final raw in issueDates) {
    final slot = indexByDay[localDayKey(raw.toLocal())];
    if (slot == null) continue;
    final current = cells[slot[0]][slot[1]] ?? 0;
    cells[slot[0]][slot[1]] = current + 1;
  }

  // Blank out days that have not happened yet in the current week.
  final lastStart = starts[starts.length - 1];
  for (var weekday = 0; weekday < 7; weekday += 1) {
    final date = DateTime(
      lastStart.year,
      lastStart.month,
      lastStart.day + weekday,
    );
    if (localDayKey(date).compareTo(todayKey) > 0) {
      cells[cells.length - 1][weekday] = null;
    }
  }

  var max = 1;
  for (final row in cells) {
    for (final value in row) {
      if (value != null && value > max) max = value;
    }
  }

  return WeekHeat(
    labels: labels,
    weekdays: weekHeatWeekdays,
    cells: cells,
    max: max,
  );
}

/// Day-over-day percent; null when there is no meaningful baseline.
double? percentDelta(double current, double previous) {
  if (!previous.isFinite || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}
