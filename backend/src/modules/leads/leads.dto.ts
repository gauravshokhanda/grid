import { LeadStage, LeadType } from '@prisma/client';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsISO8601, IsNumber, IsObject, IsOptional, IsString, IsIn,
  Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateContactDto {
  @IsString() @MinLength(1) @MaxLength(180) name!: string;
  @IsOptional() @IsString() @MaxLength(120) designation?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() @MaxLength(255) email?: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class CreateIndustrialLeadDto {
  // Lead base
  @IsString() @MinLength(1) @MaxLength(200) companyName!: string;
  @IsOptional() @IsString() @MaxLength(15) gstin?: string;
  @IsOptional() @IsString() @MaxLength(10) pan?: string;
  @IsOptional() @IsString() @MaxLength(21) cin?: string;
  @IsOptional() @IsString() @MaxLength(30) udyam?: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(5000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string;

  // Industrial specific
  @IsOptional() @IsString() @MaxLength(30) plantTypeId?: string;
  @IsOptional() @IsString() @MaxLength(30) fuelId?: string;
  @IsOptional() @IsString() @MaxLength(40) plantMobility?: string;
  @IsOptional() equipmentJson?: unknown;
  @IsOptional() @IsNumber() @Min(0) dailyMin?: number;
  @IsOptional() @IsNumber() @Min(0) dailyMax?: number;
  @IsOptional() @IsString() @MaxLength(30) dailyUnit?: string;
  @IsOptional() @IsNumber() @Min(0) monthlyQuantity?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(24) hoursPerDay?: number;
  @IsOptional() @IsInt() @Min(1) @Max(31) workingDays?: number;
  @IsOptional() @IsNumber() @Min(0) currentFuelPrice?: number;
  @IsOptional() @IsString() @MaxLength(120) contactTitle?: string;
  @IsOptional() @IsString() @MaxLength(5000) fuelNotes?: string;

  // Contacts
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CreateContactDto)
  contacts?: CreateContactDto[];
}

export class UpdateIndustrialLeadDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) companyName?: string;
  @IsOptional() @IsString() @MaxLength(15) gstin?: string;
  @IsOptional() @IsString() @MaxLength(10) pan?: string;
  @IsOptional() @IsString() @MaxLength(21) cin?: string;
  @IsOptional() @IsString() @MaxLength(30) udyam?: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(5000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string | null;
  @IsOptional() @IsString() @MaxLength(30) plantTypeId?: string | null;
  @IsOptional() @IsString() @MaxLength(30) fuelId?: string | null;
  @IsOptional() @IsString() @MaxLength(40) plantMobility?: string | null;
  @IsOptional() equipmentJson?: unknown;
  @IsOptional() @IsNumber() @Min(0) dailyMin?: number | null;
  @IsOptional() @IsNumber() @Min(0) dailyMax?: number | null;
  @IsOptional() @IsString() @MaxLength(30) dailyUnit?: string | null;
  @IsOptional() @IsNumber() @Min(0) monthlyQuantity?: number | null;
  @IsOptional() @IsNumber() @Min(0) @Max(24) hoursPerDay?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(31) workingDays?: number | null;
  @IsOptional() @IsNumber() @Min(0) currentFuelPrice?: number | null;
  @IsOptional() @IsString() @MaxLength(120) contactTitle?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) fuelNotes?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CreateContactDto)
  contacts?: CreateContactDto[];
}

export class ListIndustrialLeadsDto {
  @IsOptional() @IsInt() @Min(1) @Type(() => Number) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number) limit?: number;
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsEnum(LeadStage) stage?: LeadStage;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string;
  @IsOptional() @IsString() @IsIn(['companyName','city','state','primaryContact','plantType','fuel','monthlyQuantity','savingPerMonth','score','priority','stage','followUpDue','owner','createdAt']) sortBy?: string;
  @IsOptional() @IsString() @IsIn(['asc','desc']) sortOrder?: 'asc' | 'desc';
}

