import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
import {verifyAdminPassword} from '@/lib/admin-password';
import {personnelId} from '@/lib/personnel-id';
export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:NextRequest){
 try{
  if(!request.headers.get('authorization')?.startsWith('Bearer '))return reply({error:'Sign in required.'},401);
  const origin=request.headers.get('origin');
  if(origin&&origin!==request.nextUrl.origin)return reply({error:'Invalid request origin.'},403);
  if(Number(request.headers.get('content-length')||0)>8192)return reply({error:'Request is too large.'},413);
  const raw=await request.text();if(Buffer.byteLength(raw,'utf8')>8192)return reply({error:'Request is too large.'},413);
  let body;try{body=JSON.parse(raw);}catch{return reply({error:'Invalid request.'},400);}
  const id=body?.userId;const reason=typeof body?.reason==='string'?body.reason.trim().replace(/\s+/g,' '):'';
  if(typeof id!=='string'||!uuid.test(id)||reason.length<5||reason.length>1000||/[\x00-\x1f\x7f]/.test(reason))return reply({error:'Choose a personnel account and enter a reason between 5 and 1000 characters.'},400);
  const caller=await serverSupabase(request);const auth=await caller.auth.getUser();const actor=auth.data.user;
  if(auth.error||!actor)return reply({error:'Sign in required.'},401);
  if(actor.app_metadata?.personnel_access?.blocked||actor.app_metadata?.client_access?.blocked)return reply({error:'Account access is disabled.'},403);
  const manager=await caller.from('profiles').select('id,role,can_manage_users').eq('id',actor.id).single();
  if(manager.error||manager.data?.role!=='admin'||!manager.data.can_manage_users)return reply({error:'User management permission required.'},403);
  if(id===actor.id)return reply({error:'You cannot delete your own account.'},403);
  if(!await verifyAdminPassword(request,actor))return reply({error:'Administrator password is incorrect.'},403);
  const key=process.env.SUPABASE_AUTH_ADMIN_KEY;if(!key)return reply({error:'Personnel account deletion is not configured.'},503);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const target=await admin.from('profiles').select('id,full_name,role,can_manage_users,can_approve').eq('id',id).single();
  if(target.error||!target.data)return reply({error:'Municipal Personnel account not found.'},404);
  if(!['engineering','mpdc'].includes(target.data.role)||target.data.can_manage_users||target.data.can_approve)return reply({error:'Only unprivileged Engineering and MPDC personnel accounts can be deleted here.'},403);
  const current=await admin.auth.admin.getUserById(id);
  if(current.error||!current.data.user)return reply({error:'Unable to load the personnel account.'},502);
  if(current.data.user.deleted_at)return reply({deleted:true,userId:id,alreadyDeleted:true});
  const details={target_user_id:id,target_name:target.data.full_name,role:target.data.role,personnel_id:personnelId(id,current.data.user.app_metadata),reason};
  // Retain a reason/actor record before the irreversible Auth operation.
  const requested=await admin.from('audit_logs').insert({user_id:actor.id,activity:'Personnel account deletion requested',details}).select('id').single();
  if(requested.error||!requested.data)return reply({error:'Unable to record the deletion reason. No account was deleted.'},502);
  // Auth soft deletion permanently clears sign-in identities while retaining the
  // profile FK needed by historical evaluations, documents and audit entries.
  const removed=await admin.auth.admin.deleteUser(id,true);
  if(removed.error){
   await admin.from('audit_logs').insert({user_id:actor.id,activity:'Personnel account deletion failed',details:{...details,request_audit_id:requested.data.id}});
   return reply({error:'Unable to delete the personnel account. Refresh the account list before trying again.'},502);
  }
  const audit=await admin.from('audit_logs').insert({user_id:actor.id,activity:'Personnel account deleted',details:{...details,request_audit_id:requested.data.id}});
  return reply({deleted:true,userId:id,warning:audit.error?'The account was deleted. Its reason is recorded in the deletion request, but the completion audit entry could not be saved.':undefined});
 }catch{return reply({error:'Unable to complete personnel account deletion. Refresh the account list before trying again.'},500);}
}
