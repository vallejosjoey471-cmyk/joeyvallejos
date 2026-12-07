import {NextRequest,NextResponse} from 'next/server';
import {serverSupabase} from '@/lib/server';
import {uploadFormat,validateUploadBytes} from '@/lib/upload-format';
import {scanDocumentForSeal} from '@/lib/document-seal-scan';

export const runtime='nodejs';

export async function POST(req:NextRequest){
 try{
  if(req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'Invalid request origin'},{status:403});
  const db=await serverSupabase(req);
  const {data:{user}}=await db.auth.getUser(req.headers.get('authorization')?.replace(/^Bearer /i,'')||undefined);
  if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
  const profile=await db.from('profiles').select('role').eq('id',user.id).single();
  if(profile.error||profile.data?.role!=='client')return NextResponse.json({error:'Applicant account required'},{status:403});
  const form=await req.formData();
  const file=form.get('file');
  const kind=String(form.get('kind')||'Supporting Document');
  if(!(file instanceof File)||file.size===0||file.size>5*1024*1024)return NextResponse.json({error:'Choose a picture up to 5 MB for the seal check.'},{status:400});
  const format=uploadFormat(file.name,file.type);
  const bytes=new Uint8Array(await file.arrayBuffer());
  validateUploadBytes(bytes,format.extension);
  const scan=await scanDocumentForSeal(bytes,format.contentType,kind);
  return NextResponse.json({scan});
 }catch(error){
  return NextResponse.json({error:error instanceof Error?error.message:'Unable to check this picture.'},{status:400});
 }
}
