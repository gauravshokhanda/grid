import ExcelJS = require('exceljs');
import { ForbiddenException } from '@nestjs/common';
import { LeadsService } from './leads.service';

const admin = {id:'admin',displayName:'Admin',email:null,phone:null,role:{key:'ADMIN',name:'Admin'},permissions:[],sessionId:'s'};
const member = {id:'member',displayName:'Member',email:null,phone:null,role:{key:'CUSTOM_IMPORTER',name:'Importer'},permissions:[],sessionId:'s',grants:[{moduleKey:'INDUSTRIAL_LEADS',actions:['view'],scope:'OWN' as const}]};

describe('Lead Excel import and CSV export helpers',()=>{
  function service(prisma:Record<string,unknown>={}) { return new LeadsService(prisma as never); }
  async function industrialWorkbook(svc:LeadsService, rows:Array<Record<string,unknown>>) {
    const bytes=await svc.leadImportTemplate('industrial'); const workbook=new ExcelJS.Workbook(); await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer); const sheet=workbook.worksheets[0];
    const headers=sheet.getRow(1).values as string[];
    rows.forEach((row,index)=>{const target=sheet.getRow(index+3);for(const [header,value] of Object.entries(row)){const column=headers.indexOf(header);if(column>=0)target.getCell(column).value=value as ExcelJS.CellValue;}});
    return Buffer.from(await workbook.xlsx.writeBuffer() as ArrayBuffer);
  }
  it('parses valid XLSX rows and reports row-level missing required values',async()=>{
    const svc=service({lead:{findFirst:jest.fn().mockResolvedValue(null)}}); const bytes=await industrialWorkbook(svc,[{'Company name':'Synthetic Lead','City':'Hyd','Daily consumption minimum':2},{'City':'No company'}]);
    const parsed=await svc.parseLeadWorkbook('industrial',bytes);
    expect(parsed.rows).toHaveLength(1);expect(parsed.rows[0].data.companyName).toBe('Synthetic Lead');
    const preview=await svc.previewLeadWorkbook(admin,'industrial',bytes);
    expect(preview.validRows).toBe(1);expect(preview.errors).toEqual([{row:4,errors:['Company name is required.']}]);
  });
  it('rejects case-insensitive existing-name duplicates and returns an authorized lead reference',async()=>{
    const prisma={lead:{findFirst:jest.fn().mockResolvedValue({id:'existing',leadType:'INDUSTRIAL',ownerId:'admin',companyName:'Synthetic Lead'})}};const svc=service(prisma);
    const result=await svc.previewLeadWorkbook(admin,'industrial',await industrialWorkbook(svc,[{'Company name':'Synthetic Lead'}]));
    expect(result.rows).toHaveLength(0);expect(result.errors[0].row).toBe(3);expect(result.errors[0].existingLeadId).toBe('existing');
  });
  it('denies imports without the dynamic Import grant before touching storage',async()=>{
    const lead={findFirst:jest.fn()};const svc=service({lead});
    await expect(svc.previewLeadWorkbook(member,'industrial',Buffer.from('x'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(lead.findFirst).not.toHaveBeenCalled();
  });
  it('sorts calculated values before pagination and protects CSV formulas',()=>{
    const svc=service() as unknown as {sortAndPage:(rows:Array<Record<string,unknown>>,query:{page?:number;limit?:number;sortBy?:string;sortOrder?:'asc'|'desc'})=>{data:Array<Record<string,unknown>>;total:number};csvCell:(value:unknown)=>string};
    expect(svc.sortAndPage([{score:10},{score:90},{score:40}],{sortBy:'score',sortOrder:'desc',page:1,limit:2}).data.map(r=>r.score)).toEqual([90,40]);
    expect(svc.csvCell(-120)).toBe('"-120"');
    expect(svc.csvCell('=1+1')).toBe('"\'=1+1"');
  });
  it('exports the applied Retail filters and keeps margin columns Admin-only',async()=>{
    const svc=service() as LeadsService;
    const rows=[{companyName:'Synthetic Retail',city:'Hyd',state:null,primaryContact:null,businessType:'Hotel',vendorName:null,cylindersPerMonth:4,dealValuePerYear:'500',score:10,priority:'LOW',marginPerMonth:'25',stageLabel:'New',followUpDue:null,owner:null,createdAt:new Date('2026-01-01')}];
    const list=jest.spyOn(svc,'listRetail').mockResolvedValue({data:rows as never,total:1,page:1,limit:20});
    const memberActor={...admin,role:{key:'MEMBER',name:'Member'}};
    const memberCsv=await svc.exportRetail({search:'Synthetic',stage:'NEW',sortBy:'companyName'},memberActor);
    expect(list).toHaveBeenCalledWith(memberActor,expect.objectContaining({search:'Synthetic',stage:'NEW',sortBy:'companyName',page:1}));
    expect(memberCsv).not.toContain('Margin per month');expect(memberCsv).not.toContain('25');
    const adminCsv=await svc.exportRetail({},admin);expect(adminCsv).toContain('Margin per month (Admin only)');expect(adminCsv).toContain('25');
  });
});
