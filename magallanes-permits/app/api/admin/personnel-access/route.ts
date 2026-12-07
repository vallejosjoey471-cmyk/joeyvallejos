import {verifyAdminPassword} from '@/lib/admin-password';
import {NextRequest,NextResponse} from 'next/server';
import {createClient,type User} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
import {personnelId} from '@/lib/personnel-id';
export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
function access(user:User){const bannedUntil=(user as User&{banned_until?:string}).banned_until;return {deleted:!!user.deleted_at,blocked:!!user.deleted_at||!!bannedUntil&&new Date(bannedUntil).getTime()>Date.now(),reason:String(user.app_metadata?.personnel_access?.reason||''),changed_at:user.app_metadata?.personnel_access?.changed_at||null,personnel_id:personnelId(user.id,user.app_metadata),username:String(user.app_metadata?.personnel_username||user.user_metadata?.username||''),email:user.user_metadata?.internal_login_identity?'':user.email||'',last_sign_in_at:user.last_sign_in_at||null};}
async function context(request:NextRequest,write=false){
 const db=await serverSupabase(request);const {data:{user},error}=await db.auth.getUser();
 if(error||!user)return {error:response({error:'Sign in required.'},401)};
 const profile=await db.from('profiles').select('id,role,can_manage_users').eq('id',user.id).single();
 if(profile.error||profile.data?.role!=='admin'||(write&&!profile.data.can_manage_users))return {error:response({error:'User management permission required.'},403)};
 const key=process.env.SUPABASE_AUTH_ADMIN_KEY;if(!key)return {error:response({error:'Account access management is not configured.'},503)};
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
 return {admin,actor:user.id};
}
export async function GET(request:NextRequest){try{
 const ctx=await context(request);if(ctx.error)return ctx.error;
 const ids=(request.nextUrl.searchParams.get('ids')||'').split(',').filter(Boolean);
 if(ids.length>10||ids.some(id=>!uuid.test(id)))return response({error:'Invalid personnel account list.'},400);
 if(!ids.length)return response({accounts:{}});
 const profiles=await ctx.admin.from('profiles').select('id,role').in('id',ids);if(profiles.error)return response({error:'Unable to load personnel accounts.'},500);
 if(profiles.data.some(profile=>!['engineering','mpdc'].includes(profile.role)))return response({error:'Municipal Personnel accounts only.'},400);
 const accounts:Record<string,ReturnType<typeof access>>={};
 for(const profile of profiles.data){const result=await ctx.admin.auth.admin.getUserById(profile.id);if(result.error||!result.data.user)return response({error:'Unable to load account access.'},502);accounts[profile.id]=access(result.data.user);}
 return response({accounts});
}catch{return response({error:'Unable to load account access.'},500);}}
export async function POST(request:NextRequest){try{
 // Mutations require a bearer token so a cross-site form cannot use cookie credentials.
 if(!request.headers.get('authorization')?.startsWith('Bearer '))return response({error:'Sign in required.'},401);
 const ctx=await context(request,true);if(ctx.error)return ctx.error;
 const passwordUser=await (await serverSupabase(request)).auth.getUser();if(!passwordUser.data.user||!await verifyAdminPassword(request,passwordUser.data.user))return response({error:'Administrator password is incorrect.'},403);
 const body=await request.json();const id=body.userId;const blocked=body.blocked;const reason=typeof body.reason==='string'?body.reason.trim():'';
 if(typeof id!=='string'||!uuid.test(id)||typeof blocked!=='boolean'||(blocked&&(reason.length<5||reason.length>1000)))return response({error:'Choose a personnel and enter a blocking reason between 5 and 1000 characters.'},400);
 const target=await ctx.admin.from('profiles').select('id,role,can_manage_users').eq('id',id).single();
 if(target.error||!target.data)return response({error:'Municipal Personnel account not found.'},404);
 if(id===ctx.actor||!['engineering','mpdc'].includes(target.data.role)||target.data.can_manage_users)return response({error:'Only Municipal Personnel accounts can be blocked or unblocked here.'},403);
 const current=await ctx.admin.auth.admin.getUserById(id);if(current.error||!current.data.user)return response({error:'Unable to load personnel account.'},502);
 if(current.data.user.deleted_at)return response({error:'This personnel account has been deleted and cannot be reactivated.'},409);
 const previous=access(current.data.user);if(previous.blocked===blocked)return response({error:'Account access changed. Refresh and try again.'},409);
 if(!blocked){
  if(current.data.user.app_metadata?.personnel_login_retired)return response({error:'This account was replaced. Create a new office account instead of reactivating it.'},409);
  const peers=await ctx.admin.from('profiles').select('id').eq('role',target.data.role).neq('id',id);if(peers.error)return response({error:'Unable to check office account access.'},502);
  for(const peer of peers.data){const found=await ctx.admin.auth.admin.getUserById(peer.id);if(found.error)return response({error:'Unable to verify office account access.'},502);if(!found.data.user.deleted_at&&!access(found.data.user).blocked)return response({error:'Deactivate the other active account for this office before reactivating this account.'},409);}
 }
 const entry={blocked,reason:blocked?reason:previous.reason,changed_at:new Date().toISOString(),changed_by:ctx.actor};
 const updated=await ctx.admin.auth.admin.updateUserById(id,{ban_duration:blocked?'876000h':'none',app_metadata:{...current.data.user.app_metadata,personnel_access:entry}});
 if(updated.error||!updated.data.user)return response({error:'Unable to change account access. Please try again.'},502);
 const audit=await ctx.admin.from('audit_logs').insert({user_id:ctx.actor,activity:blocked?'Personnel deactivated':'Personnel reactivated',details:{target_user_id:id,reason:entry.reason,previous_blocked:previous.blocked}});
 return response({account:access(updated.data.user),warning:audit.error?'Account access was changed, but the audit entry could not be saved. The reason is retained on the account.':undefined});
}catch{return response({error:'Unable to change account access.'},500);}}
