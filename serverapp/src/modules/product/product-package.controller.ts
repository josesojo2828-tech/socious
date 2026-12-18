import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import { SessionAuthGuard } from "../auth/guards/authenticated.guard";
import { WorkspaceContextService } from "src/shared/services/workspace-context.service";
import { OrganizationScopeService } from "src/shared/services/organization-scope.service";
import type { RequestWithUser } from "src/shared/types/server.type";
import { ProductPackageService } from "./product-package.service";
import {
  CreateProductPackageDto,
  DistributePackageDto,
  UpdateProductPackageDto,
} from "./dto/product-package.dto";

/** Product packages ("Presentaciones"): CRUD + distribution into grouped units. */
@Controller("api")
@UseGuards(SessionAuthGuard)
export class ProductPackageController {
  private readonly organizationScope: OrganizationScopeService;

  constructor(
    private readonly packages: ProductPackageService,
    private readonly workspaceContext: WorkspaceContextService,
    private readonly prisma: PrismaService,
  ) {
    this.organizationScope = new OrganizationScopeService(this.prisma);
  }

  private async resolveOrg(request: RequestWithUser): Promise<string | null> {
    if (!request.user) {
      throw new UnauthorizedException("No autorizado");
    }
    const resolved = await this.organizationScope.resolveOrganizationScope({
      user: request.user as any,
      requestedOrganizationId: this.workspaceContext.getWorkspaceId(),
      unauthorizedFallback: "personal",
      missingFallback: "personal",
    });
    return resolved.organizationId;
  }

  @Get("products/:id/packages")
  async list(@Req() request: RequestWithUser, @Param("id") productId: string) {
    const organizationId = await this.resolveOrg(request);
    return this.packages.list(organizationId, productId);
  }

  @Post("products/:id/packages")
  async create(
    @Req() request: RequestWithUser,
    @Param("id") productId: string,
    @Body() body: CreateProductPackageDto,
  ) {
    const organizationId = await this.resolveOrg(request);
    if (!organizationId) {
      throw new UnauthorizedException(
        "Crea una organización para gestionar presentaciones.",
      );
    }
    return this.packages.create(organizationId, productId, body);
  }

  @Patch("packages/:id")
  async update(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: UpdateProductPackageDto,
  ) {
    const organizationId = await this.resolveOrg(request);
    if (!organizationId) {
      throw new UnauthorizedException(
        "Crea una organización para gestionar presentaciones.",
      );
    }
    return this.packages.update(organizationId, id, body);
  }

  @Delete("packages/:id")
  async remove(@Req() request: RequestWithUser, @Param("id") id: string) {
    const organizationId = await this.resolveOrg(request);
    if (!organizationId) {
      throw new UnauthorizedException(
        "Crea una organización para gestionar presentaciones.",
      );
    }
    return this.packages.remove(organizationId, id);
  }

  @Post("packages/:id/distribute")
  async distribute(
    @Req() request: RequestWithUser,
    @Param("id") id: string,
    @Body() body: DistributePackageDto,
  ) {
    const organizationId = await this.resolveOrg(request);
    if (!organizationId) {
      throw new UnauthorizedException(
        "Crea una organización para distribuir presentaciones.",
      );
    }
    return this.packages.distribute(organizationId, id, body);
  }
}
