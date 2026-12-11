import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { UserStatus } from '@prisma/client';

export class CreateUserDto {
  @IsEmail() @MaxLength(255) email!: string;
  @IsString() @MinLength(8) @MaxLength(200) password!: string;
  @IsString() @MinLength(1) @MaxLength(180) displayName!: string;
  @IsString() @MinLength(1) @MaxLength(30) roleId!: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(30) officeId?: string;
  @IsOptional() @IsString() @MaxLength(30) managerId?: string;
  @IsOptional() @IsBoolean() isFieldBased?: boolean;
}

export class UpdateUserDto {
  @IsOptional() @IsEmail() @MaxLength(255) email?: string;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(200) password?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(180) displayName?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(30) roleId?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(30) officeId?: string | null;
  @IsOptional() @IsString() @MaxLength(30) managerId?: string | null;
  @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @IsOptional() @IsBoolean() isFieldBased?: boolean;
}

export class SetUserStatusDto {
  @IsEnum(UserStatus) status!: UserStatus;
}
