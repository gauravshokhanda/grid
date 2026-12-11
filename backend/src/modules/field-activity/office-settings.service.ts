import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { SaveOfficeDto, SaveReportingScheduleDto } from './office-settings.dto';

@Injectable()
export class OfficeSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  listOffices(q?: string) {
    return this.prisma.office.findMany({ where: q?.trim() ? { OR: [{ name: { contains: q.trim() } }, { address: { contains: q.trim() } }] } : {}, include: { _count: { select: { users: true } } }, orderBy: { name: 'asc' } });
  }

  async createOffice(actor: AuthenticatedUser, dto: SaveOfficeDto) {
    this.validateCoordinates(dto.latitude, dto.longitude);
    return this.write(async (tx) => {
      const office = await tx.office.create({ data: { name: dto.name.trim(), address: dto.address?.trim() || null, latitude: dto.latitude ?? null, longitude: dto.longitude ?? null, checkInRadiusMeters: 200, active: dto.active ?? true } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'OFFICE_CREATED', entityType: 'Office', entityId: office.id, details: { name: office.name } } });
      return office;
    });
  }

  async updateOffice(actor: AuthenticatedUser, id: string, dto: SaveOfficeDto) {
    this.validateCoordinates(dto.latitude, dto.longitude);
    return this.write(async (tx) => {
      const office = await tx.office.update({ where: { id }, data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
        ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'OFFICE_UPDATED', entityType: 'Office', entityId: office.id, details: { changedFields: Object.keys(dto) } } });
      return office;
    });
  }

  async listReportingSchedules() {
    return this.prisma.reportingSchedule.findMany({ include: { user: { select: { id: true, displayName: true, status: true, role: { select: { name: true, key: true } } } } }, orderBy: { user: { displayName: 'asc' } } });
  }

  async saveReportingSchedule(actor: AuthenticatedUser, userId: string, dto: SaveReportingScheduleDto) {
    if (dto.timezone !== undefined && dto.timezone !== 'Asia/Kolkata') throw new BadRequestException('Reporting timezone must be Asia/Kolkata.');
    if (!await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })) throw new NotFoundException('Member was not found.');
    return this.write(async (tx) => {
      const schedule = await tx.reportingSchedule.upsert({ where: { userId }, create: { userId, ...dto, timezone: dto.timezone ?? 'Asia/Kolkata', graceMinutes: dto.graceMinutes ?? 30 }, update: dto });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'REPORTING_SCHEDULE_SAVED', entityType: 'ReportingSchedule', entityId: schedule.id, details: { userId, changedFields: Object.keys(dto) } } });
      return schedule;
    });
  }

  private validateCoordinates(latitude?: number | null, longitude?: number | null) {
    if ((latitude == null) !== (longitude == null)) throw new BadRequestException('Office latitude and longitude must be saved together.');
  }

  private async write<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try { return await this.prisma.$transaction(operation); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException('An office with this name already exists.');
        if (error.code === 'P2025') throw new NotFoundException('The requested office was not found.');
      }
      throw error;
    }
  }
}
