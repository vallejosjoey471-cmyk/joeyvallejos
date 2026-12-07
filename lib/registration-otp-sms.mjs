// Registration OTP uses TextBee only and never goes through the application-status queue.
export async function sendRegistrationOtp(config,phone,code,request=fetch){
 if(config.provider!=='textbee')throw new Error('TextBee registration verification is not configured.');
 if(!/^\+639\d{9}$/.test(phone)||!/^\d{6}$/.test(code))throw new Error('Invalid verification request.');
 const response=await request('https://api.textbee.dev/api/v1/gateway/send-sms',{
  method:'POST',headers:{'Content-Type':'application/json','x-api-key':config.key},
  body:JSON.stringify({deviceId:config.deviceId,recipients:[phone],
   message:`BuildTrack verification code: ${code}. Valid for 5 minutes. Do not share this code.`,
   ...(config.simSlotIndex!==undefined?{simSlotIndex:config.simSlotIndex}:config.simSubscriptionId!==undefined?{simSubscriptionId:config.simSubscriptionId}:{})}),
  signal:AbortSignal.timeout(20000)
 });
 if(!response.ok)throw new Error('Unable to send the verification code. Wait 60 seconds and try again.');
 const result=await response.json();
 if(result?.success===false||result?.data?.success!==true||typeof result.data.smsBatchId!=='string'||!result.data.smsBatchId||result.data.recipientCount!==1)
  throw new Error('SMS could not be confirmed. Wait 60 seconds before requesting a new code.');
 return result.data.smsBatchId;
}
