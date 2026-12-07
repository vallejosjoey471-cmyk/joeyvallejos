import {createClient} from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { serverSupabase } from '@/lib/server';
import {uploadFormat,validateUploadBytes} from '@/lib/upload-format';
import {assertDocumentCopyLimit,documentCopyLimit} from '@/lib/document-copy-limit';
import {canViewDocumentKind} from '@/lib/document-access';
import {scanDocumentForSeal} from '@/lib/document-seal-scan';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
 try {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({error:'Invalid request origin'},{status:403});
  const db=await serverSupabase(req); const {data:{user}}=await db.auth.getUser(req.headers.get('authorization')?.replace(/^Bearer /i,'') || undefined);
  if(!user) return NextResponse.json({error:'Sign in required'},{status:401});
  const form=await req.formData(); const file=form.get('file'); const appId=String(form.get('app_id')||''); const kind=String(form.get('kind')||'');
  if(!(file instanceof File)||file.size===0||file.size>20*1024*1024) throw new Error('Select a file between 1 byte and 20 MB.');
  const format=uploadFormat(file.name,file.type,kind==='permit');
  const pictureType=kind==='permit'?'':String(form.get('picture_type')||'').trim();
  if(pictureType.length>80||/[\x00-\x1f\x7f]/.test(pictureType))throw new Error('Picture type must be 80 characters or fewer, without control characters.');
  const displayName=pictureType?`${pictureType} - ${file.name}`:file.name;
  const bytes=new Uint8Array(await file.arrayBuffer());
  validateUploadBytes(bytes,format.extension);
  if(!/^[a-f0-9-]{36}$/.test(appId)||kind.length<1||kind.length>120) throw new Error('Invalid application or document type');
  const {data:app,error:appError}=await db.from('applications').select('id,status,applicant_id,project').eq('id',appId).single();
  if(appError||!app) return NextResponse.json({error:'Application unavailable'},{status:403});
  if(app.status==='For Revision')return NextResponse.json({error:'Please bring your application to the requesting office for revision confirmation. Online revision uploads are closed.'},{status:403});
  const revisionId=app.status==='For Revision'?String(form.get('revision_id')||'')||null:null;
  if(app.applicant_id===user.id&&documentCopyLimit(kind,app.project?.permit_type)!==null){
   let query=db.from('document_versions').select('id',{count:'exact',head:true}).eq('application_id',appId).eq('kind',kind);
   query=revisionId?query.eq('revision_id',revisionId):query.is('revision_id',null);
   const existing=await query;
   if(existing.error)throw new Error('Unable to check the document copy limit. Please try again.');
   assertDocumentCopyLimit(kind,(existing.count||0)+1,app.project?.permit_type);
  }
  const bucket=kind==='permit'?'released-permits':app.status==='For Revision'&&kind!=='payment_proof'?'revised-documents':'application-documents';
  const sealScan=kind==='permit'||kind==='payment_proof'?null:await scanDocumentForSeal(bytes,format.contentType,kind);
  if(kind==='Building Plans (Architectural/Civil)'&&sealScan?.architecturalPlan==='not_architectural')throw new Error('This picture does not appear to be an architectural or civil plan. Upload a clear photo of the correct plan drawing.');
  if(kind==='Building Plans (Architectural/Civil)'&&sealScan?.architecturalPlan!=='architectural'&&sealScan?.status!=='not_configured'&&sealScan?.status!=='error')throw new Error('We could not confirm that this is an architectural or civil plan. Upload a clearer photo of the plan drawing.');
  if(sealScan?.status==='not_found')throw new Error('Document not sealed: no visible seal or official stamp was detected. Upload a clear photo of the properly sealed document.');
  if(sealScan?.status==='unclear')throw new Error('Seal/stamp not clear: retake the picture so the required seal or stamp is easy to see.');
  if(sealScan?.status==='not_configured')throw new Error('AI document scan is not configured. Please contact the system administrator.');
  if(sealScan?.status==='error')throw new Error('We could not verify the seal/stamp. Make sure it is visible and try a clearer photo. If the error continues, contact the office.');
  const path=`${appId}/${crypto.randomUUID()}.${format.extension}`;
  const {error:uploadError}=await db.storage.from(bucket).upload(path,bytes,{contentType:format.contentType,upsert:false});
  if(uploadError) throw new Error(uploadError.message);
  const {data,error}=await db.rpc('register_document',{app_id:appId,kind,bucket,storage_path:path,file_name:displayName,file_size:file.size,revision_id:revisionId});
  if(error){await db.storage.from(bucket).remove([path]);throw new Error(error.message);}
  if(sealScan){
   const savedScan=await db.rpc('record_document_seal_scan',{version_id:data,scan_status:sealScan.status,scan_summary:sealScan.summary,signature_result:sealScan.signature,seal_result:sealScan.seal,stamp_result:sealScan.stamp});
   if(savedScan.error)console.error('Document visual scan result could not be saved.');
  }
  if(revisionId&&app.applicant_id===user.id){
   const revision=await db.from('revision_requests').select('office').eq('id',revisionId).eq('application_id',appId).single();
   const key=process.env.SUPABASE_AUTH_ADMIN_KEY;
   if(!revision.error&&revision.data&&key){
    const notifier=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false}});
    const recipients=await notifier.from('profiles').select('id').eq('role',revision.data.office);
    if(!recipients.error&&recipients.data?.length){const notification=await notifier.from('notifications').insert(recipients.data.map(person=>({user_id:person.id,application_id:appId,title:'Revised document uploaded',message:kind+': '+displayName+'. The client uploaded a correction for your office. Await client resubmission before completing evaluation.'})));if(notification.error)console.error('Revision upload notification could not be saved.');}
   }
  }
  return NextResponse.json({id:data,sealScan,document:{id:data,application_id:appId,kind,bucket,storage_path:path,file_name:displayName,file_size:file.size,created_at:new Date().toISOString(),...(sealScan?{seal_scan_status:sealScan.status,seal_scan_summary:sealScan.summary,seal_scan_signature:sealScan.signature,seal_scan_seal:sealScan.seal,seal_scan_stamp:sealScan.stamp,seal_scan_at:new Date().toISOString()}:{})}});
 } catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Upload failed'},{status:400});}
}
export async function GET(req:NextRequest){
 try{
  const db=await serverSupabase(req);const {data:{user}}=await db.auth.getUser(req.headers.get('authorization')?.replace(/^Bearer /i,'') || undefined);if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
  const permit=req.nextUrl.searchParams.get('permit');const id=permit||req.nextUrl.searchParams.get('id');
  const {data,error}=permit ? await db.from('permits').select('bucket,storage_path').eq('id',id||'').single() : await db.from('document_versions').select('bucket,storage_path,kind').eq('id',id||'').single();
  if(error||!data)return NextResponse.json({error:'Document unavailable'},{status:404});
  const profile=await db.from('profiles').select('role').eq('id',user.id).single();
  if(profile.error||!profile.data||!canViewDocumentKind(profile.data.role,permit?'permit':String('kind' in data?data.kind:'')))return NextResponse.json({error:'Document unavailable'},{status:404});
  const signed=await db.storage.from(data.bucket).createSignedUrl(data.storage_path,60);
  if(signed.error)throw signed.error;
  return NextResponse.json({url:signed.data.signedUrl},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({error:'Unable to open document'},{status:400});}
}

export async function DELETE(req:NextRequest){try{
 if(req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'Invalid request origin'},{status:403});
 const db=await serverSupabase(req);const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
 const id=req.nextUrl.searchParams.get('id')||'';
 const document=await db.from('document_versions').select('*').eq('id',id).single();if(document.error||!document.data)return NextResponse.json({error:'Document unavailable'},{status:404});
 const file=document.data;const app=await db.from('applications').select('applicant_id,status').eq('id',file.application_id).single();
 const revision=await db.from('revision_requests').select('id,resolved_at').eq('id',file.revision_id||'00000000-0000-0000-0000-000000000000').eq('application_id',file.application_id).single();
 if(app.error||app.data?.applicant_id!==user.id||app.data.status!=='For Revision'||file.uploaded_by!==user.id||file.bucket!=='revised-documents'||revision.error||revision.data.resolved_at)return NextResponse.json({error:'Only your corrected pictures for an open revision can be removed.'},{status:403});
 const key=process.env.SUPABASE_AUTH_ADMIN_KEY;if(!key)throw Error('Removal unavailable.');
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false}});
 const removed=await admin.from('document_versions').delete().eq('id',id).eq('uploaded_by',user.id).eq('revision_id',revision.data.id);if(removed.error)throw removed.error;
 await admin.storage.from(file.bucket).remove([file.storage_path]);
 return NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
}catch{return NextResponse.json({error:'Unable to remove picture. Please try again.'},{status:400});}}
