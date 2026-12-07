import {getSupabase} from './supabase';

export async function documentPreviewUrl(id:string,permit=false):Promise<string>{
 const db=getSupabase();
 const endpoint=`/api/documents?${permit?'permit':'id'}=${encodeURIComponent(id)}`;
 const request=(token:string)=>fetch(endpoint,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
 const session=await db.auth.getSession();
 if(session.error)throw session.error;
 if(!session.data.session)throw new Error('Your session has expired. Please sign in again to preview documents.');
 let response=await request(session.data.session.access_token);
 if(response.status===401){
  const refreshed=await db.auth.refreshSession();
  if(refreshed.error||!refreshed.data.session)throw new Error('Your session has expired. Please sign in again to preview documents.');
  response=await request(refreshed.data.session.access_token);
 }
 const result=await response.json();
 if(!response.ok)throw new Error(result.error||'Unable to open document.');
 if(typeof result.url!=='string')throw new Error('Document preview unavailable.');
 return result.url;
}