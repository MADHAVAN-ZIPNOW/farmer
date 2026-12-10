import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogger, APPROVED_EVENTS } from '../src/logger.js';

function capture() {
  const lines = [];
  return { lines, stream: { write: (s) => lines.push(JSON.parse(s)) } };
}

test('writes approved events with allowlisted fields', () => {
  const { lines, stream } = capture();
  createLogger(stream).info('request_completed', { status: 200, method: 'GET', durationMs: 12 });
  assert.equal(lines[0].event, 'request_completed');
  assert.equal(lines[0].level, 'info');
  assert.equal(lines[0].status, 200);
  assert.equal(lines[0].method, 'GET');
});

test('every approved event is accepted unchanged', () => {
  const { lines, stream } = capture();
  const log = createLogger(stream);
  for (const e of APPROVED_EVENTS) log.warn(e);
  assert.deepEqual(lines.map((l) => l.event), [...APPROVED_EVENTS]);
});

test('free-text event containing a personal identifier is not written', () => {
  for (const text of ['login failed for Ramesh Kumar', 'user at 12 Mill Road', 'a@b.com', 'Ramesh']) {
    const { lines, stream } = capture();
    createLogger(stream).error(text);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].event, 'invalid_event');
    assert.ok(!JSON.stringify(lines[0]).includes(text));
  }
});

test('unlisted fields and free-text field values are dropped', () => {
  const { lines, stream } = capture();
  createLogger(stream).info('request_failed', {
    name: 'Ramesh Kumar',
    code: 'Ramesh Kumar',
    method: 'POST',
    status: 500,
  });
  assert.equal(lines[0].method, 'POST');
  assert.equal(lines[0].status, 500);
  assert.ok(!('name' in lines[0]));
  assert.ok(!('code' in lines[0]));
  assert.ok(!JSON.stringify(lines[0]).includes('Ramesh'));
});

test('fields are ignored for an unapproved event', () => {
  const { lines, stream } = capture();
  createLogger(stream).info('Ramesh', { status: 200 });
  assert.ok(!('status' in lines[0]));
});
