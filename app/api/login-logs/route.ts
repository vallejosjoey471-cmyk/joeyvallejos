import {NextRequest,NextResponse} from 'next/server';
import {serverSupabase} from '@/lib/server';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 try{
  const db=await serverSupabase(request);
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)return NextResponse.json({error:'Sign in required'},{status:401});
  const {data:profile,error:profileError}=await db.from('profiles').select('role').eq('id',user.id).single();
  if(profileError||!profile||!['admin','engineering','mpdc'].includes(profile.role))return NextResponse.json({error:'Access denied'},{status:403});
  const page=Number(request.nextUrl.searchParams.get('page')||1);
  if(!Number.isSafeInteger(page)||page<1||page>1000000)return NextResponse.json({error:'Invalid page'},{status:400});
  // Admins see all users; office accounts remain restricted to their own events.
  // RLS still applies, and scope comes from the authenticated database role.
  const allUsers=profile.role==='admin';
  let query=db.from('audit_logs').select(allUsers?'id,user_id,activity,created_at,profiles(full_name,role)':'id,activity,created_at',{count:'exact'}).in('activity',['Login','Logout']);
  if(!allUsers)query=query.eq('user_id',user.id);
  const {data,error,count}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range((page-1)*10,page*10-1);
  if(error)return NextResponse.json({error:'Unable to load login logs.'},{status:500});
  return NextResponse.json({logs:data,total:count||0},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({error:'Unable to load login logs.'},{status:500});}
}