import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {createHash,randomBytes} from 'node:crypto';
import {otpHash,newRegistrationOtp,registrationCodeHash} from '@/lib/registration-otp';
import {isStrongPassword,passwordRequirement} from '@/lib/password-rules';
import {smsConfiguration} from '@/lib/sms-provider.mjs';
import {sendRegistrationOtp} from '@/lib/registration-otp-sms.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const attempts=new Map<string,{count:number;expires:number}>();
function limited(key:string){
 const now=Date.now();for(const [id,value] of attempts)if(value.expires<=now)attempts.delete(id);
 const value=attempts.get(key)||{count:0,expires:now+3600000};value.count++;attempts.set(key,value);return value.count>60;
}
export async function POST(req:NextRequest){
 const respond=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(req.headers.get('origin')!==req.nextUrl.origin)return respond({error:'Invalid request origin.'},403);
 if(Number(req.headers.get('content-length')||0)>4096)return respond({error:'Request is too large.'},413);
 const ip=createHash('sha256').update(req.headers.get('x-forwarded-for')?.split(',')[0]||'local').digest('hex');
 if(limited(ip))return respond({error:'Too many reset attempts. Please try again later.'},429);
 try{
  const payload=await req.json();const phone=String(payload.phone||'');
  if(!/^\+639\d{9}$/.test(phone))return respond({error:'Enter a valid Philippine mobile number.'},400);
  if(!['send','verify','reset'].includes(payload.action))return respond({error:'Invalid reset request.'},400);
  const password=String(payload.password||'');
  if(payload.action!=='send'){
   if(typeof payload.challengeId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(payload.challengeId))return respond({error:'Invalid recovery request. Request a new code.'},400);
   if(payload.action==='verify'&&(typeof payload.code!=='string'||!/^\d{6}$/.test(payload.code)))return respond({error:'Enter the 6-digit verification code.'},400);
   if(payload.action==='reset'){
    if(typeof payload.resetToken!=='string'||! /^[0-9a-f]{64}$/.test(payload.resetToken))return respond({error:'Verify your SMS code before setting a new password.'},400);
    if(!isStrongPassword(password)||password.length>128)return respond({error:passwordRequirement},400);
    if(password!==payload.confirm)return respond({error:'Your passwords do not match.'},400);
   }
  }
  const key=process.env.SUPABASE_AUTH_ADMIN_KEY;
  if(!key)return respond({error:'Password recovery is temporarily unavailable. Contact the office.'},503);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
  // Profiles locate the account; the confirmed Auth phone is the authority.
  const profile=await admin.from('profiles').select('id,full_name').eq('contact_number',phone).eq('role','client').maybeSingle();
  if(profile.error)throw new Error('Account lookup failed');
  const identity=profile.data?await admin.auth.admin.getUserById(profile.data.id):null;
  if(identity?.error)throw new Error('Account lookup failed');
  const user=identity?.data.user;
  const eligible=!!(user?.phone_confirmed_at&&String(user.phone||'').replace(/^\+/,'')===phone.slice(1));
  // Separate recovery challenges cryptographically from registration challenges.
  const secret=otpHash(key,'BuildTrack password recovery v1');
  const binding=otpHash(secret,JSON.stringify(['password-recovery',user?.id||'unknown',phone]));
  if(payload.action==='send'){
   const config=smsConfiguration();
   if(config.provider!=='textbee')return respond({error:'SMS password recovery is temporarily unavailable. Contact the office.'},503);
   const challenge=newRegistrationOtp(secret,phone);
   if(!eligible)return respond({error:'No registered account was found for this contact number.'},404);
   const reserved=await admin.rpc('start_registration_otp',{p_id:challenge.id,p_phone:phone,p_ip_hash:otpHash(key,ip),p_binding:binding,p_code_hash:challenge.hash});
   if(reserved.error)throw new Error('Challenge reservation failed');
   if(reserved.data?.error)return respond({error:reserved.data.error},reserved.data.status||429);
   try{
    await sendRegistrationOtp(config,phone,challenge.code);
    const ready=await admin.from('registration_otps').update({state:'sent'}).eq('id',challenge.id).eq('state','pending').select('id').single();
    if(ready.error)throw new Error('Challenge activation failed');
   }catch{
    await admin.from('registration_otps').update({state:'invalid'}).eq('id',challenge.id).eq('state','pending');
    return respond({error:'Unable to send the verification code. Wait 60 seconds and try again.'},502);
   }
   return respond({challengeId:challenge.id,clientName:profile.data?.full_name||'Client',expiresIn:300,retryAfter:60});
  }
  if(!eligible||!user)return respond({error:'This OTP is no longer valid. Request a new code.'},400);
  const resetSecret=otpHash(key,'BuildTrack password reset grant v1');
  const resetBinding=otpHash(resetSecret,JSON.stringify(['password-reset',user.id,phone]));
  if(payload.action==='verify'){
   const verified=await admin.rpc('consume_registration_otp',{p_id:payload.challengeId,p_phone:phone,p_binding:binding,p_code_hash:registrationCodeHash(secret,payload.challengeId,phone,payload.code)});
   if(verified.error)throw new Error('Verification unavailable');
   if(verified.data!==true){
    // The atomic verifier already counted this attempt; read only this phone's challenge.
    const result=await admin.from('registration_otps').select('binding,state,attempts,expires_at').eq('id',payload.challengeId).eq('phone',phone).maybeSingle();
    if(result.error)throw new Error('Verification status unavailable');
    const challenge=result.data;
    if(!challenge||challenge.binding!==binding)return respond({error:'This OTP is no longer valid. Request a new code.'},400);
    if(challenge.attempts>=5)return respond({error:'You have reached 5 failed OTP attempts. Request a new code.'},400);
    if(Date.parse(challenge.expires_at)<=Date.now())return respond({error:'Your OTP has expired. Request a new code.'},400);
    if(challenge.state!=='sent')return respond({error:'This OTP is no longer valid. Request a new code.'},400);
    return respond({error:'Incorrect OTP. Please try again.'},400);
   }
   // Replace the consumed SMS challenge with a short-lived, single-use reset grant.
   // This random grant is kept only in browser memory; the database stores its HMAC.
   const resetToken=randomBytes(32).toString('hex');
   const grant=await admin.from('registration_otps').update({binding:resetBinding,code_hash:otpHash(resetSecret,JSON.stringify([payload.challengeId,phone,resetToken])),state:'sent',attempts:0,expires_at:new Date(Date.now()+300000).toISOString()}).eq('id',payload.challengeId).eq('state','used').eq('binding',binding).select('id').single();
   if(grant.error)throw new Error('Unable to authorize password reset');
   return respond({verified:true,resetToken,clientName:profile.data?.full_name||'Client',expiresIn:300});
  }
  const authorized=await admin.rpc('consume_registration_otp',{p_id:payload.challengeId,p_phone:phone,p_binding:resetBinding,p_code_hash:otpHash(resetSecret,JSON.stringify([payload.challengeId,phone,payload.resetToken]))});
  if(authorized.error)throw new Error('Reset authorization unavailable');
  if(authorized.data!==true)return respond({error:'Your reset session is invalid or expired. Request a new verification code.'},400);
  const updated=await admin.auth.admin.updateUserById(user.id,{password});
  if(updated.error)return respond({error:'Unable to update your password. Request a new code and try again.'},502);
  return respond({success:true});
 }catch{return respond({error:'Unable to process password recovery. Please try again later.'},503);}
}
