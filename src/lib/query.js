// Pure helpers for building Sourcebot queries and links. No browser APIs here,
// so the same file runs in the service worker, the popup, the content script and node tests.
(function (root) {
  'use strict';

  const DEFAULT_INSTANCE = 'https://app.sourcebot.dev';

  // Paths on github.com that are not repositories.
  const GITHUB_RESERVED = new Set([
    'about', 'apps', 'collections', 'codespaces', 'contact', 'customer-stories', 'dashboard',
    'enterprise', 'explore', 'features', 'issues', 'login', 'logout', 'marketplace', 'new',
    'notifications', 'orgs', 'organizations', 'pricing', 'pulls', 'search', 'security',
    'settings', 'signup', 'sponsors', 'topics', 'trending', 'users'
  ]);

  // Turns whatever the user typed into "https://host[:port][/base]" with no trailing slash.
  // Returns null when it is not an http(s) URL.
  function normalizeInstance(input) {
    let text = String(input || '').trim();
    if (!text) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'https://' + text;
    let url;
    try { url = new URL(text); } catch (e) { return null; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    const path = url.pathname.replace(/\/+$/, '');
    return url.origin + path;
  }

  // The match pattern chrome.permissions needs for an instance.
  function originPattern(instance) {
    const url = new URL(instance);
    return url.protocol + '//' + url.hostname + '/*';
  }

  // Reads owner, repo and (when it can) the ref and file path from a GitHub URL.
  function parseGitHubUrl(href) {
    let url;
    try { url = new URL(href); } catch (e) { return null; }
    if (url.hostname !== 'github.com') return null;
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts.length < 2 || GITHUB_RESERVED.has(parts[0].toLowerCase())) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/, '');
    const info = { host: 'github.com', owner, repo, ref: null, path: null };
    if ((parts[2] === 'blob' || parts[2] === 'tree') && parts[3]) {
      // A ref can contain slashes, so the split between ref and path is a guess:
      // assume a one-segment ref, which is right for most branches and every commit SHA.
      info.ref = parts[3];
      info.path = parts.slice(4).join('/') || null;
    }
    return info;
  }

  function escapeRegex(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Sourcebot names GitHub repos "github.com/owner/repo"; repo: takes a regex.
  function repoFilter(info) {
    return 'repo:^' + escapeRegex(info.host + '/' + info.owner + '/' + info.repo) + '$';
  }

  // Quotes a term for keyword mode when it has spaces or parentheses, so selected text
  // is matched literally instead of being read as query syntax.
  // Keyword mode currently keeps the backslash in \" and \\ (sourcebot-dev/sourcebot#1687),
  // so text with " or \ is split there into quoted pieces that must all appear.
  function quoteTerm(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    const pieces = t.split(/["\\]+/).map(s => s.trim()).filter(Boolean);
    return pieces.map(piece => {
      const plain = /^[^\s'()]+$/.test(piece) && !/^-/.test(piece) &&
        !/^[a-z]+:/i.test(piece) && !/^or$/i.test(piece);
      return plain ? piece : '"' + piece + '"';
    }).join(' ');
  }

  // A symbol name for sym:, kept to identifier characters and anchored on word boundaries.
  function symbolTerm(text) {
    const name = String(text).trim().match(/[A-Za-z_$][\w$]*/);
    if (!name) return '';
    return 'sym:\\b' + escapeRegex(name[0]) + '\\b';
  }

  // kind: 'text' searches for the text itself, 'symbol' finds where a symbol is defined.
  // scope: a parsed GitHub URL to stay inside that repo, or null for every indexed repo.
  function buildQuery({ text, kind = 'text', scope = null }) {
    const term = kind === 'symbol' ? symbolTerm(text) : quoteTerm(text);
    if (!term) return '';
    return scope ? repoFilter(scope) + ' ' + term : term;
  }

  // Raw queries typed by the user pass through untouched, with the repo filter in front
  // unless they already wrote their own repo: filter.
  function scopeRawQuery(query, scope) {
    const q = String(query || '').trim();
    if (!q || !scope || /(^|\s)-?repo:/.test(q)) return q;
    return repoFilter(scope) + ' ' + q;
  }

  function searchPageUrl(instance, query) {
    return instance + '/search?query=' + encodeURIComponent(query);
  }

  const api = {
    DEFAULT_INSTANCE, normalizeInstance, originPattern, parseGitHubUrl, escapeRegex,
    repoFilter, quoteTerm, symbolTerm, buildQuery, scopeRawQuery, searchPageUrl
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SBQuery = api;
})(typeof self !== 'undefined' ? self : this);
