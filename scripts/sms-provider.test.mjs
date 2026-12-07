import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sendOfficeSms,criticalSmsMessage,isCriticalSmsTitle,smsConfiguration} from '../lib/sms-provider.mjs';
const job={recipient:'+639123456789',reference_number:'BP-2026-123',notification_title:'For Revision'};
test('ordinary updates never call any provider',async()=>{
 for(const provider of ['unisms','philsms','semaphore','twilio','textbee'])for(const title of ['Submitted','Evaluation updated','Under MPDC Evaluation','For Mayor Review','Paper Released',undefined]){
  let calls=0;const result=await sendOfficeSms({provider},{...job,notification_title:title,message:'For Revision'},async()=>{calls++;throw Error();});assert.equal(calls,0);assert.equal(result.error_code,'noncritical_sms_disabled');
 }
});
test('revision and ready-for-release send fixed actionable templates',async()=>{
 for(const title of ['For Revision','Ready for Release']){
  let calls=0;const result=await sendOfficeSms({provider:'unisms',key:'test-only',sender:'Unisoft'},{...job,notification_title:title,message:'Private reviewer remarks https://secret.test'},async(url,options)=>{calls++;const body=JSON.parse(options.body);assert.equal(url,'https://unismsapi.com/api/sms');assert.equal(body.recipient,job.recipient);assert.equal(body.content,criticalSmsMessage(job.reference_number,title));assert(!body.content.includes('Private'));assert(!body.content.includes('https://'));return new Response(JSON.stringify({message:{reference_id:'test',status:'pending'}}));});assert.equal(calls,1);assert.equal(result.status,'accepted');
 }
});
test('invalid number never reaches provider',async()=>{let calls=0;const result=await sendOfficeSms({provider:'unisms'},{...job,recipient:'bad'},async()=>{calls++;});assert.equal(calls,0);assert.equal(result.status,'invalid_number');});
test('uncertain delivery is never reported as accepted',async()=>{for(const request of [async()=>{throw Error();},async()=>new Response('',{status:502}),async()=>new Response('{}')])assert.equal((await sendOfficeSms({provider:'unisms',key:'test-only'},job,request)).status,'unknown');});
test('title allowlist is exact and missing title fails closed',()=>{assert(isCriticalSmsTitle('For Revision'));assert(isCriticalSmsTitle('Ready for Release'));assert.equal(isCriticalSmsTitle('Passed'),false);assert.equal(criticalSmsMessage('BP-1','Passed'),null);});


test('TextBee requires server credentials and validates optional SIM selection',()=>{
 assert.throws(()=>smsConfiguration({SMS_PROVIDER:'textbee'}));
 const env={SMS_PROVIDER:'textbee',TEXTBEE_API_KEY:'test-key',TEXTBEE_DEVICE_ID:'test-device'};
 assert.equal(smsConfiguration(env).deviceId,'test-device');
 assert.equal(smsConfiguration({...env,TEXTBEE_SIM_SUBSCRIPTION_ID:'2'}).simSubscriptionId,2);
 for(const sim of ['bad','-1','1.5'])assert.throws(()=>smsConfiguration({...env,TEXTBEE_SIM_SUBSCRIPTION_ID:sim}));
});
test('TextBee sends fixed templates to the configured device and stores only accepted batch status',async()=>{
 for(const title of ['For Revision','Ready for Release'])for(const sim of [undefined,2]){
  const result=await sendOfficeSms({provider:'textbee',key:'test-key',deviceId:'test-device',simSubscriptionId:sim},{...job,notification_title:title},async(url,options)=>{
   assert.equal(url,'https://api.textbee.dev/api/v1/gateway/send-sms');
   assert.equal(options.headers['x-api-key'],'test-key');
   const body=JSON.parse(options.body);assert.deepEqual(body.recipients,[job.recipient]);assert.equal(body.deviceId,'test-device');assert.equal(body.simSubscriptionId,sim);assert.equal(body.message,criticalSmsMessage(job.reference_number,title));
   return Response.json({data:{success:true,smsBatchId:'batch-test',recipientCount:1}});
  });assert.deepEqual(result,{status:'accepted',provider_id:'batch-test',error_code:null});
 }
});
test('TextBee errors and ambiguous replies are not marked accepted',async()=>{
 const config={provider:'textbee',key:'test-key',deviceId:'test-device'};
 for(const code of [400,401,429,500]){
  let calls=0;const result=await sendOfficeSms(config,job,async()=>{calls++;return Response.json({error:'error'},{status:code});});assert.equal(calls,1);assert.equal(result.status,code>=500?'unknown':'failed');
 }
 for(const reply of [{},{data:{success:true}},{data:{success:true,smsBatchId:'batch',recipientCount:2}},{data:{success:false}},{success:false}]){
  const result=await sendOfficeSms(config,job,async()=>Response.json(reply));assert.notEqual(result.status,'accepted');
 }
 for(const request of [async()=>{throw Error('timeout');},async()=>new Response('invalid JSON')])assert.equal((await sendOfficeSms(config,job,request)).status,'unknown');
});

