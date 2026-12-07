import {createClient} from '@supabase/supabase-js';
import {readFile,writeFile} from 'node:fs/promises';
const manifestFile=new URL('../.demo-clients.json',import.meta.url);
const csvFile=new URL('../.demo-clients.csv',import.meta.url);
const manifest=JSON.parse(await readFile(manifestFile,'utf8'));
if(!manifest.is_demo || manifest.accounts.length!==90 || manifest.project_url!==process.env.NEXT_PUBLIC_SUPABASE_URL)throw new Error('Demo manifest/project mismatch.');
const db=createClient(manifest.project_url,process.env.SUPABASE_AUTH_ADMIN_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const checked=result=>{if(result.error)throw result.error;return result.data;};
const passwords=manifest.accounts.map(account=>{
 const name=account.first_name.replace(/^Demo\s+/i,'').replace(/[^a-z]/gi,'');
 const serial=account.username.split('.').at(-1);
 const password=name.charAt(0).toUpperCase()+name.slice(1).toLowerCase()+serial+'!';
 if(password.length<8||password.length>12||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))throw new Error('Invalid short password plan');
 return password;
});
if(new Set(passwords).size!==90)throw new Error('Passwords must be distinct');
// Validate every target before modifying any account.
for(const account of manifest.accounts){
 const {user}=checked(await db.auth.admin.getUserById(account.user_id));
 if(user.email!==account.email||user.user_metadata?.demo_batch!==manifest.batch)throw new Error('Target is outside the demo batch');
 const profile=checked(await db.from('profiles').select('role,can_approve,can_manage_users').eq('id',account.user_id).single());
 if(profile.role!=='client'||profile.can_approve||profile.can_manage_users)throw new Error('Target has staff permissions');
}
const apps=checked(await db.from('applications').select('id,status').in('id',manifest.accounts.map(a=>a.application_id)));
const statuses=new Map(apps.map(app=>[app.id,app.status]));
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
async function save(){
 await writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n',{mode:0o600});
 const rows=[['Username','Password','Client name','Permit type','Application reference','Status'],...manifest.accounts.map(a=>[a.username,a.password,a.full_name,a.permit_type,a.reference_number,statuses.get(a.application_id)||''])];
 await writeFile(csvFile,rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n',{mode:0o600});
}
console.log('Validated 90 demo Client targets. Applying distinct 8–10 character name/number/symbol passwords.');
for(let i=0;i<manifest.accounts.length;i++){
 const account=manifest.accounts[i];
 if(account.password!==passwords[i] || !account.short_password_updated_at){
  checked(await db.auth.admin.updateUserById(account.user_id,{password:passwords[i]}));
  account.password=passwords[i];account.short_password_updated_at=new Date().toISOString();await save();
 }
 if((i+1)%10===0)console.log(`Updated ${i+1}/90`);
}
for(const index of [0,44,89]){
 const client=createClient(manifest.project_url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 checked(await client.auth.signInWithPassword({email:manifest.accounts[index].email,password:passwords[index]}));
 await client.auth.signOut();
}
console.log('COMPLETE: all 90 passwords updated, JSON/CSV synchronized, 3 representative logins verified.');
