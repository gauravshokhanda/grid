import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { LeadStage, LeadType, Prisma, ScoringParameter } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import {
  calculateIndustrialEstimate,
  calculateRetailLead,
  calculateTeaasLead,
  ContactQuality,
  deriveFuelFitFromName,
  IndustrialFuelFit,
  RetailCalcLine,
  RetailPriceEntry,
  scoreIndustrialLead,
  ScoredStage,
  TeaasEquipmentLine,
} from './calculations-bridge';
import {
  AddNoteDto,
  AddPricingParameterDto,
  CreateIndustrialLeadDto,
  CreateRetailLeadDto,
  CreateTeaasLeadDto,
  ListIndustrialLeadsDto,
  ListRetailLeadsDto,
  ListTeaasLeadsDto,
  StageChangeDto,
  UpdateIndustrialLeadDto,
  UpdateScoringConfigurationDto,
  UpdateRetailLeadDto,
  UpdateTeaasLeadDto,
} from './leads.dto';
import { parseEffectiveDateRange } from './pricing-date';
import { DEFAULT_INDUSTRIAL_RUBRIC, DEFAULT_TEAAS_RUBRIC, ScoreRubric, scoreWithRubric, validateScoreRubric } from './scoring-rubric';

const STAGE_LABEL: Record<LeadStage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold', WON: 'Won', LOST: 'Lost',
};
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function istDayBounds(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const date = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  const from = new Date(date.getTime() - IST_OFFSET_MS);
  return { from, to: new Date(from.getTime() + DAY_MS) };
}

function deriveFuelFit(fuel: { name: string; group: string }): IndustrialFuelFit {
  const n = fuel.name.toLowerCase();
  if (n.includes('tyre') || n.includes('tire')) return 'TYRE_OIL';
  if (n.includes('furnace oil') || n === 'fo') return 'FO';
  if (n.includes('ldo') || n.includes('light diesel oil')) return 'LDO';
  if (n.includes('hsd') || n.includes('high speed diesel') || n.includes('sko') || n.includes('kerosene') || (n.includes('diesel') && !n.includes('light'))) return 'HSD_SKO';
  if (fuel.group === 'SOLID' || n.includes('coal') || n.includes('biomass') || n.includes('wood') || n.includes('briquette') || n.includes('bagasse')) return 'COAL_BIOMASS';
  if (fuel.group === 'GASEOUS') return 'ALREADY_GAS';
  return 'UNKNOWN';
}

function deriveContactQuality(contacts: Array<{ designation?: string | null; isPrimary: boolean }>): ContactQuality {
  const primary = contacts.find(c => c.isPrimary) || contacts[0];
  if (!primary?.designation) return 'UNKNOWN';
  const d = primary.designation.toLowerCase();
  if (d.includes('owner') || d.includes('director') || d.includes('md') || d.includes('ceo') || d.includes('partner') || d.includes('proprietor') || d.includes('chairman')) return 'DECISION_MAKER';
  if (d.includes('manager') || d.includes('engineer') || d.includes('head') || d.includes('supervisor') || d.includes('gm') || d.includes('vp')) return 'MANAGER_ENGINEER';
  return 'UNKNOWN';
}

