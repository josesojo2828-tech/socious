import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { StudioService } from "./studio.service";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const makeService = (
  opts: {
    stations?: any[];
    appointments?: any[];
    station?: any;
    appointment?: any;
    clash?: any;
    client?: any;
    service?: any;
    member?: any;
    createError?: any;
    organization?: any;
    services?: any[];
    members?: any[];
    bookingRequest?: any;
    bookingRequests?: any[];
    bookingCount?: number;
    settings?: any;
  } = {},
) => {
  const prisma: any = {
    studioStation: {
      findMany: jest.fn().mockResolvedValue(opts.stations ?? []),
      findFirst: jest.fn().mockResolvedValue(opts.station ?? null),
      create: jest.fn(
        opts.createError
          ? () => Promise.reject(opts.createError)
          : async (args: any) => ({ id: "station-new", ...args.data }),
      ),
      update: jest.fn(async (args: any) => ({ id: args.where.id, ...args.data })),
      delete: jest.fn(async () => ({ id: "x" })),
    },
    studioAppointment: {
      findMany: jest.fn().mockResolvedValue(opts.appointments ?? []),
      findFirst: jest
        .fn()
        // First call is the overlap probe; later calls read the entity.
        .mockResolvedValueOnce(opts.clash ?? null)
        .mockResolvedValue(opts.appointment ?? null),
      create: jest.fn(async (args: any) => ({ id: "appt-new", ...args.data })),
      update: jest.fn(async (args: any) => ({ id: args.where.id, ...args.data })),
    },
    client: {
      findFirst: jest.fn().mockResolvedValue(opts.client ?? null),
      create: jest.fn(async (args: any) => ({ id: "client-new", ...args.data })),
    },
    product: {
      findFirst: jest.fn().mockResolvedValue(opts.service ?? null),
      findMany: jest.fn().mockResolvedValue(opts.services ?? []),
    },
    organization: {
      findUnique: jest.fn().mockResolvedValue(
        opts.organization ?? { id: ORG_A, status: "ACTIVE" },
      ),
    },
    organizationMember: {
      findFirst: jest.fn().mockResolvedValue(opts.member ?? null),
      findMany: jest.fn().mockResolvedValue(opts.members ?? []),
    },
    bookingRequest: {
      findMany: jest.fn().mockResolvedValue(opts.bookingRequests ?? []),
      findFirst: jest.fn().mockResolvedValue(opts.bookingRequest ?? null),
      findUnique: jest.fn().mockResolvedValue(opts.bookingRequest ?? null),
      count: jest.fn().mockResolvedValue(opts.bookingCount ?? 0),
      create: jest.fn(async (args: any) => ({
        id: "booking-new",
        ...args.data,
        createdAt: new Date("2026-12-29T12:00:00.000Z"),
      })),
      update: jest.fn(async (args: any) => ({
        id: args.where.id,
        ...args.data,
      })),
    },
    $transaction: jest.fn(async (cb: any) => cb(prisma)),
  };

  const bookingSettings = {
    booking: { enabled: true },
    inventory: { useServices: true },
    storefront: { whatsapp: "584241234567" },
    ...(opts.settings ?? {}),
  };
  const tenantSettings: any = {
    get: jest.fn().mockResolvedValue(bookingSettings),
  };

  return { service: new StudioService(prisma, tenantSettings), prisma, tenantSettings };
};

const scope = (organizationId: string | null = ORG_A) => ({ organizationId });

