import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
export const runtime='nodejs';
export async function POST(req:NextRequest){try{
 if(req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'Invalid request origin'},{status:403});
 const db=await serverSupabase(req);const auth=await db.auth.getUser();if(!auth.data.user)return NextResponse.json({error:'Sign in required'},{status:401});
 const profile=await db.from('profiles').select('role').eq('id',auth.data.user.id).single();const role=profile.data?.role;if(!['engineering','mpdc'].includes(role))return NextResponse.json({error:'Reviewing office required'},{status:403});
 const {applicationId}=await req.json();const app=await db.from('applications').select('*').eq('id',applicationId).single();if(app.error||app.data.status!=='For Revision')return NextResponse.json({error:'This application is not awaiting revision.'},{status:409});
 const revisions=await db.from('revision_requests').select('*').eq('application_id',applicationId).is('resolved_at',null);if(revisions.error)throw revisions.error;
 const own=revisions.data.filter(item=>item.office===role);if(!own.length||revisions.data.some(item=>item.office!==role))return NextResponse.json({error:'Resolve revisions only through the requesting office. Other office revisions must be confirmed first.'},{status:409});
 const key=process.env.SUPABASE_AUTH_ADMIN_KEY;if(!key)throw Error('Revision confirmation unavailable.');const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false}});const now=new Date().toISOString();const ids=own.map(item=>item.id);
 const closed=await admin.from('revision_requests').update({resolved_at:now,updated_at:now}).in('id',ids).is('resolved_at',null);if(closed.error)throw closed.error;
 const destination=role==='engineering'?'MPDC':"Mayor's Office";const message='Your application has been revised and confirmed by '+(role==='engineering'?'the Engineering Office':'MPDC')+'. Your application is currently with '+destination+'.';
 const forwarded=role==='engineering'?await db.rpc('workflow_action',{app_id:applicationId,action:'evaluate',payload:{status:'Passed',comments:message}}):await db.rpc('pass_to_mayor',{app_id:applicationId,remarks:message});
 if(forwarded.error){await admin.from('revision_requests').update({resolved_at:null,updated_at:now}).in('id',ids).eq('resolved_at',now);throw forwarded.error;}
 if(role==='engineering'){const routed=await admin.from('applications').update({status:'Pending MPDC Evaluation',current_office:'MPDC',mpdc_required:true,mpdc_routed:true,updated_at:now}).eq('id',applicationId);if(routed.error)throw routed.error;const event=await admin.from('application_status_history').insert({application_id:applicationId,status:'Pending MPDC Evaluation',office:'MPDC',remarks:message,actor_id:auth.data.user.id});if(event.error)throw event.error;}
 const notice=await admin.from('notifications').insert({application_id:applicationId,user_id:app.data.applicant_id,title:'Application revised',message});if(notice.error)throw notice.error;
 return NextResponse.json({ok:true,message:'Application marked as revised and passed to '+destination+'.'},{headers:{'Cache-Control':'no-store'}});
}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Unable to mark application as revised.'},{status:400});}}
