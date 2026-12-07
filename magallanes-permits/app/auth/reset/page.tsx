'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {getSupabase,isConfigured} from '@/lib/supabase';
import {isStrongPassword,passwordRequirement} from '@/lib/password-rules';
export default function Reset(){
 const [ready,setReady]=useState(false);const [message,setMessage]=useState('Verifying your recovery link…');const [busy,setBusy]=useState(false);
 useEffect(()=>{if(!isConfigured){setMessage('Supabase configuration required.');return;}const db=getSupabase();void (async()=>{const code=new URLSearchParams(window.location.search).get('code');if(code){const {error}=await db.auth.exchangeCodeForSession(code);if(error){setMessage(error.message);return;}window.history.replaceState({},'', '/auth/reset');}const {data}=await db.auth.getUser();setReady(!!data.user);setMessage(data.user?'Choose a new password.':'Recovery link expired. Request another from the sign-in page.');})();},[]);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);const password=String(f.get('password'));if(password!==f.get('confirm')||!isStrongPassword(password)){setMessage('Passwords must match. '+passwordRequirement);return;}setBusy(true);const {error}=await getSupabase().auth.updateUser({password});setMessage(error?error.message:'Password updated. You may return to the portal.');setBusy(false);}
 return <main style={{maxWidth:460,margin:'10vh auto',padding:32}}><h1>Reset your password</h1><p role="status">{message}</p>{ready&&<form onSubmit={submit}><label className="field">New password<input name="password" type="password" autoComplete="new-password" required/></label><label className="field">Confirm password<input name="confirm" type="password" autoComplete="new-password" required/></label><button className="btn primary" disabled={busy}>Update password</button></form>}<p><a href="/">Return to portal</a></p></main>;
}
