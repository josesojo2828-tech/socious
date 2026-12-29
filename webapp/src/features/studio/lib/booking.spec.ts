import { describe, expect, it } from "vitest";
import {
  addMinutesToLocal,
  combineDateTimeLocal,
  durationLabel,
  splitDateTimeLocal,
} from "./booking";

describe("booking date helpers", () => {
  it("combines a local date and time into an ISO timestamp", () => {
    const iso = combineDateTimeLocal("2026-12-30", "09:30");
    expect(iso).not.toBeNull();
    const parsed = new Date(iso as string);
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(30);
    expect(parsed.getHours()).toBe(9);
    expect(parsed.getMinutes()).toBe(30);
  });

  it("returns null for incomplete or invalid input", () => {
    expect(combineDateTimeLocal("", "09:00")).toBeNull();
    expect(combineDateTimeLocal("2026-12-30", "")).toBeNull();
    expect(combineDateTimeLocal("2026-12-30", "25:00")).toBeNull();
    expect(combineDateTimeLocal("30/12/2026", "09:00")).toBeNull();
  });

  it("splits back to the same local parts", () => {
    const iso = combineDateTimeLocal("2026-12-30", "09:30") as string;
    expect(splitDateTimeLocal(iso)).toEqual({
      date: "2026-12-30",
      time: "09:30",
    });
  });

  it("adds the service duration across midnight", () => {
    expect(addMinutesToLocal("2026-12-30", "23:45", 30)).toEqual({
      date: "2026-12-31",
      time: "00:15",
    });
  });

  it("formats duration labels", () => {
    expect(durationLabel(30)).toBe("30 min");
    expect(durationLabel(60)).toBe("1 h");
    expect(durationLabel(90)).toBe("1 h 30 min");
  });
});