test('TextBee slot configuration validates indexes and overrides legacy subscription selection',()=>{
 const env={SMS_PROVIDER:'textbee',TEXTBEE_API_KEY:'test',TEXTBEE_DEVICE_ID:'device'};
 for(const slot of ['0','1','7'])assert.equal(smsConfiguration({...env,TEXTBEE_SIM_SLOT_INDEX:slot}).simSlotIndex,Number(slot));
 for(const slot of ['-1','8','bad','1.5',' '])assert.throws(()=>smsConfiguration({...env,TEXTBEE_SIM_SLOT_INDEX:slot}));
 const config=smsConfiguration({...env,TEXTBEE_SIM_SLOT_INDEX:'1',TEXTBEE_SIM_SUBSCRIPTION_ID:'invalid-old-id'});
 assert.equal(config.simSlotIndex,1);assert.equal(config.simSubscriptionId,undefined);
});
test('OTP and application notifications explicitly send through the configured SIM slot',async()=>{
 const {sendRegistrationOtp}=await import('../lib/registration-otp-sms.mjs');
 for(const slot of [0,1]){
  const config={provider:'textbee',key:'test',deviceId:'device',simSlotIndex:slot,simSubscriptionId:999};
  let sends=0;const request=async(url,options)=>{const body=JSON.parse(options.body);assert.equal(body.simSlotIndex,slot);assert.equal('simSubscriptionId' in body,false);assert.deepEqual(body.recipients,[job.recipient]);sends++;return Response.json({data:{success:true,smsBatchId:'batch',recipientCount:1}});};
  assert.equal((await sendOfficeSms(config,job,request)).status,'accepted');
  await sendRegistrationOtp(config,job.recipient,'123456',request);assert.equal(sends,2);
 }
});


test('Engineering and MPDC revision texts include the actual reason and direct clients to Engineering',()=>{
 for(const office of ['Engineering Office','MPDC']){
  const message=criticalSmsMessage('BP-2026-123','For Revision','  Unclear photo or incorrect signature.  ',office);
  assert.equal(message,'BuildTrack BP-2026-123: Your application requires revision. Reason: Unclear photo or incorrect signature. Please bring your application and supporting documents to the Engineering Office for checking.');
 }
 assert.match(criticalSmsMessage('BP-1','For Revision','   '),/Reason: Your submitted documents need correction\. Please bring/);
 assert.match(criticalSmsMessage('BP-1','For Revision','Unclear photo'),/Reason: Unclear photo\. Please bring/);
});

test('release texts tell clients to collect their building or occupancy permit at Engineering',()=>{
 for(const [reference,permit] of [['BP-2026-123','Building Permit'],['OP-2026-123','Occupancy Permit']]){
  assert.equal(criticalSmsMessage(reference,'Ready for Release'),`BuildTrack ${reference}: Your ${permit} is ready for release. Please collect it at the Engineering Office.`);
 }
});
