import {createClient} from '@supabase/supabase-js';
export async function loadPublicTracking(token:string){
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token))return {status:400,error:'This tracking link is invalid.',application:null};
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)return {status:503,error:'Tracking is temporarily unavailable.',application:null};
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store'})}});
  const result=await db.rpc('track_application',{token}).abortSignal(AbortSignal.timeout(10000));
  if(result.error)return {status:503,error:result.error.code==='PGRST202'?'Tracking setup is incomplete. Please contact the office.':'Unable to load tracking. Please check the connection and try again.',application:null};
  if(!result.data)return {status:404,error:'No submitted application was found for this tracking link.',application:null};
  return {status:200,error:'',application:result.data};
 }catch{return {status:504,error:'The tracking connection timed out. Please try again.',application:null};}
}
