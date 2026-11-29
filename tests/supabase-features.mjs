import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const url = new URL(process.env.TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321');
assert(['127.0.0.1', 'localhost'].includes(url.hostname), 'Use a disposable local Supabase stack');
const key = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
assert(key, 'Set TEST_SUPABASE_PUBLISHABLE_KEY');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const guest = createClient(url.href, key, options);

async function ok(request) {
  const { data, error } = await request;
  assert.equal(error, null, error?.message);
  return data;
}

async function denied(request, code) {
  const { error } = await request;
  assert(error, 'Expected this request to fail');
  assert.equal(error.code, code, error.message);
}

async function login(role) {
  const label = role.toUpperCase();
  const email = process.env[`TEST_${label}_EMAIL`];
  const password = process.env[`TEST_${label}_PASSWORD`];
  assert(email && password, `Missing local credentials for ${role}`);
  const client = createClient(url.href, key, options);
  const { user } = await ok(client.auth.signInWithPassword({ email, password }));
  return { client, id: user.id, email };
}

const [reporter, editor, translator, advertiser, admin, superAdmin, reader] = await Promise.all(
  ['reporter', 'editor', 'translator', 'advertiser', 'admin', 'super_admin', 'reader'].map(login),
);

const label = `Demonstration ${randomUUID()}`;
const target = { p_language: 'en', p_district: 'kurnool' };
const english = { language: 'en', title: label, summary: 'Fictional story for local integration tests.' };
const telugu = { language: 'te', title: 'నమూనా కథనం', summary: 'ఇది ఒక కల్పిత కథనం.' };
const publicFeed = (id) => guest.from('published_news').select('id,title').eq('id', id);
const draftById = (actor, id) => actor.client.from('article_translations').select('id').eq('id', id);

async function createNews(translations) {
  const id = await ok(reporter.client.rpc('create_article', {
    p_translations: translations,
    p_source_url: 'https://example.com/',
    p_is_demo: true,
    p_district: 'kurnool',
    p_category: 'local',
    p_cover_path: null,
  }));
  const created = await ok(reporter.client.from('article_translations').select('id,language').eq('article_id', id));
  return Object.fromEntries(created.map(({ id, language }) => [language, id]));
}

const advance = (actor, id, action) => actor.client.rpc('advance_article', { p_id: id, p_action: action });

async function publish(id) {
  await ok(advance(reporter, id, 'submit'));
  await ok(advance(editor, id, 'approve'));
  await ok(advance(editor, id, 'publish'));
}

await test('staff management enforces admin and super-admin boundaries', async () => {
  const manage = (actor, email, role) => actor.client.rpc('manage_newsroom_staff', { p_email: email, p_role: role });
  await denied(reporter.client.rpc('list_newsroom_staff'), '42501');
  await denied(advertiser.client.rpc('list_newsroom_staff'), '42501');
  await denied(manage(reporter, reader.email, 'admin'), '42501');
  await denied(manage(admin, reader.email, 'admin'), '42501');
  await denied(manage(admin, superAdmin.email, null), '42501');
  await denied(manage(superAdmin, superAdmin.email, null), '42501');
  const roster = await ok(admin.client.rpc('list_newsroom_staff'));
  assert(roster.some(({ user_id, role }) => user_id === translator.id && role === 'translator'));

  assert.equal(await ok(manage(superAdmin, reader.email, 'admin')), reader.id);
  assert((await ok(reader.client.rpc('list_newsroom_staff'))).some(({ user_id }) => user_id === reader.id));
  assert.equal(await ok(manage(superAdmin, reader.email, null)), reader.id);
  await denied(reader.client.rpc('list_newsroom_staff'), '42501');
});

await test('translators edit and submit only assigned drafts', async () => {
  const ids = await createNews([english, telugu]);
  const assign = (actor, id, assignedId) => actor.client.rpc('assign_translation', { p_id: id, p_translator: assignedId });
  const edit = (id) => translator.client.rpc('edit_draft', {
    p_id: id, p_title: 'సవరించిన నమూనా', p_summary: 'ఇది సవరించిన కల్పిత కథనం.', p_body: '',
  });

  assert.deepEqual(await ok(draftById(translator, ids.te)), []);
  assert.deepEqual(await ok(draftById(advertiser, ids.te)), []);
  await denied(assign(reporter, ids.te, translator.id), '42501');
  await denied(assign(editor, ids.te, reporter.id), '22023');
  await ok(assign(editor, ids.te, translator.id));
  assert.deepEqual(await ok(draftById(translator, ids.te)), [{ id: ids.te }]);
  assert.deepEqual(await ok(draftById(translator, ids.en)), []);
  await denied(edit(ids.en), '55000');
  await denied(translator.client.rpc('submit_assigned_translation', { p_id: ids.en }), '55000');
  await ok(edit(ids.te));
  await ok(translator.client.rpc('submit_assigned_translation', { p_id: ids.te }));
  await denied(advance(translator, ids.te, 'approve'), '42501');
  await denied(assign(editor, ids.te, null), '55000');
  assert.deepEqual(await ok(publicFeed(ids.te)), []);
  await ok(advance(editor, ids.te, 'approve'));
  await ok(advance(editor, ids.te, 'publish'));
  assert.deepEqual(await ok(publicFeed(ids.te)), [{ id: ids.te, title: 'సవరించిన నమూనా' }]);
});

await test('corrections, reports and notifications follow public article visibility', async () => {
  const { en: id } = await createNews([english]);
  const correction = {
    p_id: id, p_title: `${label} corrected`, p_summary: 'Corrected fictional article for a test.',
    p_body: 'Corrected body.', p_reason: 'Corrected a demonstration date.',
  };
  const notification = {
    p_translation_id: id, ...target, p_title: label, p_body: 'Fictional notification for local verification.',
    p_visible_from: new Date(Date.now() - 60_000).toISOString(),
  };
  const report = { p_id: id, p_issue: 'source', p_detail: 'Please verify the demonstration source.' };
  const propose = (actor) => actor.client.rpc('propose_article_correction', correction);
  const decide = (actor, id) => actor.client.rpc('decide_article_correction', { p_id: id, p_approve: true });
  const notices = (district = 'kurnool', language = 'en') =>
    ok(guest.rpc('active_news_notifications', { p_language: language, p_district: district }));

  await denied(guest.rpc('submit_reader_report', report), '55000');
  await denied(editor.client.rpc('create_news_notification', notification), '55000');
  await publish(id);

  await denied(propose(advertiser), '42501');
  const correctionId = await ok(propose(editor));
  await denied(decide(editor, correctionId), '55000');
  await denied(decide(reporter, correctionId), '42501');
  assert.deepEqual(await ok(guest.rpc('public_article_corrections', { p_id: id })), []);
  assert.deepEqual(await ok(publicFeed(id)), [{ id, title: label }]);
  await ok(decide(admin, correctionId));
  const correctionHistory = await ok(guest.rpc('public_article_corrections', { p_id: id }));
  assert.equal(correctionHistory.length, 1);
  assert.equal(correctionHistory[0].reason, correction.p_reason);
  assert.deepEqual(await ok(publicFeed(id)), [{ id, title: correction.p_title }]);

  await denied(reporter.client.rpc('create_news_notification', notification), '42501');
  await denied(editor.client.rpc('create_news_notification', { ...notification, p_language: 'hi' }), '55000');
  const notificationId = await ok(editor.client.rpc('create_news_notification', notification));
  const future = await ok(editor.client.rpc('create_news_notification', {
    ...notification, p_visible_from: new Date(Date.now() + 60 * 60_000).toISOString(),
  }));
  assert((await notices()).some(({ id }) => id === notificationId));
  assert(!(await notices()).some(({ id }) => id === future));
  assert(!(await notices('kadapa')).some(({ id }) => id === notificationId));
  assert(!(await notices('kurnool', 'hi')).some(({ id }) => id === notificationId));
  await denied(advertiser.client.rpc('hide_news_notification', { p_id: notificationId }), '42501');

  await denied(guest.rpc('submit_reader_report', { ...report, p_detail: 'Short' }), '22023');
  await ok(guest.rpc('submit_reader_report', report));
  await ok(guest.rpc('submit_reader_report', report));
  assert.deepEqual(await ok(reporter.client.from('reader_reports').select('id').eq('translation_id', id)), []);
  const reports = await ok(editor.client.from('reader_reports').select('id,state').eq('translation_id', id));
  assert.equal(reports.length, 1);
  assert.equal(reports[0].state, 'open');
  const review = { p_id: reports[0].id, p_state: 'resolved' };
  await denied(reporter.client.rpc('review_reader_report', review), '42501');
  await ok(editor.client.rpc('review_reader_report', review));
  await denied(editor.client.rpc('review_reader_report', review), '55000');
  const reviewed = await ok(editor.client.from('reader_reports').select('state,reviewed_by').eq('id', review.p_id).single());
  assert.deepEqual(reviewed, { state: 'resolved', reviewed_by: editor.id });

  const disposition = { p_id: id, p_status: 'retracted', p_note: 'Retracted a fictional demonstration story.' };
  await denied(reporter.client.rpc('apply_article_disposition', disposition), '42501');
  await ok(editor.client.rpc('apply_article_disposition', disposition));
  assert.deepEqual(await ok(publicFeed(id)), []);
  assert.deepEqual(await ok(guest.rpc('public_article_corrections', { p_id: id })), []);
  assert(!(await notices()).some(({ id }) => id === notificationId));
  await denied(guest.rpc('submit_reader_report', report), '55000');
});

await test('advertisers only manage assigned ads and cannot enable delivery', async () => {
  const now = Date.now();
  const draft = {
    p_id: null, p_owner_id: advertiser.id, p_title: label,
    p_destination_url: 'https://example.com/', p_image_url: null, ...target,
    p_placement: 'in_feed', p_enabled: false,
    p_starts_at: new Date(now - 60_000).toISOString(),
    p_ends_at: new Date(now + 60 * 60_000).toISOString(),
  };
  const save = (actor, data) => actor.client.rpc('save_advertisement', data);
  const active = (district = 'kurnool', language = 'en') =>
    ok(guest.rpc('active_advertisements', { p_language: language, p_district: district }));

  await denied(save(editor, draft), '42501');
  await denied(save(advertiser, draft), '42501');
  const id = await ok(save(admin, draft));
  const unassigned = await ok(save(admin, { ...draft, p_owner_id: null }));
  assert.deepEqual(await ok(advertiser.client.from('advertisements').select('id').in('id', [id, unassigned])), [{ id }]);
  await denied(save(advertiser, { ...draft, p_id: unassigned }), '42501');
  assert(!(await active()).some((ad) => ad.id === id));
  await ok(save(admin, { ...draft, p_id: id, p_enabled: true }));
  assert((await active()).some((ad) => ad.id === id));
  assert(!(await active('kadapa')).some((ad) => ad.id === id));
  assert(!(await active('kurnool', 'hi')).some((ad) => ad.id === id));
  await ok(save(advertiser, { ...draft, p_id: id, p_owner_id: reader.id, p_enabled: true }));
  assert(!(await active()).some((ad) => ad.id === id));
  const own = await ok(advertiser.client.from('advertisements').select('owner_id,enabled').eq('id', id).single());
  assert.deepEqual(own, { owner_id: advertiser.id, enabled: false });
});
