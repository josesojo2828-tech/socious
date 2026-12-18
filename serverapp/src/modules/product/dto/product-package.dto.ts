import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from "class-validator";

export class CreateProductPackageDto {
  @IsString({ message: "El nombre de la presentación es obligatorio." })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string;

  @IsNumber({}, { message: "Las unidades por paquete deben ser numéricas." })
  @Min(0.0001, { message: "El paquete debe contener al menos una unidad." })
  unitsPerPackage: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salePriceUSD?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;
}

export class UpdateProductPackageDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.0001, { message: "El paquete debe contener al menos una unidad." })
  unitsPerPackage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salePriceUSD?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class DistributePackageDto {
  @IsNumber({}, { message: "La cantidad debe ser numérica." })
  @Min(0.0001, { message: "La cantidad a distribuir debe ser mayor que cero." })
  quantity: number;
}
