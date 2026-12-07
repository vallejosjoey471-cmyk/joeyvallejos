'use client';
import {maskPhoneNumber} from '../lib/mask-phone-number';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import PhilippinePhoneInput from './philippine-phone-input';
import PasswordInput from './password-input';
import {isConfigured} from '@/lib/supabase';
import {isStrongPassword,passwordRequirement} from '@/lib/password-rules';
import './phone-recovery.css';

type Step='phone'|'verify'|'password';
export default function PhoneRecovery({onComplete,onBack}:{onComplete:()=>void;onBack:()=>void}){
 const [step,setStep]=useState<Step>('phone');const [phone,setPhone]=useState('');
 const [name,setName]=useState('');const [challenge,setChallenge]=useState('');const [resetToken,setResetToken]=useState('');
 const [code,setCode]=useState('');const [seconds,setSeconds]=useState(0);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const submitting=useRef(false);
 useEffect(()=>{if(step!=='verify')return;const timer=setInterval(()=>setSeconds(value=>Math.max(0,value-1)),1000);return()=>clearInterval(timer);},[step]);
 async function request(payload:Record<string,string>){
  const response=await fetch('/api/auth/recover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to process password recovery.');return result;
 }
 async function send(number:string){
  const result=await request({action:'send',phone:number});
  setPhone(number);setName(result.clientName||'');setChallenge(result.challengeId);setResetToken('');setCode('');setSeconds(result.retryAfter||60);setStep('verify');
 }
 async function run(action:()=>Promise<void>){
  if(submitting.current)return;submitting.current=true;setBusy(true);setError('');
  try{await action();}catch(reason){setError(reason instanceof Error?reason.message:'Unable to reset password.');}finally{submitting.current=false;setBusy(false);}
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const data=new FormData(event.currentTarget);
  void run(async()=>{
   if(step==='phone'){
    let number=String(data.get('phone')||'').replace(/[\s()-]/g,'');
    if(/^09\d{9}$/.test(number))number='+63'+number.slice(1);
    if(!/^\+639\d{9}$/.test(number))throw new Error('Enter a valid Philippine mobile number.');
    await send(number);
   }else if(step==='verify'){
    const result=await request({action:'verify',phone,challengeId:challenge,code});
    if(!result.verified||!result.resetToken)throw new Error('Unable to verify your code. Please try again.');
    setResetToken(result.resetToken);setName(result.clientName||name);setCode('');setStep('password');
   }else{
    const password=String(data.get('password')||'');const confirm=String(data.get('confirm')||'');
    if(password!==confirm)throw new Error('Your passwords do not match.');
    if(!isStrongPassword(password))throw new Error(passwordRequirement);
    await request({action:'reset',phone,challengeId:challenge,resetToken,password,confirm});
    setResetToken('');onComplete();
   }
  });
 }
 function restart(){setStep('phone');setName('');setChallenge('');setResetToken('');setCode('');setError('');setSeconds(0);}
 return <><h2>{step==='phone'?'Reset your password':step==='verify'?'Verify your number':'Set your new password'}</h2><p className="recovery-intro">{step==='phone'?'Enter your verified contact number to reset your password.':step==='verify'?'Enter the 6-digit code sent to your mobile number.':'Your number is verified. Choose a new password for your account.'}</p><div className="recovery-step" role="status">Step {step==='phone'?1:step==='verify'?2:3} of 3</div>{step!=='phone'&&<div className="recovery-recipient">{name&&<strong>{name}</strong>}<p role="status">{step==='verify'?'OTP sent to':'Verified number:'} {maskPhoneNumber(phone)}</p>{step==='verify'&&<small>The code expires in 5 minutes.</small>}</div>}{error&&<div className="notice error" role="alert">{error}</div>}<form key={step} onSubmit={submit}>{step==='phone'?<label className="field"><span>Contact number <span className="required-marker" aria-hidden="true">*</span></span><PhilippinePhoneInput name="phone" /></label>:step==='verify'?<label className="field"><span>Verification code <span className="required-marker" aria-hidden="true">*</span></span><input autoFocus name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,''))} disabled={busy}/></label>:<><label className="field"><span>New password <span className="required-marker" aria-hidden="true">*</span></span><PasswordInput name="password" autoComplete="new-password" /></label><label className="field"><span>Confirm password <span className="required-marker" aria-hidden="true">*</span></span><PasswordInput name="confirm" autoComplete="new-password" /></label></>}<button type="submit" className="btn primary" disabled={busy||!isConfigured||(step==='verify'&&code.length!==6)}>{busy?'Please wait...':step==='phone'?'Send verification code':step==='verify'?'Verify code':'Save new password'}</button></form>{step==='verify'&&<div className="recovery-actions"><button type="button" className="btn" disabled={busy||seconds>0} onClick={()=>void run(()=>send(phone))}>{seconds>0?`Resend code in ${seconds}s`:'Resend code'}</button><button type="button" className="btn" disabled={busy} onClick={restart}>Use another number</button></div>}{step==='password'&&<div className="recovery-actions"><button type="button" className="btn" disabled={busy} onClick={restart}>Start over</button></div>}<div className="recovery-login"><button type="button" className="btn" disabled={busy} onClick={onBack}>Back to Login</button></div></>;
}
