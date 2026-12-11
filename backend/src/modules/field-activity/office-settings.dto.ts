import { Equals, IsBoolean, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class SaveOfficeDto {
  @IsString() @MinLength(1) @MaxLength(150) name!: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class SaveReportingScheduleDto {
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) officeCheckIn?: string | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) reportDue?: string | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) workStart?: string | null;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) workEnd?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(720) graceMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(127) activeDaysMask?: number;
  @IsOptional() @IsString() @Equals('Asia/Kolkata') timezone?: string;
}
