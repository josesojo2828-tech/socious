import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import { PurchaseStatus, type Prisma } from "@prisma/client";
import { round2 } from "src/shared/utils/money";
import {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  UpdateSupplierDto,
} from "./dto/supplier.dto";
import {
  summarizeSupplierBalances,
  type SupplierBalanceSummary,
} from "../purchase/purchase-balance";
import { CreateSupplierLocationDto, UpdateSupplierLocationDto } from "./dto/supplier-location.dto";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export interface SupplierScope {
  organizationId: string | null;
  createdById?: string | null;
}

/**
 * Supplier directory (S4) with the payable balance the same way the client
 * module keeps the receivable balance.
 */
@Injectable()
export class SupplierService {
  constructor(private readonly prisma: PrismaService) {}

  private scopeWhere(organizationId: string | null): Prisma.SupplierWhereInput {
    return { organizationId, deletedAt: null };
  }

  async list(scope: SupplierScope, query: ListSuppliersQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

    const filters: Prisma.SupplierWhereInput[] = [
      this.scopeWhere(scope.organizationId),
    ];

    if (query.isActive !== undefined) {
      filters.push({ isActive: query.isActive });
    }

    if (query.q?.trim()) {
      const q = query.q.trim();
      filters.push({
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { taxId: { contains: q, mode: "insensitive" } },
          { contactName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.SupplierWhereInput = { AND: filters };
    const [list, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.supplier.count({ where }),
    ]);

    const summaries = await this.getSupplierSummaries(
      scope.organizationId,
      list.map((supplier) => supplier.id),
    );

    return {
      list: list.map((supplier) => this.withBalance(supplier, summaries.get(supplier.id))),
      total,
      totalRecords: total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      limit,
      hasPrev: page > 1,
      hasNext: page < Math.ceil(total / limit),
    };
  }

  async getOne(scope: SupplierScope, id: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, ...this.scopeWhere(scope.organizationId) },
    });

    if (!supplier) throw new NotFoundException("Proveedor no encontrado.");
    const summaries = await this.getSupplierSummaries(scope.organizationId, [id]);
    return this.withBalance(supplier, summaries.get(id));
  }

  private async getSupplierSummaries(
    organizationId: string | null,
    supplierIds: string[],
  ): Promise<Map<string, SupplierBalanceSummary>> {
    if (supplierIds.length === 0) return new Map();
    const purchases = await this.prisma.purchase.findMany({
      where: {
        organizationId,
        supplierId: { in: supplierIds },
        deletedAt: null,
        status: { not: PurchaseStatus.CANCELLED },
      },
      select: {
        supplierId: true,
        totalUSD: true,
        payments: { select: { amountUSD: true } },
        returns: {
          where: { deletedAt: null },
          select: { totalUSD: true },
        },
      },
    });
    return summarizeSupplierBalances(purchases);
  }

  private withBalance<
    T extends { id: string; currentBalanceUSD?: unknown },
  >(supplier: T, summary?: SupplierBalanceSummary) {
    const balance = summary ?? {
      totalOriginalUSD: 0,
      returnedUSD: 0,
      totalUSD: 0,
      paidUSD: 0,
      currentBalanceUSD: 0,
      outstandingUSD: 0,
      creditUSD: 0,
    };
    return {
      ...supplier,
      ...balance,
      currentBalanceUSD: balance.currentBalanceUSD,
    };
  }

  async create(scope: SupplierScope, data: CreateSupplierDto) {
    await this.assertTaxIdAvailable(scope, data.taxId);

    return this.prisma.supplier.create({
      data: {
        name: data.name.trim(),
        taxId: data.taxId?.trim() || null,
        contactName: data.contactName?.trim() || null,
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        city: data.city?.trim() || null,
        state: data.state?.trim() || null,
        notes: data.notes?.trim() || null,
        isActive: data.isActive ?? true,
        organizationId: scope.organizationId,
      },
    });
  }

