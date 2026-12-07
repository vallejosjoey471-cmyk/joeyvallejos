'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

import {trackingStatus,trackingSummary} from '../lib/tracking-status';
import './public-tracking.css';
type Tracking={reference_number:string;status:string;current_office:string;office_remarks?:string;submitted_at:string;updated_at:string;history:{id:string;status:string;office:string;created_at:string;updated_by:string}[]};
const date=(value:string)=>new Date(value).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'});
export default function PublicTracking({token,initialRecord,initialError='',initialChecked=''}:{token:string;initialRecord?:Tracking|null;initialError?:string;initialChecked?:string}){
 const [record,setRecord]=useState<Tracking|null>(initialRecord||null);const [loading,setLoading]=useState(false);const [error,setError]=useState(initialError);const [checked,setChecked]=useState(initialChecked);
 const inFlight=useRef(false);
 const refresh=useCallback(async()=>{
  if(inFlight.current)return;
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token)){setRecord(null);setError('This tracking link is invalid.');setLoading(false);return;}
  inFlight.current=true;setLoading(true);
  try{
   const response=await fetch(`/api/tracking/${encodeURIComponent(token)}`,{cache:'no-store',signal:AbortSignal.timeout(15000)});
   const result=await response.json();
   if(!response.ok){if(response.status===404)setRecord(null);throw new Error(result.error||'Unable to load tracking. Please try again.');}
   setRecord(result.application);setError('');setChecked(new Date().toISOString());
  }catch(error){setError(error instanceof Error?error.message:'Unable to load tracking.');}
  finally{inFlight.current=false;setLoading(false);}
 },[token]);
 useEffect(()=>{void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},5000);return()=>clearInterval(timer);},[refresh]);
 return <main className="public-tracking"><header><img src="/assets/magallanes-logo.png" width={48} height={48} alt="Municipality of Magallanes"/><div><strong>MAGALLANES</strong><p>Application tracking</p></div><a href="/">Permit portal</a></header><div className="tracking-content"><div className="tracking-title"><div><p>BUILDING PERMIT PORTAL</p><h1>Track your application</h1></div><form action={`/track/${encodeURIComponent(token)}`} onSubmit={event=>{event.preventDefault();void refresh();}}><button type="submit" className="btn" disabled={loading}>{loading?'Updating...':'Refresh status'}</button></form></div>{error&&<div className="notice error" role="alert">{error}</div>}{!record&&loading&&<p role="status">Loading application status...</p>}{record&&<><section className="tracking-current"><span>{record.reference_number}</span><h2>{trackingStatus(record.status)}</h2><p className="tracking-summary" aria-live="polite">{trackingSummary(record.status)}</p><div className="tracking-office"><h3>Latest office</h3><p>{record.current_office}</p></div><div className="tracking-office-remarks"><h3>Office Remarks</h3><p aria-live="polite">{record.office_remarks || (record.status === 'Submitted' ? 'Application received. Awaiting review.' : 'Office remarks are not available. Database update 009 may be required.')}</p></div><p>Submitted: {date(record.submitted_at)}</p><p>Last application update: {date(record.updated_at)}</p><small>{loading?'Checking for updates...':`Last checked: ${date(checked)}`}</small></section></>}</div></main>;
}
