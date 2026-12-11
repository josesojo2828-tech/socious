import { buildGrowthSeries, dayKeyInZone } from "./platform-analytics";

const TZ = "America/Caracas";

describe("dayKeyInZone", () => {
  it("uses the business day, not the UTC day", () => {
    // 02:30 UTC on the 5th is still the evening of the 4th in Caracas.
    expect(dayKeyInZone(new Date("2026-12-05T02:30:00.000Z"), TZ)).toBe(
      "2026-12-04",
    );
  });
});

describe("buildGrowthSeries", () => {
  const now = new Date("2026-12-11T15:00:00.000Z");

  it("counts users and organizations per business day, oldest first", () => {
    const series = buildGrowthSeries(
      [
        new Date("2026-12-11T15:00:00.000Z"),
        new Date("2026-12-11T18:00:00.000Z"),
        new Date("2026-12-10T15:00:00.000Z"),
      ],
      [new Date("2026-12-10T15:00:00.000Z")],
      3,
      now,
      TZ,
    );

    expect(series).toEqual([
      { date: "2026-12-09", users: 0, organizations: 0 },
      { date: "2026-12-10", users: 1, organizations: 1 },
      { date: "2026-12-11", users: 2, organizations: 0 },
    ]);
  });

  it("keeps exactly one entry per day and ignores dates outside the window", () => {
    const series = buildGrowthSeries(
      [new Date("2026-11-01T15:00:00.000Z")],
      [],
      5,
      now,
      TZ,
    );

    expect(series).toHaveLength(5);
    expect(series[series.length - 1]?.date).toBe("2026-12-11");
    expect(series.every((entry) => entry.users === 0)).toBe(true);
  });
});
