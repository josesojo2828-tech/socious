import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  Max,
  ValidateNested,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import { PaymentStatus, SaleStatus } from "@prisma/client";

const NOTES_MAX = 1000;

export class SaleItemInputDto {
  @IsOptional()
  @IsString()
  productId?: string;

  /** Sale of a presentation: its stock is the one that decrements (S6). */
  @IsOptional()
  @IsString()
  presentationId?: string;

  /**
   * Rollo/partida del que sale la tela (S4). Sin `lotId` el servidor consume
   * por FIFO los lotes activos del producto.
   */
  @IsOptional()
  @IsString()
  lotId?: string;

  /**
   * Denormalized on purpose: the sale keeps the name sold even when the
   * product is later renamed or deleted.
   */
  @IsString({ message: "El nombre del producto es obligatorio." })
  @MaxLength(200)
  productName: string;

  @Type(() => Number)
  @IsNumber({}, { message: "La cantidad debe ser numérica." })
  @Min(0.0001, { message: "La cantidad debe ser mayor que cero." })
  quantity: number;

  @Type(() => Number)
  @IsNumber({}, { message: "El precio debe ser numérico." })
  @Min(0, { message: "El precio no puede ser negativo." })
  unitPriceUSD: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountUSD?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  taxRate?: number;
}

export class SalePaymentInputDto {
  @Type(() => Number)
  @IsNumber({}, { message: "El monto debe ser numérico." })
  @Min(0.01, { message: "El monto debe ser mayor que cero." })
  amountOriginal: number;

  @IsIn(["USD", "VES", "USDT"], { message: "Moneda no soportada." })
  currency: "USD" | "VES" | "USDT";

  @Matches(/^[A-Z][A-Z0-9_]{1,39}$/, {
    message: "Método de pago no reconocido.",
  })
  paymentMethod: string;

  /** Real collection date; defaults to now. Keeps the accrual month intact. */
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(NOTES_MAX)
  notes?: string;
}

export class CasheaPlanInputDto {
  /** What the customer paid at the counter, in the merchant's own means. */
  @Type(() => Number)
  @IsNumber({}, { message: "El pago inicial de Cashea debe ser numérico." })
  @Min(0, { message: "El pago inicial de Cashea no puede ser negativo." })
  initialUSD: number;

  @Type(() => Number)
  @IsInt({ message: "La cantidad de cuotas de Cashea debe ser entera." })
  @Min(1, { message: "Cashea necesita al menos una cuota." })
  @Max(36, { message: "Cashea no admite más de 36 cuotas." })
  installmentCount: number;

  @Type(() => Number)
  @IsNumber({}, { message: "El monto de la cuota de Cashea debe ser numérico." })
  @Min(0.01, { message: "El monto de la cuota de Cashea debe ser mayor que cero." })
  installmentUSD: number;

  /** First installment date; the rest fall every 14 days. */
  @IsDateString({}, { message: "La fecha de la primera cuota de Cashea no es válida." })
  firstDueDate: string;
}

export class CreateSaleDto {
  /**
   * Explicit document number for historical/imported documents. When missing
   * or empty the sale keeps the generated `VTA-####` sequence.
   */
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(60)
  @Matches(/^[A-Za-z0-9._-]+$/, {
    message:
      "El número de venta solo puede contener letras, números, puntos, guiones y guiones bajos.",
  })
  saleNumber?: string;

  @IsOptional()
  @IsString()
  clientId?: string;

  @IsOptional()
  @IsString()
  orderId?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  /** Credit terms (S3): the service computes dueDate from the cadence. */
  @IsOptional()
  @IsIn(["QUINCENAL", "MONTHLY", "EVERY_N_DAYS", "FREE"])
  creditCadence?: "QUINCENAL" | "MONTHLY" | "EVERY_N_DAYS" | "FREE";

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  creditEveryNDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(28)
  creditMonthlyDay?: number;

  @IsOptional()
  @IsString()
  cashShiftId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountUSD?: number;

  @IsOptional()
  @IsString()
  @MaxLength(NOTES_MAX)
  notes?: string;

  /** Explicit rates freeze the document at the cashier's value. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  rateBcv?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  rateUsdt?: number;

  @IsArray({ message: "La venta necesita al menos un artículo." })
  @ArrayNotEmpty({ message: "La venta necesita al menos un artículo." })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments?: SalePaymentInputDto[];

  /**
   * Cashea (BNPL): the initial is collected at the counter and the rest is
   * financed by Cashea in equal installments every 14 days. A Cashea sale is
   * never the client's debt, so it does not touch the client balance.
   */
  @IsOptional()
  @ValidateNested()
  @Type(() => CasheaPlanInputDto)
  cashea?: CasheaPlanInputDto;
}

export class AddSaleItemsDto {
  @IsArray({ message: "La venta necesita al menos un artículo." })
  @ArrayNotEmpty({ message: "La venta necesita al menos un artículo." })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];
}

export class AddSalePaymentDto extends SalePaymentInputDto {}

/**
 * One client deposit applied FIFO across every open sale of the client in a
 * single transaction (atomic collection endpoint).
 */
export class ApplyClientPaymentDto extends SalePaymentInputDto {
  @IsOptional()
  @IsString()
  cashShiftId?: string;
}

/** Optional reason for waiving (forgiving) the remaining balance of a sale. */
export class WaiveSaleDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "El concepto debe ser texto." })
  @MaxLength(500, {
    message: "El concepto de la exoneración no puede superar los 500 caracteres.",
  })
  concept?: string;
}

export class CancelSaleDto {
  /**
   * Motivo de la anulación: obligatorio para dejar rastro de por qué se
   * anuló la venta. El `Transform` recorta espacios, así un texto en blanco
   * cae en el `IsNotEmpty` con el mismo mensaje.
   */
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "El motivo de anulación es obligatorio." })
  @IsNotEmpty({ message: "El motivo de anulación es obligatorio." })
  @MaxLength(500, {
    message: "El motivo de anulación no puede superar los 500 caracteres.",
  })
  reason: string;
}

export class UpdateSaleClientDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "El cliente es obligatorio." })
  @IsNotEmpty({ message: "El cliente es obligatorio." })
  clientId: string;
}

export class ListSalesQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  clientId?: string;

  /** Only sales containing a line for this product. */
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsEnum(SaleStatus)
  status?: SaleStatus;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number;
}

export class SalesReportQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
