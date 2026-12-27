#!/usr/bin/env node
/* Append to, and check, the two-party review ledger in reviews.json.

   Nothing here touches the network, the live tracker, findings.json or any
   other file of the reporter's. It only ever appends to reviews.json, and it
   writes nothing if the result would not validate.

   Names are attribution, not authenticated identity.

     node tools/review.cjs queue        what waits for a recheck, and how to retest it
     node tools/review.cjs list         every finding: reported status, our conclusion, recheck
     node tools/review.cjs check        validate the whole ledger (exit 1 if it is wrong)
     node tools/review.cjs review  …    append one ViRit-side entry (see --help)
     node tools/review.cjs review --from entries.json      append many at once
     node tools/review.cjs recheck …    append the reporter's independent recheck
     node tools/review.cjs sql          the rechecks as INSERTs for the rechecks table
*/
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const reviews = require('../reviews.js');
const collections = require('../collections.js');

const root = path.resolve(__dirname, '..');
const LEDGER = process.env.VIRIT_REVIEW_LEDGER || path.join(root, 'reviews.json');

const USAGE = `Review ledger (reviews.json) — append-only, two parties kept apart.

  node tools/review.cjs queue
  node tools/review.cjs list [--finding VIR-M-007]
  node tools/review.cjs check
  node tools/review.cjs sql

  node tools/review.cjs review --finding VIR-M-007 [--part a] --by "name"
      --disposition ${reviews.DISPOSITIONS.join('|')}
      --evidence "one public-safe line"
      [--change ${reviews.CHANGE_STATES.join('|')} --revision <rev> --environment "where"]
      [--retest "how to retest it"]   (required with --change)
      [--at 2026-12-26T18:30:00Z]
  node tools/review.cjs review --from entries.json

  node tools/review.cjs recheck --finding VIR-M-007 [--part a] --by "name"
      --revision <the revision a review claimed> --result ${reviews.RESULTS.join('|')}
      [--note "one line"] [--latency-ms 420] [--at 2026-12-26T19:00:00Z]

A review says what the ViRit side concluded. A recheck is the reporter's own
check of a named revision, and may not be filed by the party that claimed it.
The reporter's own status in findings.json is never written from here.`;

function die(message) { console.error(message); process.exit(1); }

function readJson(file, what) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (err) { die('Could not read ' + what + ' (' + file + '): ' + err.message); }
}

function flags(argv) {
  const out = Object.create(null);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) die('Unexpected argument "' + arg + '". Try --help.');
    const name = arg.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) die('Flag --' + name + ' needs a value.');
    if (name in out) die('Flag --' + name + ' was given twice.');
    out[name] = value;
    i++;
  }
  return out;
}

function allow(given, names) {
  for (const key of Object.keys(given)) {
    if (!names.includes(key)) die('Unknown flag --' + key + '. Try --help.');
  }
}

/* Every finding ID that may appear in the ledger: the reporter's, plus the
   public collections' own findings. */
function knownIds() {
  const findings = readJson(path.join(root, 'findings.json'), 'findings.json').findings;
  if (!Array.isArray(findings)) die('findings.json has no findings list.');
  const reported = new Map(findings.map(f => [f.id, f]));
  const groups = collections.read(readJson(path.join(root, 'public-collections.json'), 'public-collections.json'), [...reported.keys()]);
  const extra = new Map();
  for (const group of groups) for (const f of group.findings) extra.set(f.id, { ...f, group: group.name });
  return { reported, extra, ids: [...reported.keys(), ...extra.keys()] };
}

function load() {
  const known = knownIds();
  const ledger = readJson(LEDGER, 'the review ledger');
  let state;
  try { state = reviews.read(ledger, known.ids); }
  catch (err) { die('The review ledger is not valid: ' + err.message); }
  return { known, ledger, state };
}

function save(ledger, additions, known) {
  const next = { ...ledger, entries: [...ledger.entries, ...additions] };
  try { reviews.read(next, known.ids); }
  catch (err) { die('Refused: ' + err.message + '\nNothing was written.'); }
  fs.writeFileSync(LEDGER, JSON.stringify(next, null, 2) + '\n');
  console.log('Appended ' + additions.length + ' entr' + (additions.length === 1 ? 'y' : 'ies') + ' to ' + path.relative(process.cwd(), LEDGER) + '.');
  console.log('Commit the ledger; nothing was sent anywhere.');
}

const titleOf = (known, id) => {
  const f = known.reported.get(id) || known.extra.get(id);
  return f ? (f.area || f.title || '') : '';
};
const reportedStatus = (known, id) => {
  const f = known.reported.get(id);
  return f ? f.status : (known.extra.has(id) ? 'collection finding (no reporter status)' : 'unknown');
};

function queue(given) {
  allow(given, []);
  const { known, state } = load();
  if (!state.queue.length) {
    console.log('Nothing waits for a recheck.');
    console.log(state.entries.length ? 'The ledger holds ' + state.entries.length + ' entries.' : 'The ledger is empty.');
    return;
  }
  console.log('Waiting for an independent recheck (' + state.queue.length + '):\n');
  for (const item of state.queue) {
    const review = item.review;
    console.log(item.key + '  ' + (titleOf(known, item.finding) || ''));
    console.log('  reporter says : ' + reportedStatus(known, item.finding) + ' (unchanged)');
    console.log('  ViRit side    : ' + review.disposition + ', change ' + review.change.state + ' at revision ' + review.change.revision);
    console.log('  environment   : ' + review.change.environment);
    console.log('  evidence      : ' + review.evidence);
    console.log('  how to retest : ' + (review.retest || '(not given)'));
    console.log('  claimed by    : ' + review.by + ' on ' + review.at + ' — someone else rechecks');
    console.log('  recheck with  : node tools/review.cjs recheck --finding ' + item.finding +
      (item.part ? ' --part ' + item.part : '') + ' --revision ' + review.change.revision +
      ' --result fixed|still_broken|regressed|unproven --by "your name"\n');
  }
}

