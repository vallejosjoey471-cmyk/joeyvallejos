import type {SupabaseClient,User} from '@supabase/supabase-js';

// GoTrue can apply protected metadata after auth.users INSERT triggers have run.
export async function ensureVerifiedClientProfile(admin:SupabaseClient,user:User){
 const metadata=user.app_metadata;
 const phone=String(metadata?.verified_phone||'');
 if(metadata?.registration_source!=='client_registration'||metadata?.contact_verified!==true||
  !/^\+639\d{9}$/.test(phone)||!user.phone_confirmed_at||
  String(user.phone||'').replace(/^\+/,'')!==phone.slice(1))throw new Error('Verified client identity required.');
 const fullName=String(user.user_metadata?.full_name||'Applicant');
 const profile=await admin.from('profiles').upsert(
  {id:user.id,full_name:fullName,contact_number:phone,role:'client'},
  {onConflict:'id',ignoreDuplicates:true}
 ).select('id');
 if(profile.error)throw new Error('The account was created, but its client profile could not be completed. Contact the administrator before registering again.');
 if(!profile.data?.length)return {created:false,notificationWarning:false};
 const admins=await admin.from('profiles').select('id').eq('role','admin');
 if(admins.error)return {created:true,notificationWarning:true};
 if(!admins.data?.length)return {created:true,notificationWarning:false};
 const notes=await admin.from('notifications').insert(admins.data.map(account=>({
  user_id:account.id,title:'New client registered',message:fullName+' registered a new client account.'
 })));
 return {created:true,notificationWarning:!!notes.error};
}
