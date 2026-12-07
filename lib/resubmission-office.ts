type Row=Record<string,any>;
export function resubmissionOffice(application:Row,revisions:Row[]):string{
 if(application.status!=='Resubmitted')return application.current_office;
 const resolved=revisions.filter(item=>item.application_id===application.id&&item.resolved_at).sort((a,b)=>String(b.resolved_at).localeCompare(String(a.resolved_at)));
 if(!resolved.length)return application.current_office;
 const latest=resolved[0].resolved_at;
 const offices=[...new Set(resolved.filter(item=>item.resolved_at===latest).map(item=>item.office==='engineering'?'Engineering Office':item.office==='mpdc'?'MPDC':'').filter(Boolean))];
 return offices.length?offices.join(' / '):application.current_office;
}
