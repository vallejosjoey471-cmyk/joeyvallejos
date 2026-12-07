import {createClient} from '@supabase/supabase-js';
import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

let manifest=JSON.parse(await readFile(new URL('../.demo-clients.json',import.meta.url),'utf8'));
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(!manifest.is_demo||manifest.project_url!==url)throw new Error('Demo manifest/project mismatch.');
const key=process.env.SUPABASE_AUTH_ADMIN_KEY;
if(!url||!key)throw new Error('Server-only Supabase credentials required.');
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const targetedSample=process.argv.includes('--sample-joey-building');
if(targetedSample){
 const app=checked(await db.from('applications').select('id,applicant_id,applicant,project').in('reference_number',['BP-2026-000096','MAG-2026-000096']).single());
 if(app.applicant?.full_name!=='Joey N. Vallejos'||app.project?.permit_type!=='Building Permit')throw new Error('Target applicant or permit does not match the explicitly requested sample application.');
 manifest={is_demo:true,project_url:url,batch:'explicit-sample-BP-2026-000096',accounts:[{application_id:app.id,user_id:app.applicant_id,full_name:app.applicant.full_name}]};
}
const source=await readFile(new URL('../lib/permit-requirements.ts',import.meta.url),'utf8');
function kinds(section){
 const text=source.split(`export const ${section}:Requirement[]=[`)[1]?.split('];')[0];
 if(!text)throw new Error('Requirement section missing: '+section);
 return [...text.matchAll(/kind:'([^']+)'/g)].map(match=>match[1]);
}
const building=[...kinds('buildingRequirements'),...kinds('additionalBuildingRequirements')];
const occupancy=kinds('occupancyRequirements');
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
function uuid(value){const hex=createHash('sha256').update(value).digest('hex');return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;}
function checked(result){if(result.error)throw new Error(result.error.message);return result.data;}
let created=0,retained=0;
const bucket=checked(await db.storage.getBucket('application-documents'));
if(bucket.allowed_mime_types?.length&&!bucket.allowed_mime_types.includes('image/png')){
 checked(await db.storage.updateBucket('application-documents',{public:bucket.public,fileSizeLimit:bucket.file_size_limit,allowedMimeTypes:[...bucket.allowed_mime_types,'image/png']}));
 console.log('Enabled PNG uploads in the private application-documents bucket.');
}
async function seed(account){
 const app=checked(await db.from('applications').select('id,applicant_id,project,reference_number,engineering_routed').eq('id',account.application_id).single());
 if(app.applicant_id!==account.user_id||(!targetedSample&&(!app.project?.is_demo||app.project.demo_batch!==manifest.batch))||(targetedSample&&!['BP-2026-000096','MAG-2026-000096'].includes(app.reference_number)))throw new Error('Refusing unrelated application.');
 if(!app.engineering_routed)throw new Error('Demo application is not routed to Engineering.');
 const requirements=app.project.permit_type==='Occupancy Permit'?occupancy:building;
 for(const kind of requirements){
  const docId=uuid(manifest.batch+app.id+kind+'document');
  const versionId=uuid(manifest.batch+app.id+kind+'version');
  let document=checked(await db.from('application_documents').select('id').eq('application_id',app.id).eq('kind',kind).maybeSingle());
  if(document){
   const versions=checked(await db.from('document_versions').select('id').eq('document_id',document.id).limit(1));
   if(versions.length){retained++;continue;}
  }
  const lines=['DEMO / SAMPLE ONLY',kind,app.project.permit_type,app.reference_number,account.full_name,'FICTIONAL SUPPORTING DOCUMENT FOR SOFTWARE TESTING',
   'This image demonstrates upload, preview and document review.',
   'It is not evidence that an applicant supplied a real document.',
   'No signature, professional seal, notarization or approval is provided.',
   'Conditional requirements are examples; office review is still required.',
   'NOT VALID FOR GOVERNMENT USE'];
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1000"><rect width="1400" height="1000" fill="#ffffff"/><rect x="30" y="30" width="1340" height="940" rx="12" fill="#f5f9fc" stroke="#c43838" stroke-width="6"/>${lines.map((line,i)=>`<text x="70" y="${110+i*75}" font-family="Arial, sans-serif" font-size="${i===0?48:i===1?29:24}" font-weight="${i<2?'bold':'normal'}" fill="${i===0||i===10?'#b42020':'#173953'}">${escape(line)}</text>`).join('')}</svg>`;
  const image=await sharp(Buffer.from(svg)).png().toBuffer();
  const path=`${app.id}/demo-requirements/${versionId}.png`;
  checked(await db.storage.from('application-documents').upload(path,image,{contentType:'image/png',upsert:true}));
  if(!document)document=checked(await db.from('application_documents').insert({id:docId,application_id:app.id,kind,verified:false,remarks:'DEMO SAMPLE seeded by system for testing; not an applicant-provided official document.'}).select('id').single());
  checked(await db.from('document_versions').insert({id:versionId,application_id:app.id,document_id:document.id,kind,bucket:'application-documents',storage_path:path,file_name:'DEMO-SAMPLE-'+kind.replace(/[^a-z0-9]+/gi,'-')+'.png',file_size:image.length,version:1,uploaded_by:account.user_id}));
  checked(await db.from('audit_logs').insert({user_id:null,application_id:app.id,activity:'Demo supporting document seeded',details:{is_demo:true,demo_batch:manifest.batch,kind,document_version_id:versionId,source:'system-generated sample; not an actual applicant upload'}}));
  created++;
 }
}
for(let offset=0;offset<manifest.accounts.length;offset+=12){
 const results=await Promise.allSettled(manifest.accounts.slice(offset,offset+12).map(seed));
 const errors=results.filter(result=>result.status==='rejected');
 if(errors.length)throw new Error(errors.map(result=>result.reason.message).join('; '));
 console.log(`Processed ${Math.min(offset+12,manifest.accounts.length)}/${manifest.accounts.length} demo applications; created ${created}, retained ${retained}.`);
}
console.log('Complete. DEMO samples only; application statuses, evaluations and document verification unchanged.');
