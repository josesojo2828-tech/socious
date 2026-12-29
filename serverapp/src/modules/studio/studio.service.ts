import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "nestjs-prisma";
import { TenantSettingsService } from "src/shared/services/tenant-settings.service";
import {
  CreateAppointmentDto,
  CreateStationDto,
  UpdateAppointmentDto,
  UpdateStationDto,
} from "./dto/studio.dto";
import {
  AcceptBookingRequestDto,
  CreatePublicBookingRequestDto,
  ListBookingRequestsQueryDto,
  RejectBookingRequestDto,
} from "./dto/booking.dto";

export interface StudioScope {
  organizationId: string | null;
}

/** Relations the agenda screen renders without a second round-trip. */
const APPOINTMENT_INCLUDE = {
  client: { select: { id: true, name: true, phone: true } },
  service: { select: { id: true, name: true, salePriceUSD: true } },
  station: { select: { id: true, name: true, kind: true } },
  staff: { select: { id: true, fullName: true, email: true } },
} as const;

/** Statuses that no longer occupy a slot. */
const DEAD_STATUSES = ["CANCELED", "NO_SHOW"] as const;

/** Relations rendered by the merchant's booking-request inbox. */
const BOOKING_INCLUDE = {
  service: {
    select: {
      id: true,
      name: true,
      salePriceUSD: true,
      durationMinutes: true,
    },
  },
  staff: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  },
  appointment: {
    select: { id: true, startAt: true, endAt: true, status: true },
  },
} as const;

