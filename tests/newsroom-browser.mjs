import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { publishedFeedUrl } from '@jagruthi/shared';

const chrome = process.env.TEST_CHROME_PATH;
assert(chrome, 'Set TEST_CHROME_PATH to an installed Chrome or Chromium executable');
const origin = 'http://127.0.0.1:4178';
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const server = spawn(process.execPath, [vite, '--host', '127.0.0.1', '--port', '4178', '--strictPort'], {
  cwd: fileURLToPath(new URL('../apps/admin/', import.meta.url)),
  env: {
    ...process.env,
    VITE_SUPABASE_URL: process.env.TEST_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: process.env.TEST_SUPABASE_PUBLISHABLE_KEY,
  },
  stdio: 'ignore',
});
const title = `Demonstration browser story ${randomUUID()}`;
let browser;
try {
  let started = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await fetch(origin).then((response) => response.ok).catch(() => false)) {
      started = true;
      break;
    }
    await delay(250);
  }
  assert(started, 'Newsroom dev server did not start');

  browser = await chromium.launch({ executablePath: chrome });
  const page = await browser.newPage();
  await page.goto(origin);

  async function signIn(role) {
    await page.getByLabel('Email').fill(process.env[`TEST_${role}_EMAIL`]);
    await page.getByLabel('Password').fill(process.env[`TEST_${role}_PASSWORD`]);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  }

  await signIn('REPORTER');
  await page.getByRole('button', { name: 'Create News', exact: true }).click();
  await page.getByRole('tab', { name: /^English/ }).click();
  const english = page.getByRole('group', { name: 'English', exact: true });
  await english.getByLabel('Headline').fill(title);
  await english.getByLabel('Short summary').fill('Fictional story for browser workflow verification.');
  await page.getByRole('button', { name: /Category & Location/ }).click();
  await page.getByLabel('District').selectOption('kurnool');
  await page.getByLabel('Category').selectOption('local');
  await page.getByLabel('Source URL').fill('https://example.com/');
  await page.getByLabel('Demonstration content').check();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: new RegExp(title) }).click();
  await page.getByRole('button', { name: 'Edit draft' }).click();
  await page.locator('section').filter({ has: page.getByRole('heading', { name: 'Article preview' }) })
    .getByLabel('Summary').fill('Edited fictional story for browser workflow verification.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Draft edited', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await page.getByRole('row', { name: new RegExp(`${title}.*Under review`) }).waitFor();
  await page.getByRole('button', { name: 'Sign out' }).click();

  await signIn('EDITOR');
  await page.getByRole('button', { name: 'News', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(title) }).click();
  await page.getByRole('button', { name: 'Verify and approve' }).click();
  await page.getByRole('button', { name: 'Publish now' }).click();
  await page.getByRole('row', { name: new RegExp(`${title}.*Published`) }).waitFor();
  await page.getByRole('heading', { name: 'Article Published!' }).waitFor();

  const feed = await fetch(publishedFeedUrl(process.env.TEST_SUPABASE_URL, 'en', { district: 'kurnool', category: 'local' }),
    { headers: { apikey: process.env.TEST_SUPABASE_PUBLISHABLE_KEY } });
  assert.equal(feed.status, 200);
  assert((await feed.json()).some((item) => item.title === title && item.is_demo));
  console.log('Passed Chrome newsroom sign-in, draft submission, editorial approval and guest feed visibility.');
} finally {
  await browser?.close();
  server.kill();
}
