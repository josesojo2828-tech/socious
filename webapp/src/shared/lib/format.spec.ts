import { describe, expect, it } from "vitest";
import {
  formatDateVE,
  formatDateTimeVE,
  formatMoneyUSD,
  formatMoneyVES,
  formatNumberVE,
  formatUSDT,
} from "./format";

describe("format helpers", () => {
  it("formats USD with the ERP convention", () => {
    expect(formatMoneyUSD(1234.5)).toBe("$1,234.50");
    expect(formatMoneyUSD("10")).toBe("$10.00");
    expect(formatMoneyUSD(null)).toBe("$0.00");
    expect(formatMoneyUSD("not-a-number")).toBe("$0.00");
  });

  it("formats VES and USDT with the Venezuelan convention", () => {
    expect(formatMoneyVES(1234.5)).toBe("Bs 1.234,50");
    expect(formatUSDT(13.75)).toBe("13,75 USDT");
    expect(formatNumberVE(1234.5)).toBe("1.234,50");
  });

  it("formats dates in es-VE and falls back when invalid", () => {
    expect(formatDateVE("2026-12-06T12:00:00Z")).toBe("06/12/2026");
    expect(formatDateVE(null)).toBe("—");
    expect(formatDateVE("nope")).toBe("—");
    expect(formatDateTimeVE("2026-12-06T12:00:00Z")).toContain("06/12/2026");
  });
});
