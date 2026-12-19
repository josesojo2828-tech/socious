import {
  IsEmail,
  IsString,
  IsOptional,
  IsInt,
  IsEnum,
  IsBoolean,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum OrganizationRoleDto {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  CASHIER = 'CASHIER',
  SELLER = 'SELLER',
  WAREHOUSE = 'WAREHOUSE',
  CLINIC_ADMIN = 'CLINIC_ADMIN',
  CLINIC_MANAGER = 'CLINIC_MANAGER',
  NUTRITIONIST = 'NUTRITIONIST',
  RECEPTIONIST = 'RECEPTIONIST',
}

export class CreateWorkspaceSubscriptionDto {
  @IsString()
  planId: string;

  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @IsOptional()
  @IsBoolean()
  ignorePayment?: boolean;
}

export class CreateOrganizationDto {
  @IsString()
  name: string;

  /** Public storefront handle (`socius.com/shop/[slug]`). Auto-derived. */
  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "El slug solo puede contener minúsculas, números y guiones.",
  })
  @MaxLength(80, { message: "El slug no puede exceder 80 caracteres." })
  slug?: string;

  @IsOptional()
  @IsString()
  taxId?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxSeats?: number;
}

export class InviteMemberDto {
  @IsString()
  email: string;

  @IsEnum(OrganizationRoleDto)
  role: OrganizationRoleDto;

  @IsOptional()
  @IsString()
  colorHex?: string;
}

export class CreateStaffDto {
  @IsString({ message: "El nombre es obligatorio." })
  @MaxLength(80)
  firstName: string;

  @IsString({ message: "El apellido es obligatorio." })
  @MaxLength(80)
  lastName: string;

  @IsEmail({}, { message: "El correo no es válido." })
  email: string;

  @IsString()
  @MinLength(8, { message: "La contraseña debe tener al menos 8 caracteres." })
  @MaxLength(100)
  password: string;

  @IsEnum(OrganizationRoleDto)
  role: OrganizationRoleDto;
}

/**
 * Flag mayorista (S1): lo enciende la plataforma desde la ficha del cliente.
 * Nunca se acepta dentro de `PATCH /api/settings`, que el cliente sí escribe.
 */
export class UpdateWholesalerDto {
  @IsBoolean({ message: "isWholesaler debe ser verdadero o falso." })
  isWholesaler: boolean;
}

/**
 * Flag carnes y procesados (S1): lo enciende la plataforma desde la ficha del cliente.
 * Protegido contra escritura por parte del propio tenant.
 */
export class UpdateMeatProcessingDto {
  @IsBoolean({ message: "isMeatProcessing debe ser verdadero o falso." })
  isMeatProcessing: boolean;
}

export class UpdateMemberColorDto {
  @IsString()
  colorHex: string;
}

export class UpdateMemberRoleDto {
  @IsEnum(OrganizationRoleDto)
  role: OrganizationRoleDto;
}

export class PurchaseSeatsDto {
  @IsInt()
  @Min(1)
  additionalSeats: number;
}

export class UpdateSeatsDto {
  @IsInt()
  @Min(1)
  maxSeats: number;
}
