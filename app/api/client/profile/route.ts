import {NextResponse} from 'next/server';
export const runtime='nodejs';
export async function POST(){
 return NextResponse.json({error:'Client profile information is view-only.'},{status:405,headers:{'Cache-Control':'private, no-store'}});
}
