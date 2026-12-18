-- CreateTable
CREATE TABLE "ProductPackage" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "organizationId" TEXT,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'UND',
    "unitsPerPackage" DECIMAL(12,2) NOT NULL,
    "salePriceUSD" DECIMAL(14,2),
    "stock" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "openUnits" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductPackage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductPackage_productId_idx" ON "ProductPackage"("productId");
CREATE INDEX "ProductPackage_organizationId_idx" ON "ProductPackage"("organizationId");

-- AddForeignKey
ALTER TABLE "ProductPackage" ADD CONSTRAINT "ProductPackage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
