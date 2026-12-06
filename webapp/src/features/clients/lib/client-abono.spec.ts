import { describe, expect, it } from "vitest";
import {
  allocateAbonoFifo,
  depositToUSD,
  toOriginalCurrency,
  totalOpenUSD,
} from "./client-abono";

const rates = { rateBcv: 100, rateUsdt: 80 };

describe("client-abono", () => {
  describe("allocateAbonoFifo", () => {
    it("pays the oldest sales in full and abonas the rest to the next one", () => {
      // The user's example: three $5 sales, an $11 deposit.
      const allocations = allocateAbonoFifo(
        [
          { id: "sale-1", remainingUSD: 5 },
          { id: "sale-2", remainingUSD: 5 },
          { id: "sale-3", remainingUSD: 5 },
        ],
        11,
      );

      expect(allocations).toEqual([
        { id: "sale-1", amountUSD: 5, full: true },
        { id: "sale-2", amountUSD: 5, full: true },
        { id: "sale-3", amountUSD: 1, full: false },
      ]);
    });

    it("never allocates more than the deposit", () => {
      const allocations = allocateAbonoFifo(
        [
          { id: "a", remainingUSD: 5 },
          { id: "b", remainingUSD: 5 },
        ],
        3,
      );

      expect(allocations).toEqual([{ id: "a", amountUSD: 3, full: false }]);
    });

    it("caps at the total debt when the deposit exceeds it", () => {
      const allocations = allocateAbonoFifo(
        [
          { id: "a", remainingUSD: 5 },
          { id: "b", remainingUSD: 5 },
        ],
        20,
      );

      expect(allocations.map((row) => row.amountUSD)).toEqual([5, 5]);
      expect(allocations.every((row) => row.full)).toBe(true);
    });

    it("skips sales with no balance and returns nothing for a zero deposit", () => {
      expect(
        allocateAbonoFifo(
          [
            { id: "a", remainingUSD: 0 },
            { id: "b", remainingUSD: 5 },
          ],
          2,
        ),
      ).toEqual([{ id: "b", amountUSD: 2, full: false }]);

      expect(allocateAbonoFifo([{ id: "a", remainingUSD: 5 }], 0)).toEqual([]);
    });
  });

  describe("depositToUSD", () => {
    it("keeps USD as is", () => {
      expect(depositToUSD(11, "USD", null)).toBe(11);
    });

    it("converts VES and USDT with the given rates", () => {
      expect(depositToUSD(1100, "VES", rates)).toBe(11);
      expect(depositToUSD(13.75, "USDT", rates)).toBe(11);
    });

    it("returns null when the needed rates are missing", () => {
      expect(depositToUSD(1100, "VES", null)).toBeNull();
      expect(depositToUSD(8.8, "USDT", { rateBcv: 100, rateUsdt: 0 })).toBeNull();
    });
  });

  describe("toOriginalCurrency", () => {
    it("floors converted amounts so the backend never sees an overpayment", () => {
      expect(toOriginalCurrency(11, "USD", null)).toBe(11);
      expect(toOriginalCurrency(11, "VES", rates)).toBe(1100);
      expect(toOriginalCurrency(11, "USDT", rates)).toBe(13.75);
      expect(toOriginalCurrency(11.001, "USDT", rates)).toBe(13.75);
    });
  });

  it("sums open balances to cents", () => {
    expect(
      totalOpenUSD([
        { id: "a", remainingUSD: 5.006 },
        { id: "b", remainingUSD: 5 },
      ]),
    ).toBe(10.01);
  });
});
