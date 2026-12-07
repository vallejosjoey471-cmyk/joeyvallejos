'use client';
import {useState} from 'react';
import {Plus,UserRound} from 'lucide-react';
import ClientApplicationTracking from './client-application-tracking';
type Row=Record<string,any>;
type Props={busy:boolean;userId:string;applications:Row[];applicantName?:string;onNavigate:(page:string)=>void;onViewQr:(id:string)=>void};
export default function ClientDashboard({busy,userId,applications,applicantName,onNavigate,onViewQr}:Props){
 const [activeId,setActiveId]=useState('');
 const owned=applications.filter(application=>application.applicant_id===userId);
 const active=owned.find(application=>application.id===activeId)||owned[0];
 return <div className="client-dashboard">
  <section className="eng-banner municipal-dashboard-banner" aria-label="Municipality of Magallanes"><div className="eng-banner-image" aria-hidden="true"/><div className="eng-banner-copy"><span className="eng-banner-eyebrow">YOUR BUILDING PERMIT PORTAL</span><h1>Municipality of Magallanes</h1><p>BuildTrack</p></div></section>
  <section className="eng-card client-progress" aria-label="Registered applicant"><div className="eng-card-heading"><div><h2>Hello, {applicantName?.trim()||'Applicant'}!</h2><p className="client-help-note"><UserRound size={14}/>Registered Applicant</p></div><button type="button" className="client-apply" disabled={busy} onClick={()=>onNavigate('Apply for Building Permit')}><Plus size={15}/>New Application</button></div></section>
  <section className="eng-card client-journey-card"><div className="eng-card-heading"><div className="client-journey-heading"><div className="client-journey-title"><h2>Application Journey</h2><button type="button" className="btn" disabled={busy||!active||!active.tracking_token} title={active?.reference_number} onClick={()=>active&&onViewQr(active.id)}>View QR</button></div><p>Follow your applications' recorded status and office updates.</p></div></div><div className="client-journey-body">{owned.length?owned.map((application,index)=><details className={'client-journey-entry'+(/Revision/i.test(application.status)?' client-journey-revision':'')} key={userId+':'+application.id} open={index===0} onToggle={event=>{if(event.currentTarget.open)setActiveId(application.id);}}><summary><strong>{application.reference_number}</strong><span>{application.status}</span></summary><ClientApplicationTracking application={application} userId={userId} showQr={false}/></details>):<p>No applications yet. Start an application to see its journey here.</p>}</div></section>
 </div>;
}
