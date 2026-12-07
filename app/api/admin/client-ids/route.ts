import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
export async function GET(request:NextRequest){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
 const db=await serverSupabase(request);const auth=await db.auth.getUser();
 if(auth.error||!auth.data.user)return reply({error:'Sign in required.'},401);
 const profile=await db.from('profiles').select('role').eq('id',auth.data.user.id).single();
 if(profile.data?.role!=='admin')return reply({error:'Administrator access required.'},403);
 const key=process.env.SUPABASE_AUTH_ADMIN_KEY;if(!key)return reply({error:'Account management is not configured.'},503);
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const ids:Record<string,string>={};
 for(let page=1;;page++){const result=await admin.auth.admin.listUsers({page,perPage:1000});if(result.error)return reply({error:'Unable to load client IDs.'},502);for(const user of result.data.users){const id=user.app_metadata?.client_id;if(typeof id==='string'&&/^\d{4}-\d{4}$/.test(id))ids[user.id]=id;}if(result.data.users.length<1000)break;}
 return reply({ids});
}
