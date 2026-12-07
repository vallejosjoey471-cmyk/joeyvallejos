import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
import {verifyAdminPassword} from '@/lib/admin-password';
export const runtime='nodejs';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:NextRequest){try{
 if(!request.headers.get('authorization')?.startsWith('Bearer '))return reply({error:'Sign in required.'},401);
 const origin=request.headers.get('origin');if(origin&&origin!==request.nextUrl.origin)return reply({error:'Request origin is not allowed.'},403);
 let body;try{body=await request.json();}catch{return reply({error:'Invalid request.'},400);}
 if(!body||!['sequential','parallel'].includes(body.mode))return reply({error:'Choose Sequential or Parallel review.'},400);
 const db=await serverSupabase(request);const auth=await db.auth.getUser();
 if(auth.error||!auth.data.user)return reply({error:'Sign in required.'},401);
 const user=auth.data.user;const profile=await db.from('profiles').select('role').eq('id',user.id).single();
 if(profile.error||profile.data?.role!=='admin')return reply({error:'Administrator access required.'},403);
 if(!await verifyAdminPassword(request,user))return reply({error:'Administrator password is incorrect.'},403);
 const key=process.env.SUPABASE_AUTH_ADMIN_KEY;
 if(!key)return reply({error:'Workflow settings management is not configured.'},503);
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const current=await admin.from('settings').select('workflow_mode,updated_at').eq('id',true).single();
 if(current.error||!current.data)return reply({error:'Unable to load workflow settings. Refresh and try again.'},503);
 if(current.data.workflow_mode===body.mode)return reply({mode:body.mode});
 // Target the singleton explicitly, retaining Supabase safe-update protection.
 // The timestamp guard also prevents overwriting another administrator's concurrent change.
 const updated=await admin.from('settings').update({workflow_mode:body.mode,updated_at:new Date().toISOString()}).eq('id',true).eq('updated_at',current.data.updated_at).select('workflow_mode').maybeSingle();
 if(updated.error)return reply({error:'Unable to save workflow settings. Please try again.'},500);
 if(!updated.data)return reply({error:'Workflow settings changed. Refresh before saving again.'},409);
 const audit=await admin.from('audit_logs').insert({user_id:user.id,activity:'Workflow configuration updated',details:{mode:body.mode,previous_mode:current.data.workflow_mode}});
 return reply({mode:updated.data.workflow_mode,warning:audit.error?'The workflow was saved, but its audit entry could not be recorded.':undefined});
}catch{return reply({error:'Unable to save workflow settings. Please try again.'},500);}}
