/* Public demo collections, by contributor.

   Joel's collection is not kept here: it is built from this repository's own
   findings.json (`fromPrograms`), so it cannot go stale when he publishes a
   new audit. public-collections.json holds the other contributors' demos.

   This repository and the page are public. Nothing private belongs in it: no
   private repository links, no unpublished code, no credentials, no private
   evidence, no customer data. The checks below refuse obvious mistakes
   (non-HTTPS links, credentials in a URL, query strings, local or numeric
   hosts, repository hosts), but they cannot tell whether a page is safe to
   publish. Whoever adds a link decides that. */
(function (root) {
  'use strict';

  const RESERVED = ['joel'];
  const LIMITS = { name: 60, description: 400, title: 140, item: 60, url: 300 };

  function fail(message) { throw new Error(message); }

  function text(value, what, max, { lines = false } = {}) {
    if (typeof value !== 'string') fail(what + ' must be text');
    const trimmed = value.trim();
    if (!trimmed) fail(what + ' must not be empty');
    if (!lines && /[\r\n]/.test(trimmed)) fail(what + ' must be a single line');
    if (trimmed.length > max) fail(what + ' must be at most ' + max + ' characters');
    return trimmed;
  }

  /* A link we are willing to print on a public page. */
  function publicLink(value, what) {
    const raw = text(value, what, LIMITS.url);
    let url;
    try { url = new URL(raw); } catch { fail(what + ' is not a URL'); }
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:') fail(what + ' must be an https link');
    if (url.username || url.password) fail(what + ' must not carry credentials');
    if (url.search || url.hash) fail(what + ' must not carry a query string or fragment');
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
        host.endsWith('.internal') || host.endsWith('.test') || host.endsWith('.invalid') ||
        /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.startsWith('[')) {
      fail(what + ' must be a publicly reachable host, not a local or numeric address');
    }
    if (/(^|\.)(github|gitlab|bitbucket)\.com$/.test(host)) {
      fail(what + ' looks like a repository link; list a published demo page instead');
    }
    return raw;
  }

  /* Joel's collection, read from his own programs list rather than a copy.
     Only sets with a published demo page are listed; the probe sets (no demo,
     no repo) are counted but have nothing to link to. */
  function fromPrograms(programs) {
    if (!Array.isArray(programs)) fail('Programs must be a list');
    const items = [];
    for (const p of programs) {
      if (!p || typeof p !== 'object') fail('Each program must be an object');
      if (typeof p.demo_url !== 'string' || !p.demo_url.trim()) continue;
      items.push({ name: text(p.name, 'A program name', LIMITS.item), url: publicLink(p.demo_url, 'A program demo link') });
    }
    return {
      id: 'joel',
      name: 'Joel',
      description: 'Built from this repository\u2019s findings.json, so it follows his latest audit.',
      total: programs.length,
      items,
      findings: [],
      ownData: true,
    };
  }

  /* The other contributors' collections, as stored in public-collections.json.
     existingIds are the finding IDs already in use, so a collection cannot
     reuse or shadow one of the reporter's IDs. */
  function read(data, existingIds) {
    if (!data || typeof data !== 'object' || data.version !== 1 || !Array.isArray(data.collections)) {
      fail('Invalid collections file: expected version 1 and a collections list');
    }
    const seenGroups = new Set(RESERVED);
    const seenFindings = new Set(existingIds || []);
    const collections = [];
    for (const group of data.collections) {
      if (!group || typeof group !== 'object' || Array.isArray(group)) fail('Each collection must be an object');
      for (const key of Object.keys(group)) {
        if (!['id', 'name', 'description', 'items', 'findings'].includes(key)) {
          fail('A collection has an unexpected field "' + key + '"');
        }
      }
      if (typeof group.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,23}$/.test(group.id)) fail('A collection id must be a short lower-case label');
      if (seenGroups.has(group.id)) fail('Collection id "' + group.id + '" is reserved or already used');
      seenGroups.add(group.id);
      const name = text(group.name, 'A collection name', LIMITS.name);
      const description = text(group.description, 'The "' + name + '" collection description', LIMITS.description);
      if (!Array.isArray(group.items) || !Array.isArray(group.findings)) fail('A collection needs items and findings lists');

      const items = group.items.map(item => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) fail('Each demo must be an object');
        for (const key of Object.keys(item)) {
          if (!['name', 'url'].includes(key)) fail('A demo has an unexpected field "' + key + '"');
        }
        return { name: text(item.name, 'A demo name', LIMITS.item), url: publicLink(item.url, 'The "' + item.name + '" demo link') };
      });

      const findings = group.findings.map(f => {
        if (!f || typeof f !== 'object' || Array.isArray(f)) fail('Each finding must be an object');
        for (const key of Object.keys(f)) {
          if (!['id', 'title', 'description'].includes(key)) fail('A finding has an unexpected field "' + key + '"');
        }
        if (typeof f.id !== 'string' || !/^[A-Z][A-Z0-9-]{2,31}$/.test(f.id)) fail('A collection finding id must look like CODEX-001');
        if (seenFindings.has(f.id)) fail('Finding id "' + f.id + '" is already used');
        seenFindings.add(f.id);
        return { id: f.id, title: text(f.title, 'A finding title', LIMITS.title), description: text(f.description, 'The "' + f.id + '" description', LIMITS.description, { lines: true }) };
      });

      collections.push({ id: group.id, name, description, items, findings, ownData: false });
    }
    return collections;
  }

  const api = { read, fromPrograms, RESERVED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ViRitCollections = api;
})(globalThis);
