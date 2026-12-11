import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
export class RoleGrantDto {
  @IsString() @MaxLength(100) moduleKey!: string;
  @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true }) actions!: string[];
  @IsIn(['OWN', 'TEAM', 'ALL']) scope!: 'OWN' | 'TEAM' | 'ALL';
}
export class SaveRoleDto {
  @IsString() @Matches(/\S/) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => RoleGrantDto) grants!: RoleGrantDto[];
}
export class DuplicateRoleDto {
  @IsString() @Matches(/\S/) @MaxLength(120) name!: string;
}
