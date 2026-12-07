import {NextResponse} from 'next/server';
import {loadPublicTracking} from '../../../../lib/public-tracking';
export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 const result=await loadPublicTracking(token);
 return NextResponse.json(result.application?{application:result.application}:{error:result.error},{status:result.status,headers:{'Cache-Control':'private, no-store'}});
}
