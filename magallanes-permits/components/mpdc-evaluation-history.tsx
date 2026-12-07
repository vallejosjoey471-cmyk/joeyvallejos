'use client';
import {useState} from 'react';
import {Search} from 'lucide-react';
import {filterMpdcHistory,mpdcHistoryResult} from '../lib/mpdc-history';
type Row=Record<string,any>;
type Props={applications:Row[];evaluations:Row[];result:string;onResult:(result:string)=>void;search:string;onSearch:(search:string)=>void;busy:boolean;onOpen:(application:Row,tab:string)=>void};
const recordedDate=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'});
export default function MpdcEvaluationHistory({applications,evaluations,result,onResult,search,onSearch,busy,onOpen}:Props){
 const [permitType,setPermitType]=useState('All');
 const rows=filterMpdcHistory(applications,evaluations,{category:'All',result:'All',permitType,search,applicationNoOnly:true});
 const results=['Under Review','Revision',"Passed to Mayor's Office",'Not Compliant'];
 const applicationCount=new Set(rows.map(row=>row.evaluation.application_id)).size;
 function clear(){onResult('All');setPermitType('All');onSearch('');}
 return <section className="panel"><div className="panel-head"><div><h2>Evaluation History</h2><p>Saved MPDC evaluations, including reviewed applications and returns for revision.</p></div></div><div className="toolbar" style={{flexWrap:'wrap'}}>
  <label className="search"><Search/><input aria-label="Application No." placeholder="Search Application No." value={search} onChange={event=>onSearch(event.target.value)}/></label>

  <label className="field"><span>Permit type</span><select aria-label="Filter history permit type" value={permitType} onChange={event=>setPermitType(event.target.value)}><option value="All">All permit types</option><option>Building Permit</option><option>Occupancy Permit</option></select></label>
  <button type="button" className="btn small" onClick={clear}>Clear Filters</button>
 </div>{rows.length?<div className="table-wrap"><table><thead><tr><th>Application</th><th>Name</th><th>Evaluation result</th><th>Recorded on</th><th>Action</th></tr></thead><tbody>{rows.map(({evaluation,application})=><tr key={evaluation.id}><td>{application?.reference_number||'Application unavailable'}</td><td>{application?.applicant?.full_name||'Not available'}</td><td><span className={/Revision/i.test(evaluation.status)?'badge red':'badge'}>{mpdcHistoryResult(evaluation.status)}</span></td><td>{evaluation.created_at?recordedDate.format(new Date(evaluation.created_at)):'Not recorded'}</td><td><button type="button" className="btn small" disabled={busy||!application} onClick={()=>application&&onOpen(application,'Evaluation')}>View</button></td></tr>)}</tbody></table></div>:<div className="panel-body"><p>No saved evaluations match your filters.</p></div>}<div className="table-footer"><span>{applicationCount} applications | {rows.length} recorded evaluations</span><span>Philippine time (UTC+8)</span></div></section>;
}
