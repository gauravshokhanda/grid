import { IsOptional, IsDateString, IsIn } from 'class-validator';

export class DashboardQueryDto {
  /**
   * Preset ranges confirmed by the V101 Dashboard.
   * Numeric options represent the last N complete calendar months.
   */
  @IsOptional() @IsIn(['today', 'yesterday', 'lastweek', '3', '6', '12', 'custom']) range?: string;

  /** Custom inclusive start date in Asia/Kolkata */
  @IsOptional() @IsDateString() from?: string;

  /** Custom inclusive end date in Asia/Kolkata */
  @IsOptional() @IsDateString() to?: string;
}
