import {
  IsString, IsOptional, IsEnum, IsDateString, IsArray, IsBoolean, IsInt, Min, Max, IsIn,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export enum TaskStatus { OPEN = 'OPEN', IN_PROGRESS = 'IN_PROGRESS', COMPLETED = 'COMPLETED', CANCELLED = 'CANCELLED' }
export enum TaskPriority { HIGH = 'HIGH', NORMAL = 'NORMAL', LOW = 'LOW' }
export type ReminderChannel = 'APP' | 'EMAIL' | 'WHATSAPP';

export class CreateTaskDto {
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @IsDateString() dueAt?: string;
  @IsOptional() @IsString() leadId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) assigneeIds?: string[];
}

export class UpdateTaskDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @IsDateString() dueAt?: string;
  @IsOptional() @IsString() leadId?: string;
}

export class ChangeTaskStatusDto {
  @IsEnum(TaskStatus) status: TaskStatus;
}

export class AssignTaskDto {
  @IsString() userId: string;
}

export class AddCommentDto {
  @IsString() body: string;
}

export class CreateReminderDto {
  @IsDateString() remindAt: string;
  @IsOptional() @IsIn(['APP', 'EMAIL', 'WHATSAPP']) channel?: ReminderChannel;
  @IsOptional() @IsString() recipientId?: string;
  @IsOptional() @IsInt() @Min(1) recurDays?: number;
}

export class ListTasksDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsString() leadId?: string;
  @IsOptional() @IsDateString() dueFrom?: string;
  @IsOptional() @IsDateString() dueTo?: string;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() overdueOnly?: boolean;
}

export class CalendarQueryDto {
  @IsDateString() from: string;
  @IsDateString() to: string;
  @IsOptional() @IsString() assigneeId?: string;
}
