import { FuelGroup } from '@prisma/client';
import { IsBoolean, IsDecimal, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreatePlantTypeDto {
  @IsString() @MinLength(1) @MaxLength(180) name!: string;
  @IsOptional() @IsBoolean() extended?: boolean;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
export class UpdatePlantTypeDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(180) name?: string;
  @IsOptional() @IsBoolean() extended?: boolean;
  @IsOptional() @IsBoolean() enabled?: boolean;
}

export class CreateEquipmentDto {
  @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @IsOptional() @IsString() @MaxLength(120) category?: string;
  @IsOptional() @IsString() @MaxLength(255) typicalCurrentFuel?: string;
  @IsOptional() @IsString() @MaxLength(10000) gasSideChange?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class UpdateEquipmentDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(120) category?: string | null;
  @IsOptional() @IsString() @MaxLength(255) typicalCurrentFuel?: string | null;
  @IsOptional() @IsString() @MaxLength(10000) gasSideChange?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateFuelDto {
  @IsString() @MinLength(1) @MaxLength(180) name!: string;
  @IsEnum(FuelGroup) group!: FuelGroup;
  @IsString() @MinLength(1) @MaxLength(30) unit!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsBoolean() estimated?: boolean;
  @IsOptional() @IsDecimal({ decimal_digits: '0,5' }) ncvKcalPerUnit?: string;
  @IsOptional() @IsDecimal({ decimal_digits: '0,6' }) density?: string;
  @IsOptional() @IsDecimal({ decimal_digits: '0,6' }) combustionEfficiency?: string;
  @IsOptional() @IsDecimal({ decimal_digits: '0,8' }) kgLpgPerUnit?: string;
  @IsOptional() @IsDecimal({ decimal_digits: '0,8' }) co2KgPerUnit?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class UpdateFuelDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(180) name?: string;
  @IsOptional() @IsEnum(FuelGroup) group?: FuelGroup;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(30) unit?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @IsOptional() @IsBoolean() estimated?: boolean;
  @IsOptional() @IsDecimal({ decimal_digits: '0,5' }) ncvKcalPerUnit?: string | null;
  @IsOptional() @IsDecimal({ decimal_digits: '0,6' }) density?: string | null;
  @IsOptional() @IsDecimal({ decimal_digits: '0,6' }) combustionEfficiency?: string | null;
  @IsOptional() @IsDecimal({ decimal_digits: '0,8' }) kgLpgPerUnit?: string | null;
  @IsOptional() @IsDecimal({ decimal_digits: '0,8' }) co2KgPerUnit?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreatePlantEquipmentMappingDto {
  @IsString() @MinLength(1) @MaxLength(30) plantTypeId!: string;
  @IsString() @MinLength(1) @MaxLength(30) equipmentId!: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) sortOrder?: number;
}

export class CreateIndustryEquipmentMappingDto {
  @IsString() @MinLength(1) @MaxLength(30) industryTypeId!: string;
  @IsString() @MinLength(1) @MaxLength(30) equipmentId!: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) sortOrder?: number;
}
export class UpdateMasterMappingDto {
  @IsOptional() @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
