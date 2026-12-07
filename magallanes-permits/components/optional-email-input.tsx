'use client';
import {useId,useState} from 'react';

export default function OptionalEmailInput(){
 const [error,setError]=useState('');
 const id=useId();
 function validate(value:string){
  if(!value)return '';
  if(/\s{2,}/.test(value))return 'Double spaces are not allowed in the email address.';
  if(/\s/.test(value))return 'Spaces are not allowed in the email address.';
  if(!value.includes('@'))return 'Email address must contain an @ symbol.';
  if(value.split('@').length!==2)return 'Email address must contain only one @ symbol.';
  const [username,domain]=value.split('@');
  if(!username)return 'Enter the email username before the @ symbol.';
  if(!domain)return 'Enter a domain after the @ symbol.';
  if(!/^[^\s@]+\.[^\s@]+$/.test(domain))return 'Domain must include a valid ending, such as .com or .gov.ph.';
  if(!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(username)||username.startsWith('.')||username.endsWith('.')||username.includes('..'))return 'Enter a valid email username before the @ symbol.';
  if(!domain.split('.').every(part=>/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(part)))return 'Enter a valid email domain.';
  if(value.length>254)return 'Email address must not exceed 254 characters.';
  return '';
 }
 return <label className="field"><span>Email address (Optional)</span><input name="email" type="email" autoComplete="email" maxLength={254} aria-invalid={!!error} aria-describedby={error?id:undefined} className={error?'email-invalid':undefined} onChange={event=>{const message=validate(event.currentTarget.value);setError(message);event.currentTarget.setCustomValidity(message);}} onBlur={event=>{const message=validate(event.currentTarget.value);setError(message);event.currentTarget.setCustomValidity(message);}} onInvalid={event=>{event.preventDefault();setError(validate(event.currentTarget.value));event.currentTarget.focus();}}/>{error&&<span id={id} className="name-error" role="alert">{error}</span>}</label>;
}
