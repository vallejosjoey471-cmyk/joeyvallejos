export function smsConfiguration(env=process.env) {
 if(env.SMS_PROVIDER==='textbee' && env.TEXTBEE_API_KEY && env.TEXTBEE_DEVICE_ID){
  const rawSlot=env.TEXTBEE_SIM_SLOT_INDEX;
  if(rawSlot!==undefined&&rawSlot!==''&&!/^[0-7]$/.test(rawSlot))throw new Error('Invalid TextBee SIM slot index. Use 0 for SIM 1 or 1 for SIM 2.');
  const slot=rawSlot===undefined||rawSlot===''?undefined:Number(rawSlot);
  const rawSim=slot===undefined?env.TEXTBEE_SIM_SUBSCRIPTION_ID:undefined;
  const sim=rawSim===undefined||rawSim===''?undefined:Number(rawSim);
  if(sim!==undefined&&(!Number.isSafeInteger(sim)||sim<0))throw new Error('Invalid TextBee SIM subscription ID.');
  return {provider:'textbee',key:env.TEXTBEE_API_KEY,deviceId:env.TEXTBEE_DEVICE_ID,simSlotIndex:slot,simSubscriptionId:sim};
 }
 if(env.SMS_PROVIDER==='unisms' && env.UNISMS_SECRET_KEY) return {provider:'unisms',key:env.UNISMS_SECRET_KEY,sender:env.UNISMS_SENDER_ID||'Unisoft'};
 if(env.SMS_PROVIDER==='philsms' && env.PHILSMS_API_TOKEN && env.PHILSMS_SENDER_ID) return {provider:'philsms',token:env.PHILSMS_API_TOKEN,sender:env.PHILSMS_SENDER_ID};
 if(env.SMS_PROVIDER==='semaphore' && env.SEMAPHORE_API_KEY) return {provider:'semaphore',key:env.SEMAPHORE_API_KEY,sender:env.SEMAPHORE_SENDER_NAME};
 if(env.SMS_PROVIDER==='twilio' && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && (env.TWILIO_FROM_NUMBER || env.TWILIO_MESSAGING_SERVICE_SID)) return {provider:'twilio',sid:env.TWILIO_ACCOUNT_SID,token:env.TWILIO_AUTH_TOKEN,from:env.TWILIO_FROM_NUMBER,service:env.TWILIO_MESSAGING_SERVICE_SID};
 throw new Error('SMS provider is not configured. Set SMS_PROVIDER and its server-only credentials.');
}
export function personalizedSmsMessage(message,name){
 const clientName=typeof name==='string'?name.replace(/\s+/g,' ').trim():'';
 return clientName?(clientName+': '+message).slice(0,160):message;
}
export const isCriticalSmsTitle=title=>['For Revision','Ready for Release'].includes(title);
export function criticalSmsMessage(reference,title,reason='',office='',permitType=''){
 if(!isCriticalSmsTitle(title))return null;
 const ref=String(reference||'').replace(/[^A-Za-z0-9-]/g,'').slice(0,30);
 const revisionReason=String(reason||'').replace(/\s+/g,' ').trim()||'Your submitted documents need correction';
 const reasonSentence=/[.!?]$/.test(revisionReason)?revisionReason:revisionReason+'.';
 return title==='For Revision'?`BuildTrack ${ref}: Your application requires revision. Reason: ${reasonSentence} Please bring your application and supporting documents to the Engineering Office for checking.`:`BuildTrack ${ref}: Your ${permitType||(/^OP-/i.test(ref)?'Occupancy Permit':'Building Permit')} is ready for release. Please collect it at the Engineering Office.`;
}
export async function sendOfficeSms(config,job,request=fetch){
 if(!isCriticalSmsTitle(job.notification_title))return {status:'failed',error_code:'noncritical_sms_disabled'};
 if(!/^\+639\d{9}$/.test(job.recipient))return {status:'invalid_number',error_code:'invalid_number'};
 // Fixed templates only: no private review remarks or provider-restricted links.
 const message=criticalSmsMessage(job.reference_number,job.notification_title,job.revision_reason,job.office,job.permit_type);
 let url,body,headers={'Content-Type':'application/x-www-form-urlencoded'};
 if(config.provider==='textbee'){
  url='https://api.textbee.dev/api/v1/gateway/send-sms';
  headers={'Content-Type':'application/json','x-api-key':config.key};
  body=JSON.stringify({deviceId:config.deviceId,recipients:[job.recipient],message,...(config.simSlotIndex!==undefined?{simSlotIndex:config.simSlotIndex}:config.simSubscriptionId!==undefined?{simSubscriptionId:config.simSubscriptionId}:{})});
 }else if(config.provider==='unisms'){
  url='https://unismsapi.com/api/sms';headers={'Content-Type':'application/json',Accept:'application/json',Authorization:'Basic '+Buffer.from(config.key+':').toString('base64')};
  body=JSON.stringify({recipient:job.recipient,content:message,sender_id:config.sender});
 }else if(config.provider==='philsms'){
  url='https://dashboard.philsms.com/api/v3/sms/send';headers={'Content-Type':'application/json',Accept:'application/json',Authorization:`Bearer ${config.token}`};body=JSON.stringify({recipient:job.recipient.slice(1),sender_id:config.sender,type:'plain',message});
 }else if(config.provider==='semaphore'){
  url='https://api.semaphore.co/api/v4/messages';body=new URLSearchParams({apikey:config.key,number:job.recipient.slice(1),message});if(config.sender)body.set('sendername',config.sender);
 }else if(config.provider==='twilio'){
  url=`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.sid)}/Messages.json`;body=new URLSearchParams({To:job.recipient,Body:message});if(config.service)body.set('MessagingServiceSid',config.service);else body.set('From',config.from);headers.Authorization='Basic '+Buffer.from(`${config.sid}:${config.token}`).toString('base64');
 }else return {status:'failed',error_code:'unsupported_provider'};
 try{
  const response=await request(url,{method:'POST',headers,body,signal:AbortSignal.timeout(20000)});
  if(!response.ok)return {status:response.status>=500?'unknown':'failed',error_code:'provider_http_'+response.status};
  let data;try{data=await response.json();}catch{return {status:'unknown',error_code:'unreadable_provider_response'};}
  if(config.provider==='textbee'){
   const batch=data?.data;
   if(data?.success===false||batch?.success===false)return {status:'failed',error_code:'provider_rejected'};
   if(batch?.success!==true||typeof batch.smsBatchId!=='string'||!batch.smsBatchId||batch.recipientCount!==1)return {status:'unknown',error_code:'unexpected_provider_response'};
   return {status:'accepted',provider_id:batch.smsBatchId,error_code:null};
  }
  const msg=config.provider==='unisms'?data?.message:config.provider==='philsms'?(Array.isArray(data?.data)?data.data[0]:data?.data):config.provider==='semaphore'?data?.[0]:data;
  const id=config.provider==='unisms'?msg?.reference_id:config.provider==='philsms'?(msg?.uid||msg?.id):config.provider==='semaphore'?msg?.message_id:msg?.sid;
  const status=String(msg?.status||'').toLowerCase();
  if(data?.status==='error'||['failed','rejected','undelivered'].includes(status))return {status:'failed',error_code:'provider_rejected',provider_id:id?String(id):null};
  if(!id)return {status:'unknown',error_code:'missing_provider_message_id'};
  if(!['pending','retrying','sent','queued','accepted','sending','delivered','success'].includes(status)&&config.provider!=='philsms')return {status:'unknown',error_code:'unexpected_provider_response'};
  return {status:'accepted',provider_id:String(id),error_code:null};
 }catch{return {status:'unknown',error_code:'network_or_timeout'};}
}
