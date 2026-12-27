-- Caja siempre activa: los movimientos manuales pueden existir sin turno y
-- quedar aislados por organización. Además guardan el monto normalizado a las
-- tres monedas con la tasa del día del movimiento.
ALTER TABLE "CashShift" ADD COLUMN "expectedDigitalUSD" DECIMAL(14,2) NOT NULL DEFAULT 0.00;

ALTER TABLE "CashMovement" ALTER COLUMN "cashShiftId" DROP NOT NULL,
ADD COLUMN "organizationId" TEXT,
ADD COLUMN "amountUSD" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
ADD COLUMN "amountVES" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
ADD COLUMN "amountUSDT" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
ADD COLUMN "rateBcv" DECIMAL(14,4) NOT NULL DEFAULT 1.00,
ADD COLUMN "rateUsdt" DECIMAL(14,4) NOT NULL DEFAULT 1.00;

-- Los movimientos históricos se valoraban como USD en el arqueo anterior.
UPDATE "CashMovement" SET "amountUSD" = "amount";

UPDATE "CashMovement" cm
SET "organizationId" = cr."organizationId"
FROM "CashShift" cs
JOIN "CashRegister" cr ON cr."id" = cs."cashRegisterId"
WHERE cm."cashShiftId" = cs."id";

CREATE INDEX "CashMovement_organizationId_idx" ON "CashMovement"("organizationId");
CREATE INDEX "CashMovement_createdAt_idx" ON "CashMovement"("createdAt");

ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
