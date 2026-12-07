'use client';
import {useEffect,useState} from 'react';
import {getSupabase} from '../lib/supabase';
import './login-logs.css';
type Actor={full_name:string;role:string};
type Log={id:string;activity:string;created_at:string;user_id?:string;profiles?:Actor|Actor[]|null};
const roleNames:Record<string,string>={admin:'Admin',client:'Client',engineering:'Engineering Office',mpdc:'MPDC'};
const logTime = new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});
const logDate = new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium'});
export default function LoginLogs({userId,allUsers=false}:{userId:string;allUsers?:boolean}){
 const [page,setPage]=useState(1);const [logs,setLogs]=useState<Log[]>([]);const [total,setTotal]=useState(0);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [reload,setReload]=useState(0);
 useEffect(()=>{
  let active=true;const controller=new AbortController();setLoading(true);setError('');setLogs([]);
  async function fetchLogs(){try{
   const {data,error}=await getSupabase().auth.getSession();if(error)throw error;if(!data.session)throw new Error('Please sign in again.');
   const response=await fetch(`/api/login-logs?page=${page}`,{headers:{Authorization:`Bearer ${data.session.access_token}`},cache:'no-store',signal:controller.signal});
   const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to load login logs.');
   if(active){setLogs(result.logs);setTotal(result.total);const last=Math.max(1,Math.ceil(result.total/10));if(page>last)setPage(last);}
  }catch(error){if(active)setError(error instanceof Error?error.message:'Unable to load login logs.');}finally{if(active)setLoading(false);}}
  void fetchLogs();return()=>{active=false;controller.abort();};
 },[userId,page,reload,allUsers]);
 const pages=Math.max(1,Math.ceil(total/10));
 return <section className={`panel personal-login-logs${allUsers?' admin-login-logs':''}`}><div className="panel-head"><div><h2>Login Logs</h2><p>{allUsers?'Login and logout activity for all users.':'Your login and logout activity only.'} All times are Philippine time (UTC+8).</p></div><button type="button" className="btn" disabled={loading} onClick={()=>setReload(value=>value+1)}>Refresh</button></div><div className="panel-body" aria-live="polite">{error?<div className="notice error" role="alert">{error}</div>:loading?<p>Loading login logs...</p>:logs.length?<div className="table-wrap"><table><thead><tr>{allUsers&&<><th scope="col">User</th><th scope="col">Role</th></>}<th scope="col">Log in</th><th scope="col">Log out</th><th scope="col">Date</th></tr></thead><tbody>{logs.map(log=>{const actor=Array.isArray(log.profiles)?log.profiles[0]:log.profiles;return <tr key={log.id}>{allUsers&&<><td>{actor?.full_name||log.user_id||'Unavailable user'}</td><td>{actor?.role?roleNames[actor.role]||actor.role:'Unavailable'}</td></>}<td>{log.activity==='Login'?<time dateTime={log.created_at}>{logTime.format(new Date(log.created_at))}</time>:'\u2014'}</td><td>{log.activity==='Logout'?<time dateTime={log.created_at}>{logTime.format(new Date(log.created_at))}</time>:'\u2014'}</td><td><time dateTime={log.created_at}>{logDate.format(new Date(log.created_at))}</time></td></tr>;})}</tbody></table></div>:<p>No login or logout records yet.</p>}</div><div className="table-footer"><span>{total?`Showing ${(page-1)*10+1}-${Math.min(page*10,total)} of ${total} records`:'0 records'}</span><div className="login-log-pagination"><button type="button" className="btn" disabled={loading||!!error||page===1} onClick={()=>setPage(value=>value-1)} aria-label="Previous page">&lsaquo;</button><span>Page {page} of {pages}</span><button type="button" className="btn" disabled={loading||!!error||page>=pages} onClick={()=>setPage(value=>value+1)} aria-label="Next page">&rsaquo;</button></div></div></section>;
}