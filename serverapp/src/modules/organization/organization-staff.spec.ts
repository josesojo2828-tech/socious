import { BadRequestException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { OrganizationService } from "./organization.service";
import { permissionsForRole } from "src/shared/constants/organization-permissions";

const makeService = () => {
  const prisma: any = {
    organization: {
      findUnique: jest.fn().mockResolvedValue({
        id: "org-1",
        maxSeats: 2,
        members: [
          { status: "ACTIVE", colorHex: "#4F46E5" },
        ],
      }),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(async ({ data }: any) => ({ id: "u-new", ...data })),
    },
    organizationMember: {
      create: jest.fn(async ({ data }: any) => ({
        id: "m-new",
        ...data,
        user: {
          id: "u-new",
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
        },
      })),
    },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
  };
  const service = new OrganizationService(
    prisma,
    { sendMail: jest.fn() } as any,
    { create: jest.fn() } as any,
  );
  return { service, prisma };
};

describe("OrganizationService.createStaff", () => {
  it("creates a user with a temporary password and ACTIVE membership", async () => {
    const { service, prisma } = makeService();

    const member = await service.createStaff(
      "org-1",
      {
        firstName: "Ana",
        lastName: "Pérez",
        email: "ana@example.com",
        password: "temporal123",
        role: "SELLER" as any,
      },
      "owner-1",
    );

    expect(member.role).toBe("SELLER");
    const createdUser = prisma.user.create.mock.calls[0][0].data;
    expect(createdUser.mustChangePassword).toBe(true);
    expect(createdUser.permitId).toBe("USER");
    expect(createdUser.email).toBe("ana@example.com");
    expect(await bcrypt.compare("temporal123", createdUser.password)).toBe(true);
  });

  it("refuses to create staff past the plan seat limit", async () => {
    const { service, prisma } = makeService();
    prisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      maxSeats: 1,
      members: [{ status: "ACTIVE", colorHex: "#4F46E5" }],
    });

    await expect(
      service.createStaff(
        "org-1",
        {
          firstName: "Ana",
          lastName: "Pérez",
          email: "ana@example.com",
          password: "temporal123",
          role: "SELLER" as any,
        },
        "owner-1",
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("exposes role permissions for workspace consumers", () => {
    expect(permissionsForRole("SELLER")).toContain("pos.use");
    expect(permissionsForRole("SELLER")).not.toContain("settings.manage");
    expect(permissionsForRole("WAREHOUSE")).toContain("inventory.manage");
    expect(permissionsForRole("OWNER")).toContain("team.manage");
  });
});
