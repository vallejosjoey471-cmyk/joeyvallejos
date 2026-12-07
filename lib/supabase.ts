import { createBrowserClient } from '@supabase/ssr';
export const isConfigured = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export function getSupabase() {
  if (!isConfigured) throw new Error('Configure the Supabase environment variables first.');
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
export const supabase = isConfigured ? getSupabase() : null;
