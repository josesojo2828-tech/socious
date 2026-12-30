import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/features/dashboard/dashboard_metrics.dart';

void main() {
  test('local day keys and day boundaries', () {
    expect(localDayKey(DateTime(2026, 1, 5)), '2026-01-05');
    expect(isoDaysAgo(1, DateTime(2026, 1, 1)), '2025-12-31');
    expect(isoDaysAgo(0, DateTime(2026, 12, 30, 18)), '2026-12-30');

    final start = DateTime.parse(dayStartIso('2026-12-30')).toLocal();
    expect(start, DateTime(2026, 12, 30, 0, 0, 0, 0, 0));
    final end = DateTime.parse(dayEndIso('2026-12-30')).toLocal();
    expect(end, DateTime(2026, 12, 30, 23, 59, 59, 999));
    expect(dayStartIso('2026-12-30').endsWith('Z'), isTrue);
    expect(dayEndIso('2026-12-30').endsWith('Z'), isTrue);
  });

  test('week heat counts sales per day and blanks future days', () {
    final now = DateTime(2026, 12, 30, 10); // Wednesday
    final heat = buildWeekHeat(
      [
        DateTime(2026, 12, 30, 9), // today
        DateTime(2026, 12, 30, 12), // today
        DateTime(2026, 12, 29, 15), // Tuesday
        DateTime(2026, 12, 23, 11), // previous week Wednesday
        DateTime(2026, 12, 8, 11), // oldest week Tuesday
        DateTime(2026, 11, 29, 11), // before the 4-week window: ignored
      ],
      now: now,
    );

    expect(heat.labels, ['7 dic', '14 dic', '21 dic', '28 dic']);
    expect(heat.weekdays, ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    expect(heat.cells.length, 4);
    // Oldest week (Dec 7): Tuesday Dec 8.
    expect(heat.cells[0], [0, 1, 0, 0, 0, 0, 0]);
    // Second week: empty.
    expect(heat.cells[1], [0, 0, 0, 0, 0, 0, 0]);
    // Third week (Dec 21): Wednesday Dec 23.
    expect(heat.cells[2], [0, 0, 1, 0, 0, 0, 0]);
    // Current week (Dec 28): Mon 0, Tue 1, Wed 2, Thu..Sun null (future).
    expect(heat.cells[3], [0, 1, 2, null, null, null, null]);
    expect(heat.max, 2);
    expect(heat.series.length, 24);
    expect(heat.series.where((value) => value > 0).toList(), [1, 1, 1, 2]);
  });

  test('percent delta ignores a zero or missing baseline', () {
    expect(percentDelta(120, 100), 20);
    expect(percentDelta(50, 100), -50);
    expect(percentDelta(10, 0), isNull);
    expect(percentDelta(10, -5), isNull);
  });
}
