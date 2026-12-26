/* The review ledger is a separate account of checks, not the live tracker
   database. The helper appends; Git history preserves previous versions.
   Claimed names are attribution, not authentication. */
(function (root) {
  'use strict';
  const actions = new Set(['confirmed', 'not-reproduced', 'fix-ready', 'joel-verified', 'regressed']);
  function read(ledger, knownIds) {
    if (!ledger || ledger.version !== 1 || !Array.isArray(ledger.events)) throw new Error('Invalid review ledger');
    const states = Object.create(null);
    for (const e of ledger.events) {
      if (!e || typeof e !== 'object' || !knownIds.includes(e.finding) || !actions.has(e.action) ||
          typeof e.actor !== 'string' || !e.actor.trim() || typeof e.evidence !== 'string' || !e.evidence.trim() ||
          typeof e.revision !== 'string' || !e.revision.trim() || typeof e.environment !== 'string' || !e.environment.trim() ||
          typeof e.at !== 'string' || !Number.isFinite(Date.parse(e.at))) throw new Error('Invalid review event');
      const old = states[e.finding] || { status: 'unreviewed', history: [] };
      const previous = old.history.at(-1);
      if (previous && Date.parse(e.at) < Date.parse(previous.at)) throw new Error('Events must be chronological');
      if (e.action === 'confirmed' && !['unreviewed', 'not-reproduced', 'regressed'].includes(old.status)) throw new Error('Already confirmed; use regression if a checked fix fails');
      if (e.action === 'not-reproduced' && !['unreviewed', 'not-reproduced', 'confirmed'].includes(old.status)) throw new Error('Do not replace a fix or a recheck with an inconclusive result');
      if (e.action === 'fix-ready' && old.status !== 'confirmed' && old.status !== 'regressed') throw new Error('Confirm the finding before reporting a fix');
      if (e.action === 'joel-verified') {
        if (old.status !== 'fix-ready') throw new Error('An independently checked fix must be ready first');
        if (old.fixActor.toLowerCase() === e.actor.trim().toLowerCase()) throw new Error('The rechecker must be a different actor');
        if (old.fixRevision !== e.revision.trim()) throw new Error('The recheck must name the same revision');
      }
      if (e.action === 'regressed' && old.status !== 'fix-ready' && old.status !== 'joel-verified') throw new Error('A regression requires a previously reported fix');
      states[e.finding] = {
        status: e.action,
        history: [...old.history, e],
        ...(e.action === 'fix-ready' ? { fixActor: e.actor.trim(), fixRevision: e.revision.trim() } : {}),
      };
    }
    return states;
  }
  const api = { read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ViRitReviews = api;
})(globalThis);
