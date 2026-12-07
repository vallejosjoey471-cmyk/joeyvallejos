import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
export async function serverSupabase(request?: Request) {
 const authorization = request?.headers.get('authorization');
 if (authorization?.startsWith('Bearer ')) {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
   global: { headers: { Authorization: authorization } },
   auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
 }
 const jar = await cookies();
 return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {cookies:{getAll:()=>jar.getAll(),setAll:(values)=>{values.forEach(({name,value,options})=>jar.set(name,value,options));}}});
}
