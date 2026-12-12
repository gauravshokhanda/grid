'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Permission } from '@/components/permission';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
type LeadKind = 'industrial'|'retail'|'teaas';
type Preview = { rows:Array<{row:number;data:Record<string,unknown>}>; errors:Array<{row:number;errors:string[];existingLeadId?:string;existingLeadType?:'INDUSTRIAL'|'RETAIL'|'TEAAS'}>; totalRows:number; validRows:number };

export function LeadImportExport({kind,filters}:{kind:LeadKind;filters:Record<string,string>}) {
  const session=useAppSession(); const fileRef=useRef<HTMLInputElement>(null);
  const [preview,setPreview]=useState<Preview|null>(null); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(''); const [error,setError]=useState('');
  const auth={Authorization:`Bearer ${session?.accessToken??''}`};
  async function download(path:string,name:string){
    if(!session)return; setBusy(true);setError('');
    try{const response=await fetch(`${API_BASE}${path}`,{headers:auth,credentials:'include'});if(!response.ok)throw new Error(`Download failed (${response.status}).`);const blob=await response.blob();const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();URL.revokeObjectURL(url);}catch(e){setError(e instanceof Error?e.message:'Download failed.');}finally{setBusy(false);}
  }
  async function handleFile(file?:File){
    if(!file||!session)return;setBusy(true);setError('');setMessage('');setPreview(null);
    try{const form=new FormData();form.append('file',file);const response=await fetch(`${API_BASE}/leads/${kind}/import/preview`,{method:'POST',headers:auth,body:form,credentials:'include'});const result=await response.json() as Preview & {message?:string};if(!response.ok)throw new Error(result.message??`Preview failed (${response.status}).`);setPreview(result);}catch(e){setError(e instanceof Error?e.message:'Preview failed.');}finally{setBusy(false);}
  }
  async function commit(){
    if(!preview||!session)return;setBusy(true);setError('');
    try{const result=await apiRequest<{summary:{total:number;imported:number;rejected:number};rejected:Array<{row:number;errors:string[];existingLeadId?:string;existingLeadType?:'INDUSTRIAL'|'RETAIL'|'TEAAS'}>}>(`/leads/${kind}/import`,{method:'POST',headers:auth,body:JSON.stringify({rows:preview.rows})});setMessage(`Imported ${result.summary.imported}; rejected ${result.summary.rejected}.`);setPreview(result.rejected.length?{...preview,rows:[],validRows:0,errors:[...preview.errors,...result.rejected]}:null);}catch(e){setError(e instanceof Error?e.message:'Import failed.');}finally{setBusy(false);}
  }
  const query=new URLSearchParams(Object.entries(filters).filter(([,v])=>v));
  return <div className="lead-import-export-actions">
    <Permission module={`${kind.toUpperCase()}_LEADS`} action="import"><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void download(`/leads/${kind}/import/template`,`${kind}-lead-import-template.xlsx`)}>Excel template</button><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>fileRef.current?.click()}>{busy?'Processing…':'Import Excel'}</button><input ref={fileRef} hidden type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e=>void handleFile(e.target.files?.[0])}/></Permission>
    <Permission module={`${kind.toUpperCase()}_LEADS`} action="export"><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void download(`/leads/${kind}/export${query.size?`?${query}`:''}`,`${kind}-leads.csv`)}>Export CSV</button></Permission>
    {message&&<span role="status">{message}</span>}{error&&<span role="alert" className="error-message">{error}</span>}
    {preview&&<section className="content-card" aria-label="Import preview"><h2>Import preview</h2><p>{preview.validRows} valid rows of {preview.totalRows}</p>{preview.errors.map(e=><p key={e.row} className="error-message">Row {e.row}: {e.errors.join(' ')}{e.existingLeadId&&e.existingLeadType&&<>{' '}<Link href={`/leads/${e.existingLeadType.toLowerCase()}/${e.existingLeadId}`}>Open existing lead</Link></>}</p>)}{preview.rows.slice(0,5).map(r=><pre key={r.row}>Row {r.row}: {JSON.stringify(r.data)}</pre>)}<button type="button" className="btn btn-primary" disabled={busy||!preview.validRows} onClick={()=>void commit()}>Import {preview.validRows} valid rows</button><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setPreview(null)}>Cancel</button></section>}
  </div>;
}
