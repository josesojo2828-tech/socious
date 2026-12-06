-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "waivedUSD" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
ADD COLUMN     "waiveReason" TEXT,
ADD COLUMN     "waivedAt" TIMESTAMP(3),
ADD COLUMN     "waivedById" TEXT;
