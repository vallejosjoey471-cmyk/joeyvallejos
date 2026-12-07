import {NextRequest,NextResponse} from 'next/server';
import {createClient,type User} from '@supabase/supabase-js';
import {ensureVerifiedClientProfile} from '@/lib/verified-client-profile';
import {isStrongPassword,passwordRequirement} from '@/lib/password-rules';
import {createHash,randomInt} from 'node:crypto';
import {validateUsername} from '@/lib/username-validation';
import {registrationBinding,newRegistrationOtp,registrationCodeHash,otpHash} from '@/lib/registration-otp';
import {smsConfiguration} from '@/lib/sms-provider.mjs';
import {sendRegistrationOtp} from '@/lib/registration-otp-sms.mjs';
export const runtime='nodejs';
export const maxDuration=60;
// Single-process signup throttling, in addition to Supabase login throttling.
const attempts=new Map<string,{count:number;expires:number}>();
function limit(key:string,max:number){
 const now=Date.now();for(const [k,v] of attempts)if(v.expires<=now)attempts.delete(k);
 const value=attempts.get(key)||{count:0,expires:now+3600000};
 value.count++;attempts.set(key,value);return value.count>max;
}
export async function POST(req:NextRequest){
 const respond=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(req.headers.get('origin')!==req.nextUrl.origin)return respond({error:'Invalid request origin.'},403);
 if(Number(req.headers.get('content-length')||0)>8192)return respond({error:'Request is too large.'},413);
 const ip=createHash('sha256').update(req.headers.get('x-forwarded-for')?.split(',')[0]||'local').digest('hex');
 if(limit('all',300)||limit(ip,60))return respond({error:'Too many registration attempts. Please try again later.'},429);
 try{
  const payload=await req.json();
  const first=String(payload.first_name||'').trim();const middle=String(payload.middle_name||'').trim();const last=String(payload.last_name||'').trim();
  const phone=String(payload.contact_number||'');const password=String(payload.password||'');
  if(!first||!last)return respond({error:'First name and last name are required.'},400);
  for(const name of [first,middle,last])if(name&&(name.length>100||!/^\p{Lu}[\p{L}\p{M} .’'-]*$/u.test(name)||/\s{2,}|(\p{L})\1\1/iu.test(name)))return respond({error:'Enter valid names beginning with a capital letter.'},400);
  if(!/^\+639\d{9}$/.test(phone))return respond({error:'Enter a valid Philippine mobile number.'},400);
  if(!isStrongPassword(password)||password.length>128)return respond({error:passwordRequirement},400);
  if(password!==payload.confirm)return respond({error:'Passwords do not match.'},400);
  const key=process.env.SUPABASE_AUTH_ADMIN_KEY;
  if(!key)return respond({error:'Client registration has not been configured on the server.'},503);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const existing=await admin.from('profiles').select('id').eq('contact_number',phone).limit(1);
  if(existing.error)return respond({error:'Unable to check account details. Please try again.'},400);
  if(existing.data.length)return respond({error:'An account already uses this contact number. Sign in or contact the office.'},400);
  const requestedUsername=String(payload.username||'').trim().toLowerCase();
  const usernameError=validateUsername(String(payload.username||''));
  if(usernameError)return respond({error:usernameError},400);
  if(['admin.123','engineering.123','mpdc.123'].includes(requestedUsername))return respond({error:'This username is already taken. Choose another username.'},400);
  const username=requestedUsername;
  const email=`${username}@clients.magallanes.invalid`;
  const authUsers:User[]=[];
  for(let page=1;;page++){
   const listed=await admin.auth.admin.listUsers({page,perPage:1000});
   if(listed.error)return respond({error:'Unable to check account details. Please try again later.'},503);
   authUsers.push(...listed.data.users);if(listed.data.users.length<1000)break;
  }
  if(authUsers.some(account=>account.email?.toLowerCase()===email))
   return respond({error:'This username already has an account. Sign in instead, or choose another username.'},409);
  if(authUsers.some(account=>String(account.phone||'').replace(/^\+/,'')===phone.slice(1)))
   return respond({error:'An account already uses this mobile number. Sign in or contact the office.'},409);
  const binding=registrationBinding(key,{first,middle,last,phone,username,password});
  const action=payload.action;
  if(action==='send'){
   const config=smsConfiguration();
   if(config.provider!=='textbee')return respond({error:'TextBee OTP verification is not configured. Contact the administrator.'},503);
   const challenge=newRegistrationOtp(key,phone);
   const reserved=await admin.rpc('start_registration_otp',{p_id:challenge.id,p_phone:phone,p_ip_hash:otpHash(key,ip),p_binding:binding,p_code_hash:challenge.hash});
   if(reserved.error)return respond({error:'OTP verification setup is unavailable. Contact the administrator.'},503);
   if(reserved.data?.error)return respond({error:reserved.data.error},reserved.data.status||429);
   try{
    await sendRegistrationOtp(config,phone,challenge.code);
    const ready=await admin.from('registration_otps').update({state:'sent'}).eq('id',challenge.id).eq('state','pending').select('id').single();
    if(ready.error)throw new Error('Unable to activate the verification code. Please request a new code.');
   }catch{
    await admin.from('registration_otps').update({state:'invalid'}).eq('id',challenge.id).eq('state','pending');
    return respond({error:'Unable to send the verification code. Wait 60 seconds and try again.'},502);
   }
   return respond({verificationRequired:true,challengeId:challenge.id,expiresIn:300,retryAfter:60});
  }
  if(action!=='verify'||typeof payload.challengeId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(payload.challengeId)||typeof payload.code!=='string'||!/^\d{6}$/.test(payload.code))
   return respond({error:'Verify your mobile number with an SMS code before creating an account.'},400);
  const verified=await admin.rpc('consume_registration_otp',{p_id:payload.challengeId,p_phone:phone,p_binding:binding,p_code_hash:registrationCodeHash(key,payload.challengeId,phone,payload.code)});
  if(verified.error)return respond({error:'OTP verification is unavailable. Please try again later.'},503);
  if(verified.data!==true)return respond({error:'Invalid, expired or already used code. After 5 failed attempts, request a new code.'},400);
  // Internal auth identity only; this is not the applicant's contact email.
  // A verified SMS challenge is consumed atomically before account creation.
  const usedIds=new Set<string>(authUsers.flatMap(account=>typeof account.app_metadata?.client_id==='string'?[account.app_metadata.client_id]:[]));
  let clientId='';do{const digits=String(randomInt(10000000,100000000));clientId=digits.slice(0,4)+'-'+digits.slice(4);}while(usedIds.has(clientId));
  const {data:created,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,phone,phone_confirm:true,app_metadata:{registration_source:'client_registration',client_id:clientId,contact_verified:true,verified_phone:phone,phone_verified_at:new Date().toISOString()},user_metadata:{full_name:[first,middle,last].filter(Boolean).join(' '),first_name:first,middle_name:middle,last_name:last,contact_number:phone,username,internal_login_identity:true,contact_verified:true}});
  if(error)return respond({error:/already|registered|exists/i.test(error.message)?'This username is already taken. Choose another username or sign in.':'Unable to create the account. Request a new verification code and try again, or contact the office.'},400);
  if(!created.user)return respond({error:'Account creation could not be confirmed. Contact the administrator before registering again.'},502);
  try{
   await ensureVerifiedClientProfile(admin,created.user);
  }catch{
   return respond({error:'Your mobile number was verified and the account was created, but its profile could not be completed. Contact the administrator; do not register again.'},503);
  }
  return respond({username});
 }catch{return respond({error:'Unable to process registration.'},400);}
}
