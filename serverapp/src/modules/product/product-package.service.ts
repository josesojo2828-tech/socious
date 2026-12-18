import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import { round2 } from "src/shared/utils/money";
import {
  CreateProductPackageDto,
  DistributePackageDto,
  UpdateProductPackageDto,
} from "./dto/product-package.dto";

/**
 * Product packages ("Presentaciones"): named packages that contain several
 * base units (a dozen, a 250 g bag). A package can be distributed into units
 * that stay grouped under the same presentation (`openUnits`).
 */
@Injectable()
export class ProductPackageService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertProduct(
    organizationId: string | null,
    productId: string,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, organizationId, deletedAt: null },
      select: { id: true, unit: true },
    });
    if (!product) throw new NotFoundException("Producto no encontrado.");
    return product;
  }

  private async ownPackage(organizationId: string | null, id: string) {
    const pkg = await this.prisma.productPackage.findFirst({
      where: { id },
      include: {
        product: { select: { organizationId: true, deletedAt: true } },
      },
    });
    if (!pkg || pkg.product.deletedAt) {
      throw new NotFoundException("Presentación no encontrada.");
    }
    if (pkg.product.organizationId !== organizationId) {
      throw new NotFoundException("Presentación no encontrada.");
    }
    return pkg;
  }

  async list(organizationId: string | null, productId: string) {
    await this.assertProduct(organizationId, productId);
    return this.prisma.productPackage.findMany({
      where: { productId },
      orderBy: { name: "asc" },
    });
  }

  async create(
    organizationId: string,
    productId: string,
    dto: CreateProductPackageDto,
  ) {
    const product = await this.assertProduct(organizationId, productId);
    return this.prisma.productPackage.create({
      data: {
        productId,
        organizationId,
        name: dto.name.trim(),
        unit: dto.unit?.trim() || product.unit || "UND",
        unitsPerPackage: dto.unitsPerPackage,
        salePriceUSD: dto.salePriceUSD ?? null,
        stock: dto.stock ?? 0,
      },
    });
  }

  async update(
    organizationId: string,
    id: string,
    dto: UpdateProductPackageDto,
  ) {
    await this.ownPackage(organizationId, id);
    return this.prisma.productPackage.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() || "UND" } : {}),
        ...(dto.unitsPerPackage !== undefined
          ? { unitsPerPackage: dto.unitsPerPackage }
          : {}),
        ...(dto.salePriceUSD !== undefined
          ? { salePriceUSD: dto.salePriceUSD }
          : {}),
        ...(dto.stock !== undefined ? { stock: dto.stock } : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      },
    });
  }

  async remove(organizationId: string, id: string) {
    await this.ownPackage(organizationId, id);
    await this.prisma.productPackage.delete({ where: { id } });
    return { deleted: true };
  }

  async distribute(
    organizationId: string,
    id: string,
    dto: DistributePackageDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const pkg = await tx.productPackage.findFirst({
        where: { id },
        include: {
          product: { select: { organizationId: true, deletedAt: true } },
        },
      });
      if (!pkg || pkg.product.deletedAt) {
        throw new NotFoundException("Presentación no encontrada.");
      }
      if (pkg.product.organizationId !== organizationId) {
        throw new NotFoundException("Presentación no encontrada.");
      }

      const quantity = round2(Number(dto.quantity));
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new BadRequestException(
          "La cantidad a distribuir debe ser mayor que cero.",
        );
      }
      const stock = round2(Number(pkg.stock ?? 0));
      if (quantity > stock + 0.0001) {
        throw new BadRequestException(
          `Solo hay ${stock} paquete(s) de "${pkg.name}" para distribuir.`,
        );
      }

      const units = round2(quantity * Number(pkg.unitsPerPackage ?? 0));
      return tx.productPackage.update({
        where: { id },
        data: {
          stock: { decrement: quantity },
          openUnits: { increment: units },
        },
      });
    });
  }
}
