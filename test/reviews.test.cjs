/* Synthetic entries only. The ledger in the repository stays empty. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../reviews.js');

const IDS = ['VIR-M-007', 'VIR-M-001'];
const ledger = (...entries) => ({ version: 2, entries });

const review = (over = {}) => ({
  kind: 'review',
  finding: 'VIR-M-007',
  by: 'ViRit side',
  at: '2026-12-26T10:00:00Z',
  disposition: 'reproduced',
  evidence: 'reproduced on a test installation; one request, same error word',
  ...over,
});
const withChange = (over = {}) => review({
  change: { state: 'checked-locally', revision: 'abc1234', environment: 'local test installation' },
  retest: 'Run the same request and read details.reason.',
  ...over,
});
const recheck = (over = {}) => ({
  kind: 'recheck',
  finding: 'VIR-M-007',
  by: 'Muse',
  at: '2026-12-26T12:00:00Z',
  revision: 'abc1234',
  result: 'fixed',
  ...over,
});

test('a review, then the other side\u2019s recheck of the same revision', () => {
  const state = read(ledger(withChange(), recheck()), IDS);
  const item = state.byKey['VIR-M-007'];
  assert.equal(item.review.disposition, 'reproduced');
  assert.equal(item.review.change.state, 'checked-locally');
  assert.equal(item.rechecks.length, 1);
  assert.equal(item.rechecks[0].result, 'fixed');
  assert.equal(item.awaiting, false);
  assert.equal(item.said, 'recheck: fixed');
  assert.equal(state.queue.length, 0);
});

test('a claimed change with no recheck waits in the queue, with its retest line', () => {
  const state = read(ledger(withChange()), IDS);
  assert.equal(state.queue.length, 1);
  assert.equal(state.queue[0].key, 'VIR-M-007');
  assert.equal(state.queue[0].review.retest, 'Run the same request and read details.reason.');
  assert.equal(state.byKey['VIR-M-007'].said, 'awaiting recheck (checked-locally)');
});

test('a review without a change is a conclusion, not something to recheck', () => {
  for (const disposition of ['not-reproduced', 'intended', 'improvement', 'unverified']) {
    const state = read(ledger(review({ disposition })), IDS);
    assert.equal(state.queue.length, 0);
    assert.equal(state.byKey['VIR-M-007'].said, disposition);
  }
});

test('parts of one finding are kept apart', () => {
  const state = read(ledger(
    withChange({ part: 'a' }),
    withChange({ part: 'b', change: { state: 'deployed', revision: 'def5678', environment: 'virit.wesolvdit.com' } }),
    recheck({ part: 'a' }),
  ), IDS);
  assert.deepEqual(state.states.map(s => s.key), ['VIR-M-007#a', 'VIR-M-007#b']);
  assert.equal(state.byKey['VIR-M-007#a'].said, 'recheck: fixed');
  assert.equal(state.byKey['VIR-M-007#b'].awaiting, true);
  assert.equal(state.queue.length, 1);
  assert.equal(state.byFinding['VIR-M-007'].length, 2);
});

test('the party that made the change cannot recheck it', () => {
  assert.throws(() => read(ledger(withChange(), recheck({ by: 'ViRit side' })), IDS), /same party/);
  assert.throws(() => read(ledger(withChange(), recheck({ by: '  virit SIDE ' })), IDS), /same party/);
});

test('a recheck of a revision nobody claimed is refused', () => {
  assert.throws(() => read(ledger(withChange(), recheck({ revision: 'zzz9999' })), IDS), /no review has claimed/);
  assert.throws(() => read(ledger(recheck()), IDS), /no review has claimed/);
  // the claim must be for the same finding, and the same part
  assert.throws(() => read(ledger(withChange(), recheck({ finding: 'VIR-M-001' })), IDS), /no review has claimed/);
  assert.throws(() => read(ledger(withChange(), recheck({ part: 'a' })), IDS), /no review has claimed/);
  // a review with no change claims no revision
  assert.throws(() => read(ledger(review(), recheck()), IDS), /no review has claimed/);
});

test('unknown finding IDs are refused', () => {
  assert.throws(() => read(ledger(review({ finding: 'VIR-M-999' })), IDS), /unknown finding/);
  assert.throws(() => read(ledger(review({ finding: 'VIR-M-007' })), ['VIR-M-001']), /unknown finding/);
});

test('one side cannot fill in the other side\u2019s fields', () => {
  assert.throws(() => read(ledger(review({ result: 'fixed' })), IDS), /unexpected field "result"/);
  assert.throws(() => read(ledger(withChange(), recheck({ disposition: 'reproduced' })), IDS), /unexpected field "disposition"/);
  assert.throws(() => read(ledger(withChange(), recheck({ evidence: 'mine' })), IDS), /unexpected field "evidence"/);
  // and nothing here may restate the reporter's own status
  assert.throws(() => read(ledger(review({ status: 'fixed' })), IDS), /unexpected field "status"/);
});

test('a change must say where, at which revision, and how to retest', () => {
  assert.throws(() => read(ledger(withChange({ retest: undefined })), IDS), /how to retest/);
  assert.throws(() => read(ledger(review({ change: { state: 'checked-locally', revision: 'abc1234' }, retest: 'x' })), IDS), /environment/);
  assert.throws(() => read(ledger(review({ change: { state: 'shipped-ish', revision: 'a', environment: 'b' }, retest: 'x' })), IDS), /change.state/);
  assert.throws(() => read(ledger(withChange({ change: { state: 'deployed', revision: 'a', environment: 'b', secret: 'c' } })), IDS), /unexpected field "secret"/);
});

test('entries are refused unless they are whole and in time order', () => {
  assert.throws(() => read({ version: 1, entries: [] }, IDS), /version 2/);
  assert.throws(() => read({ version: 2 }, IDS), /entries list/);
  assert.throws(() => read({ version: 2, entries: [], extra: 1 }, IDS), /unexpected field "extra"/);
  assert.throws(() => read(ledger({ ...review(), kind: 'note' }), IDS), /kind/);
  assert.throws(() => read(ledger(review({ evidence: '' })), IDS), /must not be empty/);
  assert.throws(() => read(ledger(review({ evidence: 'two\nlines' })), IDS), /single line/);
  assert.throws(() => read(ledger(review({ disposition: 'fixed' })), IDS), /disposition/);
  assert.throws(() => read(ledger(review({ at: 'Dec 26' })), IDS), /ISO 8601/);
  assert.throws(() => read(ledger(review({ part: 'Part A' })), IDS), /short lower-case/);
  assert.throws(() => read(ledger(withChange({ at: '2026-12-26T10:00:00Z' }), recheck({ at: '2026-12-01T10:00:00Z' })), IDS), /append-only/);
  assert.throws(() => read(ledger(withChange(), recheck({ result: 'works-now' })), IDS), /result/);
  assert.throws(() => read(ledger(withChange(), recheck({ latencyMs: -1 })), IDS), /latencyMs/);
});

test('a regressed recheck is recorded as such, and a later fix is its own claim', () => {
  const state = read(ledger(
    withChange({ change: { state: 'deployed', revision: 'r1', environment: 'virit.wesolvdit.com' } }),
    recheck({ revision: 'r1', result: 'regressed', note: 'same error on the second request', latencyMs: 1200 }),
    withChange({ at: '2026-12-27T09:00:00Z', change: { state: 'deployed', revision: 'r2', environment: 'virit.wesolvdit.com' } }),
  ), IDS);
  const item = state.byKey['VIR-M-007'];
  assert.equal(item.reviews.length, 2);
  assert.equal(item.rechecks[0].result, 'regressed');
  assert.equal(item.rechecks[0].latencyMs, 1200);
  assert.equal(item.awaiting, true);
  assert.equal(item.said, 'awaiting recheck (deployed)');
});

test('the repository ledger is valid, and only the reporter\'s side closes anything', () => {
  const kept = (name) => JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', name), 'utf8'));
  const file = kept('reviews.json');
  const reported = kept('findings.json').findings.map((f) => f.id);
  const contributed = kept('public-collections.json').collections.flatMap((c) => c.findings.map((f) => f.id));
  const state = read(file, [...reported, ...contributed]);
  assert.equal(state.entries.length, file.entries.length);
  const waiting = file.entries.filter((e) => e.kind === 'review' && e.change).length;
  if (!file.entries.some((e) => e.kind === 'recheck')) assert.equal(state.queue.length, waiting);
});
