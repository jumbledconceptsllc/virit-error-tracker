const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { read, fromPrograms } = require('../collections.js');
const { read: readReviews } = require('../reviews.js');

const root = path.join(__dirname, '..');
const readJson = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));

const group = (over = {}) => ({
  id: 'codex',
  name: 'Codex',
  description: 'Public demos. Not connected to ViRit.',
  items: [{ name: 'Example', url: 'https://example.com/demo/' }],
  findings: [{ id: 'CODEX-001', title: 'A finding', description: 'A reported issue' }],
  ...over,
});
const data = (...groups) => ({ version: 1, collections: groups });

test('Joel\u2019s collection is built from his own programs, not a copy', () => {
  const findings = readJson('findings.json');
  const joel = fromPrograms(findings.programs);
  assert.equal(joel.id, 'joel');
  assert.equal(joel.ownData, true);
  assert.equal(joel.total, findings.programs.length);
  const published = findings.programs.filter(p => p.demo_url && p.demo_url.trim());
  assert.equal(joel.items.length, published.length);
  assert.ok(joel.items.length > 0 && joel.items.length < findings.programs.length, 'probe sets have no demo page to link');
  assert.deepEqual(joel.items.map(i => i.url), published.map(p => p.demo_url));
});

test('the repository\u2019s own collections file loads beside his findings', () => {
  const ids = readJson('findings.json').findings.map(f => f.id);
  const groups = read(readJson('public-collections.json'), ids);
  assert.deepEqual(groups.map(g => g.id), ['codex', 'muse']);
  const codex = groups[0];
  assert.equal(codex.items.length, 13);
  assert.match(codex.description, /NOT connected to ViRit/);
  assert.ok(codex.items.every(i => i.url.startsWith('https://')));
  assert.deepEqual(groups[1].items, []);
});

test('a collection\u2019s own findings use the same ledger', () => {
  const groups = read(data(group()), ['VIR-M-001']);
  const known = ['VIR-M-001', ...groups.flatMap(g => g.findings.map(f => f.id))];
  const state = readReviews({
    version: 2,
    entries: [{
      kind: 'review', finding: 'CODEX-001', by: 'Codex', at: '2026-12-26T00:00:00Z',
      disposition: 'improvement', evidence: 'synthetic entry for the test',
    }],
  }, known);
  assert.equal(state.byKey['CODEX-001'].said, 'improvement');
});

test('private, credential-bearing, local and repository links are refused', () => {
  for (const url of [
    'http://example.com/a', 'https://name:pass@example.com/', 'https://example.com/?key=abc',
    'https://example.com/#token', 'https://github.com/someone/repo', 'https://gitlab.com/a/b',
    'https://127.0.0.1/', 'https://localhost/', 'https://box.internal/', 'https://staging.local/',
    'javascript:alert(1)', 'data:text/html,<b>x</b>', 'not a url',
  ]) {
    assert.throws(() => read(data(group({ items: [{ name: 'Demo', url }] })), []), undefined, url);
  }
});

test('collections and findings must be whole, unique and nothing extra', () => {
  assert.throws(() => read(data(group(), group()), []), /already used/);
  assert.throws(() => read(data(group({ id: 'joel' })), []), /reserved/);
  assert.throws(() => read(data(group()), ['CODEX-001']), /already used/);
  assert.throws(() => read(data(group({ description: '' })), []), /must not be empty/);
  assert.throws(() => read(data(group({ findings: [{ id: 'lower-001', title: 't', description: 'd' }] })), []), /CODEX-001/);
  // a stack id or a key has no field to live in: unknown fields are refused
  assert.throws(() => read(data({ ...group(), stackId: 'nothing-real' }), []), /unexpected field "stackId"/);
  assert.throws(() => read(data(group({ items: [{ name: 'Demo', url: 'https://example.com/', key: 'nothing-real' }] })), []), /unexpected field "key"/);
  assert.throws(() => read({ version: 2, collections: [] }, []), /version 1/);
});
