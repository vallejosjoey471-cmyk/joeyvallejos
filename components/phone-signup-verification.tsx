'use client';
import {maskPhoneNumber} from '../lib/mask-phone-number';
import {useEffect,useRef,useState,type FormEvent} from 'react';
type Registration=Record<string,string>;
export default function PhoneSignupVerification({phone,registration,initialChallenge,onCancel,onVerified}:{phone:string;registration:Registration;initialChallenge:string;onCancel:()=>void;onVerified:()=>void}){
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [challenge,setChallenge]=useState(initialChallenge);
 const [code,setCode]=useState('');const [seconds,setSeconds]=useState(60);const [expires,setExpires]=useState(Date.now()+300000);
 const submitting=useRef(false);
 useEffect(()=>{const timer=setInterval(()=>setSeconds(value=>Math.max(0,value-1)),1000);return()=>clearInterval(timer);},[]);
 async function submit(action:'send'|'verify'){
  if(submitting.current)return;submitting.current=true;setBusy(true);setError('');
  try{
   const response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...registration,action,challengeId:challenge,code:action==='verify'?code:undefined})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||'Verification failed.');
   if(action==='send'){setChallenge(result.challengeId);setSeconds(60);setExpires(Date.now()+300000);setCode('');}
   else onVerified();
  }catch(e){setError(e instanceof Error?e.message:'Verification failed.');}
  finally{submitting.current=false;setBusy(false);}
 }
 function verify(event:FormEvent<HTMLFormElement>){event.preventDefault();void submit('verify');}
 return <><p className="notice" role="status">Enter the 6-digit SMS code sent to {maskPhoneNumber(phone)}. It expires in 5 minutes. Your account will be created after verification.</p>
 {error&&<p className="notice error" role="alert">{error}</p>}
 <form onSubmit={verify}><label className="field"><span>Verification code</span><input autoFocus name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,''))} disabled={busy}/></label>
 <button type="submit" className="btn primary" disabled={busy||code.length!==6||Date.now()>=expires}>{busy?'Please wait...':'Verify & create account'}</button></form>
 <div className="form-actions"><button className="btn" type="button" disabled={busy||seconds>0} onClick={()=>void submit('send')}>{seconds>0?`Resend code in ${seconds}s`:'Resend code'}</button>
 <button className="link-button" type="button" onClick={onCancel} disabled={busy}>Back to registration</button></div></>;
}
