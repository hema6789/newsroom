import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const cli = process.env.SUPABASE_CLI ?? 'supabase';
const status = JSON.parse(execFileSync(cli, ['status', '-o', 'json'], { encoding: 'utf8' }));
const url = new URL(status.API_URL);
const databaseUrl = new URL(status.DB_URL);
for (const endpoint of [url, databaseUrl]) {
  assert(['127.0.0.1', 'localhost'].includes(endpoint.hostname), 'Use a disposable local Supabase stack');
}
const key = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
const privilegedKey = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
assert(key && privilegedKey, 'Local Supabase credentials unavailable');
const management = createClient(url.href, privilegedKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const features = process.argv.includes('--features');
const roles = features
  ? ['reporter', 'editor', 'translator', 'advertiser', 'admin', 'super_admin', 'reader']
  : ['reporter', 'editor'];

for (const role of roles) {
  const email = `workflow-${role}-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { data, error } = await management.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(error, null, error?.message);
  const id = data.user.id;
  if (role !== 'reader') {
    assert.match(id, /^[a-f\d-]{36}$/i);
    execFileSync('psql', ['-v', 'ON_ERROR_STOP=1',
      '-c', `insert into public.staff (user_id, role) values ('${id}', '${role}')`], {
      stdio: 'pipe',
      env: {
        ...process.env,
        PGHOST: databaseUrl.hostname,
        PGPORT: databaseUrl.port,
        PGDATABASE: decodeURIComponent(databaseUrl.pathname.slice(1)),
        PGUSER: decodeURIComponent(databaseUrl.username),
        PGPASSWORD: decodeURIComponent(databaseUrl.password),
      },
    });
  }
  process.env[`TEST_${role.toUpperCase()}_EMAIL`] = email;
  process.env[`TEST_${role.toUpperCase()}_PASSWORD`] = password;
}

process.env.TEST_SUPABASE_URL = url.href;
process.env.TEST_SUPABASE_PUBLISHABLE_KEY = key;
if (features) {
  await import('./supabase-features.mjs');
} else if (process.argv.includes('--browser')) {
  await import('./newsroom-browser.mjs');
} else {
  await import('./supabase-workflow.mjs');
}
