import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, FieldSessionStatus, Prisma, UserStatus } from '@prisma/client';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreatePlannedVisitDto, GpsBatchDto, LocationCaptureDto, SiteCheckInDto, SiteCheckOutDto } from './field-activity.dto';
import { detectUnplannedStops, haversineMeters, hasGpsSequenceConflict, istWorkDate, minutesOfDayInIst, parseClock } from './geo';

const OFFICE_LATE_GRACE_MINUTES = 30;
const VISIT_MEDIA_DIR = resolve(__dirname, '../../../uploads/field-visits');
const VISIT_MEDIA_TYPES: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/ogg': '.ogg', 'audio/wav': '.wav', 'audio/3gpp': '.3gp' };

@Injectable()
export class FieldActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async currentSession(actor: AuthenticatedUser) {
    const [session, reportingSchedule] = await Promise.all([this.prisma.fieldSession.findFirst({
      where: { userId: actor.id, status: FieldSessionStatus.ACTIVE },
      select: { id: true, status: true, startedAt: true, endedAt: true, lastSyncAt: true },
      orderBy: { startedAt: 'desc' },
    }), this.prisma.reportingSchedule.findUnique({ where: { userId: actor.id }, select: { officeCheckIn: true, reportDue: true, workStart: true, workEnd: true, graceMinutes: true, activeDaysMask: true, timezone: true } })]);
    return { active: Boolean(session), session, reportingSchedule };
  }

  async startWorkingDay(actor: AuthenticatedUser, now = new Date()) {
    const user = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { id: true, status: true, isFieldBased: true, role: { select: { key: true } } } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new ForbiddenException('An active account is required to start a working day.');
    if (!user.isFieldBased || user.role.key !== 'MEMBER') throw new ForbiddenException('Only an active field-based Member can start a tracked working day.');

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Lock the owning row so concurrent taps cannot create two active sessions.
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${actor.id} FOR UPDATE`;
        const active = await tx.fieldSession.findFirst({ where: { userId: actor.id, status: FieldSessionStatus.ACTIVE }, orderBy: { startedAt: 'desc' } });
        if (active) {
          if (active.activeUserKey !== actor.id) {
            await tx.fieldSession.update({ where: { id: active.id }, data: { activeUserKey: actor.id } });
          }
          return { active: true, alreadyActive: true, session: { id: active.id, status: active.status, startedAt: active.startedAt, endedAt: active.endedAt } };
        }
        const session = await tx.fieldSession.create({ data: { userId: actor.id, activeUserKey: actor.id, status: FieldSessionStatus.ACTIVE, startedAt: now } });
        await tx.auditEvent.create({ data: { actorId: actor.id, action: 'FIELD_SESSION_STARTED', entityType: 'FieldSession', entityId: session.id } });
        return { active: true, alreadyActive: false, session: { id: session.id, status: session.status, startedAt: session.startedAt, endedAt: session.endedAt } };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const active = await this.prisma.fieldSession.findFirst({ where: { userId: actor.id, status: FieldSessionStatus.ACTIVE }, orderBy: { startedAt: 'desc' } });
        if (active) return { active: true, alreadyActive: true, session: { id: active.id, status: active.status, startedAt: active.startedAt, endedAt: active.endedAt } };
      }
      throw error;
    }
  }

  async endWorkingDay(actor: AuthenticatedUser, now = new Date()) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${actor.id} FOR UPDATE`;
      const session = await tx.fieldSession.findFirst({ where: { userId: actor.id, status: FieldSessionStatus.ACTIVE }, orderBy: { startedAt: 'desc' } });
      if (!session) throw new NotFoundException('There is no active working day to end.');
      const ended = await tx.fieldSession.update({
        where: { id: session.id }, data: { status: FieldSessionStatus.ENDED, endedAt: now, activeUserKey: null },
        select: { id: true, status: true, startedAt: true, endedAt: true },
      });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'FIELD_SESSION_ENDED', entityType: 'FieldSession', entityId: session.id } });
      return { active: false, session: ended };
    });
  }

  async officeCheckIn(actor: AuthenticatedUser, dto: LocationCaptureDto, now = new Date()) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id }, select: { id: true, status: true, officeId: true, office: true, reportingSchedule: { select: { officeCheckIn: true, reportDue: true, graceMinutes: true, activeDaysMask: true } } },
    });
    if (!user || user.status !== UserStatus.ACTIVE) throw new ForbiddenException('An active account is required for attendance.');
    if (!user.office || !user.office.active) throw new BadRequestException('An active office assignment is required for office check-in.');
    if (user.office.latitude == null || user.office.longitude == null) throw new BadRequestException('The assigned office does not have a saved map location.');
    const distance = haversineMeters(dto, { latitude: Number(user.office.latitude), longitude: Number(user.office.longitude) });
    if (distance > user.office.checkInRadiusMeters) throw new BadRequestException(`Office check-in must be within ${user.office.checkInRadiusMeters} m of the assigned office.`);

    const workDate = istWorkDate(now);
    const existing = await this.prisma.attendance.findUnique({ where: { userId_workDate: { userId: actor.id, workDate } } });
    if (existing?.checkInAt) {
      if (existing.checkOutAt) throw new ConflictException('Office attendance for today is already checked out.');
      return { alreadyCheckedIn: true, attendance: existing };
    }
    const due = parseClock(user.reportingSchedule?.officeCheckIn ?? user.reportingSchedule?.reportDue);
    const grace = user.reportingSchedule?.graceMinutes ?? OFFICE_LATE_GRACE_MINUTES;
    const weekdayBit = (workDate.getUTCDay() + 6) % 7;
    const scheduledToday = user.reportingSchedule?.activeDaysMask == null || (user.reportingSchedule.activeDaysMask & (1 << weekdayBit)) !== 0;
    const late = scheduledToday && due !== null && minutesOfDayInIst(now) > due + grace;
    const attendance = await this.prisma.attendance.upsert({
      where: { userId_workDate: { userId: actor.id, workDate } },
      create: {
        userId: actor.id, officeId: user.office.id, workDate,
        status: late ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
        checkInAt: now, checkInLat: dto.latitude, checkInLng: dto.longitude,
        checkInNote: dto.note?.trim() || null,
      },
      update: {
        officeId: user.office.id, status: late ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
        checkInAt: now, checkInLat: dto.latitude, checkInLng: dto.longitude,
        checkInNote: dto.note?.trim() || null,
      },
    });
    return { alreadyCheckedIn: false, distanceFromOfficeMeters: Math.round(distance), attendance };
  }

  async officeCheckOut(actor: AuthenticatedUser, dto: LocationCaptureDto, now = new Date()) {
    const workDate = istWorkDate(now);
    const attendance = await this.prisma.attendance.findUnique({ where: { userId_workDate: { userId: actor.id, workDate } } });
    if (!attendance?.checkInAt) throw new NotFoundException('No office check-in was found for today.');
    if (attendance.checkOutAt) return { alreadyCheckedOut: true, attendance };
    const updated = await this.prisma.attendance.update({
      where: { id: attendance.id }, data: { checkOutAt: now, checkOutLat: dto.latitude, checkOutLng: dto.longitude },
    });
    return { alreadyCheckedOut: false, attendance: updated };
  }

  async attendanceHistory(actor: AuthenticatedUser, from: string, to: string) {
    const start = new Date(`${from.slice(0, 10)}T00:00:00.000Z`);
    const end = new Date(`${to.slice(0, 10)}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) throw new BadRequestException('Provide a valid ordered attendance date range.');
    const span = (end.getTime() - start.getTime()) / 86_400_000;
    if (span > 366) throw new BadRequestException('Attendance history is limited to a one-year date range.');
    return this.prisma.attendance.findMany({
      where: { userId: actor.id, workDate: { gte: start, lte: end } },
      select: { id: true, workDate: true, status: true, checkInAt: true, checkOutAt: true, checkInLat: true, checkInLng: true, checkOutLat: true, checkOutLng: true, checkInNote: true, office: { select: { id: true, name: true } } },
      orderBy: { workDate: 'desc' },
    });
  }

  async listPlannedVisits(actor: AuthenticatedUser, from?: string, to?: string) {
    const start = from ? new Date(from) : istWorkDate(new Date());
    const end = to ? new Date(to) : new Date(start.getTime() + 86_400_000);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) throw new BadRequestException('Provide a valid planned-visit date range.');
    return this.prisma.plannedVisit.findMany({
      where: { memberId: actor.id, scheduledAt: { gte: start, lt: end } },
      select: { id: true, scheduledAt: true, status: true, notes: true, lead: { select: { id: true, leadType: true, companyName: true, city: true } }, visits: { select: { id: true, checkInAt: true, checkOutAt: true } } },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  async listVisits(actor: AuthenticatedUser, from?: string, to?: string) {
    const start = from ? new Date(from) : istWorkDate(new Date());
    const end = to ? new Date(to) : new Date(start.getTime() + 86_400_000);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) throw new BadRequestException('Provide a valid site-visit date range.');
    return this.prisma.fieldVisit.findMany({
      where: { memberId: actor.id, checkInAt: { gte: start, lt: end }, lead: { deletedAt: null } },
      select: { id: true, sessionId: true, plannedVisitId: true, checkInAt: true, checkInLat: true, checkInLng: true, checkOutAt: true, checkOutLat: true, checkOutLng: true, distanceFromPin: true, offsiteReason: true, outcome: true, nextStep: true, followUpAt: true, notes: true, lead: { select: { id: true, leadType: true, companyName: true, city: true } }, attachments: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } } },
      orderBy: { checkInAt: 'desc' },
    });
  }

  async sessionRoute(actor: AuthenticatedUser, sessionId: string) {
    const session = await this.prisma.fieldSession.findUnique({ where: { id: sessionId }, select: { id: true, userId: true, status: true, startedAt: true, endedAt: true, lastSyncAt: true, user: { select: { id: true, displayName: true, managerId: true } } } });
    if (!session) throw new NotFoundException('Working session was not found.');
    const allowed = actor.role.key === 'ADMIN' || actor.id === session.userId || (actor.role.key === 'MANAGER' && session.user.managerId === actor.id);
    if (!allowed) throw new NotFoundException('Working session was not found.');
    const points = await this.prisma.gpsPoint.findMany({ where: { sessionId }, orderBy: [{ capturedAt: 'asc' }, { sequenceNo: 'asc' }], select: { syncKey: true, capturedAt: true, receivedAt: true, latitude: true, longitude: true, accuracy: true, altitude: true, speed: true, heading: true, sequenceNo: true } });
    const stops = await this.prisma.fieldStop.findMany({ where: { sessionId }, orderBy: { startedAt: 'asc' }, select: { id: true, startedAt: true, endedAt: true, latitude: true, longitude: true, stopType: true } });
    let distanceMeters = 0;
    for (let i = 1; i < points.length; i++) distanceMeters += haversineMeters(
      { latitude: Number(points[i - 1].latitude), longitude: Number(points[i - 1].longitude) },
      { latitude: Number(points[i].latitude), longitude: Number(points[i].longitude) },
    );
    const first = points[0]?.capturedAt ?? null;
    const last = points.at(-1)?.capturedAt ?? null;
    const gpsGapsOver15Minutes = points.slice(1).filter((point, index) => point.capturedAt.getTime() - points[index].capturedAt.getTime() > 15 * 60_000).length;
    return {
      session: { id: session.id, member: session.user.displayName, status: session.status, startedAt: session.startedAt, endedAt: session.endedAt, lastSyncAt: session.lastSyncAt },
      summary: { recordedPathDistanceMeters: Math.round(distanceMeters), recordedPathDistanceKm: Number((distanceMeters / 1000).toFixed(3)), trackingSpanSeconds: first && last ? Math.max(0, Math.floor((last.getTime() - first.getTime()) / 1000)) : 0, pointCount: points.length, gpsGapsOver15Minutes },
      distanceMeaning: 'Point-to-point distance across recorded GPS samples; it is not road-network mileage.',
      stops: stops.map(stop => ({ ...stop, latitude: stop.latitude?.toString() ?? null, longitude: stop.longitude?.toString() ?? null })),
      points,
    };
  }

  async adminOverview(actor: AuthenticatedUser, date?: string, officeId?: string) {
    if (!['ADMIN', 'MANAGER'].includes(actor.role.key)) throw new ForbiddenException('Manager or Admin Field Activity access is required.');
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Date must use YYYY-MM-DD.');
    const istMidnight = date ? new Date(`${date}T00:00:00.000Z`) : istWorkDate(new Date());
    if (!Number.isFinite(istMidnight.getTime())) throw new BadRequestException('Provide a valid date.');
    const from = new Date(istMidnight.getTime() - 330 * 60_000);
    const to = new Date(from.getTime() + 86_400_000);
    const users = await this.prisma.user.findMany({
      where: { status: UserStatus.ACTIVE, isFieldBased: true, role: { key: 'MEMBER' }, ...(actor.role.key === 'MANAGER' ? { managerId: actor.id } : {}), ...(officeId ? { officeId } : {}) },
      select: { id: true, displayName: true, office: { select: { id: true, name: true, latitude: true, longitude: true } }, manager: { select: { id: true, displayName: true } } },
      orderBy: { displayName: 'asc' },
    });
    const userIds = users.map((user) => user.id);
    if (!userIds.length) return {
      date: date ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
      timezone: 'Asia/Kolkata',
      summary: { fieldMembers: 0, activeSessions: 0, onVisit: 0, travelling: 0, unplannedStops: 0, noSignal: 0, distanceMeters: 0, visits: 0 },
      members: [], alerts: [],
      map: { available: false, message: 'A provider key is not configured. Member route points are shown as recorded coordinates; no route or map tiles are fabricated.' },
    };
    const [sessions, attendance, visits] = await Promise.all([
      this.prisma.fieldSession.findMany({ where: { userId: { in: userIds }, startedAt: { lt: to }, OR: [{ endedAt: null }, { endedAt: { gte: from } }] }, orderBy: { startedAt: 'desc' }, select: { id: true, userId: true, status: true, startedAt: true, endedAt: true, lastSyncAt: true } }),
      this.prisma.attendance.findMany({ where: { userId: { in: userIds }, workDate: { gte: istMidnight, lt: new Date(istMidnight.getTime() + 86_400_000) } }, select: { id: true, userId: true, status: true, checkInAt: true, checkOutAt: true } }),
      this.prisma.fieldVisit.findMany({ where: { memberId: { in: userIds }, checkInAt: { gte: from, lt: to }, lead: { deletedAt: null } }, select: { id: true, memberId: true, sessionId: true, leadId: true, checkInAt: true, checkOutAt: true, checkInLat: true, checkInLng: true, checkOutLat: true, checkOutLng: true, lead: { select: { companyName: true, latitude: true, longitude: true } } }, orderBy: { checkInAt: 'asc' } }),
    ]);
    const latestSessionByUser = new Map<string, typeof sessions[number]>();
    for (const session of sessions) if (!latestSessionByUser.has(session.userId)) latestSessionByUser.set(session.userId, session);
    const sessionIds = sessions.map((session) => session.id);
    const [gps, stops] = sessionIds.length ? await Promise.all([
      this.prisma.gpsPoint.findMany({ where: { sessionId: { in: sessionIds }, capturedAt: { gte: from, lt: to } }, orderBy: [{ capturedAt: 'asc' }, { sequenceNo: 'asc' }], select: { sessionId: true, capturedAt: true, latitude: true, longitude: true, accuracy: true, sequenceNo: true } }),
      this.prisma.fieldStop.findMany({ where: { sessionId: { in: sessionIds }, stopType: 'UNPLANNED', startedAt: { gte: from, lt: to } }, orderBy: { startedAt: 'asc' }, select: { id: true, sessionId: true, startedAt: true, endedAt: true, latitude: true, longitude: true } }),
    ]) : [[],[]];
    const pointsBySession = new Map<string, typeof gps>();
    for (const point of gps) pointsBySession.set(point.sessionId, [...(pointsBySession.get(point.sessionId) ?? []), point]);
    const stopsBySession = new Map<string, typeof stops>();
    for (const stop of stops) stopsBySession.set(stop.sessionId, [...(stopsBySession.get(stop.sessionId) ?? []), stop]);
    const attendanceByUser = new Map(attendance.map((item) => [item.userId, item]));
    const visitsByUser = new Map<string, typeof visits>();
    for (const visit of visits) visitsByUser.set(visit.memberId, [...(visitsByUser.get(visit.memberId) ?? []), visit]);
    const alerts: Array<Record<string, unknown>> = [];
    const members = users.map((user) => {
      const session = latestSessionByUser.get(user.id) ?? null;
      const points = session ? pointsBySession.get(session.id) ?? [] : [];
      const last = points.at(-1) ?? null;
      const ownVisits = visitsByUser.get(user.id) ?? [];
      const openVisit = ownVisits.find((visit) => !visit.checkOutAt) ?? null;
      const latestAt = last?.capturedAt ?? session?.lastSyncAt ?? null;
      const stale = session?.status === FieldSessionStatus.ACTIVE && (!latestAt || Date.now() - latestAt.getTime() >= 15 * 60_000);
      const ownStops = session ? stopsBySession.get(session.id) ?? [] : [];
      const latestStop = ownStops.at(-1) ?? null;
      const atUnplannedStop = Boolean(latestStop && !stale && last && latestStop.endedAt && Math.abs(last.capturedAt.getTime() - latestStop.endedAt.getTime()) <= 2 * 60_000);
      const distanceMeters = points.slice(1).reduce((sum, point, index) => sum + haversineMeters({ latitude: Number(points[index].latitude), longitude: Number(points[index].longitude) }, { latitude: Number(point.latitude), longitude: Number(point.longitude) }), 0);
      const status = openVisit ? 'ON_VISIT' : stale ? 'NO_SIGNAL' : atUnplannedStop ? 'UNPLANNED_STOP' : session?.status === FieldSessionStatus.ACTIVE && last ? 'TRAVELLING' : session?.status === FieldSessionStatus.ACTIVE ? 'NO_LOCATION' : 'OFF_DUTY';
      if (stale) alerts.push({ type: 'NO_SIGNAL', memberId: user.id, memberName: user.displayName, lastLocationAt: latestAt });
      if (atUnplannedStop) alerts.push({ type: 'UNPLANNED_STOP', memberId: user.id, memberName: user.displayName, lastLocationAt: latestAt });
      return {
        member: { id: user.id, displayName: user.displayName, manager: user.manager, office: user.office ? { ...user.office, latitude: user.office.latitude?.toString() ?? null, longitude: user.office.longitude?.toString() ?? null } : null },
        status, session: session ? { id: session.id, startedAt: session.startedAt, endedAt: session.endedAt, lastSyncAt: session.lastSyncAt } : null,
        attendance: attendanceByUser.get(user.id) ?? null,
        lastLocation: last ? { latitude: last.latitude.toString(), longitude: last.longitude.toString(), capturedAt: last.capturedAt, accuracyMeters: last.accuracy?.toString() ?? null } : null,
        visits: ownVisits.map((visit) => ({ id: visit.id, leadId: visit.leadId, companyName: visit.lead?.companyName ?? 'Customer site', checkInAt: visit.checkInAt, checkOutAt: visit.checkOutAt, timeOnSiteSeconds: visit.checkOutAt ? Math.max(0, Math.floor((visit.checkOutAt.getTime() - visit.checkInAt.getTime()) / 1000)) : null, checkInLat: visit.checkInLat?.toString() ?? null, checkInLng: visit.checkInLng?.toString() ?? null, checkOutLat: visit.checkOutLat?.toString() ?? null, checkOutLng: visit.checkOutLng?.toString() ?? null })),
        route: session ? { sessionId: session.id, points: points.map((point) => ({ capturedAt: point.capturedAt, latitude: point.latitude.toString(), longitude: point.longitude.toString(), accuracyMeters: point.accuracy?.toString() ?? null })), recordedPathDistanceMeters: Math.round(distanceMeters) } : null,
        unplannedStops: ownStops.map(stop => ({ id: stop.id, startedAt: stop.startedAt, endedAt: stop.endedAt, latitude: stop.latitude?.toString() ?? null, longitude: stop.longitude?.toString() ?? null })),
      };
    });
    return {
      date: date ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()), timezone: 'Asia/Kolkata',
      summary: { fieldMembers: users.length, activeSessions: members.filter((item) => item.session && !item.session.endedAt).length, onVisit: members.filter((item) => item.status === 'ON_VISIT').length, travelling: members.filter((item) => item.status === 'TRAVELLING').length, unplannedStops: stops.length, noSignal: members.filter((item) => item.status === 'NO_SIGNAL').length, distanceMeters: members.reduce((sum, item) => sum + (item.route?.recordedPathDistanceMeters ?? 0), 0), visits: visits.length },
      members, alerts,
      map: { available: false, message: 'A provider key is not configured. Member route points are shown as recorded coordinates; no route or map tiles are fabricated.' },
    };
  }

  async listVisitMedia(actor: AuthenticatedUser, visitId: string) {
    await this.requireVisitAccess(actor, visitId);
    const rows = await this.prisma.visitAttachment.findMany({ where: { visitId }, orderBy: { createdAt: 'asc' }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } });
    return rows.map((item) => ({ ...item, sizeBytes: item.sizeBytes.toString() }));
  }

  async saveVisitMedia(actor: AuthenticatedUser, visitId: string, file?: Express.Multer.File) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a visit photo or voice recording to upload.');
    if (file.size > 20 * 1024 * 1024) throw new BadRequestException('Visit media must be 20 MB or smaller.');
    const extension = VISIT_MEDIA_TYPES[file.mimetype];
    if (!extension || !this.matchesMediaSignature(file.mimetype, file.buffer)) throw new BadRequestException('Upload a supported JPEG, PNG, WebP image or audio recording.');
    const visit = await this.requireVisitAccess(actor, visitId);
    const storageKey = `${randomUUID()}${extension}`;
    await mkdir(VISIT_MEDIA_DIR, { recursive: true });
    const target = resolve(VISIT_MEDIA_DIR, storageKey);
    if (!target.startsWith(`${VISIT_MEDIA_DIR}${sep}`)) throw new BadRequestException('Invalid visit media key.');
    await writeFile(target, file.buffer, { flag: 'wx' });
    try {
      const metadata = await this.prisma.$transaction(async (tx) => {
        const row = await tx.visitAttachment.create({ data: { visitId, fileName: file.originalname.slice(0, 255), storageKey, mimeType: file.mimetype, sizeBytes: BigInt(file.size) }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } });
        await tx.auditEvent.create({ data: { actorId: actor.id, action: 'VISIT_MEDIA_UPLOADED', entityType: 'FieldVisit', entityId: visitId, details: { attachmentId: row.id, mimeType: row.mimeType, sizeBytes: row.sizeBytes.toString() } } });
        return row;
      });
      return { ...metadata, sizeBytes: metadata.sizeBytes.toString() };
    } catch (error) {
      await unlink(target).catch(() => undefined);
      throw error;
    }
  }

  async getVisitMedia(actor: AuthenticatedUser, attachmentId: string) {
    const attachment = await this.prisma.visitAttachment.findUnique({ where: { id: attachmentId }, select: { id: true, visitId: true, storageKey: true, fileName: true, mimeType: true } });
    if (!attachment) throw new NotFoundException('Visit media was not found.');
    await this.requireVisitAccess(actor, attachment.visitId);
    const filePath = resolve(VISIT_MEDIA_DIR, attachment.storageKey);
    if (!filePath.startsWith(`${VISIT_MEDIA_DIR}${sep}`)) throw new NotFoundException('Visit media was not found.');
    try { await import('node:fs/promises').then(fs => fs.access(filePath)); }
    catch { throw new NotFoundException('Visit media file was not found.'); }
    return { stream: createReadStream(filePath), fileName: attachment.fileName, mimeType: attachment.mimeType };
  }

  private async requireVisitAccess(actor: AuthenticatedUser, visitId: string) {
    const visit = await this.prisma.fieldVisit.findUnique({ where: { id: visitId }, select: { id: true, memberId: true, member: { select: { managerId: true } } } });
    if (!visit) throw new NotFoundException('Site visit was not found.');
    const allowed = actor.role.key === 'ADMIN' || visit.memberId === actor.id || (actor.role.key === 'MANAGER' && visit.member.managerId === actor.id);
    if (!allowed) throw new NotFoundException('Site visit was not found.');
    return visit;
  }

  private matchesMediaSignature(mimeType: string, bytes: Buffer) {
    if (mimeType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (mimeType === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    if (mimeType === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (mimeType === 'audio/ogg') return bytes.toString('ascii', 0, 4) === 'OggS';
    if (mimeType === 'audio/wav') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE';
    if (['audio/mp4','audio/aac','audio/3gpp'].includes(mimeType)) return bytes.length >= 8 && (bytes.toString('ascii', 4, 8) === 'ftyp' || bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0);
    return false;
  }

  async createPlannedVisit(actor: AuthenticatedUser, dto: CreatePlannedVisitDto) {
    await this.requireFieldMember(actor.id);
    await this.requireLeadAccess(actor, dto.leadId);
    const scheduledAt = new Date(dto.scheduledAt);
    if (!Number.isFinite(scheduledAt.getTime())) throw new BadRequestException('A valid visit date and time are required.');
    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.plannedVisit.create({ data: { leadId: dto.leadId, memberId: actor.id, createdById: actor.id, scheduledAt, notes: dto.notes?.trim() || null }, include: { lead: { select: { id: true, leadType: true, companyName: true } } } });
      await tx.leadActivity.create({ data: { leadId: dto.leadId, kind: 'SITE_VISIT_PLANNED', summary: `Site visit planned for ${scheduledAt.toISOString()}`, details: { plannedVisitId: visit.id, memberId: actor.id } } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'PLANNED_VISIT_CREATED', entityType: 'PlannedVisit', entityId: visit.id, details: { leadId: dto.leadId, scheduledAt: scheduledAt.toISOString() } } });
      return visit;
    });
  }

  async checkInAtSite(actor: AuthenticatedUser, dto: SiteCheckInDto) {
    await this.requireFieldMember(actor.id);
    await this.requireLeadAccess(actor, dto.leadId);
    const session = await this.prisma.fieldSession.findFirst({ where: { userId: actor.id, status: FieldSessionStatus.ACTIVE }, orderBy: { startedAt: 'desc' } });
    if (!session) throw new ConflictException('Start the working day before checking in at a customer site.');
    const lead = await this.prisma.lead.findFirst({ where: { id: dto.leadId, deletedAt: null }, select: { id: true, companyName: true, latitude: true, longitude: true } });
    if (!lead) throw new NotFoundException('Lead was not found.');
    if (lead.latitude == null || lead.longitude == null) throw new BadRequestException('Save the customer site location before starting a site visit.');
    const distance = haversineMeters(dto, { latitude: Number(lead.latitude), longitude: Number(lead.longitude) });
    const offsiteReason = dto.offsiteReason?.trim() || null;
    if (distance > 200 && !offsiteReason) throw new BadRequestException('Add a reason when checking in outside the customer’s 200 m radius.');
    if (dto.manualLocation && !dto.latitude && !dto.longitude) throw new BadRequestException('Choose a map pin to save a manual check-in location.');
    const open = await this.prisma.fieldVisit.findFirst({ where: { memberId: actor.id, checkOutAt: null }, select: { id: true, leadId: true, checkInAt: true, checkInLat: true, checkInLng: true, distanceFromPin: true, offsiteReason: true } });
    if (open) {
      if (open.leadId === dto.leadId) return { alreadyCheckedIn: true, visit: open };
      throw new ConflictException('Check out of the active customer visit before starting another one.');
    }
    let plannedVisitId: string | null = null;
    if (dto.plannedVisitId) {
      const planned = await this.prisma.plannedVisit.findFirst({ where: { id: dto.plannedVisitId, memberId: actor.id, leadId: dto.leadId, status: 'PLANNED' }, select: { id: true } });
      if (!planned) throw new NotFoundException('The planned visit was not found for this Member and lead.');
      plannedVisitId = planned.id;
    }
    const visit = await this.prisma.$transaction(async (tx) => {
      const row = await tx.fieldVisit.create({ data: {
        sessionId: session.id, plannedVisitId, leadId: dto.leadId, memberId: actor.id,
        checkInAt: new Date(), checkInLat: dto.latitude, checkInLng: dto.longitude,
        accuracyMeters: dto.accuracyMeters, distanceFromPin: distance,
        offsiteReason: dto.manualLocation ? 'Manual map location' : offsiteReason,
      }, select: { id: true, sessionId: true, plannedVisitId: true, leadId: true, checkInAt: true, checkInLat: true, checkInLng: true, accuracyMeters: true, distanceFromPin: true, offsiteReason: true } });
      if (plannedVisitId) await tx.plannedVisit.update({ where: { id: plannedVisitId }, data: { status: 'IN_PROGRESS' } });
      await tx.leadActivity.create({ data: { leadId: dto.leadId, kind: 'SITE_VISIT_CHECK_IN', summary: `Site visit check-in at ${row.checkInAt.toISOString()}`, details: { visitId: row.id, memberId: actor.id, distanceFromPinMeters: Math.round(distance), manualLocation: dto.manualLocation ?? false } } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'SITE_VISIT_CHECK_IN', entityType: 'FieldVisit', entityId: row.id, details: { leadId: dto.leadId } } });
      return row;
    });
    return { alreadyCheckedIn: false, distanceFromPinMeters: Math.round(distance), withinCustomerRadius: distance <= 200, visit };
  }

  async checkOutAtSite(actor: AuthenticatedUser, visitId: string, dto: SiteCheckOutDto) {
    const visit = await this.prisma.fieldVisit.findFirst({ where: { id: visitId, memberId: actor.id }, include: { lead: { select: { id: true, companyName: true, deletedAt: true } } } });
    if (!visit) throw new NotFoundException('Site visit was not found.');
    if (visit.checkOutAt) return { alreadyCheckedOut: true, visit: { id: visit.id, checkInAt: visit.checkInAt, checkOutAt: visit.checkOutAt } };
    if (!visit.lead || visit.lead.deletedAt) throw new NotFoundException('The lead for this site visit is unavailable.');
    const now = new Date();
    const checkedOut = await this.prisma.$transaction(async (tx) => {
      const row = await tx.fieldVisit.update({ where: { id: visit.id }, data: {
        checkOutAt: now, checkOutLat: dto.latitude ?? null, checkOutLng: dto.longitude ?? null,
        outcome: dto.outcome, nextStep: dto.nextStep.trim(), followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : null,
        notes: dto.notes?.trim() || null,
      } });
      if (dto.followUpAt) await tx.leadFollowUp.create({ data: { leadId: visit.leadId!, dueAt: new Date(dto.followUpAt), description: dto.nextStep.trim() } });
      if (visit.plannedVisitId) await tx.plannedVisit.update({ where: { id: visit.plannedVisitId }, data: { status: 'COMPLETED' } });
      await tx.leadActivity.create({ data: { leadId: visit.leadId!, kind: 'SITE_VISIT_CHECK_OUT', summary: `Site visit completed at ${now.toISOString()}`, details: { visitId: visit.id, outcome: dto.outcome, nextStep: dto.nextStep.trim(), followUpAt: dto.followUpAt ?? null } } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'SITE_VISIT_CHECK_OUT', entityType: 'FieldVisit', entityId: visit.id, details: { leadId: visit.leadId } } });
      return row;
    });
    return { alreadyCheckedOut: false, timeOnSiteSeconds: Math.max(0, Math.floor((now.getTime() - visit.checkInAt.getTime()) / 1000)), visit: checkedOut };
  }

  async syncGpsBatch(actor: AuthenticatedUser, dto: GpsBatchDto) {
    if (dto.points.length < 1 || dto.points.length > 250) throw new BadRequestException('A GPS batch must contain between 1 and 250 points.');
    const session = await this.prisma.fieldSession.findFirst({ where: { id: dto.sessionId, userId: actor.id }, select: { id: true, status: true, startedAt: true, endedAt: true } });
    if (!session) throw new NotFoundException('Working session was not found.');
    const invalidTime = dto.points.some((point) => {
      const captured = new Date(point.capturedAt);
      return !Number.isFinite(captured.getTime()) || captured < session.startedAt || (session.endedAt && captured > session.endedAt);
    });
    if (invalidTime) throw new BadRequestException('GPS points must be captured during the owning working session.');
    const existing = await this.prisma.gpsPoint.findMany({ where: { syncKey: { in: dto.points.map((point) => point.clientEventId) } }, select: { syncKey: true, sessionId: true } });
    if (existing.some((point) => point.sessionId !== session.id)) throw new ForbiddenException('A GPS event identifier is already associated with another session.');
    if (hasGpsSequenceConflict(dto.points, [])) throw new ConflictException('Each GPS point in a batch must have a unique sequence number.');
    const rows = dto.points.map((point) => ({
      sessionId: session.id, capturedAt: new Date(point.capturedAt), latitude: point.latitude, longitude: point.longitude,
      accuracy: point.accuracy ?? null, altitude: point.altitude ?? null, speed: point.speed ?? null,
      heading: point.heading ?? null, sequenceNo: point.sequenceNo, syncKey: point.clientEventId,
    }));
    const result = await this.prisma.$transaction(async (tx) => {
      const sequenceRows = await tx.gpsPoint.findMany({ where: { sessionId: session.id, sequenceNo: { in: dto.points.map((point) => point.sequenceNo) } }, select: { sequenceNo: true, syncKey: true } });
      if (hasGpsSequenceConflict(dto.points, sequenceRows)) {
        throw new ConflictException('A different GPS event already uses one of these session sequence numbers.');
      }
      const inserted = await tx.gpsPoint.createMany({ data: rows, skipDuplicates: true });
      const persisted = await tx.gpsPoint.findMany({ where: { sessionId: session.id, syncKey: { in: dto.points.map((point) => point.clientEventId) } }, select: { syncKey: true } });
      await tx.fieldSession.update({ where: { id: session.id }, data: { lastSyncAt: new Date() } });
      const detectedStops = await this.refreshUnplannedStops(tx, session.id);
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'GPS_BATCH_SYNCED', entityType: 'FieldSession', entityId: session.id, details: { received: rows.length, inserted: inserted.count } } });
      return { inserted: inserted.count, detectedStops, acknowledgedEventIds: persisted.map((point) => point.syncKey) };
    });
    return { received: rows.length, inserted: result.inserted, duplicates: rows.length - result.inserted, detectedStops: result.detectedStops, acknowledgedEventIds: result.acknowledgedEventIds };
  }

  private async refreshUnplannedStops(tx: Prisma.TransactionClient, sessionId: string) {
    const radius = Number(process.env.FIELD_STOP_RADIUS_METERS ?? 50);
    if (!Number.isFinite(radius) || radius <= 0) return 0;
    const [points, pins] = await Promise.all([
      tx.gpsPoint.findMany({ where: { sessionId }, orderBy: [{ capturedAt: 'asc' }, { sequenceNo: 'asc' }], select: { capturedAt: true, latitude: true, longitude: true, sequenceNo: true } }),
      tx.lead.findMany({ where: { deletedAt: null, latitude: { not: null }, longitude: { not: null } }, select: { latitude: true, longitude: true } }),
    ]);
    const detected = detectUnplannedStops(points.map(point => ({ capturedAt: point.capturedAt, latitude: Number(point.latitude), longitude: Number(point.longitude), sequenceNo: point.sequenceNo })), pins.map(pin => ({ latitude: Number(pin.latitude), longitude: Number(pin.longitude) })), radius, 10);
    for (const stop of detected) {
      const existing = await tx.fieldStop.findFirst({ where: { sessionId, stopType: 'UNPLANNED', startedAt: stop.startedAt }, select: { id: true } });
      if (existing) await tx.fieldStop.update({ where: { id: existing.id }, data: { endedAt: stop.endedAt, latitude: stop.latitude, longitude: stop.longitude } });
      else await tx.fieldStop.create({ data: { sessionId, startedAt: stop.startedAt, endedAt: stop.endedAt, latitude: stop.latitude, longitude: stop.longitude, stopType: 'UNPLANNED' } });
    }
    return detected.length;
  }

  private async requireFieldMember(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true, isFieldBased: true, role: { select: { key: true } } } });
    if (!user || user.status !== UserStatus.ACTIVE || user.role.key !== 'MEMBER' || !user.isFieldBased) throw new ForbiddenException('Field activity is available only to active field-based Members.');
  }

  private async requireLeadAccess(actor: AuthenticatedUser, leadId: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id: leadId, deletedAt: null }, select: { id: true, ownerId: true } });
    if (!lead) throw new NotFoundException('Lead was not found.');
    if (actor.role.key === 'ADMIN') return lead;
    if (lead.ownerId === actor.id) return lead;
    if (actor.role.key === 'MANAGER' && lead.ownerId) {
      const direct = await this.prisma.user.findFirst({ where: { id: lead.ownerId, managerId: actor.id, status: UserStatus.ACTIVE }, select: { id: true } });
      if (direct) return lead;
    }
    throw new NotFoundException('Lead was not found.');
  }
}
