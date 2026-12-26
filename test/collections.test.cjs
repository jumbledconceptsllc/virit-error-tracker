const { test } = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../collections.js');
const { read: readReviews } = require('../reviews.js');
const group = () => ({ id:'codex', name:'Codex', description:'public demos', items:[{name:'Example',url:'https://example.com/demo/'}], findings:[{id:'CODEX-001',title:'A finding',description:'A reported issue'}] });
const data = g => ({ version:1, collections:[g] });
test('new groups and findings can use the same review history', () => {
  const groups=read(data(group()),['VIR-M-001']);
  const known=['VIR-M-001',...groups.flatMap(g=>g.findings.map(f=>f.id))];
  const event={finding:'CODEX-001',action:'confirmed',actor:'C',revision:'a',environment:'fixture',evidence:'synthetic evidence',at:'2026-12-26T00:00:00Z'};
  assert.equal(readReviews({version:1,events:[event]},known)['CODEX-001'].status,'confirmed');
});
test('reject private, credential-bearing, repository and script URLs', () => {
  for (const url of ['http://example.com/a','https://name:pass@example.com/','https://example.com/?key=abc','https://github.com/private/repo','https://127.0.0.1/','javascript:alert(1)']) {
    const g=group();g.items[0].url=url;assert.throws(()=>read(data(g),[]),url);
  }
});
test('finding and collection identifiers must be unique', () => {
  assert.throws(()=>read({version:1,collections:[group(),group()]},[]));
  assert.throws(()=>read(data(group()),['CODEX-001']));
});
