'use client';
import { useId, useState } from 'react';
import {validateUsername} from '../lib/username-validation';

export default function LoginEmailInput({registration=false}:{registration?:boolean}){
 const [error,setError]=useState('');
 const id=useId();
 function validate(value:string){
  if(!registration){
   const identifier=value.trim();
   if(!identifier)return 'Please enter your username.';
   if(identifier.includes('@'))return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)?'':'Enter a valid email address.';
   if(/^[+0-9]/.test(identifier))return /^(?:\+63|0)?9\d{9}$/.test(identifier)?'':'Enter a valid Philippine contact number.';
   return '';
  }
  return validateUsername(value);
 }
 return <label className="field"><span>Username<span className="required-marker" aria-hidden="true"> *</span></span><input name={registration?'username':'email'} type="text" required autoComplete="username" maxLength={254} aria-invalid={!!error} aria-describedby={error?id:undefined} className={error?'email-invalid':undefined} onBlur={event=>{const message=validate(event.currentTarget.value);setError(message);event.currentTarget.setCustomValidity(message);}} onChange={event=>{const message=validate(event.currentTarget.value);setError(message);event.currentTarget.setCustomValidity(message);}} onInvalid={event=>{event.preventDefault();setError(validate(event.currentTarget.value));event.currentTarget.focus();}}/>{error&&<span id={id} className={registration?'name-error':'login-email-error'} role="alert">{error}</span>}</label>;
}
