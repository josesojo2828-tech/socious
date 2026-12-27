-- Factura compartible desde el POS: enlace público opaco (/f/<publicId>) y
-- Excel de la factura almacenado en MinIO bajo una clave privada.
ALTER TABLE "Sale" ADD COLUMN "publicId" TEXT,
ADD COLUMN "excelKey" TEXT;

CREATE UNIQUE INDEX "Sale_publicId_key" ON "Sale"("publicId");