describe("StudioService", () => {
  it("refuses a personal context for stations", async () => {
    const { service } = makeService();

    await expect(service.listStations(scope(null))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("lists the stations of the workspace", async () => {
    const { service, prisma } = makeService({
      stations: [{ id: "s-1", name: "Mesa 1" }],
    });

    const list = await service.listStations(scope());

    expect(list).toHaveLength(1);
    expect(prisma.studioStation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_A } }),
    );
  });

  it("maps a duplicated station name to a clear conflict", async () => {
    const { service } = makeService({
      createError: Object.assign(new Error("unique"), { code: "P2002" }),
    });

    await expect(
      service.createStation(scope(), { name: "Mesa 1" }),
    ).rejects.toThrow(/Ya existe una mesa o silla llamada "Mesa 1"/);
  });

  it("rejects an appointment whose end is not after its start", async () => {
    const { service } = makeService();

    await expect(
      service.createAppointment(scope(), {
        startAt: "2026-11-09T10:00:00.000Z",
        endAt: "2026-11-09T09:00:00.000Z",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects a slot that overlaps the same station", async () => {
    const { service } = makeService({
      clash: { id: "appt-old", startAt: new Date("2026-11-09T09:30:00.000Z") },
    });

    await expect(
      service.createAppointment(scope(), {
        startAt: "2026-11-09T09:00:00.000Z",
        endAt: "2026-11-09T10:00:00.000Z",
        stationId: "station-1",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("creates an appointment scoped to the workspace", async () => {
    const { service, prisma } = makeService({
      station: { id: "station-1", organizationId: ORG_A },
    });

    await service.createAppointment(
      scope(),
      {
        startAt: "2026-11-09T09:00:00.000Z",
        endAt: "2026-11-09T10:00:00.000Z",
        stationId: "station-1",
      },
      "user-1",
    );

    expect(prisma.studioAppointment.create.mock.calls[0][0].data).toMatchObject(
      {
        organizationId: ORG_A,
        stationId: "station-1",
        status: "SCHEDULED",
        createdById: "user-1",
      },
    );
  });

  it("lists the agenda of the workspace ordered by start", async () => {
    const { service, prisma } = makeService({ appointments: [] });

    await service.listAppointments(scope(), {
      from: "2026-11-09T00:00:00.000Z",
      to: "2026-11-10T00:00:00.000Z",
    });

    expect(prisma.studioAppointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_A }),
        orderBy: { startAt: "asc" },
      }),
    );
  });

  it("refuses to cancel an appointment outside the workspace", async () => {
    const { service } = makeService({ appointment: null });

    await expect(
      service.cancelAppointment(scope(), "appt-x"),
    ).rejects.toThrow(/Cita no encontrada/);
  });
});

describe("StudioService — public booking requests", () => {
  const future = (offsetMs = 2 * 24 * 60 * 60 * 1000) =>
    new Date(Date.now() + offsetMs);

  const pendingRequest = (overrides: Record<string, any> = {}) => {
    const startAt = future();
    return {
      id: "req-1",
      organizationId: ORG_A,
      token: "tok-1",
      status: "PENDING",
      clientName: "Carla",
      clientPhone: "584121234567",
      serviceId: "srv-1",
      staffId: null,
      startAt,
      endAt: new Date(startAt.getTime() + 30 * 60_000),
      notes: "Primera vez",
      responseNote: null,
      clientId: null,
      service: { id: "srv-1", durationMinutes: 30 },
      ...overrides,
    };
  };

  it("returns public services and staff when booking is enabled", async () => {
    const { service } = makeService({
      services: [
        {
          id: "srv-1",
          name: "Corte",
          description: null,
          salePriceUSD: "10.00",
          durationMinutes: 45,
          imageUrl: null,
        },
      ],
      members: [
        {
          user: {
            id: "u-1",
            fullName: "Ana",
            firstName: null,
            lastName: null,
            email: "ana@example.com",
            deletedAt: null,
          },
        },
      ],
    });

    const options = await service.getPublicBookingOptions("salon");

    expect(options.services).toHaveLength(1);
    expect(options.services[0]).toMatchObject({
      id: "srv-1",
      durationMinutes: 45,
    });
    expect(options.staff).toEqual([{ id: "u-1", name: "Ana" }]);
  });

  it("hides booking options when the business disabled public booking", async () => {
    const { service } = makeService({
      settings: { booking: { enabled: false } },
    });

    await expect(service.getPublicBookingOptions("salon")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("creates a PENDING request and derives endAt from the service duration", async () => {
    const startAt = future();
    const { service, prisma } = makeService({
      service: { id: "srv-1", durationMinutes: 45 },
    });

    const result = await service.createBookingRequest("salon", {
      serviceId: "srv-1",
      startAt: startAt.toISOString(),
      clientName: "  Carla  ",
      clientPhone: " 584121234567 ",
      notes: "  Primera vez ",
    });

    expect(result.status).toBe("PENDING");
    expect(result.token).toEqual(expect.any(String));
    expect(new Date(result.endAt).getTime() - startAt.getTime()).toBe(
      45 * 60_000,
    );
    expect(prisma.bookingRequest.create.mock.calls[0][0].data).toMatchObject({
      organizationId: ORG_A,
      clientName: "Carla",
      clientPhone: "584121234567",
      serviceId: "srv-1",
      status: "PENDING",
      notes: "Primera vez",
    });
  });

  it("refuses a public request for a past date", async () => {
    const { service } = makeService({
      service: { id: "srv-1", durationMinutes: 30 },
    });

    await expect(
      service.createBookingRequest("salon", {
        serviceId: "srv-1",
        startAt: new Date(Date.now() - 60_000).toISOString(),
        clientName: "Carla",
        clientPhone: "584121234567",
      }),
    ).rejects.toThrow(/futura/);
  });

  it("accepts a pending request by creating the client and confirmed appointment", async () => {
    const request = pendingRequest();
    const { service, prisma } = makeService({
      bookingRequest: request,
      service: { id: "srv-1", durationMinutes: 30 },
      member: { id: "membership-1" },
      station: { id: "st-1" },
    });

    await service.acceptBookingRequest(
      scope(),
      "req-1",
      {
        staffId: "u-staff",
        stationId: "st-1",
        responseNote: "  Te esperamos ",
      },
      "u-admin",
    );

    expect(prisma.client.create.mock.calls[0][0].data).toMatchObject({
      organizationId: ORG_A,
      name: "Carla",
      phone: "584121234567",
      createdById: "u-admin",
    });
    expect(
      prisma.studioAppointment.create.mock.calls[0][0].data,
    ).toMatchObject({
      organizationId: ORG_A,
      clientId: "client-new",
      serviceId: "srv-1",
      stationId: "st-1",
      staffId: "u-staff",
      status: "CONFIRMED",
      createdById: "u-admin",
    });
    expect(prisma.bookingRequest.update.mock.calls[0][0].data).toMatchObject({
      status: "ACCEPTED",
      appointmentId: "appt-new",
      clientId: "client-new",
      decidedById: "u-admin",
      responseNote: "Te esperamos",
    });
  });

  it("does not accept a request that overlaps another appointment", async () => {
    const { service, prisma } = makeService({
      bookingRequest: pendingRequest(),
      service: { id: "srv-1", durationMinutes: 30 },
      member: { id: "membership-1" },
      clash: { id: "appt-old" },
    });

    await expect(
      service.acceptBookingRequest(
        scope(),
        "req-1",
        { staffId: "u-staff" },
        "u-admin",
      ),
    ).rejects.toThrow(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses to process a request twice", async () => {
    const { service } = makeService({
      bookingRequest: pendingRequest({ status: "REJECTED" }),
    });

    await expect(
      service.acceptBookingRequest(scope(), "req-1", {}, "u-admin"),
    ).rejects.toThrow(/ya fue procesada/);
  });

  it("rejects a pending request with an optional note", async () => {
    const { service, prisma } = makeService({
      bookingRequest: pendingRequest(),
    });

    await service.rejectBookingRequest(
      scope(),
      "req-1",
      { responseNote: "  Sin cupo ese día " },
      "u-admin",
    );

    expect(prisma.bookingRequest.update.mock.calls[0][0].data).toMatchObject({
      status: "REJECTED",
      decidedById: "u-admin",
      responseNote: "Sin cupo ese día",
    });
  });

  it("returns a safe public status payload with the salon WhatsApp", async () => {
    const request = {
      ...pendingRequest(),
      organization: {
        name: "Salón Bella",
        slug: "salon-bella",
        logoUrl: null,
        brandPrimary: "#111111",
        brandAccent: "#222222",
        status: "ACTIVE",
      },
      service: { id: "srv-1", name: "Corte", durationMinutes: 30 },
      staff: null,
      createdAt: new Date("2026-12-29T12:00:00.000Z"),
      decidedAt: null,
    };
    const { service } = makeService({ bookingRequest: request });

    const result = await service.getPublicBookingRequest("tok-1");

    expect(result).toMatchObject({
      token: "tok-1",
      status: "PENDING",
      service: { name: "Corte" },
      organization: {
        name: "Salón Bella",
        slug: "salon-bella",
        whatsapp: "584241234567",
      },
    });
    expect(result).not.toHaveProperty("clientPhone");
    expect(result).not.toHaveProperty("organizationId");
  });
});
