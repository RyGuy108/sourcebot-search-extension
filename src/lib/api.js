// Talks to a Sourcebot instance's public search API (POST /api/search) and turns
// the response into a small, render-ready shape. Only the service worker calls search(),
// so the API key never reaches a web page.
(function (root) {
  'use strict';

  class SourcebotError extends Error {
    constructor(code, message, status) {
      super(message);
      this.code = code;
      this.status = status || 0;
    }
  }

  async function search({ instance, apiKey, query, matches = 30, contextLines = 1, fetchImpl, timeoutMs = 15000 }) {
    const doFetch = fetchImpl || fetch;
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await doFetch(instance + '/api/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, matches, contextLines }),
        signal: controller.signal,
        credentials: 'omit'
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw new SourcebotError('timeout', 'Sourcebot took too long to answer.');
      throw new SourcebotError('network', 'Could not reach ' + instance + '. Check the URL in settings.');
    } finally {
      clearTimeout(timer);
    }

    let body = null;
    try { body = await res.json(); } catch (e) { /* not JSON */ }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new SourcebotError('auth', apiKey
          ? 'Sourcebot refused the API key. Make a new one under Settings → API Keys.'
          : 'This Sourcebot needs an API key. Add one in the extension settings.', res.status);
      }
      const detail = body && typeof body.message === 'string' ? body.message : 'HTTP ' + res.status;
      throw new SourcebotError(res.status === 400 ? 'query' : 'server', detail, res.status);
    }
    if (!body || !Array.isArray(body.files)) {
      throw new SourcebotError('shape', 'That URL answered, but not like a Sourcebot search API.');
    }
    return shapeResults(body);
  }

  // Splits each chunk into lines and keeps the match ranges that fall on each line.
  function shapeResults(body) {
    const files = body.files.map(file => {
      const lines = [];
      for (const chunk of file.chunks || []) {
        const start = (chunk.contentStart && chunk.contentStart.lineNumber) || 1;
        const text = String(chunk.content || '').replace(/\n$/, '').split('\n');
        text.forEach((lineText, i) => {
          const lineNumber = start + i;
          const ranges = [];
          for (const r of chunk.matchRanges || []) {
            if (!r || !r.start || !r.end) continue;
            if (lineNumber < r.start.lineNumber || lineNumber > r.end.lineNumber) continue;
            // Columns are 1-based. A range that spans lines covers the rest of this line.
            const from = r.start.lineNumber === lineNumber ? r.start.column - 1 : 0;
            const to = r.end.lineNumber === lineNumber ? r.end.column - 1 : lineText.length;
            const a = Math.max(0, Math.min(lineText.length, from));
            const b = Math.max(a, Math.min(lineText.length, to));
            if (b > a) ranges.push([a, b]);
          }
          lines.push({ lineNumber, text: lineText, ranges: mergeRanges(ranges) });
        });
      }
      return {
        repo: file.repository,
        path: file.fileName ? file.fileName.text : '',
        language: file.language || '',
        webUrl: safeHttpUrl(file.webUrl),
        externalWebUrl: safeHttpUrl(file.externalWebUrl),
        lines
      };
    });
    const stats = body.stats || {};
    return {
      files,
      matchCount: typeof stats.totalMatchCount === 'number' ? stats.totalMatchCount : null,
      fileCount: typeof stats.fileCount === 'number' ? stats.fileCount : files.length,
      exhaustive: body.isSearchExhaustive !== false
    };
  }

  function mergeRanges(ranges) {
    ranges.sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const r of ranges) {
      const last = out[out.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else out.push([r[0], r[1]]);
    }
    return out;
  }

  // Links come from the server, so only http(s) ones are kept.
  function safeHttpUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch (e) {
      return null;
    }
  }

  // GitHub line anchors for the file link, e.g. #L42.
  function withLine(url, lineNumber) {
    if (!url || !lineNumber) return url;
    return url.split('#')[0] + '#L' + lineNumber;
  }

  const api = { search, shapeResults, mergeRanges, safeHttpUrl, withLine, SourcebotError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SBApi = api;
})(typeof self !== 'undefined' ? self : this);
