import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import { PurchaseStatus, SaleStatus } from "@prisma/client";
import { round2 } from "src/shared/utils/money";
import { resolveReportRange } from "src/shared/utils/report-range";
import { computeSaleBalance } from "../sale/sale-balance";
import { computePurchaseBalance } from "../purchase/purchase-balance";

export interface FinanceReportQuery {
  from?: string;
  to?: string;
}

const DATE_OR_INSTANT = /^\d{4}-\d{2}-\d{2}/;

/**
 * Finance report used by the Reports screen:
 *  - netSalesUSD: completed sales minus returns in the requested period.
 *  - cogsUSD: cost of the units actually sold (snapshotted on SaleItem,
 *    net of returned quantities). This is the supplier's share of sales.
 *  - grossProfitUSD: netSalesUSD - cogsUSD.
 *  - inventoryCostUSD: current stock valued at cost (supplier investment
 *    still sitting in inventory, snapshot at now).
 *  - suppliersPayableUSD: outstanding payable to suppliers right now.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private parseRange(query: FinanceReportQuery) {
    for (const value of [query.from, query.to]) {
      if (value && !DATE_OR_INSTANT.test(value)) {
        throw new BadRequestException(
          `Fecha inválida "${value}": usa formato ISO (YYYY-MM-DD).`,
        );
      }
    }
    return resolveReportRange(query);
  }

  async getFinanceReport(organizationId: string | null, query: FinanceReportQuery) {
    const range = this.parseRange(query);
    const issueRange =
      range.gte || range.lte ? { issueDate: range } : {};

    const [sales, products, purchases] = await Promise.all([
      this.prisma.sale.findMany({
        where: {
          organizationId,
          deletedAt: null,
          status: SaleStatus.COMPLETED,
          ...issueRange,
        },
        select: {
          totalUSD: true,
          returns: {
            where: { deletedAt: null },
            select: {
              totalUSD: true,
              items: { select: { saleItemId: true, quantity: true } },
            },
          },
          items: {
            select: {
              id: true,
              productId: true,
              productName: true,
              quantity: true,
              unitCostUSD: true,
              totalUSD: true,
            },
          },
        },
      }),
      this.prisma.product.findMany({
        where: {
          organizationId,
          deletedAt: null,
          isService: false,
        },
        select: {
          stock: true,
          costPriceUSD: true,
          presentations: {
            where: { active: true },
            select: { stock: true, costPriceUSD: true },
          },
        },
      }),
      this.prisma.purchase.findMany({
        where: {
          organizationId,
          deletedAt: null,
          status: { not: PurchaseStatus.CANCELLED },
        },
        select: {
          totalUSD: true,
          payments: { select: { amountUSD: true } },
          returns: {
            where: { deletedAt: null },
            select: { totalUSD: true },
          },
        },
      }),
    ]);

    let netSalesUSD = 0;
    let cogsUSD = 0;
    const productAcc = new Map<
      string,
      {
        productId: string | null;
        productName: string;
        quantitySold: number;
        returnedQuantity: number;
        revenueUSD: number;
        costUSD: number;
      }
    >();

    for (const sale of sales) {
      const balance = computeSaleBalance({
        totalUSD: sale.totalUSD,
        returns: sale.returns,
      });
      netSalesUSD = round2(netSalesUSD + balance.netTotalUSD);

      const returnedByItem = new Map<string, number>();
      for (const saleReturn of sale.returns) {
        for (const item of saleReturn.items ?? []) {
          if (!item.saleItemId) continue;
          returnedByItem.set(
            item.saleItemId,
            (returnedByItem.get(item.saleItemId) ?? 0) +
              Number(item.quantity ?? 0),
          );
        }
      }

      for (const item of sale.items) {
        const sold = Math.max(0, Number(item.quantity ?? 0));
        const returned = Math.min(
          sold,
          Math.max(0, returnedByItem.get(item.id) ?? 0),
        );
        const netQty = Math.max(0, sold - returned);
        const lineCost = round2(netQty * Number(item.unitCostUSD ?? 0));
        cogsUSD = round2(cogsUSD + lineCost);

        if (netQty <= 0) continue;

        // Prorate the line total (discount/tax included) to the units that
        // were not returned.
        const lineRevenue = round2(
          sold > 0 ? (Number(item.totalUSD ?? 0) * netQty) / sold : 0,
        );
        const key = item.productId
          ? `${item.productId}:${item.productName}`
          : `name:${item.productName}`;
        const acc = productAcc.get(key) ?? {
          productId: item.productId ?? null,
          productName: item.productName,
          quantitySold: 0,
          returnedQuantity: 0,
          revenueUSD: 0,
          costUSD: 0,
        };
        acc.quantitySold = round2(acc.quantitySold + netQty);
        acc.returnedQuantity = round2(acc.returnedQuantity + returned);
        acc.revenueUSD = round2(acc.revenueUSD + lineRevenue);
        acc.costUSD = round2(acc.costUSD + lineCost);
        productAcc.set(key, acc);
      }
    }

    const soldProducts = [...productAcc.values()]
      .map((row) => {
        const profitUSD = round2(row.revenueUSD - row.costUSD);
        return {
          ...row,
          profitUSD,
          marginPct:
            row.revenueUSD > 0
              ? round2((profitUSD / row.revenueUSD) * 100)
              : 0,
        };
      })
      .sort((a, b) => b.revenueUSD - a.revenueUSD);

    let inventoryCostUSD = 0;
    for (const product of products) {
      const parentCost = Number(product.costPriceUSD ?? 0);
      const stock = Math.max(0, Number(product.stock ?? 0));
      inventoryCostUSD = round2(inventoryCostUSD + stock * parentCost);
      for (const presentation of product.presentations ?? []) {
        const presentationStock = Math.max(
          0,
          Number(presentation.stock ?? 0),
        );
        const presentationCost =
          presentation.costPriceUSD != null
            ? Number(presentation.costPriceUSD)
            : parentCost;
        inventoryCostUSD = round2(
          inventoryCostUSD + presentationStock * presentationCost,
        );
      }
    }

    let suppliersPayableUSD = 0;
    for (const purchase of purchases) {
      suppliersPayableUSD = round2(
        suppliersPayableUSD + computePurchaseBalance(purchase).outstandingUSD,
      );
    }

    netSalesUSD = round2(netSalesUSD);
    cogsUSD = round2(cogsUSD);
    const grossProfitUSD = round2(netSalesUSD - cogsUSD);
    const grossMarginPct =
      netSalesUSD > 0
        ? round2((grossProfitUSD / netSalesUSD) * 100)
        : 0;

    return {
      period: { from: query.from ?? null, to: query.to ?? null },
      salesCount: sales.length,
      netSalesUSD,
      cogsUSD,
      grossProfitUSD,
      grossMarginPct,
      inventoryCostUSD: round2(inventoryCostUSD),
      suppliersPayableUSD: round2(suppliersPayableUSD),
      soldProducts,
    };
  }
}
