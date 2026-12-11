import { IsArray, IsBoolean, IsEnum, IsISO8601, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { VisitOutcome } from '@prisma/client';

export class LocationCaptureDto {
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsNumber() @Min(0) @Max(100_000) accuracyMeters!: number;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class AttendanceHistoryQueryDto {
  @IsISO8601({ strict: true }) from!: string;
  @IsISO8601({ strict: true }) to!: string;
}

export class CreatePlannedVisitDto {
  @IsString() @MinLength(1) @MaxLength(30) leadId!: string;
  @IsISO8601() scheduledAt!: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class SiteCheckInDto extends LocationCaptureDto {
  @IsString() @MinLength(1) @MaxLength(30) leadId!: string;
  @IsOptional() @IsString() @MaxLength(30) plannedVisitId?: string;
  @IsOptional() @IsBoolean() manualLocation?: boolean;
  @IsOptional() @IsString() @MaxLength(500) offsiteReason?: string;
}

export class SiteCheckOutDto {
  @IsEnum(VisitOutcome) outcome!: VisitOutcome;
  @IsString() @MinLength(1) @MaxLength(500) nextStep!: string;
  @IsOptional() @IsISO8601() followUpAt?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100_000) accuracyMeters?: number;
  @IsOptional() @IsString() notes?: string;
}

export class GpsPointDto {
  @IsString() @MinLength(8) @MaxLength(100) clientEventId!: string;
  @IsInt() @Min(0) sequenceNo!: number;
  @IsISO8601() capturedAt!: string;
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100_000) accuracy?: number;
  @IsOptional() @IsNumber() altitude?: number;
  @IsOptional() @IsNumber() @Min(0) speed?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(360) heading?: number;
}

export class GpsBatchDto {
  @IsString() @MinLength(1) @MaxLength(30) sessionId!: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => GpsPointDto) points!: GpsPointDto[];
}
