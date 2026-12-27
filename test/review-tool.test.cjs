/* The command line, against a temporary ledger. The repository's own
   reviews.json is never written by these tests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TOOL = path.join(__dirname, '..', 'tools', 'review.cjs');

function withLedger(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'virit-review-'));
  const file = path.join(dir, 'reviews.json');
  fs.writeFileSync(file, JSON.stringify({ version: 2, entries: [] }) + '\n');
  const call = (...args) => {
    const r = spawnSync(process.execPath, [TOOL, ...args], {
      encoding: 'utf8', env: { ...process.env, VIRIT_REVIEW_LEDGER: file },
    });
    return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
  };
  try { run(call, file); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const entries = file => JSON.parse(fs.readFileSync(file, 'utf8')).entries;

test('an empty ledger validates and has an empty queue', () => {
  withLedger(call => {
    assert.equal(call('check').code, 0);
    const queue = call('queue');
    assert.equal(queue.code, 0);
    assert.match(queue.out, /Nothing waits for a recheck/);
  });
});

test('a review with a change is queued with its retest line, then rechecked', () => {
  withLedger((call, file) => {
    const added = call('review', '--finding', 'VIR-M-007', '--part', 'a', '--by', 'Codex',
      '--disposition', 'reproduced', '--evidence', 'reproduced once on a test installation',
      '--change', 'checked-locally', '--revision', 'abc1234', '--environment', 'local test installation',
      '--retest', 'Send the same request and read details.reason.');
    assert.equal(added.code, 0, added.err);
    assert.equal(entries(file).length, 1);

    const queue = call('queue');
    assert.match(queue.out, /VIR-M-007#a/);
    assert.match(queue.out, /how to retest : Send the same request/);
    assert.match(queue.out, /reporter says : open \(unchanged\)/);
    assert.match(queue.out, /recheck --finding VIR-M-007 --part a --revision abc1234/);

    const done = call('recheck', '--finding', 'VIR-M-007', '--part', 'a', '--by', 'Muse',
      '--revision', 'abc1234', '--result', 'fixed', '--latency-ms', '420');
    assert.equal(done.code, 0, done.err);
    assert.equal(entries(file).length, 2);
    assert.match(call('queue').out, /Nothing waits for a recheck/);
    assert.match(call('list', '--finding', 'VIR-M-007').out, /a: recheck: fixed/);
    assert.match(call('sql').out, /INSERT INTO rechecks .*'VIR-M-007'.*'fixed', 420/);
  });
});

test('the tool refuses what the ledger refuses, and writes nothing', () => {
  withLedger((call, file) => {
    const bad = call('recheck', '--finding', 'VIR-M-007', '--by', 'Muse', '--revision', 'nobody', '--result', 'fixed');
    assert.equal(bad.code, 1);
    assert.match(bad.err, /no review has claimed/);
    assert.equal(entries(file).length, 0);

    assert.equal(call('review', '--finding', 'NOPE-1', '--by', 'C', '--disposition', 'reproduced', '--evidence', 'x').code, 1);
    assert.equal(call('review', '--finding', 'VIR-M-001', '--by', 'C', '--disposition', 'reproduced',
      '--evidence', 'x', '--change', 'deployed', '--revision', 'r1').code, 1, 'a change needs an environment');
    assert.equal(call('review', '--finding', 'VIR-M-001', '--by', 'C', '--disposition', 'nonsense', '--evidence', 'x').code, 1);
    assert.equal(call('review', '--finding', 'VIR-M-001', '--by', 'C', '--disposition', 'reproduced', '--evidence', 'x', '--result', 'fixed').code, 1);
    assert.equal(entries(file).length, 0);
  });
});

test('the same party cannot recheck its own change', () => {
  withLedger((call, file) => {
    call('review', '--finding', 'VIR-M-001', '--by', 'Codex', '--disposition', 'reproduced',
      '--evidence', 'reproduced', '--change', 'deployed', '--revision', 'r1',
      '--environment', 'test installation', '--retest', 'Repeat the request.');
    const mine = call('recheck', '--finding', 'VIR-M-001', '--by', 'codex', '--revision', 'r1', '--result', 'fixed');
    assert.equal(mine.code, 1);
    assert.match(mine.err, /same party/);
    assert.equal(entries(file).length, 1);
  });
});

test('many ViRit-side entries arrive at once with --from, all or none', () => {
  withLedger((call, file) => {
    const dir = path.dirname(file);
    const good = path.join(dir, 'good.json');
    fs.writeFileSync(good, JSON.stringify({
      entries: [
        { finding: 'VIR-M-001', by: 'Codex', at: '2026-12-26T08:00:00Z', disposition: 'reproduced', evidence: 'reproduced on a test installation' },
        {
          finding: 'VIR-M-002', part: 'b', by: 'Codex', at: '2026-12-26T08:05:00Z', disposition: 'improvement',
          evidence: 'changed the wording of the refusal', retest: 'Call it again and read details.reason.',
          change: { state: 'deployed', revision: 'r9', environment: 'virit.wesolvdit.com' },
        },
      ],
    }));
    const added = call('review', '--from', good);
    assert.equal(added.code, 0, added.err);
    assert.equal(entries(file).length, 2);
    assert.match(call('queue').out, /VIR-M-002#b/);

    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify([
      { finding: 'VIR-M-003', by: 'Codex', at: '2026-12-26T09:00:00Z', disposition: 'reproduced', evidence: 'fine' },
      { finding: 'VIR-M-999', by: 'Codex', at: '2026-12-26T09:01:00Z', disposition: 'reproduced', evidence: 'unknown finding' },
    ]));
    const refused = call('review', '--from', bad);
    assert.equal(refused.code, 1);
    assert.match(refused.err, /unknown finding/);
    assert.equal(entries(file).length, 2, 'nothing is written when one entry is wrong');
  });
});
