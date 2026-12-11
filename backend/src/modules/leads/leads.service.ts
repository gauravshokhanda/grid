import { isCustom, requireAction } from '../auth/access-policy';
import { customLeadFilter, requireAssignment } from '../auth/record-policy';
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
  AddFuelPriceDto,
  AddPricingParameterDto,
  AddRetailPriceDto,
  CreateIndustrialLeadDto,
  CreateRetailLeadDto,
  CreateTeaasLeadDto,
  ListIndustrialLeadsDto,
  ListRetailLeadsDto,
  ListTeaasLeadsDto,
  StageChangeDto,
  UpdateIndustrialLeadDto,
  UpdateFuelPriceDto,
  UpdatePricingParameterDto,
  UpdateRetailPriceDto,
  UpdateScoringConfigurationDto,
  UpdateFollowUpParametersDto,
  UpdateRetailLeadDto,
  UpdateTeaasLeadDto,
} from './leads.dto';
import { parseEffectiveDateRange, resolveEffectiveRecord } from './pricing-date';
import { createLeadFollowUpIfDue, scheduleNextFollowUpTask } from './follow-up-scheduling';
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

export function scrubRetailMarginFields(value: Record<string, unknown>) {
  for (const key of Object.keys(value)) {
    if (/margin/i.test(key)) { delete value[key]; continue; }
    const nested = value[key];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) scrubRetailMarginFields(nested as Record<string, unknown>);
    else if (Array.isArray(nested)) nested.forEach(item => { if (item && typeof item === 'object' && !Array.isArray(item)) scrubRetailMarginFields(item as Record<string, unknown>); });
  }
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
    if (isCustom(actor)) {
      where.AND = [await customLeadFilter(this.prisma, actor)];
    } else if (!this.isAdmin(actor)) {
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
    requireAction(actor, 'INDUSTRIAL_LEADS', 'create');
    if (dto.ownerId) await requireAssignment(this.prisma, actor, 'INDUSTRIAL_LEADS', [dto.ownerId]);
    const leadId = await this.prisma.$transaction(async tx => {
      if (dto.plantTypeId) {
        const plant = await tx.plantType.findFirst({ where: { id: dto.plantTypeId, enabled: true }, select: { id: true } });
        if (!plant) throw new BadRequestException('Select an active plant type.');
      }
      if (dto.fuelId) {
        const fuel = await tx.fuel.findFirst({ where: { id: dto.fuelId, active: true }, select: { id: true } });
        if (!fuel) throw new BadRequestException('Select an active fuel.');
      }
      if (dto.equipmentJson !== undefined) {
        if (!dto.plantTypeId || !Array.isArray(dto.equipmentJson) || dto.equipmentJson.some(value => typeof value !== 'string')) throw new BadRequestException('Equipment must be selected from the active plant equipment list.');
        const selected = dto.equipmentJson as string[];
        if (new Set(selected).size !== selected.length) throw new BadRequestException('Duplicate equipment selection is not allowed.');
        const allowed = await tx.plantEquipmentMapping.findMany({ where: { plantTypeId: dto.plantTypeId, active: true, plantType: { enabled: true }, equipment: { active: true } }, select: { equipment: { select: { name: true } } } });
        const allowedNames = new Set(allowed.map(row => row.equipment.name));
        if (selected.some(name => !allowedNames.has(name))) throw new BadRequestException('Equipment selection does not match the selected plant type.');
      }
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
    await this.requireLeadScope(actor, id);
    requireAction(actor, 'INDUSTRIAL_LEADS', 'edit');
    if (dto.ownerId) await requireAssignment(this.prisma, actor, 'INDUSTRIAL_LEADS', [dto.ownerId]);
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
    requireAction(actor, 'INDUSTRIAL_LEADS', 'delete');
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
    requireAction(actor, 'INDUSTRIAL_LEADS', 'stage');
    await this.requireLeadScope(actor, id);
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
    requireAction(actor, 'INDUSTRIAL_LEADS', 'calculate');
    await this.requireLeadScope(actor, id);
    await this.requireLead(id);
    const result = await this.runCalculation(id, actor.id);
    if (!result) throw new BadRequestException('Not enough data to run calculation. Provide fuel, consumption data, and ensure LPG pricing is configured.');
    return result;
  }

  // ─── Notes ───────────────────────────────────────────────────────────────────

  async addNote(actor: AuthenticatedUser, id: string, dto: AddNoteDto) {
    await this.requireLeadScope(actor, id);
    const lead = await this.requireAnyLead(id);
    requireAction(actor, `${lead.leadType}_LEADS`, 'note');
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
    const rows = await this.prisma.leadActivity.findMany({ where: { leadId: id }, orderBy: { createdAt: 'desc' }, take: 50 });
    return actor && !this.isAdmin(actor) ? rows.map(row => /margin\s*:/i.test(row.summary) ? { ...row, summary: 'Retail calculation updated.' } : row) : rows;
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

  async getFollowUpParameters(actor: AuthenticatedUser) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const [rows, stages] = await Promise.all([
      this.prisma.followUpParameter.findMany({ orderBy: [{ leadType: 'asc' }, { stage: 'asc' }] }),
      Promise.resolve(Object.values(LeadStage)),
    ]);
    const byKey = new Map(rows.map(row => [`${row.leadType}:${row.stage}`, row]));
    return (Object.values(LeadType) as LeadType[]).flatMap(leadType => stages.map(stage => {
      const row = byKey.get(`${leadType}:${stage}`);
      return {
        id: row?.id ?? null,
        leadType,
        stage,
        offsetDays: row?.offsetDays ?? null,
        enabled: row?.enabled ?? false,
        updatedAt: row?.updatedAt ?? null,
      };
    }));
  }

  async updateFollowUpParameters(actor: AuthenticatedUser, dto: UpdateFollowUpParametersDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const leadTypes = Object.values(LeadType) as LeadType[];
    const stages = Object.values(LeadStage) as LeadStage[];
    const expected = new Set(leadTypes.flatMap(leadType => stages.map(stage => `${leadType}:${stage}`)));
    const incoming = new Set<string>();
    for (const item of dto.items ?? []) {
      const key = `${item.leadType}:${item.stage}`;
      if (!expected.has(key) || incoming.has(key)) throw new BadRequestException('Each lead type and stage must appear once.');
      const offsetDays = item.offsetDays ?? null;
      if (item.enabled && (offsetDays == null || offsetDays < 1)) throw new BadRequestException('Enabled follow-up cadence requires at least one day.');
      if (offsetDays != null && (!Number.isInteger(offsetDays) || offsetDays < 0 || offsetDays > 3650)) {
        throw new BadRequestException('Follow-up intervals must be whole days from 0 to 3650.');
      }
      incoming.add(key);
    }
    if (incoming.size !== expected.size) throw new BadRequestException('A complete lead type and stage matrix is required.');

    return this.prisma.$transaction(async tx => {
      const previousRows = await tx.followUpParameter.findMany();
      const previousByKey = new Map(previousRows.map(row => [`${row.leadType}:${row.stage}`, row]));
      const changes: Array<{ leadType: LeadType; stage: LeadStage; before: { offsetDays: number | null; enabled: boolean } | null; after: { offsetDays: number | null; enabled: boolean } }> = [];
      for (const item of dto.items) {
        const key = `${item.leadType}:${item.stage}`;
        const offsetDays = item.offsetDays ?? null;
        const previous = previousByKey.get(key);
        if (previous && previous.offsetDays === offsetDays && previous.enabled === item.enabled) continue;
        await tx.followUpParameter.upsert({
          where: { leadType_stage: { leadType: item.leadType, stage: item.stage } },
          create: { leadType: item.leadType, stage: item.stage, offsetDays, enabled: item.enabled },
          update: { offsetDays, enabled: item.enabled },
        });
        changes.push({
          leadType: item.leadType,
          stage: item.stage,
          before: previous ? { offsetDays: previous.offsetDays, enabled: previous.enabled } : null,
          after: { offsetDays, enabled: item.enabled },
        });
      }
      if (changes.length) {
        await tx.auditEvent.create({ data: {
          actorId: actor.id,
          action: 'FOLLOW_UP_PARAMETERS_UPDATED',
          entityType: 'FollowUpParameter',
          entityId: 'lead-stage-cadence',
          details: { changes, pendingFollowUpsRescheduled: 0 },
        } });
      }
      return {
        parameters: await tx.followUpParameter.findMany({ orderBy: [{ leadType: 'asc' }, { stage: 'asc' }] }),
        changed: changes.length,
        pendingFollowUpsRescheduled: 0,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async resolvePricingParameter(onDate: Date, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const rows = await db.pricingParameter.findMany({ where: { effectiveFrom: { lte: onDate } }, orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }] });
    return resolveEffectiveRecord(rows, onDate);
  }

  async getCurrentPricingParameter() {
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    return this.resolvePricingParameter(today);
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
        details: { created: this.pricingAuditShape(record), changedFields: Object.keys(dto) },
      } });
      const affected = await this.rescoreIndustrialForPricing(tx, actor.id, record.effectiveFrom, record.effectiveTo, true);
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'PRICE_BASIS_LEADS_RECALCULATED', entityType: 'PricingParameter', entityId: record.id, details: { affectedLeadCount: affected } } });
      return { ...record, leadsRescored: affected };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
  }

  async updatePricingParameter(actor: AuthenticatedUser, id: string, dto: UpdatePricingParameterDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const dateRange = parseEffectiveDateRange(dto.effectiveFrom, dto.effectiveTo);
    return this.prisma.$transaction(async tx => {
      const previous = await tx.pricingParameter.findUnique({ where: { id } });
      if (!previous) throw new NotFoundException('Price Basis record not found.');
      const updated = await tx.pricingParameter.update({ where: { id }, data: {
        ...dateRange, lpgPricePerKg: dto.lpgPricePerKg, netOffPerKg: dto.netOffPerKg ?? 0,
        transportPerKg: dto.transportPerKg ?? 0, maintenancePercent: dto.maintenancePercent ?? 0,
        preHeatPerUnit: dto.preHeatPerUnit ?? 0, lpgCo2KgPerKg: dto.lpgCo2KgPerKg ?? 2.9816,
        reason: dto.reason?.trim() || null,
      } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'PRICING_PARAMETER_UPDATED', entityType: 'PricingParameter', entityId: id,
        details: { previous: this.pricingAuditShape(previous), updated: this.pricingAuditShape(updated) } as Prisma.InputJsonValue } });
      const from = previous.effectiveFrom < updated.effectiveFrom ? previous.effectiveFrom : updated.effectiveFrom;
      const to = previous.effectiveTo == null || updated.effectiveTo == null ? null : (previous.effectiveTo > updated.effectiveTo ? previous.effectiveTo : updated.effectiveTo);
      const affected = await this.rescoreIndustrialForPricing(tx, actor.id, from, to, true);
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'PRICE_BASIS_LEADS_RECALCULATED', entityType: 'PricingParameter', entityId: id, details: { affectedLeadCount: affected } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
  }

  private pricingAuditShape(row: Prisma.PricingParameterGetPayload<object>) {
    return { effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10), effectiveTo: row.effectiveTo?.toISOString().slice(0, 10) ?? null,
      lpgPricePerKg: row.lpgPricePerKg.toString(), netOffPerKg: row.netOffPerKg.toString(), transportPerKg: row.transportPerKg.toString(),
      maintenancePercent: row.maintenancePercent.toString(), preHeatPerUnit: row.preHeatPerUnit.toString(), lpgCo2KgPerKg: row.lpgCo2KgPerKg.toString(), reason: row.reason };
  }

  private async rescoreIndustrialForPricing(tx: Prisma.TransactionClient, actorId: string, from: Date, to: Date | null, includeAll = false) {
    if (from > new Date()) return 0;
    const leads = await tx.lead.findMany({ where: { leadType: 'INDUSTRIAL', deletedAt: null }, select: { id: true, calculations: { orderBy: { calculatedAt: 'desc' }, take: 1, select: { calculatedAt: true } } } });
    let count = 0;
    for (const lead of leads) {
      const calculatedAt = lead.calculations[0]?.calculatedAt;
      if (!includeAll && calculatedAt && (calculatedAt < from || (to && calculatedAt > to))) continue;
      if (!calculatedAt && !includeAll && from > new Date()) continue;
      await this.runCalculation(lead.id, actorId, undefined, tx, false, new Date());
      count++;
    }
    return count;
  }

  async listFuelPriceHistory() {
    return this.prisma.fuelPriceHistory.findMany({ include: { fuel: { select: { id: true, name: true, unit: true } } }, orderBy: { effectiveFrom: 'desc' } });
  }

  async addFuelPrice(actor: AuthenticatedUser, dto: AddFuelPriceDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const range = parseEffectiveDateRange(dto.effectiveFrom, dto.effectiveTo);
    return this.prisma.$transaction(async tx => {
      const fuel = await tx.fuel.findUnique({ where: { id: dto.fuelId }, select: { id: true } });
      if (!fuel) throw new BadRequestException('Select a valid fuel.');
      const row = await tx.fuelPriceHistory.create({ data: { ...range, fuelId: dto.fuelId, price: dto.price, adder: dto.adder ?? 0, currency: (dto.currency ?? 'INR').toUpperCase(), source: dto.source?.trim() || null } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'FUEL_PRICE_HISTORY_CREATED', entityType: 'FuelPriceHistory', entityId: row.id, details: { fuelId: row.fuelId, effectiveFrom: dto.effectiveFrom, effectiveTo: dto.effectiveTo ?? null, price: row.price.toString(), adder: row.adder.toString(), currency: row.currency } } });
      const affected = await this.rescoreIndustrialForFuel(tx, actor.id, dto.fuelId, row.effectiveFrom);
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'FUEL_PRICE_LEADS_RECALCULATED', entityType: 'FuelPriceHistory', entityId: row.id, details: { affectedLeadCount: affected } } });
      return { ...row, leadsRescored: affected };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
  }

  async updateFuelPrice(actor: AuthenticatedUser, id: string, dto: UpdateFuelPriceDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const range = parseEffectiveDateRange(dto.effectiveFrom, dto.effectiveTo);
    return this.prisma.$transaction(async tx => {
      const previous = await tx.fuelPriceHistory.findUnique({ where: { id } });
      if (!previous) throw new NotFoundException('Fuel price record not found.');
      const fuel = await tx.fuel.findUnique({ where: { id: dto.fuelId }, select: { id: true } });
      if (!fuel) throw new BadRequestException('Select a valid fuel.');
      const updated = await tx.fuelPriceHistory.update({ where: { id }, data: { ...range, fuelId: dto.fuelId, price: dto.price, adder: dto.adder ?? 0, currency: (dto.currency ?? 'INR').toUpperCase(), source: dto.source?.trim() || null } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'FUEL_PRICE_HISTORY_UPDATED', entityType: 'FuelPriceHistory', entityId: id, details: { previous: { fuelId: previous.fuelId, effectiveFrom: previous.effectiveFrom.toISOString(), effectiveTo: previous.effectiveTo?.toISOString() ?? null, price: previous.price.toString(), adder: previous.adder.toString() }, updated: { fuelId: updated.fuelId, effectiveFrom: updated.effectiveFrom.toISOString(), effectiveTo: updated.effectiveTo?.toISOString() ?? null, price: updated.price.toString(), adder: updated.adder.toString() } } } });
      const affected = await this.rescoreIndustrialForFuel(tx, actor.id, [...new Set([previous.fuelId, dto.fuelId])], previous.effectiveFrom < updated.effectiveFrom ? previous.effectiveFrom : updated.effectiveFrom);
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'FUEL_PRICE_LEADS_RECALCULATED', entityType: 'FuelPriceHistory', entityId: id, details: { affectedLeadCount: affected } } });
      return { ...updated, leadsRescored: affected };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
  }

  async listRetailPrices() {
    const rows = await this.prisma.retailPriceList.findMany({ orderBy: [{ cylinderType: 'asc' }, { effectiveFrom: 'desc' }] });
    return rows.map(row => this.serializeRetailPrice(row));
  }

  private serializeRetailPrice(row: Prisma.RetailPriceListGetPayload<object>) {
    return { ...row, priceInclGst: row.priceInclGst.toString(), discount: row.discount.toString(), margin: row.margin?.toString() ?? null };
  }

  async addRetailPrice(actor: AuthenticatedUser, dto: AddRetailPriceDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const range = parseEffectiveDateRange(dto.effectiveFrom, dto.effectiveTo);
    return this.prisma.$transaction(async tx => {
      const created = await tx.retailPriceList.create({ data: { ...range, businessType: dto.businessType.trim(), cylinderType: dto.cylinderType.trim(), brand: dto.brand?.trim() || null, priceInclGst: dto.priceInclGst, discount: dto.discount, margin: dto.margin } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RETAIL_PRICE_CREATED', entityType: 'RetailPriceList', entityId: created.id, details: { businessType: created.businessType, cylinderType: created.cylinderType, brand: created.brand, effectiveFrom: dto.effectiveFrom, effectiveTo: dto.effectiveTo ?? null, priceInclGst: created.priceInclGst.toString(), discount: created.discount.toString(), margin: created.margin?.toString() ?? null } } });
      const count = await this.rescoreRetailForPricing(tx, actor.id, created.cylinderType, range.effectiveFrom, range.effectiveTo);
      return { ...this.serializeRetailPrice(created), leadsRescored: count };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
  }

  async updateRetailPrice(actor: AuthenticatedUser, id: string, dto: UpdateRetailPriceDto) {
    if (!this.isAdmin(actor)) throw new ForbiddenException('Admin access is required.');
    const range = parseEffectiveDateRange(dto.effectiveFrom, dto.effectiveTo);
    return this.prisma.$transaction(async tx => {
      const previous = await tx.retailPriceList.findUnique({ where: { id } });
      if (!previous) throw new NotFoundException('Retail price record not found.');
      const updated = await tx.retailPriceList.update({ where: { id }, data: { ...range, businessType: dto.businessType.trim(), cylinderType: dto.cylinderType.trim(), brand: dto.brand?.trim() || null, priceInclGst: dto.priceInclGst, discount: dto.discount, margin: dto.margin } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RETAIL_PRICE_UPDATED', entityType: 'RetailPriceList', entityId: id, details: { before: { cylinderType: previous.cylinderType, priceInclGst: previous.priceInclGst.toString(), discount: previous.discount.toString(), margin: previous.margin?.toString() ?? null, effectiveFrom: previous.effectiveFrom.toISOString(), effectiveTo: previous.effectiveTo?.toISOString() ?? null }, after: { cylinderType: updated.cylinderType, priceInclGst: updated.priceInclGst.toString(), discount: updated.discount.toString(), margin: updated.margin?.toString() ?? null, effectiveFrom: updated.effectiveFrom.toISOString(), effectiveTo: updated.effectiveTo?.toISOString() ?? null } } } });
      const from = previous.effectiveFrom < updated.effectiveFrom ? previous.effectiveFrom : updated.effectiveFrom;
      const to = previous.effectiveTo == null || updated.effectiveTo == null ? null : (previous.effectiveTo > updated.effectiveTo ? previous.effectiveTo : updated.effectiveTo);
      const count = await this.rescoreRetailForPricing(tx, actor.id, [...new Set([previous.cylinderType, updated.cylinderType])], from, to, true);
      return { ...this.serializeRetailPrice(updated), leadsRescored: count };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
  }

  private async rescoreRetailForPricing(tx: Prisma.TransactionClient, actorId: string, cylinderTypes: string | string[], from: Date, to: Date | null, includeAll = false) {
    const types = Array.isArray(cylinderTypes) ? cylinderTypes : [cylinderTypes];
    const leads = await tx.lead.findMany({ where: { leadType: 'RETAIL', deletedAt: null, retail: { cylinders: { some: { cylinderType: { in: types } } } } }, select: { id: true, calculations: { orderBy: { calculatedAt: 'desc' }, take: 1, select: { calculatedAt: true } } } });
    let count = 0;
    for (const lead of leads) {
      const calcDate = lead.calculations[0]?.calculatedAt;
      if (!includeAll && calcDate && (calcDate < from || (to && calcDate > to))) continue;
      const result = await this.runRetailCalculation(lead.id, tx, new Date(), actorId);
      if (result) count++;
    }
    return count;
  }

  private async rescoreIndustrialForFuel(tx: Prisma.TransactionClient, actorId: string, fuelIds: string | string[], from: Date) {
    if (from > new Date()) return 0;
    const ids = Array.isArray(fuelIds) ? fuelIds : [fuelIds];
    const leads = await tx.lead.findMany({ where: { leadType: 'INDUSTRIAL', deletedAt: null, industrial: { fuelId: { in: ids } } }, select: { id: true }, orderBy: { id: 'asc' } });
    for (const lead of leads) await this.runCalculation(lead.id, actorId, undefined, tx, false, new Date());
    return leads.length;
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
    return createLeadFollowUpIfDue(tx, leadId, 'INDUSTRIAL', stage, `Follow up after moving to ${STAGE_LABEL[stage]}`);
  }

  private async runCalculation(leadId: string, _actorId: string, rubricOverride?: ScoreRubric, tx?: Prisma.TransactionClient, strict = false, asOf = new Date()) {
    const db = tx ?? this.prisma;
    const basisDate = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));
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

    const [fuel, pricing, fuelPriceRows] = await Promise.all([
      db.fuel.findUnique({ where: { id: ind.fuelId! } }),
      this.resolvePricingParameter(basisDate, db),
      db.fuelPriceHistory.findMany({ where: { fuelId: ind.fuelId!, effectiveFrom: { lte: basisDate } }, orderBy: { effectiveFrom: 'desc' } }),
    ]);
    if (!fuel || !pricing) {
      if (strict) throw new BadRequestException(`Industrial lead ${leadId} cannot be re-scored because fuel or current Price Basis data is missing.`);
      return persistScoreOnly();
    }

    const workingDays = ind.workingDays ?? 26;
    const selectedFuelPrice = resolveEffectiveRecord(fuelPriceRows, basisDate);
    const benchmarkFuelPrice = ind.currentFuelPrice?.toString()
      ?? (selectedFuelPrice ? new Prisma.Decimal(selectedFuelPrice.price).plus(selectedFuelPrice.adder).toString() : '0');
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
        currentFuelPrice: benchmarkFuelPrice,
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
            effectiveTo: pricing.effectiveTo?.toISOString() ?? null,
            calculatedAsOf: basisDate.toISOString(),
            fuelPriceHistoryId: selectedFuelPrice?.id ?? null,
            fuelPrice: benchmarkFuelPrice,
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
    if (isCustom(actor)) {
      const visible = await this.prisma.lead.findFirst({ where: { id, deletedAt: null, ...await customLeadFilter(this.prisma, actor) }, select: { id: true } });
      if (!visible) throw new NotFoundException('Lead not found.');
      return;
    }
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
    if (isCustom(actor)) {
      where.AND = [await customLeadFilter(this.prisma, actor)];
    } else if (!this.isAdmin(actor)) {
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
    requireAction(actor, 'RETAIL_LEADS', 'create');
    if (dto.ownerId) await requireAssignment(this.prisma, actor, 'RETAIL_LEADS', [dto.ownerId]);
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
      lead.calculations.forEach((calc: Record<string, unknown>) => {
        calc.retailMarginAmount = undefined;
        const snapshot = calc.priceBasisSnapshot as Record<string, unknown> | null;
        if (snapshot) for (const key of Object.keys(snapshot)) if (/margin/i.test(key)) delete snapshot[key];
        const breakdown = calc.scoreBreakdown as Record<string, unknown> | null;
        if (breakdown) scrubRetailMarginFields(breakdown);
      });
      lead.activities = lead.activities.map((activity: { summary: string }) => /margin\s*:/i.test(activity.summary) ? { ...activity, summary: 'Retail calculation updated.' } : activity) as typeof lead.activities;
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
    await this.requireLeadScope(actor, id);
    requireAction(actor, 'RETAIL_LEADS', 'edit');
    if (dto.ownerId) await requireAssignment(this.prisma, actor, 'RETAIL_LEADS', [dto.ownerId]);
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
    requireAction(actor, 'RETAIL_LEADS', 'delete');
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
    requireAction(actor, 'RETAIL_LEADS', 'stage');
    await this.requireLeadScope(actor, id);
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
    requireAction(actor, 'RETAIL_LEADS', 'calculate');
    await this.requireLeadScope(actor, id);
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
    return createLeadFollowUpIfDue(tx, leadId, 'RETAIL', stage, `Follow up after moving to ${this.RETAIL_STAGE_LABEL[stage]}`);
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
    if (isCustom(actor)) {
      where.AND = [await customLeadFilter(this.prisma, actor)];
    } else if (!this.isAdmin(actor)) {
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
    requireAction(actor, 'TEAAS_LEADS', 'create');
    if (dto.ownerId) await requireAssignment(this.prisma, actor, 'TEAAS_LEADS', [dto.ownerId]);
    await this.validateTeaasEquipmentMappings(dto.industryTypeId, dto.equipment);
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
        teaas: { include: { industryType: { select: { id: true, name: true, active: true } } } },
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
    await this.requireLeadScope(actor, id);
    requireAction(actor, 'TEAAS_LEADS', 'edit');
    if (dto.ownerId) await requireAssignment(this.prisma, actor, 'TEAAS_LEADS', [dto.ownerId]);
    await this.requireTeaasLead(id);
    if (dto.equipment !== undefined || dto.industryTypeId !== undefined) {
      const previous = await this.prisma.teaasLead.findUnique({ where: { leadId: id }, select: { industryTypeId: true, equipmentJson: true } });
      const industryTypeId = dto.industryTypeId === undefined ? previous?.industryTypeId ?? undefined : dto.industryTypeId ?? undefined;
      const previousEquipment = Array.isArray(previous?.equipmentJson) ? previous.equipmentJson as Array<{ equipmentId?: unknown }> : [];
      const preserveIds = dto.industryTypeId === undefined || dto.industryTypeId === previous?.industryTypeId
        ? new Set(previousEquipment.map(line => line?.equipmentId).filter((value): value is string => typeof value === 'string'))
        : new Set<string>();
      await this.validateTeaasEquipmentMappings(industryTypeId, dto.equipment, preserveIds, previous?.industryTypeId);
    }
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
    requireAction(actor, 'TEAAS_LEADS', 'delete');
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
    requireAction(actor, 'TEAAS_LEADS', 'stage');
    await this.requireLeadScope(actor, id);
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
    requireAction(actor, 'TEAAS_LEADS', 'calculate');
    await this.requireLeadScope(actor, id);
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
    return createLeadFollowUpIfDue(tx, leadId, 'TEAAS', stage, `Follow up after moving to ${this.TEAAS_STAGE_LABEL[stage]}`);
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

  private async validateTeaasEquipmentMappings(
    industryTypeId: string | null | undefined,
    lines?: Array<{ equipmentId?: string }>,
    historicalEquipmentIds = new Set<string>(),
    historicalIndustryTypeId?: string | null,
  ) {
    const requestedIds = [...new Set((lines ?? []).map(line => line.equipmentId).filter((id): id is string => Boolean(id)))];
    if (industryTypeId) {
      const industry = await this.prisma.industryType.findFirst({ where: { id: industryTypeId, active: true }, select: { id: true } });
      const historicalSameIndustry = industryTypeId === historicalIndustryTypeId && historicalEquipmentIds.size > 0;
      if (!industry && !historicalSameIndustry) throw new BadRequestException('Select an active industry type for mapped equipment.');
    }
    if (!requestedIds.length) return;
    if (!industryTypeId) throw new BadRequestException('Mapped equipment requires an industry type.');
    const activeMappings = await this.prisma.industryEquipmentMapping.findMany({
      where: { industryTypeId, equipmentId: { in: requestedIds }, active: true, industryType: { active: true }, equipment: { active: true } },
      select: { equipmentId: true },
    });
    const validIds = new Set(activeMappings.map(row => row.equipmentId));
    const invalidIds = requestedIds.filter(id => !validIds.has(id) && !(industryTypeId === historicalIndustryTypeId && historicalEquipmentIds.has(id)));
    if (invalidIds.length) throw new BadRequestException('Equipment must be actively mapped to the selected industry.');
  }

  async listIndustrialMasterOptions(plantTypeId?: string) {
    const [plantTypes, fuels, equipment] = await Promise.all([
      this.prisma.plantType.findMany({ where: { enabled: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, enabled: true } }),
      this.prisma.fuel.findMany({ where: { active: true, group: { not: 'GASEOUS' } }, orderBy: { name: 'asc' }, select: { id: true, name: true, unit: true, group: true, kgLpgPerUnit: true } }),
      plantTypeId ? this.prisma.plantEquipmentMapping.findMany({ where: { plantTypeId, active: true, plantType: { enabled: true }, equipment: { active: true } }, include: { equipment: { select: { id: true, name: true, category: true } } }, orderBy: [{ sortOrder: 'asc' }, { equipment: { name: 'asc' } }] }).then(rows => rows.map(r => r.equipment)) : Promise.resolve([]),
    ]);
    return { plantTypes, fuels, equipment };
  }

  async listTeaasIndustryEquipment(industryTypeId: string) {
    const industry = await this.prisma.industryType.findFirst({ where: { id: industryTypeId, active: true }, select: { id: true } });
    if (!industry) throw new NotFoundException('Industry type was not found.');
    return this.prisma.industryEquipmentMapping.findMany({
      where: { industryTypeId, active: true, industryType: { active: true }, equipment: { active: true } },
      include: { equipment: { select: { id: true, name: true, category: true } } },
      orderBy: [{ sortOrder: 'asc' }, { equipment: { name: 'asc' } }],
    }).then((rows) => rows.map(({ equipment }) => equipment));
  }

  private async runRetailCalculation(leadId: string, tx?: Prisma.TransactionClient, asOf = new Date(), actorId?: string) {
    const db = tx ?? this.prisma;
    const basisDate = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));
    const lead = await db.lead.findFirst({
      where: { id: leadId },
      include: { retail: { include: { cylinders: true } } },
    });
    if (!lead?.retail?.cylinders.length) return null;

    // Resolve each cylinder's price at the calculation date; missing configuration is a visible error.
    const priceMap: Record<string, RetailPriceEntry> = {};
    const selectedPrices: Record<string, string> = {};
    for (const type of [...new Set(lead.retail.cylinders.map(line => line.cylinderType))]) {
      const candidates = await db.retailPriceList.findMany({ where: { cylinderType: type, effectiveFrom: { lte: basisDate } }, orderBy: { effectiveFrom: 'desc' } });
      const row = resolveEffectiveRecord(candidates, basisDate);
      if (!row || row.margin == null) return null;
      priceMap[type] = { priceInclGst: row.priceInclGst.toString(), margin: row.margin.toString() };
      selectedPrices[type] = row.id;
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
    } catch (error) {
      if (tx) throw error;
      return null;
    }

    const persist = async (client: Prisma.TransactionClient) => {
      // Update RetailLead aggregate fields
      await client.retailLead.update({
        where: { leadId },
        data: {
          dealValue: new Prisma.Decimal(estimate.dealValuePerMonth),
          marginAmount: new Prisma.Decimal(estimate.marginPerMonth),
        },
      });

      const calc = await client.leadCalculation.create({
        data: {
          leadId,
          score: estimate.score,
          priority: estimate.priority,
          retailMarginAmount: new Prisma.Decimal(estimate.marginPerMonth),
          priceBasisSnapshot: {
            dealValuePerMonth: estimate.dealValuePerMonth,
            dealValuePerYear: estimate.dealValuePerYear,
            marginPerYear: estimate.marginPerYear,
            totalCylinders: estimate.totalCylinders,
            calculatedAsOf: basisDate.toISOString(),
            priceRecords: selectedPrices,
            priceMapKeys: Object.keys(priceMap),
          } as Prisma.InputJsonValue,
          scoreBreakdown: { score: estimate.score, lines: estimate.lines } as unknown as Prisma.InputJsonValue,
        },
      });
      await client.leadActivity.create({
        data: {
          leadId,
          kind: 'CALCULATED',
          summary: `Retail score recalculated: ${estimate.score} (${estimate.priority})`,
        },
      });
      if (actorId) await client.auditEvent.create({ data: { actorId, action: 'RETAIL_LEAD_RECALCULATED', entityType: 'Lead', entityId: leadId, details: { calculatedAsOf: basisDate.toISOString(), priceRecordIds: selectedPrices, score: estimate.score, priority: estimate.priority } } });
      return calc;
    };
    return tx ? persist(tx) : this.prisma.$transaction(persist);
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
    if (isCustom(actor)) {
      leadFilter.AND = [await customLeadFilter(this.prisma, actor, 'FOLLOW_UPS')];
      if (opts.ownerId) leadFilter.ownerId = opts.ownerId;
    } else if (this.isAdmin(actor)) {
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
    requireAction(actor, 'FOLLOW_UPS', 'complete');
    const fu = await this.prisma.leadFollowUp.findUnique({ where: { id: followUpId } });
    if (!fu) throw new NotFoundException('Follow-up not found');
    await this.requireLeadScope(actor, fu.leadId);
    if (isCustom(actor) && !await this.prisma.lead.findFirst({ where: { id: fu.leadId, deletedAt: null, ...await customLeadFilter(this.prisma, actor, 'FOLLOW_UPS') }, select: { id: true } })) {
      throw new NotFoundException('Follow-up not found');
    }
    if (fu.completedAt) return { ok: true };
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM \`Lead\` WHERE id = ${fu.leadId} FOR UPDATE`;
      const current = await tx.leadFollowUp.findUnique({ where: { id: followUpId } });
      if (!current || current.completedAt) return;
      await tx.leadFollowUp.update({ where: { id: followUpId }, data: { completedAt: new Date() } });
      if (current.taskId) await tx.task.update({ where: { id: current.taskId }, data: { status: 'COMPLETED' } });
      await scheduleNextFollowUpTask(tx, current.leadId, actor.id);
    });
    return { ok: true };
  }
}
