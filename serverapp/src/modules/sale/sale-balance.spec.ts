import { computeSaleBalance, summarizeClientBalances } from "./sale-balance";

describe("sale-balance (single source of truth)", () => {
  it("calculates Dorka's sale: 17 original, 5 returned, 5.98 paid", () => {
    const balance = computeSaleBalance({
      totalUSD: "17.00",
      waivedUSD: "0",
      casheaFinancedUSD: null,
      payments: [
        { amountUSD: "5.98", paymentMethod: "PAGO_MOVIL" },
        { amountUSD: "99.00", paymentMethod: "CASHEA" },
      ],
      returns: [{ totalUSD: "5.00" }],
    });

    expect(balance).toEqual({
      totalOriginalUSD: 17,
      returnedUSD: 5,
      netTotalUSD: 12,
      paidUSD: 5.98,
      waivedUSD: 0,
      casheaFinancedUSD: 0,
      outstandingUSD: 6.02,
    });
  });

  it("summarizes several sales per client with the same formula", () => {
    const summaries = summarizeClientBalances([
      {
        clientId: "c-1",
        totalUSD: "17.00",
        payments: [{ amountUSD: "5.98", paymentMethod: "PAGO_MOVIL" }],
        returns: [{ totalUSD: "5.00" }],
      },
      {
        clientId: "c-1",
        totalUSD: "10.00",
        payments: [{ amountUSD: "4.00", paymentMethod: "CASH_USD" }],
        returns: [],
      },
    ]);

    expect(summaries.get("c-1")).toMatchObject({
      totalOriginalUSD: 27,
      returnedUSD: 5,
      totalUSD: 22,
      paidUSD: 9.98,
      currentBalanceUSD: 12.02,
      outstandingUSD: 12.02,
    });
  });
});
