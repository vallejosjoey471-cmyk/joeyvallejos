type Row=Record<string,any>;
export function engineeringHistoryRecords(evaluations:Row[],_statusHistory:Row[]=[]):Row[]{
 return evaluations.filter(row=>row.office==='engineering'&&['Passed','For Revision','Revision','Pass to MPDC'].includes(row.status)).map((row):Row=>({...row,id:'evaluation:'+row.id,stored_status:row.status,status:['Passed','Pass to MPDC'].includes(row.status)?'Pass to MPDC':'Revision',record_type:'evaluation'})).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id).localeCompare(String(a.id)));
}
const names:Record<string,string>={engineering:'Engineering Office','engineering office':'Engineering Office',mpdc:'MPDC',mayor:"Mayor's Office","mayor's office":"Mayor's Office",admin:'Admin'};
export function applicationOffices(history:Row[],currentOffice?:string):Row[]{
 const offices=new Map<string,Row>();
 for(const row of [...history].sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')))){
  const name=names[String(row.office||row.responsible_office||'').trim().toLowerCase()];if(!name)continue;
  offices.set(name,{office:name,status:row.status,created_at:row.created_at});
 }
 const current=names[String(currentOffice||'').trim().toLowerCase()];
 if(current&&!offices.has(current))offices.set(current,{office:current,status:'Current office',created_at:null});
 return [...offices.values()].sort((a,b)=>Number(b.office===current)-Number(a.office===current)||String(b.created_at||'').localeCompare(String(a.created_at||''))||String(a.office).localeCompare(String(b.office)));
}
