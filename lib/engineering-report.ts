type Row=Record<string,any>;
export const manilaDay=(value:string)=>{const date=new Date(value);return Number.isNaN(date.getTime())?'':new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);};
function officeReport(applications:Row[],evaluations:Row[],from:string,through:string,permitType:string,config:{office:string;currentOffice:string;positive:string;waitingStatuses?:string[]}){
 const invalid=!!from&&!!through&&from>through;
 const inPeriod=(value:string)=>{const day=value?manilaDay(value):'';return !invalid&&!!day&&(!from||day>=from)&&(!through||day<=through);};
 const apps=applications.filter(a=>a.status!=='Draft'&&(!permitType||a.project?.permit_type===permitType));
 const ids=new Set(apps.map(a=>a.id));
 const received=apps.filter(a=>inPeriod(a.submitted_at));
 const actions=evaluations.filter(e=>e.office===config.office&&ids.has(e.application_id)&&!['Pending','Under Review'].includes(e.status)&&inPeriod(e.created_at));
 const latest=new Map<string,Row>();
 for(const e of [...actions].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))||String(b.id).localeCompare(String(a.id))))if(!latest.has(e.application_id))latest.set(e.application_id,e);
 const current=apps.filter(a=>a.current_office===config.currentOffice);
 const revision=current.filter(a=>a.status==='For Revision');
 const waiting=current.filter(a=>(!config.waitingStatuses||config.waitingStatuses.includes(a.status))&&a.status!=='For Revision'&&!['Approved','Released','Paper Released','Ready for Release','Rejected'].includes(a.status));
 const monthly=new Map<string,{month:string;received:number;evaluated:number}>();
 const add=(month:string)=>{if(!monthly.has(month))monthly.set(month,{month,received:0,evaluated:0});return monthly.get(month)!;};
 // Keep empty months so gaps in activity remain visible.
 const activityMonths=[...received.map(a=>manilaDay(a.submitted_at).slice(0,7)),...actions.map(e=>manilaDay(e.created_at).slice(0,7))].sort();
 const first=from?.slice(0,7)||activityMonths[0];const last=through?.slice(0,7)||activityMonths.at(-1);
 if(!invalid&&first&&last){let cursor=first;while(cursor<=last){add(cursor);const [y,m]=cursor.split('-').map(Number);cursor=m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`;}}
 for(const a of received)add(manilaDay(a.submitted_at).slice(0,7)).received++;
 const monthIds=new Set<string>();for(const e of actions){const month=manilaDay(e.created_at).slice(0,7);const key=month+':'+e.application_id;if(!monthIds.has(key)){add(month).evaluated++;monthIds.add(key);}}
 const results=[...latest.values()];
 const types=[...new Set([...apps.map(a=>a.project?.permit_type||'Not specified')])].sort();
 const summary=types.map(type=>{const typeIds=new Set(apps.filter(a=>(a.project?.permit_type||'Not specified')===type).map(a=>a.id));const reviews=results.filter(e=>typeIds.has(e.application_id));return {type,received:received.filter(a=>typeIds.has(a.id)).length,evaluated:reviews.length,passed:reviews.filter(e=>e.status===config.positive).length,revision:reviews.filter(e=>e.status==='For Revision').length,other:reviews.filter(e=>![config.positive,'For Revision'].includes(e.status)).length,actions:actions.filter(e=>typeIds.has(e.application_id)).length};});
 return {invalid,received:received.length,evaluated:latest.size,passed:results.filter(e=>e.status===config.positive).length,revision:results.filter(e=>e.status==='For Revision').length,actions:actions.length,current:current.length,waiting:waiting.length,awaitingClient:revision.length,monthly:[...monthly.values()].sort((a,b)=>a.month.localeCompare(b.month)),summary};
}

export function engineeringReport(applications:Row[],evaluations:Row[],from:string,through:string,permitType=''){
 return officeReport(applications,evaluations,from,through,permitType,{office:'engineering',currentOffice:'Engineering Office',positive:'Passed'});
}
export function mpdcReport(applications:Row[],evaluations:Row[],notifications:Row[],from:string,through:string,permitType=''){
 // Each MPDC reviewer receives these durable assignments in sequential and parallel flows.
 // Never infer an assignment date from client submission or the application's updated_at.
 const assigned=new Map<string,string>();
 for(const note of notifications){
  if(note.title!=='MPDC review assigned'||!note.application_id||!note.created_at||!manilaDay(note.created_at))continue;
  const previous=assigned.get(note.application_id);
  if(!previous||new Date(note.created_at).getTime()<new Date(previous).getTime())assigned.set(note.application_id,note.created_at);
 }
 const reviewed=new Set(evaluations.filter(e=>e.office==='mpdc').map(e=>e.application_id));
 const scoped=applications.filter(a=>a.status!=='Draft'&&(a.mpdc_routed||a.current_office==='MPDC'||reviewed.has(a.id)||assigned.has(a.id))&&(!permitType||a.project?.permit_type===permitType));
 const missingRouting=scoped.filter(a=>!assigned.has(a.id)).length;
 const source=scoped.map(a=>({...a,submitted_at:assigned.get(a.id)||''}));
 const result=officeReport(source,evaluations,from,through,permitType,{office:'mpdc',currentOffice:'MPDC',positive:'Compliant',waitingStatuses:['Pending MPDC Evaluation','Under MPDC Evaluation','Resubmitted']});
 return {...result,compliant:result.passed,missingRouting};
}

export function evaluationStatusSummary(applications:Row[],evaluations:Row[],office:'engineering'|'mpdc',permitType:string,statusFor:(application:Row,review?:Row)=>string){
 const statuses=office==='engineering'?['Pending','Under Review','For Revision','Completed','Released']:['Pending','Under Review','For Revision','Completed'];
 const latest=new Map<string,Row>();
 for(const review of [...evaluations].filter(item=>item.office===office).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id).localeCompare(String(a.id))))if(!latest.has(review.application_id))latest.set(review.application_id,review);
 const groups=new Map<string,Record<string,number>>();
 for(const application of applications){
  const type=application.project?.permit_type||'Not specified';
  if(permitType&&type!==permitType)continue;
  const counts=groups.get(type)||Object.fromEntries(statuses.map(status=>[status,0]));
  groups.set(type,counts);
  const status=statusFor(application,latest.get(application.id));
  if(statuses.includes(status))counts[status]++;
 }
 return {statuses,rows:[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([type,counts])=>({type,counts}))};
}
