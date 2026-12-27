import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { OrganizationPermissionGuard } from "./organization-permission.guard";
import { ORGANIZATION_PERMISSION_KEY } from "src/shared/decorators/require-organization-permission.decorator";

const makeContext = (user: any, header = "org-1") =>
  ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user,
        headers: { "x-workspace-id": header },
      }),
    }),
  }) as any;

const makeGuard = (required: string[] | undefined, role?: string) => {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) =>
      key === ORGANIZATION_PERMISSION_KEY ? required : false,
    ),
  };
  const prisma = {
    organizationMember: {
      findFirst: jest.fn().mockResolvedValue(role ? { role } : null),
    },
  };
  return {
    guard: new OrganizationPermissionGuard(reflector as any, prisma as any),
    prisma,
  };
};

describe("OrganizationPermissionGuard", () => {
  it("lets public routes bypass auth and permissions", async () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) =>
        key === "isPublic" ? true : ["finance.manage"],
      ),
    };
    const guard = new OrganizationPermissionGuard(
      reflector as any,
      { organizationMember: { findFirst: jest.fn() } } as any,
    );
    await expect(guard.canActivate(makeContext(null))).resolves.toBe(true);
  });

  it("is a no-op on routes without a permission requirement", async () => {
    const { guard, prisma } = makeGuard(undefined);
    await expect(
      guard.canActivate(makeContext({ id: "u-1" })),
    ).resolves.toBe(true);
    expect(prisma.organizationMember.findFirst).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    const { guard } = makeGuard(["clients.manage"]);
    await expect(guard.canActivate(makeContext(null))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("lets platform admins bypass the tenant role check", async () => {
    const { guard, prisma } = makeGuard(["finance.manage"]);
    await expect(
      guard.canActivate(
        makeContext({ id: "u-1", permits: { name: "SUPERADMIN" } }),
      ),
    ).resolves.toBe(true);
    expect(prisma.organizationMember.findFirst).not.toHaveBeenCalled();
  });

  it("requires an organization workspace", async () => {
    const { guard } = makeGuard(["finance.manage"], "OWNER");
    await expect(
      guard.canActivate(
        makeContext({ id: "u-1", permits: { name: "USER" } }, "personal"),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("rejects callers without an ACTIVE membership in the organization", async () => {
    const { guard } = makeGuard(["finance.manage"], undefined);
    await expect(
      guard.canActivate(makeContext({ id: "u-1", permits: { name: "USER" } })),
    ).rejects.toThrow(ForbiddenException);
  });

  it("denies a SELLER from finance.manage", async () => {
    const { guard } = makeGuard(["finance.manage"], "SELLER");
    await expect(
      guard.canActivate(
        makeContext({ id: "u-1", permits: { name: "USER" } }, "org-1"),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("allows a CASHIER into finance.manage and a SELLER into clients.manage", async () => {
    const cashier = makeGuard(["finance.manage"], "CASHIER");
    await expect(
      cashier.guard.canActivate(
        makeContext({ id: "u-1", permits: { name: "USER" } }, "org-1"),
      ),
    ).resolves.toBe(true);

    const seller = makeGuard(["clients.manage"], "SELLER");
    await expect(
      seller.guard.canActivate(
        makeContext({ id: "u-1", permits: { name: "USER" } }, "org-1"),
      ),
    ).resolves.toBe(true);
  });

  it("allows any of the listed permissions", async () => {
    const { guard } = makeGuard(["pos.use", "finance.manage"], "SELLER");
    await expect(
      guard.canActivate(
        makeContext({ id: "u-1", permits: { name: "USER" } }, "org-1"),
      ),
    ).resolves.toBe(true);
  });
});
