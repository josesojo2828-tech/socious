-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "madeToOrder" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "cancelReason" TEXT;
