import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,writeFile,rename} from 'node:fs/promises';
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.SUPABASE_AUTH_ADMIN_KEY;
if(!url||!key)throw new Error('Configure the server-only Supabase environment first.');
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const manifestFile=new URL('../.demo-clients.json',import.meta.url);
let manifest;
try{manifest=JSON.parse(await readFile(manifestFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
if(!manifest){
 const existing=[];
 for(let page=1;;page++){const result=await db.auth.admin.listUsers({page,perPage:100});if(result.error)throw result.error;existing.push(...result.data.users);if(result.data.users.length<100)break;}
 const used=new Set(existing.map(u=>u.email));
 const firstNames=['Ana','Marco','Lina','Paolo','Nina','Carlo','Mira','Ramon','Elena'];
 const lastNames=['Santos','Reyes','Cruz','Garcia','Ramos','Flores','Torres','Mendoza','Castro','Navarro'];
 const batch='demo-clients-'+new Date().toISOString().replace(/[:.]/g,'-');
 let serial=1001;
 const accounts=Array.from({length:90},(_,index)=>{
  const first=firstNames[Math.floor(index/10)];const last=lastNames[index%10];let username,email;
  do{username=first.toLowerCase()+'.'+serial++;email=username+'@clients.magallanes.invalid';}while(used.has(email));used.add(email);
  return{index,username,email,password:first+'@'+randomBytes(12).toString('base64url')+'7',first_name:'Demo '+first,last_name:last,full_name:'Demo '+first+' '+last,phone:'+639'+String(serial-1).padStart(9,'0'),permit_type:index%2===0?'Building Permit':'Occupancy Permit',application_id:randomUUID(),document_id:randomUUID(),version_id:randomUUID(),user_id:null,completed:false};
 });
 manifest={batch,project_url:url,created_at:new Date().toISOString(),is_demo:true,accounts};
}
if(manifest.project_url!==url||manifest.accounts.length!==90)throw new Error('Manifest does not match the selected project or expected 90 accounts.');
let saveQueue=Promise.resolve();
function save(){saveQueue=saveQueue.catch(()=>{}).then(async()=>{
 const contents=JSON.stringify(manifest,null,2)+'\n';
 for(let attempt=0;;attempt++){
  try{
   await writeFile(new URL('../.demo-clients.json.tmp',import.meta.url),contents,{mode:0o600});
   try{await rename(new URL('../.demo-clients.json.tmp',import.meta.url),manifestFile);}
   catch(error){if(!['EPERM','EACCES','EBUSY'].includes(error.code))throw error;await writeFile(manifestFile,contents,{mode:0o600});}
   return;
  }catch(error){if(!['EPERM','EACCES','EBUSY'].includes(error.code)||attempt>=7)throw error;await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));}
 }
});return saveQueue;}
await save();
function pdf(lines){
 const escaped=lines.map(line=>line.replace(/[^\x20-\x7E]/g,'-').replace(/[\\()]/g,'\\$&'));
 const stream='BT /F1 12 Tf 48 750 Td '+escaped.map(line=>'('+line+') Tj 0 -22 Td').join(' ')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let output='%PDF-1.4\n';const offsets=[0];
 objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(output));output+=(index+1)+' 0 obj\n'+object+'\nendobj\n';});
 const start=Buffer.byteLength(output);output+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return Buffer.from(output);
}
async function checked(result){if(result.error)throw result.error;return result.data;}
const settings=await checked(await db.from('settings').select('workflow_mode').single());
const staff=await checked(await db.from('profiles').select('id,role').in('role',['engineering','mpdc','admin']));
async function seed(account){
 if(account.completed)return;
 if(!account.user_id){
  const result=await db.auth.admin.createUser({email:account.email,password:account.password,email_confirm:true,app_metadata:{provisioned_by:'demo_seed'},user_metadata:{full_name:account.full_name,first_name:account.first_name,middle_name:'',last_name:account.last_name,contact_number:account.phone,username:account.username,internal_login_identity:true,contact_verified:false,is_demo:true,demo_batch:manifest.batch}});
  if(result.error){
   if(!/already|registered|exists/i.test(result.error.message))throw result.error;
   let found;for(let page=1;;page++){const users=await db.auth.admin.listUsers({page,perPage:100});if(users.error)throw users.error;found=users.data.users.find(u=>u.email===account.email);if(found||users.data.users.length<100)break;}
   if(!found||found.user_metadata?.demo_batch!==manifest.batch)throw new Error('Username conflict outside this demo batch: '+account.username);
   account.user_id=found.id;
  }else account.user_id=result.data.user.id;
  await save();
 }
 await checked(await db.from('profiles').upsert({id:account.user_id,full_name:account.full_name,contact_number:account.phone,role:'client'},{onConflict:'id',ignoreDuplicates:true}));
 const profile=await checked(await db.from('profiles').select('role,can_approve,can_manage_users').eq('id',account.user_id).single());
 if(profile.role!=='client'||profile.can_approve||profile.can_manage_users)throw new Error('Unexpected permissions on demo account');
 const index=account.index;
 const submitted=new Date(Date.now()-(index*2%180)*86400000);
 const created=new Date(submitted.getTime()-3600000).toISOString();
 const submittedAt=submitted.toISOString();
 const use=['Residential','Commercial','Warehouse','Office','Mixed-use'][index%5];
 const scope=['New construction','Renovation','Addition','Repair','Alteration'][index%5];
 const projectName='DEMO - '+(account.permit_type==='Occupancy Permit'?'Occupancy ':'')+use+' Project '+String(index+1).padStart(3,'0');
 const project={permit_type:account.permit_type,project_name:projectName,project_location:'Demo Zone '+String.fromCharCode(65+index%6)+', Magallanes (test address)',construction_type:account.permit_type==='Building Permit'?scope:'Existing building',occupancy_type:use,floors:1+index%5,floor_area:80+index*15,estimated_cost:500000+index*125000,description:'DEMO DATA FOR SYSTEM TESTING ONLY. Fictional applicant and project; no valid government submission or approval.',is_demo:true,demo_batch:manifest.batch};
 if(account.permit_type==='Occupancy Permit'){project.occupancy_coverage=index%4===1?'Full':'Partial';project.building_permit_number='DEMO-REFERENCE-'+String(index+1).padStart(3,'0');}
 const applicant={full_name:account.full_name,first_name:account.first_name,middle_name:'',last_name:account.last_name,address:'Demo Address '+(index+1)+' (fictional test data)',contact_number:account.phone,email:'',is_demo:true};
 const property={address:project.project_location,lot_number:'DEMO-LOT-'+(index+1),block_number:String(1+index%10),is_demo:true};
 const row={id:account.application_id,applicant_id:account.user_id,applicant,project,property,status:'Pending Engineering Review',current_office:'Engineering Office',engineering_required:true,mpdc_required:true,engineering_routed:true,mpdc_routed:settings.workflow_mode==='parallel',submitted_at:submittedAt,created_at:created,updated_at:submittedAt};
 const existing=await checked(await db.from('applications').select('id,project').eq('id',account.application_id).maybeSingle());
 if(existing&&existing.project.demo_batch!==manifest.batch)throw new Error('Refusing to overwrite an unrelated application');
 const application=await checked(await db.from('applications').upsert(row).select('reference_number').single());
 account.reference_number=application.reference_number;
 const path=account.application_id+'/demo-supporting-document.pdf';
 const document=pdf(['DEMO DOCUMENT - NOT VALID FOR GOVERNMENT USE',account.full_name,account.permit_type,application.reference_number,projectName,'This PDF is only a system-testing placeholder.','It is not a professional plan, certification, signed form or released permit.','No official signature or seal is included.']);
 await checked(await db.storage.from('application-documents').upload(path,document,{contentType:'application/pdf',upsert:true}));
 await checked(await db.from('application_documents').upsert({id:account.document_id,application_id:account.application_id,kind:'Other Supporting Documents',verified:false,remarks:'DEMO PDF ONLY - not a real supporting document.',created_at:created}));
 await checked(await db.from('document_versions').upsert({id:account.version_id,application_id:account.application_id,document_id:account.document_id,kind:'Other Supporting Documents',bucket:'application-documents',storage_path:path,file_name:'DEMO-supporting-document.pdf',file_size:document.length,version:1,uploaded_by:account.user_id,created_at:created}));
 const histories=await checked(await db.from('application_status_history').select('id').eq('application_id',account.application_id));
 if(!histories.length)await checked(await db.from('application_status_history').insert([{application_id:account.application_id,status:'Draft',office:'Client',remarks:'DEMO dataset: simulated draft date.',actor_id:null,created_at:created},{application_id:account.application_id,status:'Submitted',office:'Client',remarks:'DEMO dataset: simulated submission date; not an actual government filing.',actor_id:null,created_at:submittedAt},{application_id:account.application_id,status:'Pending Engineering Review',office:'Engineering Office',remarks:'DEMO application available for dashboard and document review testing.',actor_id:null,created_at:submittedAt}]));
 const audit=await checked(await db.from('audit_logs').select('id').eq('application_id',account.application_id).eq('activity','Demo application seeded'));
 if(!audit.length)await checked(await db.from('audit_logs').insert({user_id:null,application_id:account.application_id,activity:'Demo application seeded',details:{is_demo:true,demo_batch:manifest.batch,username:account.username,permit_type:account.permit_type,simulated_dates:true}}));
 const notifications=await checked(await db.from('notifications').select('id').eq('user_id',account.user_id).eq('application_id',account.application_id));
 if(!notifications.length)await checked(await db.from('notifications').insert({user_id:account.user_id,application_id:account.application_id,title:'Demo application created',message:'Your '+account.permit_type+' demo application is available for system testing.'}));
 account.completed=true;await save();
 console.log('Created '+manifest.accounts.filter(a=>a.completed).length+'/90: '+account.username+' - '+account.permit_type);
}
const pending=manifest.accounts.filter(a=>!a.completed);
for(let offset=0;offset<pending.length;offset+=3){
 const results=await Promise.allSettled(pending.slice(offset,offset+3).map(seed));
 const errors=results.filter(r=>r.status==='rejected');
 if(errors.length){await save();throw new Error(errors.map(e=>e.reason.message).join('; ')+'. Progress saved; rerun the same script to resume.');}
}
if(!manifest.staff_notified){
 const recipients=staff.filter(p=>p.role==='admin'||p.role==='engineering'||(p.role==='mpdc'&&settings.workflow_mode==='parallel'));
 if(recipients.length)await checked(await db.from('notifications').insert(recipients.map(p=>({user_id:p.id,title:'90 demo permit applications added',message:'DEMO DATA: 45 Building and 45 Occupancy applications are available for testing. No actual government approvals or payments were created.'}))));
 manifest.staff_notified=true;await save();
}
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const csv=[['Username','Password','Client name','Permit type','Application reference','Status'],...manifest.accounts.map(a=>[a.username,a.password,a.full_name,a.permit_type,a.reference_number,'Pending Engineering Review'])].map(row=>row.map(quote).join(',')).join('\r\n');
await writeFile(new URL('../.demo-clients.csv',import.meta.url),csv+'\r\n',{mode:0o600});
console.log('COMPLETE: 90 demo Clients, 45 Building + 45 Occupancy applications, 90 private demo PDFs. Credentials: .demo-clients.csv');