function list(given) {
  allow(given, ['finding']);
  const { known, state } = load();
  const ids = given.finding ? [given.finding] : known.ids;
  if (given.finding && !known.ids.includes(given.finding)) die('Unknown finding ' + given.finding + '.');
  for (const id of ids) {
    const parts = state.byFinding[id] || [];
    const said = parts.length ? parts.map(p => (p.part ? p.part + ': ' : '') + p.said).join(' | ') : 'not reviewed';
    console.log([id, reportedStatus(known, id), said, titleOf(known, id)].join('\t'));
  }
}

function check(given) {
  allow(given, []);
  const { state } = load();
  const rechecks = state.entries.filter(e => e.kind === 'recheck').length;
  console.log('Ledger valid: ' + state.entries.length + ' entries (' + (state.entries.length - rechecks) +
    ' review, ' + rechecks + ' recheck) over ' + state.states.length + ' finding part(s); ' +
    state.queue.length + ' waiting for a recheck.');
}

function review(given) {
  allow(given, ['finding', 'part', 'by', 'disposition', 'evidence', 'change', 'revision', 'environment', 'retest', 'at', 'from']);
  const { known, ledger } = load();
  let additions;
  if (given.from) {
    if (Object.keys(given).length > 1) die('Use --from on its own.');
    const file = readJson(path.resolve(process.cwd(), given.from), 'the entries file');
    const rows = Array.isArray(file) ? file : file && Array.isArray(file.entries) ? file.entries : null;
    if (!rows) die('The entries file must be a JSON array, or an object with an "entries" array.');
    additions = rows.map(row => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) die('Each entry in the file must be an object.');
      return { kind: 'review', at: new Date().toISOString(), ...row };
    });
    if (!additions.length) die('The entries file holds no entries.');
  } else {
    for (const need of ['finding', 'by', 'disposition', 'evidence']) {
      if (!given[need]) die('--' + need + ' is required for a review. Try --help.');
    }
    if (given.change && (!given.revision || !given.environment)) die('--change needs --revision and --environment.');
    if (!given.change && (given.revision || given.environment)) die('--revision and --environment belong to a --change.');
    const entry = {
      kind: 'review',
      finding: given.finding,
      ...(given.part ? { part: given.part } : {}),
      by: given.by,
      at: given.at || new Date().toISOString(),
      disposition: given.disposition,
      evidence: given.evidence,
      ...(given.change ? { change: { state: given.change, revision: given.revision, environment: given.environment } } : {}),
      ...(given.retest ? { retest: given.retest } : {}),
    };
    additions = [entry];
  }
  save(ledger, additions, known);
}

function recheck(given) {
  allow(given, ['finding', 'part', 'by', 'revision', 'result', 'note', 'latency-ms', 'at']);
  for (const need of ['finding', 'by', 'revision', 'result']) {
    if (!given[need]) die('--' + need + ' is required for a recheck. Try --help.');
  }
  const { known, ledger } = load();
  const latency = given['latency-ms'];
  if (latency !== undefined && !/^\d+$/.test(latency)) die('--latency-ms must be a whole number.');
  save(ledger, [{
    kind: 'recheck',
    finding: given.finding,
    ...(given.part ? { part: given.part } : {}),
    by: given.by,
    at: given.at || new Date().toISOString(),
    revision: given.revision,
    result: given.result,
    ...(given.note ? { note: given.note } : {}),
    ...(latency !== undefined ? { latencyMs: Number(latency) } : {}),
  }], known);
}

/* The rechecks as rows for the rechecks table in virit-findings.sql. Printed,
   never written into his SQL file. */
function sql(given) {
  allow(given, []);
  const { known, state } = load();
  const quote = s => "'" + String(s).replace(/'/g, "''") + "'";
  const rows = state.entries.filter(e => e.kind === 'recheck' && known.reported.has(e.finding));
  if (!rows.length) { console.log('-- No rechecks of tracker findings in the ledger yet.'); return; }
  console.log('-- From reviews.json. Names are attribution, not authenticated identity.');
  for (const r of rows) {
    const note = [r.by + (r.part ? ' (part ' + r.part + ')' : ''), 'revision ' + r.revision, r.note].filter(Boolean).join('; ');
    console.log('INSERT INTO rechecks (finding_id, rechecked_on, result, latency_ms, note) VALUES (' +
      [quote(r.finding), quote(r.at.slice(0, 10)), quote(r.result), r.latencyMs === null ? 'NULL' : r.latencyMs, quote(note)].join(', ') + ');');
  }
}

const [command, ...rest] = process.argv.slice(2);
if (!command || command === 'help' || command === '--help' || command === '-h') { console.log(USAGE); process.exit(command ? 0 : 1); }
const commands = { queue, list, check, review, recheck, sql };
if (!commands[command]) die('Unknown command "' + command + '". Try --help.');
commands[command](flags(rest));