function staffDisplayName(user: {
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}): string {
  const full = user.fullName?.trim();
  if (full) return full;
  const parts = [user.firstName, user.lastName]
    .map((part) => part?.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : (user.email ?? "");
}

/**
 * Studio plan (Mesas/Sillas + Agenda) + public booking requests.
 *
 * Both resources are strictly organization-scoped: the caller's effective
 * workspace comes from the shared `OrganizationScopeService` rule, never from
 * a client-supplied id.
 */
@Injectable()
export class StudioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantSettings: TenantSettingsService,
  ) {}

  private requireOrg(scope: StudioScope): string {
    if (!scope.organizationId) {
      throw new ForbiddenException(
        "Crea una organización para gestionar el studio.",
      );
    }
    return scope.organizationId;
  }

  // --- Mesas / Sillas -------------------------------------------------------

  async listStations(scope: StudioScope) {
    const organizationId = this.requireOrg(scope);

    return this.prisma.studioStation.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  async createStation(scope: StudioScope, data: CreateStationDto) {
    const organizationId = this.requireOrg(scope);
    const name = data.name.trim();

    try {
      return await this.prisma.studioStation.create({
        data: {
          organizationId,
          name,
          kind: data.kind ?? "TABLE",
          capacity: data.capacity ?? 1,
          sortOrder: data.sortOrder ?? 0,
        },
      });
    } catch (error: any) {
      if (error?.code === "P2002") {
        throw new ConflictException(
          `Ya existe una mesa o silla llamada "${name}".`,
        );
      }
      throw error;
    }
  }

  async updateStation(scope: StudioScope, id: string, data: UpdateStationDto) {
    await this.getStation(scope, id);
    const name = data.name?.trim();

    try {
      return await this.prisma.studioStation.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(data.kind !== undefined && { kind: data.kind }),
          ...(data.capacity !== undefined && { capacity: data.capacity }),
          ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
        },
      });
    } catch (error: any) {
      if (error?.code === "P2002") {
        throw new ConflictException(
          `Ya existe una mesa o silla llamada "${name}".`,
        );
      }
      throw error;
    }
  }

  /**
   * Deleting a station keeps the appointment history: the FK is SET NULL, so
   * past slots stay in the agenda without a station.
   */
  async removeStation(scope: StudioScope, id: string) {
    await this.getStation(scope, id);
    await this.prisma.studioStation.delete({ where: { id } });
    return { id, deleted: true };
  }

  async getStation(scope: StudioScope, id: string) {
    const organizationId = this.requireOrg(scope);

    const station = await this.prisma.studioStation.findFirst({
      where: { id, organizationId },
    });
    if (!station) throw new NotFoundException("Mesa o silla no encontrada.");
    return station;
  }

  // --- Agenda ---------------------------------------------------------------

  async listAppointments(
    scope: StudioScope,
    range: { from?: string; to?: string } = {},
  ) {
    const organizationId = this.requireOrg(scope);

    const startAt: { gte?: Date; lt?: Date } = {};
    if (range.from) startAt.gte = new Date(range.from);
    if (range.to) startAt.lt = new Date(range.to);

    return this.prisma.studioAppointment.findMany({
      where: {
        organizationId,
        ...(range.from || range.to ? { startAt } : {}),
      },
      include: APPOINTMENT_INCLUDE,
      orderBy: { startAt: "asc" },
    });
  }

  async createAppointment(
    scope: StudioScope,
    data: CreateAppointmentDto,
    createdById?: string | null,
  ) {
    const organizationId = this.requireOrg(scope);
    const { startAt, endAt } = this.parseWindow(data);

    await this.assertNoOverlap(
      organizationId,
      startAt,
      endAt,
      data.stationId,
      data.staffId,
    );
    await this.assertReferences(organizationId, data);

    return this.prisma.studioAppointment.create({
      data: {
        organizationId,
        clientId: data.clientId ?? null,
        serviceId: data.serviceId ?? null,
        stationId: data.stationId ?? null,
        staffId: data.staffId ?? null,
        startAt,
        endAt,
        status: data.status ?? "SCHEDULED",
        notes: data.notes?.trim() || null,
        createdById: createdById ?? null,
      },
      include: APPOINTMENT_INCLUDE,
    });
  }

  async updateAppointment(
    scope: StudioScope,
    id: string,
    data: UpdateAppointmentDto,
  ) {
    const current = await this.getAppointment(scope, id);
    const organizationId = this.requireOrg(scope);

    const startAt = data.startAt ? new Date(data.startAt) : current.startAt;
    const endAt = data.endAt ? new Date(data.endAt) : current.endAt;
    if (endAt <= startAt) {
      throw new BadRequestException("La hora de fin debe ser posterior al inicio.");
    }

    const stationId =
      data.stationId !== undefined ? data.stationId : current.stationId;
    const staffId = data.staffId !== undefined ? data.staffId : current.staffId;

    await this.assertNoOverlap(
      organizationId,
      startAt,
      endAt,
      stationId ?? undefined,
      staffId ?? undefined,
      id,
    );
    await this.assertReferences(organizationId, data);

    return this.prisma.studioAppointment.update({
      where: { id },
      data: {
        ...(data.clientId !== undefined && { clientId: data.clientId || null }),
        ...(data.serviceId !== undefined && {
          serviceId: data.serviceId || null,
        }),
        ...(data.stationId !== undefined && {
          stationId: data.stationId || null,
        }),
        ...(data.staffId !== undefined && { staffId: data.staffId || null }),
        startAt,
        endAt,
        ...(data.status !== undefined && { status: data.status }),
        ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
      },
      include: APPOINTMENT_INCLUDE,
    });
  }

  /** Cancelling keeps the row for history; the slot becomes free again. */
  async cancelAppointment(scope: StudioScope, id: string) {
    await this.getAppointment(scope, id);
    return this.prisma.studioAppointment.update({
      where: { id },
      data: { status: "CANCELED" },
      include: APPOINTMENT_INCLUDE,
    });
  }

  async getAppointment(scope: StudioScope, id: string) {
    const organizationId = this.requireOrg(scope);

    const appointment = await this.prisma.studioAppointment.findFirst({
      where: { id, organizationId },
    });
    if (!appointment) throw new NotFoundException("Cita no encontrada.");
    return appointment;
  }

  // --- Public booking requests ----------------------------------------------

  private async requireBookingOrganization(slug: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug },
      select: { id: true, status: true },
    });
    if (!organization || organization.status !== "ACTIVE") {
      throw new NotFoundException("Este negocio no acepta reservas en línea.");
    }
    return organization;
  }

  private async requireBookingEnabled(organizationId: string) {
    const settings = await this.tenantSettings.get(organizationId);
    if (!settings?.booking?.enabled || !settings?.inventory?.useServices) {
      throw new NotFoundException("Este negocio no acepta reservas en línea.");
    }
    return settings;
  }

  /** Public options for the booking form on `/<slug>`. */
  async getPublicBookingOptions(slug: string) {
    const organization = await this.requireBookingOrganization(slug);
    await this.requireBookingEnabled(organization.id);

    const [services, members] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          organizationId: organization.id,
          deletedAt: null,
          status: "ACTIVE",
          isService: true,
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          salePriceUSD: true,
          durationMinutes: true,
          imageUrl: true,
        },
      }),
      this.prisma.organizationMember.findMany({
        where: { organizationId: organization.id, status: "ACTIVE" },
        select: {
          user: {
            select: {
              id: true,
              fullName: true,
              firstName: true,
              lastName: true,
              email: true,
              deletedAt: true,
            },
          },
        },
      }),
    ]);

    const staff = members
      .map((member) => member.user)
      .filter((user) => user && !user.deletedAt)
      .map((user) => ({ id: user.id, name: staffDisplayName(user) }));

    return {
      services: services.map((service) => ({
        ...service,
        durationMinutes:
          typeof service.durationMinutes === "number" && service.durationMinutes > 0
            ? service.durationMinutes
            : 30,
      })),
      staff,
    };
  }

  /** Public submission: creates a PENDING request; never touches the agenda. */
  async createBookingRequest(slug: string, data: CreatePublicBookingRequestDto) {
    const organization = await this.requireBookingOrganization(slug);
    await this.requireBookingEnabled(organization.id);

    const service = await this.prisma.product.findFirst({
      where: {
        id: data.serviceId,
        organizationId: organization.id,
        deletedAt: null,
        status: "ACTIVE",
        isService: true,
      },
      select: { id: true, durationMinutes: true },
    });
    if (!service) {
      throw new BadRequestException(
        "El servicio no está disponible para reservas.",
      );
    }

    const staffId = data.staffId?.trim() || null;
    if (staffId) {
      const member = await this.prisma.organizationMember.findFirst({
        where: {
          userId: staffId,
          organizationId: organization.id,
          status: "ACTIVE",
        },
        select: { id: true },
      });
      if (!member) {
        throw new BadRequestException(
          "El profesional no pertenece a este negocio.",
        );
      }
    }

    const startAt = new Date(data.startAt);
    if (Number.isNaN(startAt.getTime())) {
      throw new BadRequestException("La fecha de la cita no es válida.");
    }
    if (startAt.getTime() <= Date.now()) {
      throw new BadRequestException("La fecha de la cita debe ser futura.");
    }
    const minutes =
      typeof service.durationMinutes === "number" && service.durationMinutes > 0
        ? service.durationMinutes
        : 30;
    const endAt = new Date(startAt.getTime() + minutes * 60_000);

    const created = await this.prisma.bookingRequest.create({
      data: {
        organizationId: organization.id,
        token: randomUUID(),
        clientName: data.clientName.trim(),
        clientPhone: data.clientPhone.trim(),
        serviceId: service.id,
        staffId,
        startAt,
        endAt,
        status: "PENDING",
        notes: data.notes?.trim() || null,
      },
    });

    return {
      token: created.token,
      status: created.status,
      startAt: created.startAt,
      endAt: created.endAt,
    };
  }

  /** Public status page `/cita/<token>`: safe projection for the visitor. */
  async getPublicBookingRequest(token: string) {
    const request = await this.prisma.bookingRequest.findUnique({
      where: { token },
      include: {
        organization: {
          select: {
            name: true,
            slug: true,
            logoUrl: true,
            brandPrimary: true,
            brandAccent: true,
            status: true,
          },
        },
        service: {
          select: { id: true, name: true, durationMinutes: true },
        },
        staff: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });
    if (
      !request ||
      !request.organization ||
      request.organization.status !== "ACTIVE"
    ) {
      throw new NotFoundException("Solicitud de cita no encontrada.");
    }

    const settings = await this.tenantSettings.get(request.organizationId);

    return {
      token: request.token,
      status: request.status,
      clientName: request.clientName,
      service: request.service
        ? {
            id: request.service.id,
            name: request.service.name,
            durationMinutes: request.service.durationMinutes,
          }
        : null,
      staff: request.staff
        ? { id: request.staff.id, name: staffDisplayName(request.staff) }
        : null,
      startAt: request.startAt,
      endAt: request.endAt,
      notes: request.notes,
      responseNote: request.responseNote,
      createdAt: request.createdAt,
      decidedAt: request.decidedAt,
      organization: {
        name: request.organization.name,
        slug: request.organization.slug,
        logoUrl: request.organization.logoUrl,
        brandPrimary: request.organization.brandPrimary,
        brandAccent: request.organization.brandAccent,
        whatsapp: settings?.storefront?.whatsapp || null,
      },
    };
  }

  /** Merchant inbox: pending and resolved requests of the workspace. */
  async listBookingRequests(scope: StudioScope, query: ListBookingRequestsQueryDto = {}) {
    const organizationId = this.requireOrg(scope);
    return this.prisma.bookingRequest.findMany({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
      },
      include: BOOKING_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  async getPendingBookingCount(scope: StudioScope) {
    const organizationId = this.requireOrg(scope);
    const count = await this.prisma.bookingRequest.count({
      where: { organizationId, status: "PENDING" },
    });
    return { count };
  }

  /** Active professionals the merchant can assign when accepting a request. */
  async listBookingStaff(scope: StudioScope) {
    const organizationId = this.requireOrg(scope);
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId, status: "ACTIVE" },
      select: {
        user: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
            email: true,
            deletedAt: true,
          },
        },
      },
    });
    return members
      .map((member) => member.user)
      .filter((user) => user && !user.deletedAt)
      .map((user) => ({
        id: user.id,
        fullName: staffDisplayName(user),
        email: user.email,
      }));
  }

  /**
   * Accepts a pending request: creates the CONFIRMED agenda appointment and
   * links/creates the client. Overlaps are checked again against the real
   * agenda, so two accepted requests cannot share a station or professional.
   */
  async acceptBookingRequest(
    scope: StudioScope,
    id: string,
    data: AcceptBookingRequestDto,
    decidedById: string | null = null,
  ) {
    const organizationId = this.requireOrg(scope);
    const request = await this.prisma.bookingRequest.findFirst({
      where: { id, organizationId },
      include: { service: { select: { id: true, durationMinutes: true } } },
    });
    if (!request) throw new NotFoundException("Solicitud de cita no encontrada.");
    if (request.status !== "PENDING") {
      throw new ConflictException("Esta solicitud ya fue procesada.");
    }

    const startAt = data.startAt ? new Date(data.startAt) : new Date(request.startAt);
    if (Number.isNaN(startAt.getTime())) {
      throw new BadRequestException("La fecha de inicio no es válida.");
    }

    let endAt: Date;
    if (data.endAt) {
      endAt = new Date(data.endAt);
      if (Number.isNaN(endAt.getTime())) {
        throw new BadRequestException("La fecha de fin no es válida.");
      }
    } else {
      const originalMinutes = Math.round(
        (new Date(request.endAt).getTime() - new Date(request.startAt).getTime()) /
          60_000,
      );
      const minutes =
        typeof request.service?.durationMinutes === "number" &&
        request.service.durationMinutes > 0
          ? request.service.durationMinutes
          : originalMinutes > 0
            ? originalMinutes
            : 30;
      endAt = new Date(startAt.getTime() + minutes * 60_000);
    }
    if (endAt <= startAt) {
      throw new BadRequestException("La hora de fin debe ser posterior al inicio.");
    }

    const staffId =
      data.staffId !== undefined
        ? data.staffId?.trim() || null
        : (request.staffId ?? null);
    const stationId = data.stationId?.trim() || null;

    await this.assertReferences(organizationId, {
      serviceId: request.serviceId ?? undefined,
      staffId: staffId ?? undefined,
      stationId: stationId ?? undefined,
    });
    await this.assertNoOverlap(
      organizationId,
      startAt,
      endAt,
      stationId ?? undefined,
      staffId ?? undefined,
    );

    return this.prisma.$transaction(async (tx) => {
      let clientId = request.clientId ?? null;
      if (!clientId) {
        const phone = request.clientPhone.trim();
        const existing = await tx.client.findFirst({
          where: { organizationId, phone },
          select: { id: true },
        });
        if (existing) {
          clientId = existing.id;
        } else {
          const createdClient = await tx.client.create({
            data: {
              organizationId,
              name: request.clientName.trim(),
              phone,
              createdById: decidedById,
            },
            select: { id: true },
          });
          clientId = createdClient.id;
        }
      }

      const appointment = await tx.studioAppointment.create({
        data: {
          organizationId,
          clientId,
          serviceId: request.serviceId,
          stationId,
          staffId,
          startAt,
          endAt,
          status: "CONFIRMED",
          notes: request.notes,
          createdById: decidedById,
        },
        select: { id: true },
      });

      return tx.bookingRequest.update({
        where: { id: request.id },
        data: {
          status: "ACCEPTED",
          appointmentId: appointment.id,
          clientId,
          decidedById,
          decidedAt: new Date(),
          ...(data.responseNote !== undefined && {
            responseNote: data.responseNote.trim() || null,
          }),
          startAt,
          endAt,
          staffId,
        },
        include: BOOKING_INCLUDE,
      });
    });
  }

  /** Rejects a pending request with an optional note for the client. */
  async rejectBookingRequest(
    scope: StudioScope,
    id: string,
    data: RejectBookingRequestDto,
    decidedById: string | null = null,
  ) {
    const organizationId = this.requireOrg(scope);
    const request = await this.prisma.bookingRequest.findFirst({
      where: { id, organizationId },
      select: { id: true, status: true },
    });
    if (!request) throw new NotFoundException("Solicitud de cita no encontrada.");
    if (request.status !== "PENDING") {
      throw new ConflictException("Esta solicitud ya fue procesada.");
    }

    return this.prisma.bookingRequest.update({
      where: { id: request.id },
      data: {
        status: "REJECTED",
        decidedById,
        decidedAt: new Date(),
        responseNote: data.responseNote?.trim() || null,
      },
      include: BOOKING_INCLUDE,
    });
  }

  // --- Helpers --------------------------------------------------------------

  private parseWindow(data: { startAt: string; endAt: string }) {
    const startAt = new Date(data.startAt);
    const endAt = new Date(data.endAt);
    if (endAt <= startAt) {
      throw new BadRequestException(
        "La hora de fin debe ser posterior al inicio.",
      );
    }
    return { startAt, endAt };
  }

  /** One station and one staff member cannot hold two live slots at once. */
  private async assertNoOverlap(
    organizationId: string,
    startAt: Date,
    endAt: Date,
    stationId?: string | null,
    staffId?: string | null,
    excludeId?: string,
  ): Promise<void> {
    if (!stationId && !staffId) return;

    const clash = await this.prisma.studioAppointment.findFirst({
      where: {
        organizationId,
        status: { notIn: [...DEAD_STATUSES] },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(excludeId ? { id: { not: excludeId } } : {}),
        OR: [
          ...(stationId ? [{ stationId }] : []),
          ...(staffId ? [{ staffId }] : []),
        ],
      },
      select: { id: true, startAt: true },
    });

    if (clash) {
      throw new ConflictException(
        "El horario se solapa con otra cita de la misma mesa o profesional.",
      );
    }
  }

  /** A referenced client / service / station / staff must belong to the org. */
  private async assertReferences(
    organizationId: string,
    data: {
      clientId?: string;
      serviceId?: string;
      stationId?: string;
      staffId?: string;
    },
  ): Promise<void> {
    if (data.clientId) {
      const client = await this.prisma.client.findFirst({
        where: { id: data.clientId, organizationId },
        select: { id: true },
      });
      if (!client) {
        throw new BadRequestException("El cliente no pertenece a este negocio.");
      }
    }

    if (data.serviceId) {
      const service = await this.prisma.product.findFirst({
        where: { id: data.serviceId, organizationId, isService: true },
        select: { id: true },
      });
      if (!service) {
        throw new BadRequestException("El servicio no pertenece a este negocio.");
      }
    }

    if (data.stationId) {
      const station = await this.prisma.studioStation.findFirst({
        where: { id: data.stationId, organizationId },
        select: { id: true },
      });
      if (!station) {
        throw new BadRequestException(
          "La mesa o silla no pertenece a este negocio.",
        );
      }
    }

    if (data.staffId) {
      const member = await this.prisma.organizationMember.findFirst({
        where: { userId: data.staffId, organizationId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!member) {
        throw new BadRequestException(
          "El profesional no pertenece a este negocio.",
        );
      }
    }
  }
}
