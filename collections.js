/* Public, deliberately curated demo metadata. Never use this file for private
   repository links, credentials, private evidence or customer data. */
(function (root) {
  'use strict';
  function read(data, existingIds) {
    if (!data || data.version !== 1 || !Array.isArray(data.collections)) throw new Error('Invalid collections');
    const groups = new Set(['joel']);
    const findings = new Set(existingIds);
    for (const group of data.collections) {
      if (!group || typeof group.id !== 'string' || !/^[a-z0-9-]+$/.test(group.id) || groups.has(group.id) ||
          typeof group.name !== 'string' || !group.name.trim() || typeof group.description !== 'string' ||
          !Array.isArray(group.items) || !Array.isArray(group.findings)) throw new Error('Invalid collection');
      groups.add(group.id);
      for (const item of group.items) {
        if (!item || typeof item.name !== 'string' || !item.name.trim() || typeof item.url !== 'string') throw new Error('Invalid demo');
        let url; try { url = new URL(item.url); } catch { throw new Error('Invalid demo URL'); }
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
            url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || url.hostname.endsWith('.local') ||
            url.hostname.endsWith('.internal') || url.hostname.includes(':') || /^(\d+\.){3}\d+$/.test(url.hostname) ||
            /(^|\.)(github|gitlab|bitbucket)\.com$/i.test(url.hostname)) throw new Error('Only public HTTPS demo links without credentials or repository URLs belong here');
      }
      for (const f of group.findings) {
        if (!f || typeof f.id !== 'string' || !/^[A-Z][A-Z0-9-]{2,63}$/.test(f.id) || findings.has(f.id) ||
            typeof f.title !== 'string' || !f.title.trim() || typeof f.description !== 'string') throw new Error('Invalid or duplicate finding');
        findings.add(f.id);
      }
    }
    return data.collections;
  }
  const api = { read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ViRitCollections = api;
})(globalThis);
