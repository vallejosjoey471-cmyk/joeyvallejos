import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

// Run only from a trusted local terminal. Never import this file into the app.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Staff accounts have NOT been created. Set SUPABASE_SECRET_KEY in .env.staff.local, then run npm run setup:staff. Use a Supabase secret/service-role key, never the publishable key.');
  process.exit(1);
}
if (key.startsWith('sb_publishable_')) {
  console.error('A publishable key cannot create staff accounts. Use a server-only Supabase secret key.');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = [
  { email: process.env.STAFF_ADMIN_EMAIL || 'admin@magallanes.test', name: 'System Administrator', role: 'admin' },
  { email: process.env.STAFF_ENGINEERING_EMAIL || 'engineering@magallanes.test', name: 'Engineering Office', role: 'engineering' },
  { email: process.env.STAFF_MPDC_EMAIL || 'mpdc@magallanes.test', name: 'MPDC Office', role: 'mpdc' },
];
const credentialsPath = new URL('../.staff-accounts.json', import.meta.url);
let credentials = {};
try { credentials = JSON.parse(await readFile(credentialsPath, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
try {
  const schema = await db.from('profiles').select('id').limit(1);
  if (schema.error) throw new Error('Apply all three SQL migrations before creating staff accounts: ' + schema.error.message);
  const users = [];
  for (let page = 1; ; page++) {
    const result = await db.auth.admin.listUsers({ page, perPage: 100 });
    if (result.error) throw result.error;
    users.push(...result.data.users);
    if (result.data.users.length < 100) break;
  }
  for (const account of accounts) {
    let user = users.find(u => u.email?.toLowerCase() === account.email.toLowerCase());
    let created = false;
    if (!user) {
      const password = 'Mg!' + randomBytes(18).toString('base64url') + '7aA';
      const result = await db.auth.admin.createUser({ email: account.email, password, email_confirm: true, app_metadata: { provisioned_by: 'staff_setup' }, user_metadata: { full_name: account.name } });
      if (result.error) throw result.error;
      user = result.data.user;
      created = true;
      credentials[account.email] = { password, role: account.role, created_at: new Date().toISOString() };
      // Save immediately so credentials survive a later role update failure.
      await writeFile(credentialsPath, JSON.stringify(credentials, null, 2) + '\n', { mode: 0o600 });
    }
    const ensured = await db.from('profiles').upsert({ id: user.id, full_name: account.name, contact_number: '', role: 'client' }, { onConflict: 'id', ignoreDuplicates: true });
    if (ensured.error) throw ensured.error;
    const result = await db.from('profiles').update({ role: account.role, can_manage_users: account.role === 'admin', can_approve: false }).eq('id', user.id).select('id').single();
    if (result.error) throw result.error;
    console.log(`${account.role.toUpperCase()}: ${account.email} — ${created ? 'created' : 'existing account retained; password unchanged'}`);
  }
  console.log('Ready. New passwords are in .staff-accounts.json (local only, ignored by Git). Final approval is NOT enabled for these accounts.');
} catch (e) {
  console.error('Staff setup failed: ' + (e.message || 'Unknown error') + '. Completed accounts are retained; rerun after fixing the error.');
  process.exitCode = 1;
}
