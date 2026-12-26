#!/usr/bin/env node
// Append a review event in a working branch. No network, live data or issues changed.
const fs = require('node:fs');
const path = require('node:path');
const { read } = require('../reviews.js');
const readCollections = require('../collections.js').read;
const root = path.resolve(__dirname, '..');
const ledgerFile = path.join(root, 'reviews.json');
const findings = JSON.parse(fs.readFileSync(path.join(root, 'findings.json'), 'utf8')).findings;
const groups = readCollections(JSON.parse(fs.readFileSync(path.join(root, 'public-collections.json'), 'utf8')), findings.map(f => f.id));
const extraFindings = groups.flatMap(g => g.findings.map(f => ({...f, severity: 'n/a', group: g.name})));
const allFindings = [...findings, ...extraFindings];
const ids = allFindings.map(f => f.id);
const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
try {
  const states = read(ledger, ids);
  if (process.argv[2] === 'queue') {
    for (const f of allFindings) console.log(`${f.id}\t${f.severity}\t${states[f.id]?.status || 'unreviewed'}\t${f.title}${f.group ? ` (${f.group})` : ''}`);
  } else if (process.argv[2] === 'add' && process.argv[3]) {
    const event = JSON.parse(process.argv[3]);
    if (!event.at) event.at = new Date().toISOString();
    const next = { version: 1, events: [...ledger.events, event] };
    read(next, ids);
    fs.writeFileSync(ledgerFile, JSON.stringify(next, null, 2) + '\n', { flag: 'w' });
    console.log(`Recorded ${event.action} for ${event.finding}; commit the ledger for review.`);
  } else {
    throw new Error('Use: node tools/review.cjs queue | add \'{"finding":"VIR-M-001","action":"confirmed","actor":"name","revision":"release","environment":"where checked","evidence":"how checked"}\'');
  }
} catch (err) { console.error(err.message); process.exitCode = 1; }
