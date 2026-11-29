import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleInputSchema } from './index.ts';

test('an article can contain distinct translations under one source', () => {
  const result = articleInputSchema.parse({
    sourceUrl: 'https://example.com/',
    translations: [
      { language: 'te', title: ' నమూనా ', summary: 'ప్రదర్శన కోసం నమూనా' },
      { language: 'hi', title: 'नमूना', summary: 'एक काल्पनिक कहानी' },
    ],
    isDemo: true,
  });
  assert.equal(result.translations[0].title, 'నమూనా');
  assert.equal(result.translations[1].language, 'hi');
  assert.equal(result.isDemo, true);
  assert.equal(articleInputSchema.safeParse({ ...result, sourceUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(articleInputSchema.safeParse({ ...result, translations: [result.translations[0], result.translations[0]] }).success, false);
});
