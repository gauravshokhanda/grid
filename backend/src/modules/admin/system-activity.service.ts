import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { SystemActivityQueryDto } from './system-activity.dto';

const MODULE_BY_ENTITY: Record<string, string> = {
  Lead: 'Leads', LeadFollowUp: 'Follow-ups', Task: 'Tasks', User: 'Users', Role: 'Roles & permissions',
  Office: 'Offices', ReportingSchedule: 'Reporting timings', PricingParameter: 'Priority parameters',
  FuelPriceHistory: 'Price basis', RetailPriceList: 'Retail price list', ScoringConfiguration: 'Scoring configuration',
  PlantType: 'Masters', Equipment: 'Masters', Fuel: 'Masters', IndustryEquipment: 'Masters',
  FieldSession: 'Field activity', FieldVisit: 'Field activity', PlannedVisit: 'Field activity',
};
const ENTITY_TYPES_BY_MODULE: Record<string, string[]> = {
  Leads: ['Lead'], Tasks: ['Task'], Users: ['User'], 'Roles & permissions': ['Role'],
  Offices: ['Office'], 'Reporting timings': ['ReportingSchedule'], 'Priority parameters': ['PricingParameter', 'ScoringConfiguration'],
  'Price basis': ['FuelPriceHistory'], 'Retail price list': ['RetailPriceList'], Masters: ['PlantType', 'Equipment', 'Fuel', 'IndustryEquipment'],
  'Field activity': ['FieldSession', 'FieldVisit', 'PlannedVisit'],
};

export function redactAuditDetails(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditDetails);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key,
      /password|token|otp|secret|authorization|cookie/i.test(key) ? '[REDACTED]' : redactAuditDetails(item),
    ]));
  }
  return value;
}

function istDateBound(value: string, inclusiveEnd: boolean): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Activity dates must use YYYY-MM-DD.');
  const utc = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== value) throw new BadRequestException('Provide a valid activity date.');
  return new Date(utc.getTime() - 330 * 60_000 + (inclusiveEnd ? 86_400_000 : 0));
}

@Injectable()
export class SystemActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: SystemActivityQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const where: Prisma.AuditEventWhereInput = {};
    if (query.action) where.action = query.action;
    if (query.module) {
      const types = ENTITY_TYPES_BY_MODULE[query.module];
      if (types) where.entityType = { in: types };
      else where.entityType = query.module;
    } else if (query.entityType) where.entityType = query.entityType;
    if (query.actorId) where.actorId = query.actorId;
    if (query.from || query.to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.from) createdAt.gte = istDateBound(query.from, false);
      if (query.to) createdAt.lt = istDateBound(query.to, true);
      if (createdAt.gte && createdAt.lt && createdAt.gte >= createdAt.lt) throw new BadRequestException('The activity date range is reversed.');
      where.createdAt = createdAt;
    }
    const term = query.q?.trim();
    if (term) where.OR = [
      { action: { contains: term } },
      { entityType: { contains: term } },
      { entityId: { contains: term } },
      { actor: { is: { displayName: { contains: term } } } },
    ];

    const rows = await this.prisma.auditEvent.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit + 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, actorId: true, action: true, entityType: true, entityId: true, details: true, createdAt: true, actor: { select: { displayName: true } } },
    });
    const hasMore = rows.length > limit;
    const data = rows.slice(0, limit).map((row) => ({ ...row, module: MODULE_BY_ENTITY[row.entityType] ?? row.entityType, details: redactAuditDetails(row.details) }));
    return { data, pagination: { page, limit, hasMore, nextPage: hasMore ? page + 1 : null } };
  }
}
