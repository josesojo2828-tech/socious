import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from "class-validator";

export class CreatePresentationDto {
  @IsString({ message: "El nombre es obligatorio." })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  barcode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  measures?: string;

  /** Unidad de la medida ("g", "cm" o un texto propio). */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  measureUnit?: string | null;

  /** Catalog size; when present the server stores its label too. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sizeId?: string | null;

  /** Custom size label used when `sizeId` is absent. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sizeLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string;

  /** Opening stock of the presentation; decomposition adds more later. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minStock?: number;

  /** Own sale price; omit it (or null) to inherit the product price. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  salePriceUSD?: number;

  /** Own cost; omit it (or null) to inherit the product cost. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPriceUSD?: number | null;
}

export class UpdatePresentationDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  barcode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  measures?: string;

  /** Unidad de la medida ("g", "cm" o un texto propio). */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  measureUnit?: string | null;

  /** Catalog size; when present the server stores its label too. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sizeId?: string | null;

  /** Custom size label used when `sizeId` is absent. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sizeLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minStock?: number;

  /** Optional quantity adjustment from the color CRUD. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /**
   * Own sale price; null clears it so the presentation inherits the product
   * price again. `@IsOptional` accepts null as well as undefined.
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  salePriceUSD?: number | null;

  /**
   * Own cost; null clears it so the type inherits the product cost again.
   * `@IsOptional` accepts null as well as undefined.
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPriceUSD?: number | null;
}

export class DecomposeDto {
  @IsNumber({}, { message: "La cantidad debe ser numérica." })
  @Min(0.0001, { message: "La cantidad debe ser mayor que cero." })
  quantity: number;

  @IsString({ message: "Elegí la presentación destino." })
  presentationId: string;
}
