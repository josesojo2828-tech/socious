import { Controller, Get, Param, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { SkipThrottle } from "@nestjs/throttler";
import { Public } from "src/shared/decorators/public.decorator";
import { SaleService } from "./sale.service";
import { StorageService } from "../file/storage.service";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Token-scoped public invoice surface (`/f/<publicId>`): the invoice data the
 * shared page renders and the stored Excel download. Auth is intentionally
 * bypassed; the opaque `publicId` is the capability token.
 */
@Controller("api/public/invoices")
export class PublicInvoiceController {
  constructor(
    private readonly saleService: SaleService,
    private readonly storageService: StorageService,
  ) {}

  @Public()
  @Get(":publicId")
  getInvoice(@Param("publicId") publicId: string) {
    return this.saleService.getPublicInvoice(publicId);
  }

  @Public()
  @SkipThrottle()
  @Get(":publicId/excel")
  async downloadExcel(
    @Param("publicId") publicId: string,
    @Res() res: FastifyReply,
  ) {
    try {
      const { saleNumber, excelKey } =
        await this.saleService.getPublicInvoiceExcel(publicId);
      const { stream } = await this.storageService.getFileStream(excelKey);
      const filename = `factura-${saleNumber}.xlsx`;
      res
        .header("Content-Type", XLSX_MIME)
        .header(
          "Content-Disposition",
          `attachment; filename="${filename.replace(/["\\]/g, "")}"`,
        );

      if (stream && typeof stream.transformToByteArray === "function") {
        const bytes = await stream.transformToByteArray();
        return res.status(200).send(Buffer.from(bytes));
      }
      if (stream && typeof stream.pipe === "function") {
        return res.status(200).send(stream);
      }
      return res.status(404).send({ message: "Archivo no disponible." });
    } catch (error: any) {
      const status = error?.status === 404 ? 404 : 404;
      return res.status(status).send({
        message: error?.message || "Factura no encontrada.",
      });
    }
  }
}
