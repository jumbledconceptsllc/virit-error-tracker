const { test } = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../reviews.js');
const ids = ['VIR-M-001'];
const event = (action, actor, revision = 'abc') => ({ finding: ids[0], action, actor, revision, environment: 'synthetic test', evidence: 'reproduction and result', at: '2026-12-25T12:00:00Z' });
const ledger = (...events) => ({ version: 1, events });
test('confirmation, fix and independent recheck retain history', () => {
  const states = read(ledger(event('confirmed', 'Codex'), event('fix-ready', 'Fable'), event('joel-verified', 'Joel')), ids);
  assert.equal(states[ids[0]].status, 'joel-verified');
  assert.equal(states[ids[0]].history.length, 3);
});
test('cannot mark complete without a fix, a different checker and matching revision', () => {
  assert.throws(() => read(ledger(event('joel-verified', 'Joel')), ids));
  assert.throws(() => read(ledger(event('confirmed', 'Codex'), event('fix-ready', 'Fable'), event('joel-verified', 'Fable')), ids));
  assert.throws(() => read(ledger(event('confirmed', 'Codex'), event('fix-ready', 'Fable'), event('joel-verified', 'Joel', 'other')), ids));
});
test('regressions and non-reproduction remain distinct, with full history', () => {
  const s = read(ledger(event('confirmed', 'C'), event('fix-ready', 'F'), event('joel-verified', 'J'), event('regressed', 'J')), ids);
  assert.equal(s[ids[0]].status, 'regressed');
  assert.equal(s[ids[0]].history.length, 4);
  assert.equal(read(ledger(event('not-reproduced', 'C')), ids)[ids[0]].status, 'not-reproduced');
});
test('reject malformed events, unknown findings and missing evidence', () => {
  assert.throws(() => read({ version: 2, events: [] }, ids));
  assert.throws(() => read(ledger({ ...event('confirmed', 'C'), finding: 'unknown' }), ids));
  assert.throws(() => read(ledger({ ...event('confirmed', 'C'), evidence: '' }), ids));
  assert.throws(() => read(ledger(event('confirmed', 'C'), event('fix-ready', 'F'), event('joel-verified', 'J'), event('not-reproduced', 'C')), ids));
  assert.throws(() => read(ledger(event('confirmed', 'C'), { ...event('fix-ready', 'F'), at: '2025-01-01T00:00:00Z' }), ids));
});