  async update(scope: SupplierScope, id: string, data: UpdateSupplierDto) {
    const supplier = await this.getOne(scope, id);

    if (data.taxId !== undefined && data.taxId !== supplier.taxId) {
      await this.assertTaxIdAvailable(scope, data.taxId, id);
    }

    return this.prisma.supplier.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.taxId !== undefined && { taxId: data.taxId?.trim() || null }),
        ...(data.contactName !== undefined && {
          contactName: data.contactName?.trim() || null,
        }),
        ...(data.email !== undefined && { email: data.email || null }),
        ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
        ...(data.address !== undefined && {
          address: data.address?.trim() || null,
        }),
        ...(data.city !== undefined && { city: data.city?.trim() || null }),
        ...(data.state !== undefined && { state: data.state?.trim() || null }),
        ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
    });
  }

  async remove(scope: SupplierScope, id: string) {
    await this.getOne(scope, id);

    const purchases = await this.prisma.purchase.count({
      where: { supplierId: id, deletedAt: null },
    });
    if (purchases > 0) {
      throw new ConflictException(
        "El proveedor tiene compras registradas: desactívalo en lugar de eliminarlo.",
      );
    }

    await this.prisma.supplier.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { id, deleted: true };
  }

  /** Amount owed to the supplier: purchased minus paid, same formula as list. */
  async getBalance(scope: SupplierScope, id: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, ...this.scopeWhere(scope.organizationId) },
    });
    if (!supplier) throw new NotFoundException("Proveedor no encontrado.");

    const summaries = await this.getSupplierSummaries(scope.organizationId, [id]);
    const summary = summaries.get(id) ?? {
      totalOriginalUSD: 0,
      returnedUSD: 0,
      totalUSD: 0,
      paidUSD: 0,
      currentBalanceUSD: 0,
      outstandingUSD: 0,
      creditUSD: 0,
    };

    return {
      supplierId: id,
      totalOriginalUSD: round2(summary.totalOriginalUSD),
      returnedUSD: round2(summary.returnedUSD),
      totalUSD: round2(summary.totalUSD),
      paidUSD: round2(summary.paidUSD),
      currentBalanceUSD: round2(summary.currentBalanceUSD),
      outstandingUSD: round2(summary.outstandingUSD),
      creditUSD: round2(summary.creditUSD),
    };
  }

  private async assertTaxIdAvailable(
    scope: SupplierScope,
    taxId: string | undefined,
    excludeId?: string,
  ): Promise<void> {
    const normalized = taxId?.trim();
    if (!normalized) return;

    const existing = await this.prisma.supplier.findFirst({
      where: {
        taxId: normalized,
        organizationId: scope.organizationId,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        "Ya existe un proveedor con ese documento en este negocio.",
      );
    }
  }

  // ---- Ubicaciones (CRM S3): puntos en el mapa con etiqueta ----

  private async assertSupplier(scope: SupplierScope, id: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, ...this.scopeWhere(scope.organizationId) },
      select: { id: true },
    });
    if (!supplier) throw new NotFoundException("Proveedor no encontrado.");
    return supplier;
  }

  async listLocations(scope: SupplierScope, supplierId: string) {
    await this.assertSupplier(scope, supplierId);
    return this.prisma.supplierLocation.findMany({
      where: { supplierId },
      orderBy: { createdAt: "asc" },
    });
  }

  async createLocation(
    scope: SupplierScope,
    supplierId: string,
    dto: CreateSupplierLocationDto,
  ) {
    await this.assertSupplier(scope, supplierId);
    return this.prisma.supplierLocation.create({
      data: {
        supplierId,
        label: dto.label.trim(),
        lat: dto.lat,
        lng: dto.lng,
        address: dto.address?.trim() || null,
      },
    });
  }

  private async ownLocation(scope: SupplierScope, id: string) {
    const location = await this.prisma.supplierLocation.findFirst({
      where: { id, supplier: this.scopeWhere(scope.organizationId) },
    });
    if (!location) throw new NotFoundException("Ubicación no encontrada.");
    return location;
  }

  async updateLocation(
    scope: SupplierScope,
    id: string,
    dto: UpdateSupplierLocationDto,
  ) {
    await this.ownLocation(scope, id);
    return this.prisma.supplierLocation.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.lat !== undefined ? { lat: dto.lat } : {}),
        ...(dto.lng !== undefined ? { lng: dto.lng } : {}),
        ...(dto.address !== undefined
          ? { address: dto.address?.trim() || null }
          : {}),
      },
    });
  }

  async removeLocation(scope: SupplierScope, id: string) {
    await this.ownLocation(scope, id);
    await this.prisma.supplierLocation.delete({ where: { id } });
    return { deleted: true };
  }

  // ---- Productos que provee (round 3, #1/#3) ----

  async listSuppliedProducts(scope: SupplierScope, supplierId: string) {
    await this.assertSupplier(scope, supplierId);
    return this.prisma.product.findMany({
      where: {
        supplierId,
        organizationId: scope.organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        sku: true,
        stock: true,
        unit: true,
        salePriceUSD: true,
      },
      orderBy: { name: "asc" },
      take: 200,
    });
  }

  async linkProducts(
    scope: SupplierScope,
    supplierId: string,
    productIds: string[],
  ) {
    await this.assertSupplier(scope, supplierId);
    const unique = [...new Set(productIds)];
    if (unique.length === 0) {
      throw new BadRequestException("Elegí al menos un producto.");
    }
    // Solo productos del tenant (pueden venir de otro proveedor: cambiar de
    // proveedor es un movimiento legítimo del negocio).
    const owned = await this.prisma.product.count({
      where: {
        id: { in: unique },
        organizationId: scope.organizationId,
        deletedAt: null,
      },
    });
    if (owned !== unique.length) {
      throw new BadRequestException(
        "Algunos productos no existen en tu catálogo.",
      );
    }
    await this.prisma.product.updateMany({
      where: { id: { in: unique } },
      data: { supplierId },
    });
    return this.listSuppliedProducts(scope, supplierId);
  }

  async unlinkProduct(
    scope: SupplierScope,
    supplierId: string,
    productId: string,
  ) {
    await this.assertSupplier(scope, supplierId);
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        supplierId,
        organizationId: scope.organizationId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!product) throw new NotFoundException("Producto no encontrado.");
    await this.prisma.product.update({
      where: { id: productId },
      data: { supplierId: null },
    });
    return { deleted: true };
  }
}
