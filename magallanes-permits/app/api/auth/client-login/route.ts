import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {serverSupabase} from '@/lib/server';
export const runtime='nodejs';
const attempts=new Map<string,{count:number;until:number}>();
export async function POST(req:NextRequest){
 const respond=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 if(req.headers.get('origin')!==req.nextUrl.origin)return respond({error:'Invalid request origin.'},403);
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]||'local';const now=Date.now();
 for(const [key,value] of attempts)if(value.until<=now)attempts.delete(key);
 const rate=attempts.get(ip)||{count:0,until:now+60000};rate.count++;attempts.set(ip,rate);
 if(rate.count>10)return respond({error:'Too many attempts. Please try again later.'},429);
 try{
  const body=await req.json();let phone=String(body.phone||'').trim();const password=String(body.password||'');
  if(/^09\d{9}$/.test(phone))phone='+63'+phone.slice(1);else if(/^9\d{9}$/.test(phone))phone='+63'+phone;
  if(!/^\+639\d{9}$/.test(phone)||!password||password.length>128)return respond({error:'Incorrect contact number or password.'},400);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_AUTH_ADMIN_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
  const profiles=await admin.from('profiles').select('id').eq('role','client').eq('contact_number',phone).limit(2);
  if(profiles.error||profiles.data?.length!==1)return respond({error:'Incorrect contact number or password.'},400);
  const account=await admin.auth.admin.getUserById(profiles.data[0].id);
  const email=account.data.user?.email;if(account.error||!email)return respond({error:'Incorrect contact number or password.'},400);
  const db=await serverSupabase();const login=await db.auth.signInWithPassword({email,password});
  if(login.error)return respond({error:'Incorrect contact number or password.'},400);
  await db.rpc('log_session',{event:'Login'});
  return respond({success:true});
 }catch{return respond({error:'Unable to sign in. Please try again.'},400);}
}
