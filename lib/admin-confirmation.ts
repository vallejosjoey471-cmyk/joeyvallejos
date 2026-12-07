'use client';
import {getSupabase} from './supabase';

// Always ask again for each action; credentials are never retained.
export async function adminPasswordHeaders():Promise<Record<string,string>>{
 const password=await new Promise<string>((resolve,reject)=>{
  const previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const dialog=document.createElement('dialog');dialog.className='modal account-access-dialog';
  // This is an action confirmation, not a login or credential-saving form.
  const form=document.createElement('div');
  const heading=document.createElement('h2');heading.id='admin-password-title';heading.textContent='Confirm administrator password';
  dialog.setAttribute('aria-labelledby',heading.id);
  const description=document.createElement('p');description.textContent='Enter your administrator password to authorize this change.';
  const label=document.createElement('label');label.className='field';label.textContent='Administrator password';
  const input=document.createElement('input');input.type='password';input.autocomplete='off';input.setAttribute('data-lpignore','true');input.setAttribute('data-1p-ignore','true');input.setAttribute('data-bwignore','true');input.required=true;input.className='admin-password-input';
  input.id='admin-confirm-password';
  const wrapper=document.createElement('span');wrapper.className='password-input admin-password-control';
  const toggle=document.createElement('button');toggle.type='button';toggle.className='password-toggle';toggle.setAttribute('aria-label','Show password');toggle.setAttribute('aria-pressed','false');toggle.setAttribute('aria-controls',input.id);toggle.title='Show password';
  const svgNS='http://www.w3.org/2000/svg';const icon=document.createElementNS(svgNS,'svg');
  for(const [name,value] of Object.entries({viewBox:'0 0 24 24',width:'18',height:'18',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))icon.setAttribute(name,value);
  const eye=document.createElementNS(svgNS,'path');eye.setAttribute('d','M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z');
  const pupil=document.createElementNS(svgNS,'circle');pupil.setAttribute('cx','12');pupil.setAttribute('cy','12');pupil.setAttribute('r','3');
  const slash=document.createElementNS(svgNS,'path');slash.setAttribute('d','m3 3 18 18');slash.style.display='none';
  icon.append(eye,pupil,slash);toggle.append(icon);
  toggle.onclick=()=>{const visible=input.type==='password';input.type=visible?'text':'password';const caption=visible?'Hide password':'Show password';toggle.setAttribute('aria-label',caption);toggle.setAttribute('aria-pressed',String(visible));toggle.title=caption;slash.style.display=visible?'':'none';};
  wrapper.append(input,toggle);label.append(wrapper);
  const actions=document.createElement('div');actions.className='form-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='btn';cancel.textContent='Cancel';
  const okay=document.createElement('button');okay.type='button';okay.className='btn primary';okay.textContent='Confirm';
  const close=()=>{input.value='';dialog.close();dialog.remove();if(previousFocus?.isConnected)previousFocus.focus();};
  cancel.onclick=()=>{close();reject(new Error('Action cancelled.'));};
  dialog.oncancel=event=>{event.preventDefault();cancel.click();};
  const confirm=()=>{if(!input.reportValidity())return;const value=input.value;close();resolve(value);};
  okay.onclick=confirm;
  input.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();confirm();}};
  actions.append(cancel,okay);form.append(heading,description,label,actions);dialog.append(form);document.body.append(dialog);dialog.showModal();input.focus();
 });
 return {'x-admin-password':password};
}
export async function confirmAdminAction(){
 const headers=await adminPasswordHeaders();
 const session=await getSupabase().auth.getSession();
 if(session.error||!session.data.session)throw new Error('Please sign in again.');
 const response=await fetch('/api/admin/verify',{method:'POST',headers:{...headers,Authorization:'Bearer '+session.data.session.access_token}});
 const result=await response.json();
 if(!response.ok)throw new Error(result.error||'Unable to verify administrator password.');
}
