-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN "unitCostUSD" DECIMAL(14,2) NOT NULL DEFAULT 0.00;

-- Backfill: historical lines take the current product/presentation cost when
-- available (the best estimate that exists before cost snapshots).
UPDATE "SaleItem" si
SET "unitCostUSD" = COALESCE(
  (SELECT pp."costPriceUSD" FROM "ProductPresentation" pp WHERE pp.id = si."presentationId"),
  (SELECT p."costPriceUSD" FROM "Product" p WHERE p.id = si."productId"),
  0
);
