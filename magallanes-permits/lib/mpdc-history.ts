type Row=Record<string,any>;
export function mpdcHistoryResult(status:string):string{return status==='Compliant'?"Passed to Mayor's Office":status==='For Revision'?'Revision':status;}
export type HistoryCategory='All'|'Reviewed'|'Returned';
export function filterMpdcHistory(applications:Row[],evaluations:Row[],filters:{category:HistoryCategory;result:string;permitType:string;search:string;applicationNoOnly?:boolean}){
 const byId=new Map(applications.map(application=>[application.id,application]));
 const query=filters.search.trim().toLowerCase();
 const saved=evaluations.filter(evaluation=>evaluation.office==='mpdc');
 const rows=saved.map(evaluation=>({evaluation,application:byId.get(evaluation.application_id),recorded:true}));
 return rows.filter(({evaluation,application})=>{
  if(filters.category==='Returned'&&evaluation.status!=='For Revision')return false;
  if(filters.category==='Reviewed'&&['Pending','Under Review','For Revision'].includes(evaluation.status))return false;
  if(filters.result!=='All'&&evaluation.status!==filters.result&&mpdcHistoryResult(evaluation.status)!==filters.result)return false;
  if(filters.permitType!=='All'&&application?.project?.permit_type!==filters.permitType)return false;
  if(filters.applicationNoOnly)return !query||[application?.application_number,application?.reference_number].some(value=>String(value||'').toLowerCase().includes(query));
  return !query||[application?.reference_number,application?.applicant?.full_name,application?.project?.project_name,evaluation.status,mpdcHistoryResult(evaluation.status),evaluation.comments].some(value=>String(value||'').toLowerCase().includes(query));
 }).sort((a,b)=>String(b.evaluation.created_at||'').localeCompare(String(a.evaluation.created_at||''))||String(b.evaluation.id).localeCompare(String(a.evaluation.id)));
}
