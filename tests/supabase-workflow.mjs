import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';
import { feedItemSchema, publishedFeedUrl } from '@jagruthi/shared';

const url = new URL(process.env.TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321');
assert(['127.0.0.1', 'localhost'].includes(url.hostname), 'Run only against disposable local Supabase');
const key = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
assert(key, 'Set TEST_SUPABASE_PUBLISHABLE_KEY');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const guest = createClient(url.href, key, options);

async function login(email, password) {
  assert(email && password, 'Set the local test staff credentials');
  const client = createClient(url.href, key, options);
  const { error } = await client.auth.signInWithPassword({ email, password });
  assert.equal(error, null, error?.message);
  return client;
}

async function read(client, storyId) {
  const { data, error } = await client.from('article_translations')
    .select('id,article_id,language,title,is_demo,status').eq('article_id', storyId);
  assert.equal(error, null, error?.message);
  return data;
}

async function advance(client, id, action, expectedCode) {
  const { error } = await client.rpc('advance_article', { p_id: id, p_action: action });
  assert.equal(error?.code, expectedCode, error?.message);
}

const reporter = await login(process.env.TEST_REPORTER_EMAIL, process.env.TEST_REPORTER_PASSWORD);
const editor = await login(process.env.TEST_EDITOR_EMAIL, process.env.TEST_EDITOR_PASSWORD);
const { data: currentUser, error: profileError } = await reporter.auth.getUser();
assert.equal(profileError, null, profileError?.message);
const coverPath = `${currentUser.user.id}/${randomUUID()}.png`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kv3sAAAAASUVORK5CYII=', 'base64');
const uploaded = await reporter.storage.from('news-covers').upload(coverPath, png, { contentType: 'image/png' });
assert.equal(uploaded.error, null, uploaded.error?.message);
const { data: storyId, error } = await reporter.rpc('create_article', {
  p_translations: [
    { language: 'en', title: `Demonstration story ${randomUUID()}`, summary: 'Fictional content for the local integration test.' },
    { language: 'te', title: 'నమూనా కథనం', summary: 'ఇది పరీక్ష కోసం రూపొందించిన కథనం.' },
    { language: 'hi', title: 'नमूना समाचार', summary: 'यह परीक्षण के लिए एक काल्पनिक समाचार है।' },
  ],
  p_source_url: 'https://example.com/',
  p_is_demo: true,
  p_district: 'kurnool',
  p_category: 'local',
  p_cover_path: coverPath,
});
assert.equal(error, null, error?.message);
const translations = await read(reporter, storyId);
assert.equal(translations.length, 3);
const imageBeforePublish = await guest.storage.from('news-covers').createSignedUrl(coverPath, 60);
assert(imageBeforePublish.error, 'Guest signed a draft cover');
const editorPreview = await editor.storage.from('news-covers').createSignedUrl(coverPath, 60);
assert.equal(editorPreview.error, null, editorPreview.error?.message);
assert.deepEqual(await read(guest, storyId), []);
const english = translations.find(({ language }) => language === 'en');
assert(english);
await advance(reporter, english.id, 'submit');
const originalNote = 'Please verify the source before publishing.';
const returned = await editor.rpc('request_article_changes', { p_id: english.id, p_note: originalNote });
assert.equal(returned.error, null, returned.error?.message);
const notes = await reporter.from('editorial_comments').select('body').eq('translation_id', english.id);
assert.deepEqual(notes.data, [{ body: originalNote }]);
const edited = await reporter.rpc('edit_draft', {
  p_id: english.id, p_title: english.title, p_summary: 'Edited fictional story for workflow verification.',
});
assert.equal(edited.error, null, edited.error?.message);
const history = await editor.from('editorial_events').select('action').eq('translation_id', english.id);
assert(history.data.some(({ action }) => action === 'edited'));
for (const { id } of translations) {
  await advance(reporter, id, 'submit');
  await advance(reporter, id, 'approve', '55000');
  await advance(editor, id, 'publish', '55000');
  await advance(editor, id, 'approve');
}
assert.deepEqual(await read(guest, storyId), []);
const scheduled = translations.find(({ language }) => language === 'te');
for (const { id } of translations) {
  if (!process.argv.includes('--scheduled') || id !== scheduled?.id) await advance(editor, id, 'publish');
}
if (process.argv.includes('--scheduled')) {
  assert(scheduled);
  const schedule = await editor.rpc('schedule_article', {
    p_id: scheduled.id, p_publish_at: new Date(Date.now() + 4000).toISOString(),
  });
  assert.equal(schedule.error, null, schedule.error?.message);
  assert(!(await read(guest, storyId)).some(({ id }) => id === scheduled.id));
  let released = false;
  for (let attempt = 0; attempt < 75; attempt++) {
    if ((await read(guest, storyId)).some(({ id }) => id === scheduled.id)) {
      released = true;
      break;
    }
    await delay(1000);
  }
  assert(released, 'The scheduled translation did not publish within 75 seconds');
}
const published = await read(guest, storyId);
assert.deepEqual(published.map(({ language }) => language).sort(), ['en', 'hi', 'te']);
assert(published.every((row) => row.is_demo && row.status === 'published'));
console.log('Passed Supabase Auth, editorial actions, and public visibility for all three translations.');
const response = await fetch(publishedFeedUrl(url.href, 'hi', { district: 'kurnool', category: 'local' }), { headers: { apikey: key } });
assert.equal(response.status, 200, await response.clone().text());
const feed = feedItemSchema.array().parse(await response.json());
const story = feed.find(({ article_id }) => article_id === storyId);
assert(story);
assert.equal(story.language, 'hi');
assert.equal(story.is_demo, true);
assert.equal(story.cover_path, coverPath);
const mismatch = await fetch(publishedFeedUrl(url.href, 'hi', { district: 'kadapa' }), { headers: { apikey: key } });
assert.equal(mismatch.status, 200);
assert(!(await mismatch.json()).some(({ article_id }) => article_id === storyId));
const signed = await fetch(new URL(`/storage/v1/object/sign/news-covers/${coverPath}`, url), {
  method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
  body: JSON.stringify({ expiresIn: 60 }),
});
assert.equal(signed.status, 200, (await signed.clone().text()));
const { signedURL } = await signed.json();
assert(signedURL.startsWith('/object/sign/'));
const image = await fetch(new URL(`/storage/v1${signedURL}`, url));
assert.equal(image.status, 200);
assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
console.log('Passed the anonymous REST query used by the mobile reader.');
