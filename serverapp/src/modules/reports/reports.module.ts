import { Module, forwardRef } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PermitModule } from "../permit/permit.module";
import { UserModule } from "../user/user.module";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

@Module({
  // SessionAuthGuard resolves UserService, EntitlementService and JwtService
  // from the controller's module context — same imports as Sale/Purchase.
  imports: [forwardRef(() => PermitModule), forwardRef(() => UserModule)],
  controllers: [ReportsController],
  providers: [ReportsService, JwtService],
})
export class ReportsModule {}
