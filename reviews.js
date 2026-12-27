/* Two-party review ledger for the findings in this repository.

   It keeps three things apart and never merges them:
     (a) what the reporter said about a finding — that lives in findings.json
         and is never written here;
     (b) what the ViRit side concluded — a "review" entry: a disposition, and,
         where something was changed, whether the change is only checked
         locally or deployed, at which revision and in which environment, with
         a one-line public-safe evidence statement and a line saying how to
         retest it;
     (c) the reporter's own independent recheck — a "recheck" entry, naming
         the same revision and giving its result.

   An entry of one kind cannot carry the other kind's fields: unknown keys are
   refused. A recheck must name a revision some review claimed, and may not be
   filed by the party that claimed it. Entries are append-only; Git history is
   the record of what was appended when.

   Names in this file are attribution, not authenticated identity. Anyone with
   write access can write any name. Treat it as a shared notebook, not proof. */
(function (root) {
  'use strict';

  const VERSION = 2;
  const DISPOSITIONS = ['reproduced', 'not-reproduced', 'intended', 'improvement', 'unverified'];
  const CHANGE_STATES = ['checked-locally', 'deployed'];
  const RESULTS = ['fixed', 'still_broken', 'regressed', 'unproven'];
  const LEDGER_KEYS = ['version', 'note', 'entries'];
  const REVIEW_KEYS = ['kind', 'finding', 'part', 'by', 'at', 'disposition', 'change', 'evidence', 'retest'];
  const RECHECK_KEYS = ['kind', 'finding', 'part', 'by', 'at', 'revision', 'result', 'note', 'latencyMs'];
  const CHANGE_KEYS = ['state', 'revision', 'environment'];
  const LIMITS = { by: 60, evidence: 300, retest: 300, revision: 120, environment: 120, note: 300, part: 16 };

  function fail(message) { throw new Error(message); }

  function onlyKeys(value, allowed, what) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(what + ' must be an object');
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) fail(what + ' has an unexpected field "' + key + '" (allowed: ' + allowed.join(', ') + ')');
    }
  }

  function oneLine(value, what, max) {
    if (typeof value !== 'string') fail(what + ' must be text');
    const text = value.trim();
    if (!text) fail(what + ' must not be empty');
    if (/[\r\n]/.test(text)) fail(what + ' must be a single line');
    if (text.length > max) fail(what + ' must be at most ' + max + ' characters');
    return text;
  }

  function moment(value, what) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(value) ||
        !Number.isFinite(Date.parse(value))) fail(what + ' must be an ISO 8601 time, e.g. 2026-12-26T18:30:00Z');
    return Date.parse(value);
  }

  function partOf(value) {
    if (value === undefined) return '';
    if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9-]{0,15}$/.test(value)) {
      fail('part must be a short lower-case label such as "a" or "step-2"');
    }
    return value;
  }

  const keyOf = (finding, part) => (part ? finding + '#' + part : finding);
  const sameParty = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

  function emptyState(finding, part) {
    return { finding, part, key: keyOf(finding, part), reviews: [], rechecks: [], review: null, awaiting: null };
  }

  /* Validates the whole ledger and returns what it says. Throws on the first
     problem, so a refused ledger is never half-applied. */
  function read(ledger, knownIds) {
    const known = knownIds instanceof Set ? knownIds : new Set(knownIds || []);
    onlyKeys(ledger, LEDGER_KEYS, 'The ledger');
    if (ledger.version !== VERSION) fail('The ledger must be version ' + VERSION);
    if (ledger.note !== undefined) oneLine(ledger.note, 'The ledger note', LIMITS.note);
    if (!Array.isArray(ledger.entries)) fail('The ledger must have an entries list');

    const states = new Map();
    const entries = [];
    let previousAt = -Infinity;

    ledger.entries.forEach((raw, index) => {
      const where = 'Entry ' + (index + 1);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail(where + ' must be an object');
      if (raw.kind !== 'review' && raw.kind !== 'recheck') fail(where + ' must have kind "review" or "recheck"');
      onlyKeys(raw, raw.kind === 'review' ? REVIEW_KEYS : RECHECK_KEYS, where + ' (' + raw.kind + ')');

      if (typeof raw.finding !== 'string' || !known.has(raw.finding)) {
        fail(where + ' names an unknown finding "' + String(raw.finding) + '"');
      }
      const part = partOf(raw.part);
      const by = oneLine(raw.by, where + ' field "by"', LIMITS.by);
      const at = moment(raw.at, where + ' field "at"');
      if (at < previousAt) fail(where + ' is older than the entry before it; the ledger is append-only and in time order');
      previousAt = at;

      const key = keyOf(raw.finding, part);
      if (!states.has(key)) states.set(key, emptyState(raw.finding, part));
      const state = states.get(key);

      if (raw.kind === 'review') {
        if (!DISPOSITIONS.includes(raw.disposition)) {
          fail(where + ' needs a disposition from: ' + DISPOSITIONS.join(', '));
        }
        const evidence = oneLine(raw.evidence, where + ' field "evidence"', LIMITS.evidence);
        let change = null;
        if (raw.change !== undefined) {
          onlyKeys(raw.change, CHANGE_KEYS, where + ' field "change"');
          if (!CHANGE_STATES.includes(raw.change.state)) {
            fail(where + ' change.state must be one of: ' + CHANGE_STATES.join(', '));
          }
          change = {
            state: raw.change.state,
            revision: oneLine(raw.change.revision, where + ' change.revision', LIMITS.revision),
            environment: oneLine(raw.change.environment, where + ' change.environment', LIMITS.environment),
          };
        }
        if (change && raw.retest === undefined) {
          fail(where + ' reports a change, so it must say how to retest it ("retest")');
        }
        const retest = raw.retest === undefined ? null : oneLine(raw.retest, where + ' field "retest"', LIMITS.retest);
        const entry = { kind: 'review', finding: raw.finding, part, key, by, at: raw.at, disposition: raw.disposition, change, evidence, retest };
        state.reviews.push(entry);
        state.review = entry;
        entries.push(entry);
      } else {
        if (!RESULTS.includes(raw.result)) fail(where + ' needs a result from: ' + RESULTS.join(', '));
        const revision = oneLine(raw.revision, where + ' field "revision"', LIMITS.revision);
        const note = raw.note === undefined ? null : oneLine(raw.note, where + ' field "note"', LIMITS.note);
        if (raw.latencyMs !== undefined && (!Number.isInteger(raw.latencyMs) || raw.latencyMs < 0)) {
          fail(where + ' field "latencyMs" must be a whole number of milliseconds');
        }
        const claims = state.reviews.filter(r => r.change && r.change.revision === revision);
        if (!claims.length) {
          fail(where + ' rechecks revision "' + revision + '" of ' + key + ', which no review has claimed a change at');
        }
        for (const claim of claims) {
          if (sameParty(claim.by, by)) {
            fail(where + ' is a recheck by "' + by + '", the same party that reported the change at revision "' + revision + '"; the other side rechecks');
          }
        }
        const entry = {
          kind: 'recheck', finding: raw.finding, part, key, by, at: raw.at, revision, result: raw.result, note,
          latencyMs: raw.latencyMs === undefined ? null : raw.latencyMs,
          answers: claims[claims.length - 1].at,
        };
        state.rechecks.push(entry);
        entries.push(entry);
      }
    });

    for (const state of states.values()) {
      const claim = state.review && state.review.change ? state.review : null;
      const answer = claim
        ? state.rechecks.filter(r => r.revision === claim.change.revision && Date.parse(r.at) >= Date.parse(claim.at)).at(-1) || null
        : null;
      state.answer = answer;
      state.awaiting = Boolean(claim) && !answer;
      state.said = summarise(state);
    }

    const all = [...states.values()];
    return {
      version: VERSION,
      note: ledger.note === undefined ? null : ledger.note.trim(),
      entries,
      states: all,
      byKey: Object.fromEntries(all.map(s => [s.key, s])),
      byFinding: all.reduce((map, s) => { (map[s.finding] = map[s.finding] || []).push(s); return map; }, Object.create(null)),
      queue: all.filter(s => s.awaiting),
    };
  }

  /* One short phrase for a table cell. It never speaks for the reporter. */
  function summarise(state) {
    if (!state.review) return 'not reviewed';
    if (state.answer) return 'recheck: ' + state.answer.result;
    if (state.awaiting) return 'awaiting recheck (' + state.review.change.state + ')';
    return state.review.disposition;
  }

  const api = { VERSION, DISPOSITIONS, CHANGE_STATES, RESULTS, read, keyOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ViRitReviews = api;
})(globalThis);
