import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_FARMERS, DEMO_HISTORY, DEMO_LOGIN_PHRASE, DEMO_POSTS } from '../src/demo-data.js';
import { parseRecord } from '../src/farm-records.js';
import { parseNewPost } from '../src/knowledge-posts.js';
import { parseNewEntry } from '../src/family-history.js';

test('every demo record, post and history entry passes the API validation', () => {
  for (const farmer of DEMO_FARMERS) {
    for (const record of farmer.records) parseRecord({ ...record, region: farmer.region });
  }
  for (const post of DEMO_POSTS) parseNewPost(post);
  for (const entry of DEMO_HISTORY) parseNewEntry(entry);
});

test('demo accounts are unique, valid and span at least two regions', () => {
  const emails = DEMO_FARMERS.map((f) => f.email);
  assert.equal(new Set(emails).size, emails.length);
  for (const email of emails) assert.match(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.ok(new Set(DEMO_FARMERS.map((f) => f.region)).size >= 2);
  assert.ok(DEMO_LOGIN_PHRASE.length >= 8 && DEMO_LOGIN_PHRASE.length <= 128);
});