export class StageChangeDto {
  @IsEnum(LeadStage) stage!: LeadStage;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class AddNoteDto {
  @IsString() @MinLength(1) @MaxLength(10000) body!: string;
  @IsOptional() @IsString() @MaxLength(30) visibility?: string;
}

export class AddPricingParameterDto {
  @IsString() @MinLength(10) @MaxLength(10) effectiveFrom!: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(10) effectiveTo?: string;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) lpgPricePerKg!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) netOffPerKg?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) transportPerKg?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) maintenancePercent?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) preHeatPerUnit?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) lpgCo2KgPerKg?: number;
  @IsString() @MinLength(1) @MaxLength(500) reason!: string;
}

export class UpdatePricingParameterDto extends AddPricingParameterDto {}

export class AddFuelPriceDto {
  @IsString() @MinLength(1) @MaxLength(30) fuelId!: string;
  @IsString() @MinLength(10) @MaxLength(10) effectiveFrom!: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(10) effectiveTo?: string;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) price!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) adder?: number;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(3) currency?: string;
  @IsOptional() @IsString() @MaxLength(255) source?: string;
}

export class UpdateFuelPriceDto extends AddFuelPriceDto {}

export class UpdateScoringConfigurationDto {
  @IsObject() rubric!: Record<string, unknown>;
  @IsOptional() @IsISO8601() expectedUpdatedAt?: string;
}

// ─── Retail Leads ─────────────────────────────────────────────────────────────

export class RetailCylinderLineDto {
  @IsString() @MinLength(1) @MaxLength(100) cylinderType!: string;
  @IsOptional() @IsString() @MaxLength(100) brand?: string;
  @IsNumber() @Min(0) quantityPerMonth!: number;
  @IsOptional() @IsNumber() @Min(0) priceIncludingGst?: number;
  @IsOptional() @IsNumber() @Min(0) discount?: number;
  @IsOptional() @IsNumber() @Min(0) ourPrice?: number;
  @IsOptional() @IsNumber() @Min(0) discountWeOffer?: number;
}

export class AddRetailPriceDto {
  @IsString() @MinLength(1) @MaxLength(100) businessType!: string;
  @IsString() @MinLength(1) @MaxLength(100) cylinderType!: string;
  @IsOptional() @IsString() @MaxLength(100) brand?: string;
  @IsString() @MinLength(10) @MaxLength(10) effectiveFrom!: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(10) effectiveTo?: string;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) priceInclGst!: number;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) discount!: number;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) margin!: number;
}

export class UpdateRetailPriceDto extends AddRetailPriceDto {}

export class CreateRetailLeadDto {
  @IsString() @MinLength(1) @MaxLength(200) companyName!: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(5000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string;
  @IsOptional() @IsString() @MaxLength(120) businessType?: string;
  @IsOptional() @IsString() @MaxLength(180) vendorName?: string;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => RetailCylinderLineDto)
  cylinders?: RetailCylinderLineDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CreateContactDto)
  contacts?: CreateContactDto[];
}

export class UpdateRetailLeadDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) companyName?: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(5000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string | null;
  @IsOptional() @IsString() @MaxLength(120) businessType?: string | null;
  @IsOptional() @IsString() @MaxLength(180) vendorName?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => RetailCylinderLineDto)
  cylinders?: RetailCylinderLineDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CreateContactDto)
  contacts?: CreateContactDto[];
}

export class ListRetailLeadsDto {
  @IsOptional() @IsInt() @Min(1) @Type(() => Number) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number) limit?: number;
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsEnum(LeadStage) stage?: LeadStage;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string;
  @IsOptional() @IsString() @IsIn(['companyName','city','state','primaryContact','businessType','vendorName','cylindersPerMonth','dealValuePerYear','marginPerMonth','score','priority','stage','followUpDue','owner','createdAt']) sortBy?: string;
  @IsOptional() @IsString() @IsIn(['asc','desc']) sortOrder?: 'asc' | 'desc';
}

// ─── TEaaS Leads ──────────────────────────────────────────────────────────────

export class TeaasEquipmentLineDto {
  @IsString() @MinLength(1) @MaxLength(100) type!: string;
  @IsOptional() @IsString() @MaxLength(30) equipmentId?: string;
  @IsOptional() @IsString() @MaxLength(200) equipmentName?: string;
  @IsOptional() @IsNumber() @Min(0) steam?: number;
  @IsOptional() @IsNumber() @Min(0) kcal?: number;
  @IsNumber() @Min(0) @Max(24) hrsPerDay!: number;
  @IsInt() @Min(1) @Max(31) dpm!: number;
}

