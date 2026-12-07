import { NextRequest, NextResponse } from 'next/server';
import { serverSupabase } from '@/lib/server';
export async function GET(req:NextRequest){
 const code=req.nextUrl.searchParams.get('code');
 if(code){const db=await serverSupabase();const {error}=await db.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(new URL('/',req.url));}
 return NextResponse.redirect(new URL('/?auth_error=Unable%20to%20verify%20email.%20Please%20sign%20in%20or%20request%20a%20new%20link.',req.url));
}
