/**
 * Bootstrap script to create the initial Organisation and Supervisor account.
 * Usage: npx tsx scripts/create-supervisor.ts "+447700900001" "Sarah Jenkins" "4821"
 */
import { createClient } from '@supabase/supabase-js';
import { hash } from '@node-rs/argon2';

async function main() {
  const [, , phone = '+447700900001', fullName = 'Sarah Jenkins', pin = '4821'] = process.argv;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const pepper = process.env.PIN_PEPPER || 'dev-shiftpilot-pepper-change-in-prod';

  if (!url || !key) {
    console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY first.');
    process.exit(1);
  }

  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: org, error: orgErr } = await admin
    .from('organizations')
    .insert({ name: 'ShiftPilot UK Operations' })
    .select('id')
    .single();
  if (orgErr) throw orgErr;

  const digits = phone.replace(/\D/g, '');
  const email = `${digits}@${process.env.SYNTHETIC_EMAIL_DOMAIN || 'users.shiftpilot.app'}`;
  const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (authErr || !authUser.user) throw authErr;

  await admin.from('profiles').insert({
    id: authUser.user.id,
    org_id: org.id,
    role: 'supervisor',
    full_name: fullName,
    phone_e164: phone,
    must_change_pin: false,
  });

  const pinHash = await hash(`${pepper}${pin}`, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  await admin.from('pin_credentials').insert({ user_id: authUser.user.id, pin_hash: pinHash });

  console.log(`Created supervisor ${fullName} (${phone}) in org ${org.id}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