function toScoredStage(stage: LeadStage): ScoredStage {
  const map: Record<LeadStage, ScoredStage> = {
    NEW: 'NEW', CONTACTED: 'CONTACTED', QUALIFIED: 'QUALIFIED', SITE_SURVEY: 'SITE_SURVEY',
    PROPOSAL_SENT: 'PROPOSAL_SENT', NEGOTIATION: 'NEGOTIATION', ON_HOLD: 'ON_HOLD', WON: 'WON', LOST: 'LOST',
  };
  return map[stage];
}

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── List ───────────────────────────────────────────────────────────────────

  async listIndustrial(query: ListIndustrialLeadsDto, actor: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.LeadWhereInput = {
      leadType: 'INDUSTRIAL',
      deletedAt: null,
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.search?.trim() ? {
        OR: [
          { companyName: { contains: query.search.trim() } },
          { city: { contains: query.search.trim() } },
          { contacts: { some: { name: { contains: query.search.trim() } } } },
        ],
      } : {}),
    };
    if (!this.isAdmin(actor)) {
      if (actor.role.key === 'MANAGER') {
        const reports = await this.prisma.user.findMany({ where: { managerId: actor.id, status: 'ACTIVE' }, select: { id: true } });
        where.ownerId = { in: [actor.id, ...reports.map((user) => user.id)] };
      } else where.ownerId = actor.id;
    }

    const [total, rows] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        skip,
        take: limit,
        orderBy: query.sortBy === 'company'
          ? { companyName: (query.sortOrder ?? 'asc') as Prisma.SortOrder }
          : { createdAt: (query.sortOrder ?? 'desc') as Prisma.SortOrder },
        include: {
          owner: { select: { id: true, displayName: true } },
          contacts: { where: { isPrimary: true }, take: 1 },
          industrial: { include: { plantType: { select: { id: true, name: true } }, fuel: { select: { id: true, name: true, unit: true } } } },
          calculations: { orderBy: { calculatedAt: 'desc' }, take: 1 },
          followUps: { where: { completedAt: null }, orderBy: { dueAt: 'asc' }, take: 1 },
        },
      }),
    ]);

    const priorityFilter = query.priority;
    const items = rows.map(lead => {
      const calc = lead.calculations[0] ?? null;
      const followUp = lead.followUps[0] ?? null;
      const contact = lead.contacts[0] ?? null;
      if (priorityFilter && calc?.priority !== priorityFilter) return null;
      return {
        id: lead.id,
        companyName: lead.companyName,
        city: lead.city,
        state: lead.state,
        stage: lead.stage,
        stageLabel: STAGE_LABEL[lead.stage],
        source: lead.source,
        owner: lead.owner,
        primaryContact: contact ? { name: contact.name, phone: contact.phone } : null,
        plantType: lead.industrial?.plantType ?? null,
        fuel: lead.industrial?.fuel ?? null,
        dailyMin: lead.industrial?.dailyMin,
        dailyMax: lead.industrial?.dailyMax,
        dailyUnit: lead.industrial?.dailyUnit,
        monthlyQuantity: lead.industrial?.monthlyQuantity,
        workingDays: lead.industrial?.workingDays,
        score: calc?.score ?? null,
        priority: calc?.priority ?? null,
        savingPerMonth: calc?.savingPerMonth ?? null,
        lpgKgPerMonth: calc?.fuelKgPerMonth ?? null,
        followUpDue: followUp?.dueAt ?? null,
        createdAt: lead.createdAt,
        updatedAt: lead.updatedAt,
      };
    }).filter(Boolean);

    return { data: items, total: priorityFilter ? items.length : total, page, limit };
  }

  // ─── Create ──────────────────────────────────────────────────────────────────

  async createIndustrial(actor: AuthenticatedUser, dto: CreateIndustrialLeadDto) {
    const leadId = await this.prisma.$transaction(async tx => {
      const created = await tx.lead.create({
        data: {
          leadType: 'INDUSTRIAL',
          companyName: dto.companyName.trim(),
          gstin: dto.gstin?.trim() || null,
          pan: dto.pan?.trim() || null,
          cin: dto.cin?.trim() || null,
          udyam: dto.udyam?.trim() || null,
          city: dto.city?.trim() || null,
          state: dto.state?.trim() || null,
          address: dto.address?.trim() || null,
          latitude: dto.latitude != null ? dto.latitude : null,
          longitude: dto.longitude != null ? dto.longitude : null,
          source: dto.source?.trim() || null,
          remarks: dto.remarks?.trim() || null,
          ownerId: dto.ownerId || actor.id,
          industrial: {
            create: {
              plantTypeId: dto.plantTypeId || null,
              fuelId: dto.fuelId || null,
              plantMobility: dto.plantMobility || null,
              equipmentJson: (dto.equipmentJson as Prisma.InputJsonValue) ?? Prisma.JsonNull,
              dailyMin: dto.dailyMin != null ? dto.dailyMin : null,
              dailyMax: dto.dailyMax != null ? dto.dailyMax : null,
              dailyUnit: dto.dailyUnit?.trim() || null,
              monthlyQuantity: dto.monthlyQuantity != null ? dto.monthlyQuantity : null,
              hoursPerDay: dto.hoursPerDay != null ? dto.hoursPerDay : null,
              workingDays: dto.workingDays ?? null,
              currentFuelPrice: dto.currentFuelPrice != null ? dto.currentFuelPrice : null,
              contactTitle: dto.contactTitle?.trim() || null,
              fuelNotes: dto.fuelNotes?.trim() || null,
            },
          },
        },
      });
      if (dto.contacts?.length) {
        await tx.leadContact.createMany({
          data: dto.contacts.map(c => ({
            leadId: created.id,
            name: c.name.trim(),
            designation: c.designation?.trim() || null,
            phone: c.phone?.trim() || null,
            email: c.email?.trim() || null,
            isPrimary: c.isPrimary ?? false,
          })),
        });
      }
      await tx.leadStageHistory.create({ data: { leadId: created.id, toStage: 'NEW', changedBy: actor.id } });
      await this.createFollowUp(tx, created.id, 'NEW', actor.id);
      await tx.leadActivity.create({ data: { leadId: created.id, kind: 'LEAD_CREATED', summary: `Lead created by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'INDUSTRIAL_LEAD_CREATED', entityType: 'Lead', entityId: created.id, details: { companyName: created.companyName } } });
      return created.id;
    });

    await this.runCalculation(leadId, actor.id);
    return this.findOneIndustrial(leadId);
  }

  // ─── Find one ────────────────────────────────────────────────────────────────

  async findOneIndustrial(id: string, actor?: AuthenticatedUser) {
    if (actor) await this.requireLeadScope(actor, id);
    const lead = await this.prisma.lead.findFirst({
      where: { id, leadType: 'INDUSTRIAL', deletedAt: null },
      include: {
        owner: { select: { id: true, displayName: true, email: true } },
        contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        industrial: { include: { plantType: { select: { id: true, name: true } }, fuel: { select: { id: true, name: true, unit: true, group: true } } } },
        calculations: { orderBy: { calculatedAt: 'desc' }, take: 5 },
        followUps: { orderBy: { dueAt: 'asc' } },
        stages: { orderBy: { changedAt: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' }, take: 20 },
        activities: { orderBy: { createdAt: 'desc' }, take: 30 },
      },
    });
    if (!lead) throw new NotFoundException('Industrial lead not found.');
    return lead;
  }

  // ─── Update ──────────────────────────────────────────────────────────────────

  async updateIndustrial(actor: AuthenticatedUser, id: string, dto: UpdateIndustrialLeadDto) {
    await this.requireLead(id);
    await this.prisma.$transaction(async tx => {
      const leadData: Prisma.LeadUpdateInput = {};
      if (dto.companyName !== undefined) leadData.companyName = dto.companyName.trim();
      if (dto.gstin !== undefined) leadData.gstin = dto.gstin?.trim() || null;
      if (dto.pan !== undefined) leadData.pan = dto.pan?.trim() || null;
      if (dto.cin !== undefined) leadData.cin = dto.cin?.trim() || null;
      if (dto.udyam !== undefined) leadData.udyam = dto.udyam?.trim() || null;
      if (dto.city !== undefined) leadData.city = dto.city?.trim() || null;
      if (dto.state !== undefined) leadData.state = dto.state?.trim() || null;
      if (dto.address !== undefined) leadData.address = dto.address?.trim() || null;
      if (dto.latitude !== undefined) leadData.latitude = dto.latitude;
      if (dto.longitude !== undefined) leadData.longitude = dto.longitude;
      if (dto.source !== undefined) leadData.source = dto.source?.trim() || null;
      if (dto.remarks !== undefined) leadData.remarks = dto.remarks?.trim() || null;
      if (dto.ownerId !== undefined) {
        leadData.owner = dto.ownerId ? { connect: { id: dto.ownerId } } : { disconnect: true };
      }

      const indData: Prisma.IndustrialLeadUpdateInput = {};
      if (dto.plantTypeId !== undefined) indData.plantType = dto.plantTypeId ? { connect: { id: dto.plantTypeId } } : { disconnect: true };
      if (dto.fuelId !== undefined) indData.fuel = dto.fuelId ? { connect: { id: dto.fuelId } } : { disconnect: true };
      if (dto.plantMobility !== undefined) indData.plantMobility = dto.plantMobility || null;
      if (dto.equipmentJson !== undefined) indData.equipmentJson = (dto.equipmentJson as Prisma.InputJsonValue) ?? Prisma.JsonNull;
      if (dto.dailyMin !== undefined) indData.dailyMin = dto.dailyMin;
      if (dto.dailyMax !== undefined) indData.dailyMax = dto.dailyMax;
      if (dto.dailyUnit !== undefined) indData.dailyUnit = dto.dailyUnit?.trim() || null;
      if (dto.monthlyQuantity !== undefined) indData.monthlyQuantity = dto.monthlyQuantity;
      if (dto.hoursPerDay !== undefined) indData.hoursPerDay = dto.hoursPerDay;
      if (dto.workingDays !== undefined) indData.workingDays = dto.workingDays;
      if (dto.currentFuelPrice !== undefined) indData.currentFuelPrice = dto.currentFuelPrice;
      if (dto.contactTitle !== undefined) indData.contactTitle = dto.contactTitle?.trim() || null;
      if (dto.fuelNotes !== undefined) indData.fuelNotes = dto.fuelNotes?.trim() || null;

      await tx.lead.update({ where: { id }, data: { ...leadData, industrial: { update: indData } } });

      if (dto.contacts !== undefined) {
        await tx.leadContact.deleteMany({ where: { leadId: id } });
        if (dto.contacts.length) {
          await tx.leadContact.createMany({
            data: dto.contacts.map(c => ({
              leadId: id,
              name: c.name.trim(),
              designation: c.designation?.trim() || null,
              phone: c.phone?.trim() || null,
              email: c.email?.trim() || null,
              isPrimary: c.isPrimary ?? false,
            })),
          });
        }
      }
      await tx.leadActivity.create({ data: { leadId: id, kind: 'LEAD_UPDATED', summary: `Lead updated by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'INDUSTRIAL_LEAD_UPDATED', entityType: 'Lead', entityId: id, details: { changedFields: Object.keys(dto) } } });
    });

    await this.runCalculation(id, actor.id);
    return this.findOneIndustrial(id);
  }

  // ─── Soft delete ─────────────────────────────────────────────────────────────

  async removeIndustrial(actor: AuthenticatedUser, id: string) {
    await this.requireLeadScope(actor, id);
    await this.requireLead(id);
    await this.prisma.$transaction(async tx => {
      const deletedAt = new Date();
      await tx.lead.update({ where: { id }, data: { deletedAt } });
      await tx.trashEntry.upsert({ where: { entityType_entityId: { entityType: 'Lead', entityId: id } }, create: { entityType: 'Lead', entityId: id, deletedById: actor.id, deletedAt, expiresAt: null }, update: { deletedById: actor.id, deletedAt, expiresAt: null, restoredAt: null } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'INDUSTRIAL_LEAD_DELETED', entityType: 'Lead', entityId: id, details: {} } });
    });
    return { success: true };
  }

  // ─── Stage change ────────────────────────────────────────────────────────────

  async changeStage(actor: AuthenticatedUser, id: string, dto: StageChangeDto) {
    const lead = await this.requireLead(id);
    if (lead.stage === dto.stage) throw new BadRequestException(`Lead is already in stage ${STAGE_LABEL[dto.stage]}.`);

    await this.prisma.$transaction(async tx => {
      await tx.lead.update({ where: { id }, data: { stage: dto.stage } });
      await tx.leadStageHistory.create({ data: { leadId: id, fromStage: lead.stage, toStage: dto.stage, changedBy: actor.id } });
      if (dto.note?.trim()) {
        await tx.leadNote.create({ data: { leadId: id, body: dto.note.trim(), createdBy: actor.id, visibility: 'TEAM' } });
      }
      await this.createFollowUp(tx, id, dto.stage, actor.id);
      await tx.leadActivity.create({ data: { leadId: id, kind: 'STAGE_CHANGED', summary: `Stage changed from ${STAGE_LABEL[lead.stage]} to ${STAGE_LABEL[dto.stage]} by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'INDUSTRIAL_LEAD_STAGE_CHANGED', entityType: 'Lead', entityId: id, details: { from: lead.stage, to: dto.stage } } });
    });

    await this.runCalculation(id, actor.id);
    return this.findOneIndustrial(id);
  }

  // ─── Calculation ─────────────────────────────────────────────────────────────

  async triggerCalculation(actor: AuthenticatedUser, id: string) {
    await this.requireLead(id);
    const result = await this.runCalculation(id, actor.id);
    if (!result) throw new BadRequestException('Not enough data to run calculation. Provide fuel, consumption data, and ensure LPG pricing is configured.');
    return result;
  }

  // ─── Notes ───────────────────────────────────────────────────────────────────

  async addNote(actor: AuthenticatedUser, id: string, dto: AddNoteDto) {
    await this.requireAnyLead(id);
    return this.prisma.$transaction(async tx => {
      const n = await tx.leadNote.create({ data: { leadId: id, body: dto.body.trim(), visibility: dto.visibility ?? 'TEAM', createdBy: actor.id } });
      await tx.leadActivity.create({ data: { leadId: id, kind: 'NOTE_ADDED', summary: `Note added by ${actor.displayName}` } });
      return n;
    });
  }

  async listNotes(id: string, actor?: AuthenticatedUser) {
    if (actor) await this.requireLeadScope(actor, id);
    await this.requireAnyLead(id);
    return this.prisma.leadNote.findMany({ where: { leadId: id }, orderBy: { createdAt: 'desc' } });
  }

  async listActivities(id: string, actor?: AuthenticatedUser) {
    if (actor) await this.requireLeadScope(actor, id);
    await this.requireAnyLead(id);
    return this.prisma.leadActivity.findMany({ where: { leadId: id }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  // ─── Priority Parameters ─────────────────────────────────────────────────────

  private scoringLeadType(value: string): 'INDUSTRIAL' | 'TEAAS' {
    const normalized = value.toUpperCase();
    if (normalized !== 'INDUSTRIAL' && normalized !== 'TEAAS') throw new BadRequestException('Scoring lead type must be INDUSTRIAL or TEAAS.');
    return normalized;
  }

  private async readScoringRubric(db: Prisma.TransactionClient | PrismaService, leadType: 'INDUSTRIAL' | 'TEAAS') {
    const row = await db.scoringParameter.findUnique({ where: { leadType_factorKey: { leadType, factorKey: 'RUBRIC_CONFIG' } } });
    const fallback = leadType === 'INDUSTRIAL' ? DEFAULT_INDUSTRIAL_RUBRIC : DEFAULT_TEAAS_RUBRIC;
    if (!row) return { rubric: fallback, updatedAt: null as Date | null, row: null as ScoringParameter | null };
    try {
      const rubric = validateScoreRubric(JSON.parse(row.rulesText), leadType);
      return { rubric, updatedAt: row.updatedAt, row };
    } catch (error) {
      throw new InternalServerErrorException(`Stored ${leadType} scoring configuration is invalid: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  async getScoringConfiguration(rawLeadType: string) {
    const leadType = this.scoringLeadType(rawLeadType);
    const { rubric, updatedAt, row } = await this.readScoringRubric(this.prisma, leadType);
    return { leadType, rubric, updatedAt: updatedAt?.toISOString() ?? null, persisted: !!row };
  }

  async getScoringConfigurationHistory(rawLeadType: string) {
    const leadType = this.scoringLeadType(rawLeadType);
    const row = await this.prisma.scoringParameter.findUnique({ where: { leadType_factorKey: { leadType, factorKey: 'RUBRIC_CONFIG' } }, select: { id: true } });
    if (!row) return [];
    return this.prisma.auditEvent.findMany({
      where: { entityType: 'ScoringParameter', entityId: row.id, action: 'SCORING_CONFIGURATION_UPDATED' },
      select: { id: true, actorId: true, action: true, entityType: true, entityId: true, details: true, createdAt: true, actor: { select: { displayName: true } } },
      orderBy: { createdAt: 'desc' }, take: 50,
    });
  }

  private async rescoreIndustrialWithinTx(tx: Prisma.TransactionClient, leadId: string, rubric: ScoreRubric, rubricVersion: string) {
    const lead = await tx.lead.findFirst({ where: { id: leadId, leadType: 'INDUSTRIAL', deletedAt: null }, include: { industrial: { include: { fuel: true } }, contacts: true, calculations: { orderBy: { calculatedAt: 'desc' }, take: 1 } } });
    if (!lead?.industrial) throw new BadRequestException(`Industrial lead ${leadId} has no Industrial details; the scoring update has been rolled back.`);
    const prior = lead.calculations[0] ?? null;
    const fuelFit = lead.industrial.fuel ? deriveFuelFit({ name: lead.industrial.fuel.name, group: lead.industrial.fuel.group }) : 'UNKNOWN';
    const scored = scoreIndustrialLead({
      lpgKgPerMonth: prior?.fuelKgPerMonth?.toString() ?? null,
      savingPerMonth: prior?.savingPerMonth?.toString() ?? null,
      fuelFit,
      contactQuality: deriveContactQuality(lead.contacts),
      hasMobile: lead.contacts.some(c => !!c.phone),
      hasEmail: lead.contacts.some(c => !!c.email),
      stage: toScoredStage(lead.stage),
    }, rubric);
    const calc = await tx.leadCalculation.create({ data: {
      leadId,
      fuelKgPerHour: prior?.fuelKgPerHour ?? null,
      fuelKgPerDay: prior?.fuelKgPerDay ?? null,
      fuelKgPerMonth: prior?.fuelKgPerMonth ?? null,
      savingPerHour: prior?.savingPerHour ?? null,
      savingPerDay: prior?.savingPerDay ?? null,
      savingPerMonth: prior?.savingPerMonth ?? null,
      savingPerYear: prior?.savingPerYear ?? null,
      savingPercent: prior?.savingPercent ?? null,
      co2KgPerMonth: prior?.co2KgPerMonth ?? null,
      score: scored.total,
      priority: scored.priority,
      ...(prior?.priceBasisSnapshot ? { priceBasisSnapshot: prior.priceBasisSnapshot as Prisma.InputJsonValue } : {}),
      scoreBreakdown: { ...scored.breakdown, scoringRubricVersion: rubricVersion } as unknown as Prisma.InputJsonValue,
    } });
    await tx.leadActivity.create({ data: { leadId, kind: 'CALCULATED', summary: `Score re-calculated: ${scored.total} (${scored.priority})` } });
    return calc;
  }

  private async rescoreTeaasWithinTx(tx: Prisma.TransactionClient, leadId: string, rubric: ScoreRubric, rubricVersion: string) {
    const lead = await tx.lead.findFirst({ where: { id: leadId, leadType: 'TEAAS', deletedAt: null }, include: { teaas: true, contacts: true, calculations: { orderBy: { calculatedAt: 'desc' }, take: 1 } } });
    if (!lead?.teaas) throw new BadRequestException(`TEaaS lead ${leadId} has no TEaaS details; the scoring update has been rolled back.`);
    const prior = lead.calculations[0] ?? null;
    const previousEstimate = lead.teaas.estimateJson && typeof lead.teaas.estimateJson === 'object' && !Array.isArray(lead.teaas.estimateJson)
      ? lead.teaas.estimateJson as Record<string, unknown> : {};
    const gcal = previousEstimate.gcalPerMonth == null ? null : String(previousEstimate.gcalPerMonth);
    const heatLoad = gcal == null ? null : new Prisma.Decimal(gcal).mul(1_000_000).toString();
    const saving = prior?.savingPerMonth?.toString() ?? (previousEstimate.savingPerMonth == null ? null : String(previousEstimate.savingPerMonth));
    const scored = scoreWithRubric({
      sizeValue: heatLoad,
      savingValue: saving,
      fuelFit: deriveFuelFitFromName(lead.teaas.currentFuelType),
      contactQuality: deriveContactQuality(lead.contacts),
      hasMobile: lead.contacts.some(c => !!c.phone),
      hasEmail: lead.contacts.some(c => !!c.email),
      stage: toScoredStage(lead.stage),
    }, rubric);
    const scoreBreakdown = { ...scored.breakdown, scoringRubricVersion: rubricVersion };
    const updatedEstimate = { ...previousEstimate, score: scored.total, priority: scored.priority, scoreBreakdown } as Prisma.InputJsonValue;
    await tx.teaasLead.update({ where: { leadId }, data: { estimateJson: updatedEstimate } });
    const calc = await tx.leadCalculation.create({ data: {
      leadId,
      fuelKgPerHour: prior?.fuelKgPerHour ?? null,
      fuelKgPerDay: prior?.fuelKgPerDay ?? null,
      fuelKgPerMonth: prior?.fuelKgPerMonth ?? null,
      savingPerHour: prior?.savingPerHour ?? null,
      savingPerDay: prior?.savingPerDay ?? null,
      savingPerMonth: prior?.savingPerMonth ?? (saving ?? null),
      savingPerYear: prior?.savingPerYear ?? null,
      savingPercent: prior?.savingPercent ?? null,
      co2KgPerMonth: prior?.co2KgPerMonth ?? null,
      score: scored.total,
      priority: scored.priority,
      ...(prior?.priceBasisSnapshot ? { priceBasisSnapshot: prior.priceBasisSnapshot as Prisma.InputJsonValue } : {}),
      scoreBreakdown: scoreBreakdown as unknown as Prisma.InputJsonValue,
    } });
    await tx.leadActivity.create({ data: { leadId, kind: 'CALCULATED', summary: `Score re-calculated: ${scored.total} (${scored.priority})` } });
    return calc;
  }

  async updateScoringConfiguration(actor: AuthenticatedUser, rawLeadType: string, dto: UpdateScoringConfigurationDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const leadType = this.scoringLeadType(rawLeadType);
    const rubric = validateScoreRubric(dto.rubric, leadType);
    try {
      return await this.prisma.$transaction(async tx => {
        const existing = await tx.scoringParameter.findUnique({ where: { leadType_factorKey: { leadType, factorKey: 'RUBRIC_CONFIG' } } });
        if (existing && !dto.expectedUpdatedAt) throw new BadRequestException('expectedUpdatedAt is required when updating a saved configuration. Reload the current values and retry.');
        if (existing && dto.expectedUpdatedAt && existing.updatedAt.toISOString() !== new Date(dto.expectedUpdatedAt).toISOString()) throw new ConflictException('Scoring configuration changed since it was loaded. Reload and review the current values.');
        if (!existing && dto.expectedUpdatedAt) throw new ConflictException('Scoring configuration was initialized concurrently. Reload and retry.');
        const previous = (await this.readScoringRubric(tx, leadType)).rubric;
        if (existing && JSON.stringify(previous) === JSON.stringify(rubric)) {
          return { leadType, configuration: previous, updatedAt: existing.updatedAt.toISOString(), leadsRescored: 0, outcome: 'NO_CHANGE' as const };
        }
        const row = await tx.scoringParameter.upsert({
          where: { leadType_factorKey: { leadType, factorKey: 'RUBRIC_CONFIG' } },
          create: { leadType, factorKey: 'RUBRIC_CONFIG', name: `${leadType === 'TEAAS' ? 'TEaaS' : 'Industrial'} scoring rubric`, maxPoints: 100, rulesText: JSON.stringify(rubric), sortOrder: 0 },
          update: { name: `${leadType === 'TEAAS' ? 'TEaaS' : 'Industrial'} scoring rubric`, maxPoints: 100, rulesText: JSON.stringify(rubric) },
        });
        const affected = await tx.lead.findMany({ where: { leadType, deletedAt: null }, select: { id: true }, orderBy: { id: 'asc' } });
        for (const lead of affected) {
          if (leadType === 'INDUSTRIAL') await this.rescoreIndustrialWithinTx(tx, lead.id, rubric, row.updatedAt.toISOString());
          else await this.rescoreTeaasWithinTx(tx, lead.id, rubric, row.updatedAt.toISOString());
        }
        await tx.auditEvent.create({ data: {
          actorId: actor.id,
          action: 'SCORING_CONFIGURATION_UPDATED',
          entityType: 'ScoringParameter',
          entityId: row.id,
          details: { leadType, previous, updated: rubric, affectedLeadCount: affected.length, outcome: 'COMPLETED' } as Prisma.InputJsonValue,
        } });
        return { leadType, configuration: rubric, updatedAt: row.updatedAt.toISOString(), leadsRescored: affected.length, outcome: 'COMPLETED' as const };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10_000, timeout: 120_000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') throw new ConflictException('A concurrent scoring update conflicted with this request. Reload and retry.');
      throw error;
    }
  }

  async listPricingParameters() {
    return this.prisma.pricingParameter.findMany({ orderBy: { effectiveFrom: 'desc' } });
  }

  async getCurrentPricingParameter() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return this.prisma.pricingParameter.findFirst({
      where: {
        effectiveFrom: { lte: today },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
      },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  async addPricingParameter(actor: AuthenticatedUser, dto: AddPricingParameterDto) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    const dateRange = parseEffectiveDateRange(dto.effectiveFrom, dto.effectiveTo);
    return this.prisma.$transaction(async (tx) => {
      const record = await tx.pricingParameter.create({
        data: {
          ...dateRange,
          lpgPricePerKg: dto.lpgPricePerKg,
          netOffPerKg: dto.netOffPerKg ?? 0,
          transportPerKg: dto.transportPerKg ?? 0,
          maintenancePercent: dto.maintenancePercent ?? 0,
          preHeatPerUnit: dto.preHeatPerUnit ?? 0,
          lpgCo2KgPerKg: dto.lpgCo2KgPerKg ?? 2.9816,
          reason: dto.reason?.trim() || null,
          createdBy: actor.id,
        },
      });
      await tx.auditEvent.create({ data: {
        actorId: actor.id,
        action: 'PRICING_PARAMETER_CREATED',
        entityType: 'PricingParameter',
        entityId: record.id,
        details: { effectiveFrom: dto.effectiveFrom, effectiveTo: dto.effectiveTo ?? null, changedFields: Object.keys(dto) },
      } });
      return record;
    });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async requireLead(id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, leadType: 'INDUSTRIAL', deletedAt: null } });
    if (!lead) throw new NotFoundException('Industrial lead not found.');
    return lead;
  }

  private async requireAnyLead(id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, deletedAt: null } });
    if (!lead) throw new NotFoundException('Lead not found.');
    return lead;
  }

  private async createFollowUp(tx: Prisma.TransactionClient, leadId: string, stage: LeadStage, _userId: string) {
    const param = await tx.followUpParameter.findUnique({ where: { leadType_stage: { leadType: 'INDUSTRIAL', stage } } });
    if (!param?.enabled || param.offsetDays == null) return;
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + param.offsetDays);
    dueAt.setHours(0, 0, 0, 0);
    await tx.leadFollowUp.create({ data: { leadId, dueAt, description: `Follow up after moving to ${STAGE_LABEL[stage]}` } });
  }

  private async runCalculation(leadId: string, _actorId: string, rubricOverride?: ScoreRubric, tx?: Prisma.TransactionClient, strict = false) {
    const db = tx ?? this.prisma;
    const lead = await db.lead.findFirst({
      where: { id: leadId },
      include: { industrial: true, contacts: true },
    });
    if (!lead) return null;
    const configState = rubricOverride ? { rubric: rubricOverride, updatedAt: null } : await this.readScoringRubric(db, 'INDUSTRIAL');
    const rubric = configState.rubric;
    const rubricVersion = configState.updatedAt?.toISOString() ?? 'confirmed-default';
    const persistScoreOnly = () => tx
      ? this.rescoreIndustrialWithinTx(tx, leadId, rubric, rubricVersion)
      : this.prisma.$transaction(client => this.rescoreIndustrialWithinTx(client, leadId, rubric, rubricVersion));
    if (!lead.industrial?.fuelId) {
      if (strict) throw new BadRequestException(`Industrial lead ${leadId} is missing its fuel configuration and could not be re-scored.`);
      return persistScoreOnly();
    }
    const ind = lead.industrial;

    const [fuel, pricing] = await Promise.all([
      db.fuel.findUnique({ where: { id: ind.fuelId! } }),
      db.pricingParameter.findFirst({ where: { effectiveFrom: { lte: new Date() }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }] }, orderBy: { effectiveFrom: 'desc' } }),
    ]);
    if (!fuel || !pricing) {
      if (strict) throw new BadRequestException(`Industrial lead ${leadId} cannot be re-scored because fuel or current Price Basis data is missing.`);
      return persistScoreOnly();
    }

    const workingDays = ind.workingDays ?? 26;
    const fuelFit = deriveFuelFit({ name: fuel.name, group: fuel.group });
    const contactQuality = deriveContactQuality(lead.contacts);
    const hasMobile = lead.contacts.some(c => !!c.phone);
    const hasEmail = lead.contacts.some(c => !!c.email);

    // Transport per unit of current fuel = transportPerKg (LPG) × kg LPG per unit of current fuel
    const kgFactor = fuel.kgLpgPerUnit ? parseFloat(fuel.kgLpgPerUnit.toString()) : null;
    const transportPerKg = parseFloat(pricing.transportPerKg.toString());
    const transportPerUnit = kgFactor ? (transportPerKg * kgFactor).toFixed(8) : '0';

    // combustionEfficiency in DB is stored as a ratio (0-1); calc expects percentage (0-100)
    const combustionEffPct = fuel.combustionEfficiency
      ? (parseFloat(fuel.combustionEfficiency.toString()) * 100).toFixed(4)
      : null;

    let estimate;
    try {
      estimate = calculateIndustrialEstimate({
        dailyMin: ind.dailyMin?.toString() ?? null,
        dailyMax: ind.dailyMax?.toString() ?? null,
        monthlyQuantity: ind.monthlyQuantity?.toString() ?? null,
        hoursPerDay: ind.hoursPerDay?.toString() ?? null,
        workingDaysPerMonth: workingDays,
        currentFuelPrice: ind.currentFuelPrice?.toString() ?? null,
        benchmarkFuelPrice: '0',
        kgLpgPerUnit: fuel.kgLpgPerUnit?.toString() ?? null,
        ncvKcalPerUnit: fuel.ncvKcalPerUnit?.toString() ?? null,
        combustionEfficiencyPercent: combustionEffPct,
        co2KgPerUnit: fuel.co2KgPerUnit?.toString() ?? null,
        lpgPricePerKg: pricing.lpgPricePerKg.toString(),
        netOffPerKg: pricing.netOffPerKg.toString(),
        transportPerUnit,
        maintenancePercent: pricing.maintenancePercent.toString(),
        preHeatPerUnit: pricing.preHeatPerUnit.toString(),
        lpgCo2KgPerKg: pricing.lpgCo2KgPerKg.toString(),
      });
    } catch (error) {
      if (strict) throw new BadRequestException(`Industrial lead ${leadId} calculation failed: ${error instanceof Error ? error.message : 'unknown calculation error'}`);
      return persistScoreOnly();
    }

    const scored = scoreIndustrialLead({
      lpgKgPerMonth: estimate.lpgKgPerMonth ?? null,
      savingPerMonth: estimate.savingPerMonth ?? null,
      fuelFit,
      contactQuality,
      hasMobile,
      hasEmail,
      stage: toScoredStage(lead.stage),
    }, rubric);

    const persist = async (client: Prisma.TransactionClient) => {
      const calc = await client.leadCalculation.create({
        data: {
          leadId,
          fuelKgPerHour: estimate.lpgKgPerHour,
          fuelKgPerDay: estimate.lpgKgPerDay,
          fuelKgPerMonth: estimate.lpgKgPerMonth,
          savingPerHour: estimate.savingPerHour,
          savingPerDay: estimate.savingPerDay,
          savingPerMonth: estimate.savingPerMonth,
          savingPerYear: estimate.savingPerYear,
          savingPercent: estimate.savingPercent,
          co2KgPerMonth: estimate.co2AvoidedKgPerMonth,
          score: scored.total,
          priority: scored.priority,
          priceBasisSnapshot: {
            lpgPricePerKg: pricing.lpgPricePerKg.toString(),
            netOffPerKg: pricing.netOffPerKg.toString(),
            effectiveFrom: pricing.effectiveFrom.toISOString(),
          } as Prisma.InputJsonValue,
          scoreBreakdown: { ...scored.breakdown, scoringRubricVersion: rubricVersion } as unknown as Prisma.InputJsonValue,
        },
      });
      await client.leadActivity.create({
        data: {
          leadId,
          kind: 'CALCULATED',
          summary: `Score: ${scored.total} (${scored.priority}), Saving: ₹${estimate.savingPerMonth ?? 'N/A'}/mo`,
        },
      });
      return calc;
    };
    return tx ? persist(tx) : this.prisma.$transaction(persist);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ─── Retail Leads ─────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  private readonly RETAIL_STAGE_LABEL: Record<LeadStage, string> = {
    NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
    PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold',
    WON: 'Supplying', // For retail, Won is displayed as "Supplying"
    LOST: 'Lost',
  };

  private isAdmin(actor: AuthenticatedUser) { return actor.role.key === 'ADMIN'; }

  private async requireLeadScope(actor: AuthenticatedUser, id: string) {
    if (this.isAdmin(actor)) return;
    const ownerIds = actor.role.key === 'MANAGER'
      ? [actor.id, ...(await this.prisma.user.findMany({ where: { managerId: actor.id, status: 'ACTIVE' }, select: { id: true } })).map(user => user.id)]
      : [actor.id];
    const visible = await this.prisma.lead.findFirst({
      where: { id, deletedAt: null, ownerId: { in: ownerIds } },
      select: { id: true },
    });
    if (!visible) throw new NotFoundException('Lead not found.');
  }

  async listRetail(actor: AuthenticatedUser, query: ListRetailLeadsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.LeadWhereInput = {
      leadType: 'RETAIL',
      deletedAt: null,
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.search?.trim() ? {
        OR: [
          { companyName: { contains: query.search.trim() } },
          { city: { contains: query.search.trim() } },
          { contacts: { some: { name: { contains: query.search.trim() } } } },
        ],
      } : {}),
    };
    if (!this.isAdmin(actor)) {
      if (actor.role.key === 'MANAGER') {
        const reports = await this.prisma.user.findMany({ where: { managerId: actor.id, status: 'ACTIVE' }, select: { id: true } });
        where.ownerId = { in: [actor.id, ...reports.map((user) => user.id)] };
      } else where.ownerId = actor.id;
    }

    const [total, rows] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where, skip, take: limit,
        orderBy: query.sortBy === 'company'
          ? { companyName: (query.sortOrder ?? 'asc') as Prisma.SortOrder }
          : { createdAt: (query.sortOrder ?? 'desc') as Prisma.SortOrder },
        include: {
          owner: { select: { id: true, displayName: true } },
          contacts: { where: { isPrimary: true }, take: 1 },
          retail: { include: { cylinders: true } },
          calculations: { orderBy: { calculatedAt: 'desc' }, take: 1 },
          followUps: { where: { completedAt: null }, orderBy: { dueAt: 'asc' }, take: 1 },
        },
      }),
    ]);

    const isAdmin = this.isAdmin(actor);
    const priorityFilter = query.priority;
    const items = rows.map(lead => {
      const calc = lead.calculations[0] ?? null;
      const followUp = lead.followUps[0] ?? null;
      const contact = lead.contacts[0] ?? null;
      if (priorityFilter && calc?.priority !== priorityFilter) return null;
      const totalQty = lead.retail?.cylinders.reduce(
        (s, c) => s + parseFloat(c.quantityPerMonth.toString()), 0,
      ) ?? null;
      return {
        id: lead.id,
        companyName: lead.companyName,
        city: lead.city,
        state: lead.state,
        stage: lead.stage,
        stageLabel: this.RETAIL_STAGE_LABEL[lead.stage],
        source: lead.source,
        owner: lead.owner,
        primaryContact: contact ? { name: contact.name, phone: contact.phone } : null,
        businessType: lead.retail?.businessType ?? null,
        vendorName: lead.retail?.vendorName ?? null,
        cylindersPerMonth: totalQty,
        dealValuePerYear: calc ? (parseFloat(lead.retail?.dealValue?.toString() ?? '0') * 12).toFixed(4) : null,
        score: calc?.score ?? null,
        priority: calc?.priority ?? null,
        ...(isAdmin ? { marginPerMonth: calc?.retailMarginAmount ?? null } : {}),
        followUpDue: followUp?.dueAt ?? null,
        createdAt: lead.createdAt,
        updatedAt: lead.updatedAt,
      };
    }).filter(Boolean);

    return { data: items, total: priorityFilter ? items.length : total, page, limit };
  }

  async createRetail(actor: AuthenticatedUser, dto: CreateRetailLeadDto) {
    const leadId = await this.prisma.$transaction(async tx => {
      const created = await tx.lead.create({
        data: {
          leadType: 'RETAIL',
          companyName: dto.companyName.trim(),
          city: dto.city?.trim() || null,
          state: dto.state?.trim() || null,
          address: dto.address?.trim() || null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          source: dto.source?.trim() || null,
          remarks: dto.remarks?.trim() || null,
          ownerId: dto.ownerId || actor.id,
          retail: {
            create: {
              businessType: dto.businessType?.trim() || null,
              vendorName: dto.vendorName?.trim() || null,
              cylinders: dto.cylinders?.length
                ? {
                    create: dto.cylinders.map(c => ({
                      cylinderType: c.cylinderType.trim(),
                      brand: c.brand?.trim() || null,
                      quantityPerMonth: c.quantityPerMonth,
                      priceIncludingGst: c.priceIncludingGst ?? 0,
                      discount: c.discount ?? 0,
                      ourPrice: c.ourPrice ?? null,
                      discountWeOffer: c.discountWeOffer ?? null,
                    })),
                  }
                : undefined,
            },
          },
        },
      });
      if (dto.contacts?.length) {
        await tx.leadContact.createMany({
          data: dto.contacts.map(c => ({
            leadId: created.id,
            name: c.name.trim(),
            designation: c.designation?.trim() || null,
            phone: c.phone?.trim() || null,
            email: c.email?.trim() || null,
            isPrimary: c.isPrimary ?? false,
          })),
        });
      }
      await tx.leadStageHistory.create({ data: { leadId: created.id, toStage: 'NEW', changedBy: actor.id } });
      await this.createRetailFollowUp(tx, created.id, 'NEW');
      await tx.leadActivity.create({ data: { leadId: created.id, kind: 'LEAD_CREATED', summary: `Lead created by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RETAIL_LEAD_CREATED', entityType: 'Lead', entityId: created.id, details: { companyName: created.companyName } } });
      return created.id;
    });

    await this.runRetailCalculation(leadId);
    return this.findOneRetail(actor, leadId);
  }

  async findOneRetail(actor: AuthenticatedUser, id: string) {
    await this.requireLeadScope(actor, id);
    const lead = await this.findOneRetailRaw(id);
    if (!this.isAdmin(actor)) {
      // Strip Admin-only margin from retail sub-record and calculations
      if (lead.retail) {
        (lead.retail as Record<string, unknown>).marginAmount = undefined;
      }
      lead.calculations.forEach((c: Record<string, unknown>) => { c.retailMarginAmount = undefined; });
    }
    return lead;
  }

  private async findOneRetailRaw(id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, leadType: 'RETAIL', deletedAt: null },
      include: {
        owner: { select: { id: true, displayName: true, email: true } },
        contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        retail: { include: { cylinders: { orderBy: { id: 'asc' } } } },
        calculations: { orderBy: { calculatedAt: 'desc' }, take: 5 },
        followUps: { orderBy: { dueAt: 'asc' } },
        stages: { orderBy: { changedAt: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' }, take: 20 },
        activities: { orderBy: { createdAt: 'desc' }, take: 30 },
      },
    });
    if (!lead) throw new NotFoundException('Retail lead not found.');
    return lead;
  }

  async updateRetail(actor: AuthenticatedUser, id: string, dto: UpdateRetailLeadDto) {
    await this.requireRetailLead(id);
    await this.prisma.$transaction(async tx => {
      const leadData: Prisma.LeadUpdateInput = {};
      if (dto.companyName !== undefined) leadData.companyName = dto.companyName.trim();
      if (dto.city !== undefined) leadData.city = dto.city?.trim() || null;
      if (dto.state !== undefined) leadData.state = dto.state?.trim() || null;
      if (dto.address !== undefined) leadData.address = dto.address?.trim() || null;
      if (dto.latitude !== undefined) leadData.latitude = dto.latitude;
      if (dto.longitude !== undefined) leadData.longitude = dto.longitude;
      if (dto.source !== undefined) leadData.source = dto.source?.trim() || null;
      if (dto.remarks !== undefined) leadData.remarks = dto.remarks?.trim() || null;
      if (dto.ownerId !== undefined) {
        leadData.owner = dto.ownerId ? { connect: { id: dto.ownerId } } : { disconnect: true };
      }

      const retailData: Prisma.RetailLeadUpdateInput = {};
      if (dto.businessType !== undefined) retailData.businessType = dto.businessType?.trim() || null;
      if (dto.vendorName !== undefined) retailData.vendorName = dto.vendorName?.trim() || null;

      await tx.lead.update({ where: { id }, data: { ...leadData, retail: { update: retailData } } });

      if (dto.cylinders !== undefined) {
        const retail = await tx.retailLead.findUnique({ where: { leadId: id } });
        if (retail) {
          await tx.retailCylinderLine.deleteMany({ where: { retailLeadId: retail.id } });
          if (dto.cylinders.length) {
            await tx.retailCylinderLine.createMany({
              data: dto.cylinders.map(c => ({
                retailLeadId: retail.id,
                cylinderType: c.cylinderType.trim(),
                brand: c.brand?.trim() || null,
                quantityPerMonth: c.quantityPerMonth,
                priceIncludingGst: c.priceIncludingGst ?? 0,
                discount: c.discount ?? 0,
                ourPrice: c.ourPrice ?? null,
                discountWeOffer: c.discountWeOffer ?? null,
              })),
            });
          }
        }
      }

      if (dto.contacts !== undefined) {
        await tx.leadContact.deleteMany({ where: { leadId: id } });
        if (dto.contacts.length) {
          await tx.leadContact.createMany({
            data: dto.contacts.map(c => ({
              leadId: id,
              name: c.name.trim(),
              designation: c.designation?.trim() || null,
              phone: c.phone?.trim() || null,
              email: c.email?.trim() || null,
              isPrimary: c.isPrimary ?? false,
            })),
          });
        }
      }

      await tx.leadActivity.create({ data: { leadId: id, kind: 'LEAD_UPDATED', summary: `Lead updated by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RETAIL_LEAD_UPDATED', entityType: 'Lead', entityId: id, details: { changedFields: Object.keys(dto) } } });
    });

    await this.runRetailCalculation(id);
    return this.findOneRetail(actor, id);
  }

  async removeRetail(actor: AuthenticatedUser, id: string) {
    await this.requireLeadScope(actor, id);
    await this.requireRetailLead(id);
    await this.prisma.$transaction(async tx => {
      const deletedAt = new Date();
      await tx.lead.update({ where: { id }, data: { deletedAt } });
      await tx.trashEntry.upsert({ where: { entityType_entityId: { entityType: 'Lead', entityId: id } }, create: { entityType: 'Lead', entityId: id, deletedById: actor.id, deletedAt, expiresAt: null }, update: { deletedById: actor.id, deletedAt, expiresAt: null, restoredAt: null } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RETAIL_LEAD_DELETED', entityType: 'Lead', entityId: id, details: {} } });
    });
    return { success: true };
  }

  async changeRetailStage(actor: AuthenticatedUser, id: string, dto: StageChangeDto) {
    const lead = await this.requireRetailLead(id);
    if (lead.stage === dto.stage) throw new BadRequestException(`Lead is already in stage ${this.RETAIL_STAGE_LABEL[dto.stage]}.`);

    await this.prisma.$transaction(async tx => {
      await tx.lead.update({ where: { id }, data: { stage: dto.stage } });
      await tx.leadStageHistory.create({ data: { leadId: id, fromStage: lead.stage, toStage: dto.stage, changedBy: actor.id } });
      if (dto.note?.trim()) {
        await tx.leadNote.create({ data: { leadId: id, body: dto.note.trim(), createdBy: actor.id, visibility: 'TEAM' } });
      }
      await this.createRetailFollowUp(tx, id, dto.stage);
      await tx.leadActivity.create({ data: { leadId: id, kind: 'STAGE_CHANGED', summary: `Stage changed from ${this.RETAIL_STAGE_LABEL[lead.stage]} to ${this.RETAIL_STAGE_LABEL[dto.stage]} by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RETAIL_LEAD_STAGE_CHANGED', entityType: 'Lead', entityId: id, details: { from: lead.stage, to: dto.stage } } });
    });

    await this.runRetailCalculation(id);
    return this.findOneRetail(actor, id);
  }

  async triggerRetailCalculation(actor: AuthenticatedUser, id: string) {
    await this.requireRetailLead(id);
    const result = await this.runRetailCalculation(id);
    if (!result) throw new BadRequestException('Not enough data to calculate. Add cylinder lines and ensure Admin retail price list is configured.');
    return result;
  }

  // ─── Retail helpers ───────────────────────────────────────────────────────

  private async requireRetailLead(id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, leadType: 'RETAIL', deletedAt: null } });
    if (!lead) throw new NotFoundException('Retail lead not found.');
    return lead;
  }

  private async createRetailFollowUp(tx: Prisma.TransactionClient, leadId: string, stage: LeadStage) {
    const param = await tx.followUpParameter.findUnique({ where: { leadType_stage: { leadType: 'RETAIL', stage } } });
    if (!param?.enabled || param.offsetDays == null) return;
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + param.offsetDays);
    dueAt.setHours(0, 0, 0, 0);
    await tx.leadFollowUp.create({ data: { leadId, dueAt, description: `Follow up after moving to ${this.RETAIL_STAGE_LABEL[stage]}` } });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ─── TEaaS Leads ───────────────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  private readonly TEAAS_STAGE_LABEL: Record<LeadStage, string> = {
    NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
    PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold',
    WON: 'Active', LOST: 'Lost',
  };

  async listTeaas(query: ListTeaasLeadsDto, actor: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.LeadWhereInput = {
      leadType: 'TEAAS',
      deletedAt: null,
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.search?.trim() ? {
        OR: [
          { companyName: { contains: query.search.trim() } },
          { city: { contains: query.search.trim() } },
          { contacts: { some: { name: { contains: query.search.trim() } } } },
        ],
      } : {}),
    };
    if (!this.isAdmin(actor)) {
      if (actor.role.key === 'MANAGER') {
        const reports = await this.prisma.user.findMany({ where: { managerId: actor.id, status: 'ACTIVE' }, select: { id: true } });
        where.ownerId = { in: [actor.id, ...reports.map((user) => user.id)] };
      } else where.ownerId = actor.id;
    }

    const [total, rows] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where, skip, take: limit,
        orderBy: query.sortBy === 'company'
          ? { companyName: (query.sortOrder ?? 'asc') as Prisma.SortOrder }
          : { createdAt: (query.sortOrder ?? 'desc') as Prisma.SortOrder },
        include: {
          owner: { select: { id: true, displayName: true } },
          contacts: { where: { isPrimary: true }, take: 1 },
          teaas: { include: { industryType: { select: { id: true, name: true } } } },
          calculations: { orderBy: { calculatedAt: 'desc' }, take: 1 },
          followUps: { where: { completedAt: null }, orderBy: { dueAt: 'asc' }, take: 1 },
        },
      }),
    ]);

    const priorityFilter = query.priority;
    const items = rows.map(lead => {
      const calc = lead.calculations[0] ?? null;
      const followUp = lead.followUps[0] ?? null;
      const contact = lead.contacts[0] ?? null;
      if (priorityFilter && calc?.priority !== priorityFilter) return null;
      const teaas = lead.teaas;
      const equipLines: TeaasEquipmentLine[] = Array.isArray(teaas?.equipmentJson) ? teaas.equipmentJson as unknown as TeaasEquipmentLine[] : [];
      const gcalMo = equipLines.reduce((s, eq) => {
        const kcalRate = eq.type === 'Boiler' ? (eq.steam ?? 0) * 600 : (eq.kcal ?? 0);
        return s + (kcalRate * eq.hrsPerDay * eq.dpm) / 1_000_000;
      }, 0);
      return {
        id: lead.id,
        companyName: lead.companyName,
        city: lead.city,
        state: lead.state,
        stage: lead.stage,
        stageLabel: this.TEAAS_STAGE_LABEL[lead.stage],
        source: lead.source,
        owner: lead.owner,
        primaryContact: contact ? { name: contact.name, phone: contact.phone } : null,
        industryType: teaas?.industryType ?? null,
        equipmentCount: equipLines.length,
        gcalPerMonth: gcalMo > 0 ? gcalMo.toFixed(4) : null,
        currentFuelType: teaas?.currentFuelType ?? null,
        tariffSteam: teaas?.tariffSteam ?? null,
        tariffKcal: teaas?.tariffKcal ?? null,
        score: calc?.score ?? null,
        priority: calc?.priority ?? null,
        savingPerMonth: calc?.savingPerMonth ?? null,
        followUpDue: followUp?.dueAt ?? null,
        createdAt: lead.createdAt,
        updatedAt: lead.updatedAt,
      };
    }).filter(Boolean);

    return { data: items, total: priorityFilter ? items.length : total, page, limit };
  }

  async createTeaas(actor: AuthenticatedUser, dto: CreateTeaasLeadDto) {
    const leadId = await this.prisma.$transaction(async tx => {
      const created = await tx.lead.create({
        data: {
          leadType: 'TEAAS',
          companyName: dto.companyName.trim(),
          city: dto.city?.trim() || null,
          state: dto.state?.trim() || null,
          address: dto.address?.trim() || null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          source: dto.source?.trim() || null,
          remarks: dto.remarks?.trim() || null,
          ownerId: dto.ownerId || actor.id,
          teaas: {
            create: {
              industryTypeId: dto.industryTypeId || null,
              equipmentJson: (dto.equipment as unknown as Prisma.InputJsonValue) ?? Prisma.JsonNull,
              currentFuelType: dto.currentFuelType?.trim() || null,
              currentFuelQty: dto.currentFuelQty ?? null,
              currentFuelUnit: dto.currentFuelUnit?.trim() || null,
              currentFuelPrice: dto.currentFuelPrice ?? null,
              currentFuelBill: dto.currentFuelBill ?? null,
              tariffSteam: dto.tariffSteam ?? null,
              tariffKcal: dto.tariffKcal ?? null,
              suppliesGas: dto.suppliesGas ?? true,
              suppliesBio: dto.suppliesBio ?? false,
              bioType: dto.bioType?.trim() || null,
              tenureMonths: dto.tenureMonths ?? null,
            },
          },
        },
      });
      if (dto.contacts?.length) {
        await tx.leadContact.createMany({
          data: dto.contacts.map(c => ({
            leadId: created.id,
            name: c.name.trim(),
            designation: c.designation?.trim() || null,
            phone: c.phone?.trim() || null,
            email: c.email?.trim() || null,
            isPrimary: c.isPrimary ?? false,
          })),
        });
      }
      await tx.leadStageHistory.create({ data: { leadId: created.id, toStage: 'NEW', changedBy: actor.id } });
      await this.createTeaasFollowUp(tx, created.id, 'NEW');
      await tx.leadActivity.create({ data: { leadId: created.id, kind: 'LEAD_CREATED', summary: `Lead created by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'TEAAS_LEAD_CREATED', entityType: 'Lead', entityId: created.id, details: { companyName: created.companyName } } });
      return created.id;
    });

    await this.runTeaasCalculation(leadId);
    return this.findOneTeaas(leadId);
  }

  async findOneTeaas(id: string, actor?: AuthenticatedUser) {
    if (actor) await this.requireLeadScope(actor, id);
    const lead = await this.prisma.lead.findFirst({
      where: { id, leadType: 'TEAAS', deletedAt: null },
      include: {
        owner: { select: { id: true, displayName: true, email: true } },
        contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        teaas: { include: { industryType: { select: { id: true, name: true } } } },
        calculations: { orderBy: { calculatedAt: 'desc' }, take: 5 },
        followUps: { orderBy: { dueAt: 'asc' } },
        stages: { orderBy: { changedAt: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' }, take: 20 },
        activities: { orderBy: { createdAt: 'desc' }, take: 30 },
      },
    });
    if (!lead) throw new NotFoundException('TEaaS lead not found.');
    return lead;
  }

  async updateTeaas(actor: AuthenticatedUser, id: string, dto: UpdateTeaasLeadDto) {
    await this.requireTeaasLead(id);
    await this.prisma.$transaction(async tx => {
      const leadData: Prisma.LeadUpdateInput = {};
      if (dto.companyName !== undefined) leadData.companyName = dto.companyName.trim();
      if (dto.city !== undefined) leadData.city = dto.city?.trim() || null;
      if (dto.state !== undefined) leadData.state = dto.state?.trim() || null;
      if (dto.address !== undefined) leadData.address = dto.address?.trim() || null;
      if (dto.latitude !== undefined) leadData.latitude = dto.latitude;
      if (dto.longitude !== undefined) leadData.longitude = dto.longitude;
      if (dto.source !== undefined) leadData.source = dto.source?.trim() || null;
      if (dto.remarks !== undefined) leadData.remarks = dto.remarks?.trim() || null;
      if (dto.ownerId !== undefined) {
        leadData.owner = dto.ownerId ? { connect: { id: dto.ownerId } } : { disconnect: true };
      }

      const teaasData: Prisma.TeaasLeadUpdateInput = {};
      if (dto.industryTypeId !== undefined) teaasData.industryType = dto.industryTypeId ? { connect: { id: dto.industryTypeId } } : { disconnect: true };
      if (dto.equipment !== undefined) teaasData.equipmentJson = (dto.equipment as unknown as Prisma.InputJsonValue) ?? Prisma.JsonNull;
      if (dto.currentFuelType !== undefined) teaasData.currentFuelType = dto.currentFuelType?.trim() || null;
      if (dto.currentFuelQty !== undefined) teaasData.currentFuelQty = dto.currentFuelQty;
      if (dto.currentFuelUnit !== undefined) teaasData.currentFuelUnit = dto.currentFuelUnit?.trim() || null;
      if (dto.currentFuelPrice !== undefined) teaasData.currentFuelPrice = dto.currentFuelPrice;
      if (dto.currentFuelBill !== undefined) teaasData.currentFuelBill = dto.currentFuelBill;
      if (dto.tariffSteam !== undefined) teaasData.tariffSteam = dto.tariffSteam;
      if (dto.tariffKcal !== undefined) teaasData.tariffKcal = dto.tariffKcal;
      if (dto.suppliesGas !== undefined) teaasData.suppliesGas = dto.suppliesGas;
      if (dto.suppliesBio !== undefined) teaasData.suppliesBio = dto.suppliesBio;
      if (dto.bioType !== undefined) teaasData.bioType = dto.bioType?.trim() || null;
      if (dto.tenureMonths !== undefined) teaasData.tenureMonths = dto.tenureMonths;

      await tx.lead.update({ where: { id }, data: { ...leadData, teaas: { update: teaasData } } });

      if (dto.contacts !== undefined) {
        await tx.leadContact.deleteMany({ where: { leadId: id } });
        if (dto.contacts.length) {
          await tx.leadContact.createMany({
            data: dto.contacts.map(c => ({
              leadId: id,
              name: c.name.trim(),
              designation: c.designation?.trim() || null,
              phone: c.phone?.trim() || null,
              email: c.email?.trim() || null,
              isPrimary: c.isPrimary ?? false,
            })),
          });
        }
      }
      await tx.leadActivity.create({ data: { leadId: id, kind: 'LEAD_UPDATED', summary: `Lead updated by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'TEAAS_LEAD_UPDATED', entityType: 'Lead', entityId: id, details: { changedFields: Object.keys(dto) } } });
    });

    await this.runTeaasCalculation(id);
    return this.findOneTeaas(id);
  }

  async removeTeaas(actor: AuthenticatedUser, id: string) {
    await this.requireLeadScope(actor, id);
    await this.requireTeaasLead(id);
    await this.prisma.$transaction(async tx => {
      const deletedAt = new Date();
      await tx.lead.update({ where: { id }, data: { deletedAt } });
      await tx.trashEntry.upsert({ where: { entityType_entityId: { entityType: 'Lead', entityId: id } }, create: { entityType: 'Lead', entityId: id, deletedById: actor.id, deletedAt, expiresAt: null }, update: { deletedById: actor.id, deletedAt, expiresAt: null, restoredAt: null } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'TEAAS_LEAD_DELETED', entityType: 'Lead', entityId: id, details: {} } });
    });
    return { success: true };
  }

  async changeTeaasStage(actor: AuthenticatedUser, id: string, dto: StageChangeDto) {
    const lead = await this.requireTeaasLead(id);
    if (lead.stage === dto.stage) throw new BadRequestException(`Lead is already in stage ${this.TEAAS_STAGE_LABEL[dto.stage]}.`);

    await this.prisma.$transaction(async tx => {
      await tx.lead.update({ where: { id }, data: { stage: dto.stage } });
      await tx.leadStageHistory.create({ data: { leadId: id, fromStage: lead.stage, toStage: dto.stage, changedBy: actor.id } });
      if (dto.note?.trim()) {
        await tx.leadNote.create({ data: { leadId: id, body: dto.note.trim(), createdBy: actor.id, visibility: 'TEAM' } });
      }
      await this.createTeaasFollowUp(tx, id, dto.stage);
      await tx.leadActivity.create({ data: { leadId: id, kind: 'STAGE_CHANGED', summary: `Stage changed from ${this.TEAAS_STAGE_LABEL[lead.stage]} to ${this.TEAAS_STAGE_LABEL[dto.stage]} by ${actor.displayName}` } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'TEAAS_LEAD_STAGE_CHANGED', entityType: 'Lead', entityId: id, details: { from: lead.stage, to: dto.stage } } });
    });

    await this.runTeaasCalculation(id);
    return this.findOneTeaas(id);
  }

  async triggerTeaasCalculation(actor: AuthenticatedUser, id: string) {
    await this.requireTeaasLead(id);
    const result = await this.runTeaasCalculation(id);
    if (!result) throw new BadRequestException('Not enough data to calculate. Add equipment lines and ensure tariff rates are configured.');
    return result;
  }

  // ─── TEaaS helpers ────────────────────────────────────────────────────────

  private async requireTeaasLead(id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, leadType: 'TEAAS', deletedAt: null } });
    if (!lead) throw new NotFoundException('TEaaS lead not found.');
    return lead;
  }

  private async createTeaasFollowUp(tx: Prisma.TransactionClient, leadId: string, stage: LeadStage) {
    const param = await tx.followUpParameter.findUnique({ where: { leadType_stage: { leadType: 'TEAAS', stage } } });
    if (!param?.enabled || param.offsetDays == null) return;
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + param.offsetDays);
    dueAt.setHours(0, 0, 0, 0);
    await tx.leadFollowUp.create({ data: { leadId, dueAt, description: `Follow up after moving to ${this.TEAAS_STAGE_LABEL[stage]}` } });
  }

  private async runTeaasCalculation(leadId: string, rubricOverride?: ScoreRubric, tx?: Prisma.TransactionClient, strict = false) {
    const db = tx ?? this.prisma;
    const lead = await db.lead.findFirst({
      where: { id: leadId },
      include: { teaas: true, contacts: true },
    });
    if (!lead?.teaas) {
      if (strict) throw new BadRequestException(`TEaaS lead ${leadId} is missing its TEaaS details and could not be re-scored.`);
      return null;
    }
    const teaas = lead.teaas;

    const equipLines: TeaasEquipmentLine[] = Array.isArray(teaas.equipmentJson)
      ? (teaas.equipmentJson as unknown as TeaasEquipmentLine[])
      : [];
    const configState = rubricOverride ? { rubric: rubricOverride, updatedAt: null } : await this.readScoringRubric(db, 'TEAAS');
    const rubric = configState.rubric;
    const rubricVersion = configState.updatedAt?.toISOString() ?? 'confirmed-default';

    const contactQuality = deriveContactQuality(lead.contacts);
    const hasMobile = lead.contacts.some(c => !!c.phone);
    const hasEmail = lead.contacts.some(c => !!c.email);

    let estimate;
    try {
      estimate = calculateTeaasLead({
        equipment: equipLines,
        currentFuelCost: teaas.currentFuelBill ? parseFloat(teaas.currentFuelBill.toString()) : null,
        tariffSteam: teaas.tariffSteam ? parseFloat(teaas.tariffSteam.toString()) : null,
        tariffKcal: teaas.tariffKcal ? parseFloat(teaas.tariffKcal.toString()) : null,
        stage: toScoredStage(lead.stage),
        currentFuelName: teaas.currentFuelType,
        contactQuality,
        hasMobile,
        hasEmail,
        scoringRubric: rubric,
      });
    } catch (error) {
      if (strict) throw new BadRequestException(`TEaaS lead ${leadId} calculation failed: ${error instanceof Error ? error.message : 'unknown calculation error'}`);
      return tx
        ? this.rescoreTeaasWithinTx(tx, leadId, rubric, rubricVersion)
        : this.prisma.$transaction(client => this.rescoreTeaasWithinTx(client, leadId, rubric, rubricVersion));
    }

    const persist = async (client: Prisma.TransactionClient) => {
      await client.teaasLead.update({
        where: { leadId },
        data: { estimateJson: estimate as unknown as Prisma.InputJsonValue },
      });
      const calc = await client.leadCalculation.create({
        data: {
          leadId,
          savingPerMonth: estimate.savingPerMonth,
          score: estimate.score,
          priority: estimate.priority,
          scoreBreakdown: { ...estimate.scoreBreakdown, scoringRubricVersion: rubricVersion } as unknown as Prisma.InputJsonValue,
          priceBasisSnapshot: {
            gcalPerMonth: estimate.gcalPerMonth,
            steamTonnesPerMonth: estimate.steamTonnesPerMonth,
            tariffSteam: teaas.tariffSteam?.toString() ?? null,
            tariffKcal: teaas.tariffKcal?.toString() ?? null,
          } as Prisma.InputJsonValue,
        },
      });
      await client.leadActivity.create({
        data: {
          leadId,
          kind: 'CALCULATED',
          summary: `Score: ${estimate.score} (${estimate.priority}), Saving: ₹${estimate.savingPerMonth ?? 'N/A'}/mo`,
        },
      });
      return calc;
    };
    return tx ? persist(tx) : this.prisma.$transaction(persist);
  }

  // ─── Industry types (TEaaS master) ────────────────────────────────────────

  async listIndustryTypes() {
    return this.prisma.industryType.findMany({ where: { active: true }, orderBy: { name: 'asc' } });
  }

  private async runRetailCalculation(leadId: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId },
      include: { retail: { include: { cylinders: true } } },
    });
    if (!lead?.retail?.cylinders.length) return null;

    // Get current retail price list (most recent active entry per cylinderType)
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const priceRows = await this.prisma.retailPriceList.findMany({
      where: {
        effectiveFrom: { lte: today },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
        margin: { not: null },
      },
      orderBy: { effectiveFrom: 'desc' },
    });

    // Build price map: cylinderType → most-recent entry
    const priceMap: Record<string, RetailPriceEntry> = {};
    for (const row of priceRows) {
      if (!priceMap[row.cylinderType]) {
        priceMap[row.cylinderType] = {
          priceInclGst: row.priceInclGst.toString(),
          margin: row.margin!.toString(),
        };
      }
    }

    const lines: RetailCalcLine[] = lead.retail.cylinders.map(c => ({
      cylinderType: c.cylinderType,
      quantityPerMonth: c.quantityPerMonth.toString(),
      ourPrice: c.ourPrice?.toString() ?? null,
      discountWeOffer: c.discountWeOffer?.toString() ?? null,
    }));

    let estimate;
    try {
      estimate = calculateRetailLead(lines, priceMap);
    } catch {
      return null;
    }

    return this.prisma.$transaction(async tx => {
      // Update RetailLead aggregate fields
      await tx.retailLead.update({
        where: { leadId },
        data: {
          dealValue: parseFloat(estimate.dealValuePerMonth),
          marginAmount: parseFloat(estimate.marginPerMonth),
        },
      });

      const calc = await tx.leadCalculation.create({
        data: {
          leadId,
          score: estimate.score,
          priority: estimate.priority,
          retailMarginAmount: parseFloat(estimate.marginPerMonth),
          priceBasisSnapshot: {
            dealValuePerMonth: estimate.dealValuePerMonth,
            dealValuePerYear: estimate.dealValuePerYear,
            marginPerYear: estimate.marginPerYear,
            totalCylinders: estimate.totalCylinders,
            priceMapKeys: Object.keys(priceMap),
          } as Prisma.InputJsonValue,
          scoreBreakdown: { score: estimate.score, lines: estimate.lines } as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.leadActivity.create({
        data: {
          leadId,
          kind: 'CALCULATED',
          summary: `Score: ${estimate.score} (${estimate.priority}), Margin: ₹${estimate.marginPerMonth}/mo`,
        },
      });
      return calc;
    });
  }

  // ─── Follow-ups list ─────────────────────────────────────────────────────────
  async listFollowUps(
    opts: { status?: string; leadType?: string; ownerId?: string; page: number },
    actor: AuthenticatedUser,
  ) {
    const page = opts.page ?? 1;
    const limit = 20;
    const skip = (page - 1) * limit;

    const where: Prisma.LeadFollowUpWhereInput = {};
    if (opts.status === 'pending') where.completedAt = null;
    else if (opts.status === 'completed') where.completedAt = { not: null };
    else if (opts.status === 'overdue') {
      where.completedAt = null;
      where.dueAt = { lt: istDayBounds().from };
    } else if (opts.status === 'today') {
      const today = istDayBounds();
      where.completedAt = null;
      where.dueAt = { gte: today.from, lt: today.to };
    }

    const leadFilter: Prisma.LeadWhereInput = { deletedAt: null };
    if (opts.leadType) leadFilter.leadType = opts.leadType as LeadType;
    if (this.isAdmin(actor)) {
      if (opts.ownerId) leadFilter.ownerId = opts.ownerId;
    } else if (actor.role.key === 'MANAGER') {
      const reports = await this.prisma.user.findMany({
        where: { managerId: actor.id, status: 'ACTIVE' }, select: { id: true },
      });
      const teamIds = [actor.id, ...reports.map((user) => user.id)];
      if (opts.ownerId && !teamIds.includes(opts.ownerId)) return { data: [], total: 0, page, limit };
      leadFilter.ownerId = opts.ownerId ?? { in: teamIds };
    } else {
      leadFilter.ownerId = actor.id;
    }
    where.lead = leadFilter;

    const [data, total] = await Promise.all([
      this.prisma.leadFollowUp.findMany({
        where, skip, take: limit,
        orderBy: [{ completedAt: 'asc' }, { dueAt: 'asc' }],
        select: {
          id: true, dueAt: true, description: true, completedAt: true, leadId: true,
          lead: { select: { id: true, companyName: true, leadType: true, stage: true, ownerId: true, owner: { select: { displayName: true } } } },
          task: { select: { id: true, title: true, status: true } },
        },
      }),
      this.prisma.leadFollowUp.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  async completeFollowUp(followUpId: string, actor: AuthenticatedUser) {
    const fu = await this.prisma.leadFollowUp.findUnique({ where: { id: followUpId } });
    if (!fu) throw new NotFoundException('Follow-up not found');
    await this.requireLeadScope(actor, fu.leadId);
    if (fu.completedAt) return { ok: true };
    await this.prisma.leadFollowUp.update({ where: { id: followUpId }, data: { completedAt: new Date() } });
    if (fu.taskId) {
      await this.prisma.task.update({ where: { id: fu.taskId }, data: { status: 'COMPLETED' } });
    }
    return { ok: true };
  }
}