export class CreateTeaasLeadDto {
  @IsString() @MinLength(1) @MaxLength(200) companyName!: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(5000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string;
  @IsOptional() @IsString() @MaxLength(30) industryTypeId?: string;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TeaasEquipmentLineDto) equipment?: TeaasEquipmentLineDto[];
  @IsOptional() @IsString() @MaxLength(100) currentFuelType?: string;
  @IsOptional() @IsNumber() @Min(0) currentFuelQty?: number;
  @IsOptional() @IsString() @MaxLength(30) currentFuelUnit?: string;
  @IsOptional() @IsNumber() @Min(0) currentFuelPrice?: number;
  @IsOptional() @IsNumber() @Min(0) currentFuelBill?: number;
  @IsOptional() @IsNumber() @Min(0) tariffSteam?: number;
  @IsOptional() @IsNumber() @Min(0) tariffKcal?: number;
  @IsOptional() @IsBoolean() suppliesGas?: boolean;
  @IsOptional() @IsBoolean() suppliesBio?: boolean;
  @IsOptional() @IsString() @MaxLength(100) bioType?: string;
  @IsOptional() @IsInt() @Min(1) tenureMonths?: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CreateContactDto) contacts?: CreateContactDto[];
}

export class UpdateTeaasLeadDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) companyName?: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(5000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string | null;
  @IsOptional() @IsString() @MaxLength(30) industryTypeId?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TeaasEquipmentLineDto) equipment?: TeaasEquipmentLineDto[];
  @IsOptional() @IsString() @MaxLength(100) currentFuelType?: string | null;
  @IsOptional() @IsNumber() @Min(0) currentFuelQty?: number | null;
  @IsOptional() @IsString() @MaxLength(30) currentFuelUnit?: string | null;
  @IsOptional() @IsNumber() @Min(0) currentFuelPrice?: number | null;
  @IsOptional() @IsNumber() @Min(0) currentFuelBill?: number | null;
  @IsOptional() @IsNumber() @Min(0) tariffSteam?: number | null;
  @IsOptional() @IsNumber() @Min(0) tariffKcal?: number | null;
  @IsOptional() @IsBoolean() suppliesGas?: boolean;
  @IsOptional() @IsBoolean() suppliesBio?: boolean;
  @IsOptional() @IsString() @MaxLength(100) bioType?: string | null;
  @IsOptional() @IsInt() @Min(1) tenureMonths?: number | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CreateContactDto) contacts?: CreateContactDto[];
}

export class ListTeaasLeadsDto {
  @IsOptional() @IsInt() @Min(1) @Type(() => Number) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number) limit?: number;
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsEnum(LeadStage) stage?: LeadStage;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() @MaxLength(30) ownerId?: string;
  @IsOptional() @IsString() @IsIn(['companyName','city','state','primaryContact','industryType','equipmentCount','gcalPerMonth','currentFuelType','tariffSteam','tariffKcal','savingPerMonth','score','priority','stage','followUpDue','owner','createdAt']) sortBy?: string;
  @IsOptional() @IsString() @IsIn(['asc','desc']) sortOrder?: 'asc' | 'desc';
}

export class LeadImportRowDto {
  @IsInt() @Min(2) row!: number;
  @IsObject() data!: Record<string, unknown>;
}
export class LeadImportBatchDto {
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => LeadImportRowDto) rows!: LeadImportRowDto[];
}

export class FollowUpParameterEntryDto {
  @IsEnum(LeadType) leadType!: LeadType;
  @IsEnum(LeadStage) stage!: LeadStage;
  @IsOptional() @IsInt() @Min(0) @Max(3650) offsetDays!: number | null;
  @IsBoolean() enabled!: boolean;
}

export class UpdateFollowUpParametersDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(27)
  @ValidateNested({ each: true }) @Type(() => FollowUpParameterEntryDto)
  items!: FollowUpParameterEntryDto[];
}
