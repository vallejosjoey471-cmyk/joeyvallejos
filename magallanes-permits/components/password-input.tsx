'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { isStrongPassword } from '../lib/password-rules';

export default function PasswordInput({name,required=true,value,autoComplete,validateLogin=false,serverError='',onEdit}:{name:string;required?:boolean;value?:string;autoComplete?:string;validateLogin?:boolean;serverError?:string;onEdit?:()=>void}){
 const [visible,setVisible]=useState(false);
 const [password,setPassword]=useState(value||'');
 const [error,setError]=useState('');const id=useId();
 const inputRef=useRef<HTMLInputElement>(null);
 const confirmTouched=useRef(false);
 function checkConfirmation(input:HTMLInputElement){
  const original=input.form?.elements.namedItem('password') as HTMLInputElement|null;
  const next=!input.value?'Please confirm your password.':input.value!==original?.value?'Passwords do not match.':'';
  setError(next);input.setCustomValidity(next);
 }
 useEffect(()=>{
  if(name!=='confirm')return;
  const input=inputRef.current;const form=input?.form;
  if(!input||!form)return;
  const update=(event:Event)=>{if((event.target as HTMLInputElement).name==='password'&&(confirmTouched.current||input.value))checkConfirmation(input);};
  form.addEventListener('input',update);
  return()=>form.removeEventListener('input',update);
 },[name]);
 const validate=(text:string)=>!text?'Please enter your password.':text.length>128?'Password must not exceed 128 characters.':'';
 const message=name==='confirm'?error:validateLogin?(error||serverError):'';
 const strong=isStrongPassword(password);
 return <><span className="password-input"><input ref={inputRef} name={name} type={visible?'text':'password'} required={required} defaultValue={value} autoComplete={autoComplete} aria-invalid={!!message} aria-describedby={message?id:undefined} className={message?'email-invalid':undefined} onChange={event=>{setPassword(event.currentTarget.value);if(name==='confirm'){confirmTouched.current=true;checkConfirmation(event.currentTarget);}if(validateLogin){setError(validate(event.currentTarget.value));onEdit?.();}}} onBlur={event=>{if(name==='confirm'){confirmTouched.current=true;checkConfirmation(event.currentTarget);}if(validateLogin)setError(validate(event.currentTarget.value));}} onInvalid={event=>{if(name==='confirm'){event.preventDefault();confirmTouched.current=true;checkConfirmation(event.currentTarget);event.currentTarget.focus();}else if(validateLogin){event.preventDefault();setError(validate(event.currentTarget.value));event.currentTarget.focus();}}}/><button type="button" className="password-toggle" aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?<Eye size={17}/>:<EyeOff size={17}/>}</button></span>{password&&name==='password'&&!validateLogin&&<span className={`password-strength ${strong?'strong':'weak'}`} role="status">{strong?'Strong password':'Weak password'}</span>}{message&&<span id={id} className="login-email-error" role="alert">{message}</span>}</>;
}
