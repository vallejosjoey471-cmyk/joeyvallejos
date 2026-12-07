import {verifyAdminPassword} from '@/lib/admin-password';
﻿import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {randomInt} from 'node:crypto';
import {serverSupabase} from '@/lib/server';
import {generatePersonnelPassword} from '@/lib/personnel-credentials';
export const runtime='nodejs';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:NextRequest){
 try{
  if(!request.headers.get('authorization')?.startsWith('Bearer '))return reply({error:'Sign in required.'},401);
  if(Number(request.headers.get('content-length')||0)>4096)return reply({error:'Request is too large.'},413);
  const caller=await serverSupabase(request);const auth=await caller.auth.getUser();if(auth.error||!auth.data.user)return reply({error:'Sign in required.'},401);
  const manager=await caller.from('profiles').select('role,can_manage_users').eq('id',auth.data.user.id).single();if(manager.error||manager.data?.role!=='admin'||!manager.data.can_manage_users)return reply({error:'User management permission required.'},403);
  if(!await verifyAdminPassword(request,auth.data.user))return reply({error:'Administrator password is incorrect.'},403);
  const body=await request.json();const name=typeof body.name==='string'?body.name.trim().replace(/\s+/g,' '):'';const role=body.role;
  if(name.length<2||name.length>200||/[\x00-\x1f\x7f]/.test(name)||!/\p{L}/u.test(name)||!['engineering','mpdc'].includes(role))return reply({error:'Enter a valid name and choose Engineering or MPDC.'},400);
  const key=process.env.SUPABASE_AUTH_ADMIN_KEY;if(!key)return reply({error:'Personnel account creation is not configured.'},503);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const peers=await admin.from('profiles').select('id').eq('role',role);if(peers.error)return reply({error:'Unable to check existing office accounts.'},502);
  for(const peer of peers.data){const found=await admin.auth.admin.getUserById(peer.id);if(found.error)return reply({error:'Unable to verify existing office account access.'},502);if(found.data.user.deleted_at)continue;const until=(found.data.user as {banned_until?:string}).banned_until;if(!until||new Date(until).getTime()<=Date.now())return reply({error:'Deactivate the existing '+(role==='engineering'?'Engineering':'MPDC')+' account before creating its replacement.'},409);}
  const usedIds=new Set<string>();for(let page=1;;page++){const listed=await admin.auth.admin.listUsers({page,perPage:1000});if(listed.error)return reply({error:'Unable to check personnel IDs.'},502);for(const account of listed.data.users){if(account.app_metadata?.personnel_id)usedIds.add(account.app_metadata.personnel_id);}if(listed.data.users.length<1000)break;}
  const username=role==='engineering'?'engineering.1234':'mpdc.1234';const password=generatePersonnelPassword();
  // Release only an inactive predecessor's canonical login, retaining its identity and records.
  for(let page=1;;page++){const listed=await admin.auth.admin.listUsers({page,perPage:1000});if(listed.error)return reply({error:'Unable to verify the office login.'},502);for(const previous of listed.data.users){if(previous.deleted_at||previous.email!==username+'@clients.magallanes.invalid')continue;const until=(previous as {banned_until?:string}).banned_until;if(!until||new Date(until).getTime()<=Date.now())return reply({error:'Deactivate the existing office login first.'},409);const retired=await admin.auth.admin.updateUserById(previous.id,{email:'retired.'+previous.id+'@clients.magallanes.invalid',email_confirm:true,app_metadata:{...previous.app_metadata,personnel_login_retired:true}});if(retired.error)return reply({error:'Unable to prepare the inactive office login for replacement.'},502);}if(listed.data.users.length<1000)break;}
  for(let attempt=0;attempt<3;attempt++){
   const number=String(randomInt(10000000,100000000));const idNumber=number.slice(0,4)+'-'+number.slice(4);if(usedIds.has(idNumber))continue;
   const created=await admin.auth.admin.createUser({email:username+'@clients.magallanes.invalid',password,email_confirm:true,app_metadata:{personnel_id:idNumber,personnel_username:username,provisioned_by:auth.data.user.id},user_metadata:{full_name:name,username,internal_login_identity:true}});
   if(created.error){if(['email_exists','email_already_exists'].includes(created.error.code||'')){return reply({error:'An account already uses this office login. Refresh and try again.'},409);}return reply({error:'Unable to create the personnel account. Please try again.'},502);}
   const user=created.data.user;if(!user)return reply({error:'Unable to create the personnel account.'},502);
   // Protected metadata may be applied after the Auth INSERT trigger.
   const ensured=await admin.from('profiles').upsert({id:user.id,full_name:name,contact_number:'',role:'client'},{onConflict:'id',ignoreDuplicates:true});
   if(ensured.error){const cleanup=await admin.auth.admin.deleteUser(user.id);return reply({error:cleanup.error?'Account setup could not finish. Contact the administrator before retrying.':'Unable to prepare the personnel profile. No account was created.'},502);}
   const assigned=await caller.rpc('update_staff',{target_id:user.id,new_role:role,approval_permission:false});
   if(assigned.error){const cleanup=await admin.auth.admin.deleteUser(user.id);return reply({error:cleanup.error?'Account setup could not finish. Contact the administrator before retrying.':'Unable to assign the personnel role. No account was created.'},502);}
   const profile=await admin.from('profiles').select('*').eq('id',user.id).single();
   const audit=await admin.from('audit_logs').insert({user_id:auth.data.user.id,activity:'Personnel account created',details:{target_user_id:user.id,personnel_id:idNumber,role}});
   return reply({account:{...profile.data,id:user.id,full_name:name,role,username,personnel_id:idNumber},credentials:{username,password},warning:audit.error?'Account created, but the creation audit entry could not be saved. The role assignment audit remains available.':undefined},201);
  }
  return reply({error:'Unable to allocate a unique ID. Please try again.'},503);
 }catch{return reply({error:'Unable to create the personnel account.'},500);}
}
