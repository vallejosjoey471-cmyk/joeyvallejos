import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
import {smsConfiguration,isCriticalSmsTitle,criticalSmsMessage,sendOfficeSms} from '@/lib/sms-provider.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:NextRequest){try{
 if(!req.headers.get('authorization')?.startsWith('Bearer '))return reply({error:'Sign in required.'},401);
 const caller=await serverSupabase(req);const auth=await caller.auth.getUser();
 if(auth.error||!auth.data.user)return reply({error:'Sign in required.'},401);
 if(auth.data.user.app_metadata?.client_access?.blocked||auth.data.user.app_metadata?.personnel_access?.blocked)return reply({error:'Account blocked.'},403);
 const role=await caller.from('profiles').select('role').eq('id',auth.data.user.id).single();
 if(role.error||!['engineering','mpdc','admin'].includes(role.data?.role))return reply({error:'Staff account required.'},403);
 const {applicationId}=await req.json();
 if(typeof applicationId!=='string'||!/^[a-f0-9-]{36}$/i.test(applicationId))return reply({error:'Invalid application.'},400);
 const visible=await caller.from('applications').select('id,reference_number,applicant_id,applicant,project,current_office,status').eq('id',applicationId).single();
 if(visible.error||!visible.data)return reply({error:'Application unavailable.'},403);
 const app=visible.data;
 if(!isCriticalSmsTitle(app.status))return reply({processed:0,accepted:0});
 const activated=Date.parse(process.env.CRITICAL_SMS_ENABLED_AT||'');
 if(process.env.SMS_ENABLED!=='true'||!Number.isFinite(activated))return reply({warning:'The portal update was saved. Critical SMS is not enabled.'});
 const key=process.env.SUPABASE_SMS_SERVICE_KEY||process.env.SUPABASE_AUTH_ADMIN_KEY;
 if(!key)return reply({warning:'The portal update was saved. Critical SMS is not configured.'});
 const worker=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
 // Only fresh client notifications created by this staff member's workflow action qualify.
 const cutoff=new Date(Math.max(activated,Date.now()-5*60*1000)).toISOString();
 const notes=await worker.from('notifications').select('id,title,message,created_at').eq('application_id',app.id).eq('user_id',app.applicant_id).eq('title',app.status).gte('created_at',cutoff).order('created_at',{ascending:false}).limit(1);
 if(notes.error)return reply({warning:'The portal update was saved, but critical SMS could not be checked.'});
 const note=notes.data?.[0];if(!note)return reply({processed:0,accepted:0});
 const history=await worker.from('application_status_history').select('id').eq('application_id',app.id).eq('status',note.title).eq('actor_id',auth.data.user.id).gte('created_at',cutoff).limit(1);
 if(history.error||!history.data?.length)return reply({processed:0,accepted:0});
 // The unique notification_id index prevents duplicate texts, including concurrent requests.
 // Works with the old queue trigger or with migration 017 applied (no queue trigger).
 let existing=await worker.from('sms_outbox').select('id,status,attempts').eq('notification_id',note.id).maybeSingle();
 if(existing.error)throw existing.error;
 if(!existing.data){
  const phone=String(app.applicant?.contact_number||'').replace(/[^0-9]/g,'');
  const normalized=phone.startsWith('09')?'63'+phone.slice(1):/^9\d{9}$/.test(phone)?'63'+phone:phone;
  const created=await worker.from('sms_outbox').insert({application_id:app.id,notification_id:note.id,history_id:null,office:app.current_office,recipient:'+'+normalized,message:criticalSmsMessage(app.reference_number,note.title,note.message,app.current_office,app.project?.permit_type),status:/^639\d{9}$/.test(normalized)?'pending':'invalid_number'}).select('id,status,attempts').single();
  if(created.error&&created.error.code!=='23505')throw created.error;
  existing=created.error?await worker.from('sms_outbox').select('id,status,attempts').eq('notification_id',note.id).maybeSingle():created;
 }
 if(existing.error||!existing.data)throw new Error('Queue unavailable');
 const job=existing.data;
 if(job.status!=='pending')return reply({processed:0,accepted:job.status==='accepted'?1:0,...(['failed','unknown','invalid_number'].includes(job.status)?{warning:'The portal update was saved. SMS was not confirmed; contact the client if needed.'}:{})});
 // Re-read before claiming; outdated revision/release notices must not be sent.
 const current=await worker.from('applications').select('status').eq('id',app.id).single();
 if(current.error||current.data.status!==note.title)return reply({processed:0,accepted:0});
 const config=smsConfiguration();
 const claim=await worker.from('sms_outbox').update({status:'processing',attempts:job.attempts+1,updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','pending').select('id,recipient').maybeSingle();
 if(claim.error)throw claim.error;if(!claim.data)return reply({processed:0,accepted:0});
 const result=await sendOfficeSms(config,{...claim.data,notification_title:note.title,reference_number:app.reference_number,revision_reason:note.message,office:app.current_office,permit_type:app.project?.permit_type});
 const saved=await worker.from('sms_outbox').update({...result,updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','processing');
 return reply({processed:1,accepted:result.status==='accepted'&&!saved.error?1:0,...(result.status!=='accepted'||saved.error?{warning:'The portal update was saved, but SMS was not confirmed. Contact the client if needed.'}:{})});
}catch{return reply({warning:'The portal update was saved, but critical SMS could not finish.'});}}
