import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

export const BOOKING_STATUSES = ["PENDING", "ACCEPTED", "REJECTED"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const NOTE_MAX = 500;

/** Public booking request submitted from `/<slug>` without an account. */
export class CreatePublicBookingRequestDto {
  @IsNotEmpty({ message: "Elegí el servicio." })
  @IsString()
  serviceId: string;

  /** Optional professional; omitted / null means "cualquiera". */
  @IsOptional()
  @IsString()
  staffId?: string | null;

  @IsDateString({}, { message: "La fecha y hora de la cita no son válidas." })
  startAt: string;

  @IsNotEmpty({ message: "El nombre es obligatorio." })
  @IsString()
  @MaxLength(160)
  clientName: string;

  @IsNotEmpty({ message: "El WhatsApp es obligatorio." })
  @IsString()
  @MaxLength(40)
  clientPhone: string;

  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX)
  notes?: string;
}

export class ListBookingRequestsQueryDto {
  @IsOptional()
  @IsIn([...BOOKING_STATUSES], { message: "Estado de solicitud no válido." })
  status?: BookingStatus;
}

export class AcceptBookingRequestDto {
  @IsOptional()
  @IsDateString({}, { message: "La fecha de inicio no es válida." })
  startAt?: string;

  @IsOptional()
  @IsDateString({}, { message: "La fecha de fin no es válida." })
  endAt?: string;

  @IsOptional()
  @IsString()
  staffId?: string | null;

  @IsOptional()
  @IsString()
  stationId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX)
  responseNote?: string;
}

export class RejectBookingRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX)
  responseNote?: string;
}
