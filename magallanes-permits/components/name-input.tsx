'use client';
import {useId,useState} from 'react';

export default function NameInput({label,name,optional=false}:{label:string;name:string;optional?:boolean}){
 const [error,setError]=useState('');
 const id=useId();
 function validate(value:string){
  if(/\s{2,}/u.test(value))return 'Double spaces are not allowed.';
  if(!value.trim())return optional?'':`Please enter your ${label.toLowerCase()}.`;
  if(/(\p{L})\1\1/iu.test(value))return 'Three identical consecutive letters are not allowed.';
  if(/[0-9]/.test(value))return 'Numbers are not allowed in names.';
  if(!/^[\p{L}\p{M} .’'-]+$/u.test(value))return 'Use letters, spaces, apostrophes, periods or hyphens only.';
  if(!/^\p{L}/u.test(value.trim()))return 'Start your name with a letter.';
  if(!/^\p{Lu}/u.test(value.trim()))return 'First letter must be capital.';
  return '';
 }
 return <label className="field"><span>{label}{optional?' (Optional)':<span className="required-marker" aria-hidden="true"> *</span>}</span><input name={name} type="text" required={!optional} maxLength={100} autoComplete={name==='first_name'?'given-name':name==='middle_name'?'additional-name':'family-name'} aria-invalid={!!error} aria-describedby={error?id:undefined} className={error?'email-invalid':undefined} onChange={event=>{const message=validate(event.currentTarget.value);setError(message);event.currentTarget.setCustomValidity(message);}} onBlur={event=>{const message=validate(event.currentTarget.value);setError(message);event.currentTarget.setCustomValidity(message);}} onInvalid={event=>{event.preventDefault();setError(validate(event.currentTarget.value));event.currentTarget.focus();}}/>{error&&<span id={id} className="name-error" role="alert">{error}</span>}</label>;
}
