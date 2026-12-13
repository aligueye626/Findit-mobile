#!/usr/bin/env node
/**
 * FindIt — One-Time Secure Administrator Role Assignment Script (Supabase)
 * ------------------------------------------------------------------------
 * Assigns (or revokes) the trusted server-side JWT `app_metadata.role = 'admin'`
 * claim on a Supabase Auth user and synchronizes `public.profiles.role`.
 *
 * SECURITY REQUIREMENTS:
 * - Run ONLY locally by the project owner from a trusted machine.
 * - NEVER expose or commit `SUPABASE_SERVICE_ROLE_KEY` in the mobile app or Git.
 *
 * Usage (PowerShell):
 *   $env:SUPABASE_URL="https://<your-project-ref>.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="<your-service-role-or-secret-key>"
 *   node supabase/scripts/setAdminRole.mjs --email admin@daust.org
 *
 *   # Revoke admin privileges:
 *   node supabase/scripts/setAdminRole.mjs --email admin@daust.org --revoke
 */

import { createClient } from '@supabase/supabase-js';

function parseArgs(argv) {
  let email = process.env.ADMIN_EMAIL || '';
  let revoke = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--email' && argv[i + 1]) {
      email = argv[i + 1];
      i += 1;
    } else if (arg === '--revoke') {
      revoke = true;
    } else if (!arg.startsWith('--') && arg.includes('@') && !email) {
      email = arg;
    }
  }

  return { email: email.trim().toLowerCase(), revoke };
}

async function main() {
  const { email, revoke } = parseArgs(process.argv.slice(2));
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceKey) {
    console.error(
      'Error: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables before running.',
    );
    process.exit(1);
  }

  if (!email || !email.includes('@')) {
    console.error('Error: Provide the administrator email via --email <email> or ADMIN_EMAIL.');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log(`Looking up Supabase Auth user: ${email} ...`);
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (listError) {
    throw listError;
  }

  const user = listData.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) {
    console.error(`Error: No Supabase Auth user found with email "${email}". Register or create the user first.`);
    process.exit(1);
  }

  const nextRole = revoke ? 'student' : 'admin';
  const nextAppMetadata = {
    ...(user.app_metadata ?? {}),
    role: nextRole,
  };

  const { error: updateAuthError } = await supabase.auth.admin.updateUserById(user.id, {
    app_metadata: nextAppMetadata,
  });

  if (updateAuthError) {
    throw updateAuthError;
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ role: nextRole })
    .eq('uid', user.id);

  if (profileError) {
    throw profileError;
  }

  console.log(
    revoke
      ? `Successfully revoked admin role for ${email} (uid: ${user.id}). Role is now "student".`
      : `Successfully granted admin app_metadata role to ${email} (uid: ${user.id}). Role is now "admin".`,
  );
  console.log(
    'Note: The user should tap "Refresh Account Permissions" on the Admin screen or sign out and sign back in for the new JWT claim to take effect.',
  );
}

main().catch((error) => {
  console.error('Failed to update administrator role:', error?.message || error);
  process.exit(1);
});
