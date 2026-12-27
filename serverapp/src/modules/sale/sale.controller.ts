import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor, type File } from "@nest-lab/fastify-multer";
import type { FastifyReply } from "fastify";
import { PrismaService } from "nestjs-prisma";
import { StorageService } from "../file/storage.service";
import { SaleService, SaleScope } from "./sale.service";
import { SaleReturnService } from "./sale-return.service";
import { SaleImportService } from "./import/sale-import.service";
import type { ImportSalesDto } from "./import/sale-import.dto";
import { CreateSaleReturnDto, ListSaleReturnsQueryDto } from "./dto/sale-return.dto";
import {
  AddSaleItemsDto,
  AddSalePaymentDto,
  CancelSaleDto,
  CreateSaleDto,
  ListSalesQueryDto,
  SalesReportQueryDto,
  UpdateSaleClientDto,
  WaiveSaleDto,
} from "./dto/sale.dto";
import { SessionAuthGuard } from "../auth/guards/authenticated.guard";
import { WorkspaceContextService } from "src/shared/services/workspace-context.service";
import { OrganizationScopeService } from "src/shared/services/organization-scope.service";
import { OrganizationPermissionGuard } from "src/shared/guards/organization-permission.guard";
import { RequireOrganizationPermission } from "src/shared/decorators/require-organization-permission.decorator";
import type { RequestWithUser } from "src/shared/types/server.type";

/**
 * Sales and invoicing (S7): accrual document with frozen rates, collections
 * dated independently and the accrual/collections report.
 */
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

@Controller("api/sales")
@UseGuards(SessionAuthGuard, OrganizationPermissionGuard)
@RequireOrganizationPermission("sales.view")
export class SaleController {
  private readonly organizationScope: OrganizationScopeService;

  constructor(
    private readonly saleService: SaleService,
    private readonly saleReturnService: SaleReturnService,
    private readonly saleImportService: SaleImportService,
    private readonly workspaceContext: WorkspaceContextService,
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {
    this.organizationScope = new OrganizationScopeService(this.prisma);
  }

  private async resolveScope(request: RequestWithUser): Promise<SaleScope> {
    if (!request.user) {
      throw new UnauthorizedException("No autorizado");
    }

    const resolved = await this.organizationScope.resolveOrganizationScope({
      user: request.user as any,
      requestedOrganizationId: this.workspaceContext.getWorkspaceId(),
      unauthorizedFallback: "personal",
      missingFallback: "personal",
    });

    return {
      organizationId: resolved.organizationId,
      createdById: request.user.id,
    };
  }

  @Get("report")
  async getReport(
    @Req() request: RequestWithUser,
    @Query() query: SalesReportQueryDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.getReport(scope, query);
  }

  @Get("import/template")
  importTemplate(@Res({ passthrough: true }) reply: FastifyReply) {
    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header(
        "Content-Disposition",
        'attachment; filename="plantilla-ventas.csv"',
      );
    return this.saleImportService.template();
  }

  @Post("import/validate")
  async validateImport(
    @Req() request: RequestWithUser,
    @Body() body: ImportSalesDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleImportService.validate(scope, body);
  }

  @Post("import")
  async importSales(
    @Req() request: RequestWithUser,
    @Body() body: ImportSalesDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleImportService.commit(scope, body);
  }

  @Get()
  async list(
    @Req() request: RequestWithUser,
    @Query() query: ListSalesQueryDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.list(scope, query);
  }

  // Returns are declared before ":id" so "/returns" never resolves as a sale id.
  @Get("returns")
  async listReturns(
    @Req() request: RequestWithUser,
    @Query() query: ListSaleReturnsQueryDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleReturnService.list(scope, query);
  }

  @Get("returns/:id")
  async getReturn(@Req() request: RequestWithUser, @Param("id") id: string) {
    const scope = await this.resolveScope(request);
    return this.saleReturnService.getOne(scope, id);
  }

  @Get(":id/returns")
  async listReturnsOfSale(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Query() query: ListSaleReturnsQueryDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleReturnService.listBySale(scope, id, query);
  }

  @Post(":id/returns")
  async createReturn(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: CreateSaleReturnDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleReturnService.create(scope, id, body);
  }

  @Get(":id/cashea")
  async getCasheaPlan(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.getCasheaPlan(scope, id);
  }

  @Get(":id")
  async getOne(@Req() request: RequestWithUser, @Param("id") id: string) {
    const scope = await this.resolveScope(request);
    return this.saleService.getOne(scope, id);
  }

  @Post()
  async create(@Req() request: RequestWithUser, @Body() body: CreateSaleDto) {
    const scope = await this.resolveScope(request);
    return this.saleService.create(scope, body);
  }

  @Post(":id/payments")
  async addPayment(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: AddSalePaymentDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.addPayment(scope, id, body);
  }

  @Post(":id/waive")
  async waive(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: WaiveSaleDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.waive(scope, id, body, request.user?.id);
  }

  /** Ensures the sale has an opaque public invoice id (legacy sales too). */
  @Post(":id/share")
  async share(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.ensurePublicShare(scope, id);
  }

  /** Server-side invoice Excel generation (used by mobile POS). */
  @Post(":id/excel/generate")
  async generateExcel(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
  ) {
    const scope = await this.resolveScope(request);
    const { buffer } = await this.saleService.buildInvoiceExcel(scope, id);
    const key = `invoice_${id}_${Date.now()}.xlsx`;
    await this.storageService.uploadFile(
      buffer,
      key,
      XLSX_MIME,
    );
    return this.saleService.setInvoiceExcel(scope, id, key);
  }

  /**
   * Stores the POS-generated invoice Excel in MinIO under a private
   * `invoice_*` key (served only through the public invoice token route).
   */
  @Post(":id/excel")
  @UseInterceptors(FileInterceptor("file"))
  async uploadExcel(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @UploadedFile() file: File,
  ) {
    const scope = await this.resolveScope(request);
    if (!file || !file.buffer) {
      throw new BadRequestException("Debe adjuntar el Excel de la factura.");
    }
    if (file.size && file.size > 5 * 1024 * 1024) {
      throw new BadRequestException("El Excel excede el máximo de 5MB.");
    }
    const validMime =
      file.mimetype ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const validName = /\.xlsx$/i.test(file.originalname ?? "");
    if (!validMime && !validName) {
      throw new BadRequestException("El archivo debe ser un Excel (.xlsx).");
    }

    const key = `invoice_${id}_${Date.now()}.xlsx`;
    await this.storageService.uploadFile(
      file.buffer,
      key,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    return this.saleService.setInvoiceExcel(scope, id, key);
  }

  @Patch(":id/client")
  async updateClient(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: UpdateSaleClientDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.updateClient(scope, id, body.clientId);
  }

  @Post(":id/items")
  async addItems(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: AddSaleItemsDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.addItems(scope, id, body);
  }

  @Post(":id/cancel")
  async cancel(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: CancelSaleDto,
  ) {
    const scope = await this.resolveScope(request);
    return this.saleService.cancel(scope, id, body.reason);
  }
}
