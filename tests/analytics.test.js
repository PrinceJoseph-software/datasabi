import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../src/analytics.js';

test('analytics never reports a shared comparison or query string', () => {
  const page = 'https://datasabi-iota.vercel.app/';
  assert.equal(redact({ type: 'pageview', url: `${page}#c=eyJ1IjoxfQ` }).url, page);
  assert.equal(redact({ type: 'pageview', url: `${page}?again#c=abc` }).url, page);
  assert.equal(redact({ type: 'pageview', url: `${page}privacy.html` }).url, `${page}privacy.html`);
  assert.equal(redact({ type: 'pageview', url: page }).type, 'pageview', 'other fields kept');
});
