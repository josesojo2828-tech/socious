import { Global, Module } from "@nestjs/common";
import { WorkspaceContextService } from "./services/workspace-context.service";
import { SequenceService } from "./services/sequence.service";
import { TenantSettingsService } from "./services/tenant-settings.service";
import { OrganizationPermissionGuard } from "./guards/organization-permission.guard";

@Global()
@Module({
  providers: [
    WorkspaceContextService,
    SequenceService,
    TenantSettingsService,
    OrganizationPermissionGuard,
  ],
  exports: [
    WorkspaceContextService,
    SequenceService,
    TenantSettingsService,
    OrganizationPermissionGuard,
  ],
})
export class SharedModule {}
