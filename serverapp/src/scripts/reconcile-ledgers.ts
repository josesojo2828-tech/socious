/**
 * Reconciles the legacy denormalized balance columns from the canonical
 * ledgers. Safe to re-run: it only updates rows whose stored value differs.
 *
 * Usage: npm run reconcile:ledgers
 */
import { PrismaClient, SaleStatus } from "@prisma/client";
import { summarizeClientBalances } from "../modules/sale/sale-balance";
import { summarizeSupplierBalances } from "../modules/purchase/purchase-balance";

const prisma = new PrismaClient();

async function reconcileClients(): Promise<void> {
  const [clients, sales] = await Promise.all([
    prisma.client.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, currentBalanceUSD: true },
    }),
    prisma.sale.findMany({
      where: {
        deletedAt: null,
        status: SaleStatus.COMPLETED,
        clientId: { not: null },
      },
      select: {
        clientId: true,
        totalUSD: true,
        waivedUSD: true,
        casheaFinancedUSD: true,
        payments: {
          where: { paymentMethod: { not: "CASHEA" } },
          select: { amountUSD: true },
        },
        returns: {
          where: { deletedAt: null },
          select: { totalUSD: true },
        },
      },
    }),
  ]);

  const summaries = summarizeClientBalances(sales);
  let changed = 0;

  for (const client of clients) {
    const computed = summaries.get(client.id)?.currentBalanceUSD ?? 0;
    const stored = Number(client.currentBalanceUSD ?? 0);
    if (Math.abs(stored - computed) <= 0.005) continue;
    await prisma.client.update({
      where: { id: client.id },
      data: { currentBalanceUSD: computed },
    });
    changed += 1;
    console.log(
      `[client] ${client.name}: ${stored.toFixed(2)} -> ${computed.toFixed(2)}`,
    );
  }

  console.log(`Clientes reconciliados: ${changed}/${clients.length}`);
}

async function reconcileSuppliers(): Promise<void> {
  const [suppliers, purchases] = await Promise.all([
    prisma.supplier.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, currentBalanceUSD: true },
    }),
    prisma.purchase.findMany({
      where: {
        deletedAt: null,
        status: { not: "CANCELLED" },
        supplierId: { not: null },
      },
      select: {
        supplierId: true,
        totalUSD: true,
        payments: { select: { amountUSD: true } },
      },
    }),
  ]);

  const summaries = summarizeSupplierBalances(purchases);
  let changed = 0;

  for (const supplier of suppliers) {
    const computed = summaries.get(supplier.id)?.currentBalanceUSD ?? 0;
    const stored = Number(supplier.currentBalanceUSD ?? 0);
    if (Math.abs(stored - computed) <= 0.005) continue;
    await prisma.supplier.update({
      where: { id: supplier.id },
      data: { currentBalanceUSD: computed },
    });
    changed += 1;
    console.log(
      `[supplier] ${supplier.name}: ${stored.toFixed(2)} -> ${computed.toFixed(2)}`,
    );
  }

  console.log(`Proveedores reconciliados: ${changed}/${suppliers.length}`);
}

async function main(): Promise<void> {
  try {
    await reconcileClients();
    await reconcileSuppliers();
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
