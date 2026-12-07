'use client';
import {useEffect,useId,useState} from 'react';
import {Clock3,LoaderCircle,RefreshCw} from 'lucide-react';
import {getSupabase} from '../lib/supabase';
import ApplicationQr from './application-qr';
import './client-application-tracking.css';
type Row=Record<string,any>;
type State={key:string;loading:boolean;application:Row|null;events:Row[];error:string};
function eventDate(value:string){const parsed=new Date(value);return Number.isNaN(parsed.getTime())?'Date unavailable':parsed.toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'});}
export default function ClientApplicationTracking({application,userId,showQr=true}:{application:Row;userId:string;showQr?:boolean}){
 const historyTitleId=useId();
 const [retry,setRetry]=useState(0);
 const identity=`${userId}:${application.id}:${application.updated_at||''}:${application.status}:${application.tracking_token||''}`;
 const [state,setState]=useState<State>({key:'',loading:true,application:null,events:[],error:''});
 const current=state.key===identity?state:{key:identity,loading:true,application:null,events:[],error:''};
 useEffect(()=>{
  let active=true;
  setState({key:identity,loading:true,application:null,events:[],error:''});
  async function load(){
   let owned:Row|null=null;
   try{
    const db=getSupabase();
    const auth=await db.auth.getUser();
    if(!active)return;
    if(auth.error||auth.data.user?.id!==userId||application.applicant_id!==userId)throw new Error('ownership');
    const result=await db.from('applications').select('*').eq('id',application.id).eq('applicant_id',userId).single();
    if(!active)return;
    if(result.error||!result.data||result.data.applicant_id!==userId)throw new Error('ownership');
    owned=result.data;
    const history=await db.from('application_status_history').select('id,application_id,status,office,remarks,created_at').eq('application_id',application.id).order('created_at',{ascending:true}).order('id',{ascending:true});
    if(!active)return;
    if(history.error)throw new Error('history');
    setState({key:identity,loading:false,application:owned,events:history.data||[],error:''});
   }catch{
    if(active)setState({key:identity,loading:false,application:owned,events:[],error:owned?'We could not load this application’s process history. Please try again.':'We could not verify access to this application. Please refresh or sign in again.'});
   }
  }
  void load();
  return()=>{active=false;};
 },[identity,application.id,application.applicant_id,userId,retry]);
 const summary=current.application||application;
 return <div className="client-tracking-timeline"><section className="ctt-summary" aria-label="Current application status"><div><span>Current status</span><strong className={/Revision/i.test(summary.status)?'ctt-revision-status':undefined}>{summary.status}</strong></div><div><span>Responsible office</span><strong>{summary.current_office||'Not assigned'}</strong></div></section>
  <section className="ctt-history" aria-labelledby={historyTitleId}><div className="ctt-heading"><Clock3 size={19} aria-hidden="true"/><div><h2 id={historyTitleId}>Application process</h2><p>Recorded updates from the beginning to the latest activity. All times are in Philippine time.</p></div></div>
   {current.loading?<div className="ctt-message" role="status"><LoaderCircle className="spin" size={18}/>Loading application history…</div>:current.error?<div className="ctt-message ctt-error" role="alert"><p>{current.error}</p><button type="button" className="btn small" onClick={()=>setRetry(value=>value+1)}><RefreshCw size={14}/>Try again</button></div>:current.events.length?<ol className="ctt-events">{current.events.map((event,index)=><li key={event.id} className={[index===current.events.length-1?'ctt-latest':'',/Revision/i.test(event.status)?'ctt-revision':''].filter(Boolean).join(' ')}><span className="ctt-node" aria-hidden="true"/><div className="ctt-event-heading"><h3>{event.status}</h3>{index===current.events.length-1&&<span className="ctt-latest-label">Latest update</span>}</div><time dateTime={event.created_at}>{eventDate(event.created_at)}</time><p className="ctt-office">{event.office||'Office not recorded'}</p>{event.remarks&&<p className="ctt-remarks">{event.remarks}</p>}</li>)}</ol>:<p className="ctt-message">No process updates have been recorded for this application yet. Its current status is shown above.</p>}
  </section>
  {showQr&&current.application&&<ApplicationQr key={`${current.application.id}:${current.application.tracking_token||''}`} token={current.application.tracking_token} reference={current.application.reference_number}/>}
 </div>;
}