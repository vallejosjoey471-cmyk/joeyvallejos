type Row=Record<string,any>;
export function revisionApplicationRecords(applications:Row[],revisions:Row[],role:string):Row[]{
 const apps=new Map(applications.map(item=>[item.id,item]));const latest=new Map<string,string>();for(const item of revisions)if(item.resolved_at&&String(item.resolved_at)>(latest.get(item.application_id)||''))latest.set(item.application_id,String(item.resolved_at));
 const selected=new Map<string,Row>();
 for(const item of [...revisions].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))){const app=apps.get(item.application_id);if(!app||(role!=='admin'&&app.status==='Resubmitted')||!['For Revision','Resubmitted'].includes(app.status)||(role!=='admin'&&item.office!==role))continue;if(item.resolved_at&&(app.status!=='Resubmitted'||String(item.resolved_at)!==latest.get(item.application_id)))continue;const key=item.application_id+':'+item.office;if(!selected.has(key))selected.set(key,item);}
 return [...selected.values()];
}
