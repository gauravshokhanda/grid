import { IsOptional, IsDateString, IsIn, IsString } from 'class-validator';

export class DashboardQueryDto {
  /**
   * Preset range: today | week | month | prev_month | fin_year
   * If omitted, 'month' (current calendar month) is the default.
   */
  @IsOptional() @IsIn(['today', 'week', 'month', 'prev_month', 'fin_year']) range?: string;

  /** Custom range start (ISO date, overrides range) */
  @IsOptional() @IsDateString() from?: string;

  /** Custom range end (ISO date, overrides range) */
  @IsOptional() @IsDateString() to?: string;

  /** Filter to specific owner user ID (Admin/Manager only) */
  @IsOptional() @IsString() ownerId?: string;

  /** Filter to specific lead type (INDUSTRIAL | RETAIL | TEAAS) */
  @IsOptional() @IsIn(['INDUSTRIAL', 'RETAIL', 'TEAAS']) leadType?: string;
}
