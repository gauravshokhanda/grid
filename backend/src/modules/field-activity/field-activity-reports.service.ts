import { ForbiddenException, Injectable } from '@nestjs/common';
import ExcelJS = require('exceljs');
import PDFDocument = require('pdfkit');
import { AuthenticatedUser } from '../auth/auth.types';
import { FieldActivityService } from './field-activity.service';

@Injectable()
export class FieldActivityReportsService {
  constructor(private readonly fieldActivity: FieldActivityService) {}

  async excel(actor: AuthenticatedUser, date?: string, officeId?: string) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin field reports are restricted to Admin.');
    const data = await this.fieldActivity.adminOverview(actor, date, officeId);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Grid V2'; workbook.subject = 'Authorized local Field Activity day report';
    const summary = workbook.addWorksheet('Summary');
    summary.addRows([
      ['Grid V2 · Field day report'], ['Date', data.date], ['Timezone', data.timezone], [],
      ['Field Members', data.summary.fieldMembers], ['Active sessions', data.summary.activeSessions], ['On visits', data.summary.onVisit], ['Travelling', data.summary.travelling], ['Unplanned stops', data.summary.unplannedStops], ['No signal', data.summary.noSignal], ['Visits', data.summary.visits], ['Recorded GPS path distance (m)', data.summary.distanceMeters],
    ]);
    summary.getRow(1).font = { bold: true, size: 16, color: { argb: 'FF1B5E3F' } };
    const team = workbook.addWorksheet('Team day');
    team.addRow(['Member','Manager','Office','Status','Attendance','Check-in','Check-out','Visits','Recorded path distance (m)','Latest point','Last location time','Unplanned stops']);
    for (const member of data.members) team.addRow([member.member.displayName,member.member.manager?.displayName ?? '',member.member.office?.name ?? '',member.status,member.attendance?.status ?? '',member.attendance?.checkInAt ?? '',member.attendance?.checkOutAt ?? '',member.visits.length,member.route?.recordedPathDistanceMeters ?? 0,member.lastLocation ? `${member.lastLocation.latitude}, ${member.lastLocation.longitude}` : '',member.lastLocation?.capturedAt ?? '',member.unplannedStops.length]);
    const visits = workbook.addWorksheet('Visit log');
    visits.addRow(['Member','Customer','Arrived','Left','Time on site (seconds)','Check-in coordinates','Check-out coordinates']);
    for (const member of data.members) for (const visit of member.visits) visits.addRow([member.member.displayName,visit.companyName,visit.checkInAt,visit.checkOutAt ?? '',visit.timeOnSiteSeconds ?? '',visit.checkInLat != null ? `${visit.checkInLat}, ${visit.checkInLng}` : '',visit.checkOutLat != null ? `${visit.checkOutLat}, ${visit.checkOutLng}` : '']);
    const flags = workbook.addWorksheet('Flags');
    flags.addRow(['Member','Flag','Started','Last location time']);
    for (const alert of data.alerts) flags.addRow([alert.memberName,alert.type,alert.lastLocationAt ?? '',alert.lastLocationAt ?? '']);
    const style = (sheet: ExcelJS.Worksheet) => {
      const header = sheet.getRow(1); header.font = { bold: true, color: { argb: 'FFFFFFFF' } }; header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF233B50' } }; header.alignment = { vertical: 'middle', wrapText: true };
      sheet.views = [{ state: 'frozen', ySplit: 1 }]; sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1,sheet.rowCount), column: sheet.columnCount } };
      sheet.columns.forEach(column => { column.width = Math.max(16, Math.min(34, ...Array.from({length: sheet.rowCount}, (_,i) => String(sheet.getCell(i+1,column.number).text ?? '').length + 2))); });
    };
    for (const sheet of workbook.worksheets) style(sheet);
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async pdf(actor: AuthenticatedUser, date?: string, officeId?: string) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Admin field reports are restricted to Admin.');
    const data = await this.fieldActivity.adminOverview(actor, date, officeId);
    return new Promise<Buffer>((resolve, reject) => {
      const pdf = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 34 });
      const chunks: Buffer[] = [];
      pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdf.on('end', () => resolve(Buffer.concat(chunks)));
      pdf.on('error', reject);
      pdf.fontSize(20).fillColor('#1B5E3F').text('Grid V2 · Field day report');
      pdf.moveDown(0.3).fontSize(10).fillColor('#333333').text(`Date: ${data.date} · Timezone: ${data.timezone}`);
      pdf.moveDown().fontSize(11).text(`Field Members ${data.summary.fieldMembers}   Active ${data.summary.activeSessions}   Visits ${data.summary.visits}   Unplanned stops ${data.summary.unplannedStops}   No signal ${data.summary.noSignal}   Recorded GPS path ${(data.summary.distanceMeters/1000).toFixed(2)} km`);
      pdf.moveDown().fontSize(13).fillColor('#1B5E3F').text('Team day');
      pdf.moveDown(0.3).fontSize(8).fillColor('#222222').text('Member | Manager | Office | Status | Attendance | Check-in | Check-out | Visits | GPS path m | Flags');
      pdf.moveDown(0.2);
      for (const member of data.members) {
        const row = `${member.member.displayName} | ${member.member.manager?.displayName ?? '—'} | ${member.member.office?.name ?? '—'} | ${member.status} | ${member.attendance?.status ?? '—'} | ${this.time(member.attendance?.checkInAt)} | ${this.time(member.attendance?.checkOutAt)} | ${member.visits.length} | ${member.route?.recordedPathDistanceMeters ?? 0} | ${member.unplannedStops.length}`;
        pdf.fontSize(8).text(row, { width: 770 });
        if (pdf.y > 510) pdf.addPage();
      }
      pdf.addPage().fontSize(13).fillColor('#1B5E3F').text('Visit log');
      pdf.moveDown(0.4).fontSize(8).fillColor('#222222');
      const allVisits = data.members.flatMap(member => member.visits.map(visit => ({ member: member.member.displayName, visit })));
      if (!allVisits.length) pdf.text('No customer visits recorded for this date.');
      for (const {member,visit} of allVisits) pdf.text(`${member} · ${visit.companyName} · arrived ${this.time(visit.checkInAt)} · left ${this.time(visit.checkOutAt)} · on site ${visit.timeOnSiteSeconds == null ? 'in progress' : `${Math.floor(visit.timeOnSiteSeconds/60)} min`}`, { width: 770 });
      pdf.moveDown().fontSize(8).fillColor('#555555').text('Recorded-path distance is calculated between GPS samples and is not road-network mileage. Map tiles are unavailable because no provider is configured.');
      pdf.end();
    });
  }

  private time(value?: Date | string | null) { return value ? new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '—'; }
}
