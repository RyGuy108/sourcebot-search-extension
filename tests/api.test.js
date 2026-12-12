const test = require('node:test');
const assert = require('node:assert');
const A = require('../src/lib/api.js');

// Shaped like the documented PublicSearchResponse.
const sample = {
  stats: { totalMatchCount: 3, fileCount: 1 },
  isSearchExhaustive: true,
  repositoryInfo: [],
  files: [{
    fileName: { text: 'src/app.ts', matchRanges: [] },
    repository: 'github.com/acme/web',
    repositoryId: 1,
    language: 'TypeScript',
    webUrl: 'https://sb.example.com/acme/web/-/blob/src/app.ts',
    externalWebUrl: 'https://github.com/acme/web/blob/main/src/app.ts',
    branches: ['HEAD'],
    chunks: [{
      content: 'import x\nconst render = () => render2()\n',
      contentStart: { byteOffset: 0, lineNumber: 10, column: 1 },
      matchRanges: [
        { start: { byteOffset: 15, lineNumber: 11, column: 7 }, end: { byteOffset: 21, lineNumber: 11, column: 13 } },
        { start: { byteOffset: 30, lineNumber: 11, column: 25 }, end: { byteOffset: 36, lineNumber: 11, column: 31 } }
      ]
    }]
  }]
};

function fakeFetch(status, body, capture) {
  return async (url, init) => {
    if (capture) capture.push({ url, init });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
}

test('search posts the query with a bearer key and shapes the result', async () => {
  const calls = [];
  const res = await A.search({ instance: 'https://sb.example.com', apiKey: 'k1', query: 'render', fetchImpl: fakeFetch(200, sample, calls) });
  assert.strictEqual(calls[0].url, 'https://sb.example.com/api/search');
  assert.strictEqual(calls[0].init.method, 'POST');
  assert.strictEqual(calls[0].init.headers.Authorization, 'Bearer k1');
  assert.strictEqual(calls[0].init.credentials, 'omit');
  assert.deepStrictEqual(JSON.parse(calls[0].init.body), { query: 'render', matches: 30, contextLines: 1 });
  assert.strictEqual(res.matchCount, 3);
  const file = res.files[0];
  assert.strictEqual(file.path, 'src/app.ts');
  assert.deepStrictEqual(file.lines.map(l => l.lineNumber), [10, 11]);
  assert.deepStrictEqual(file.lines[1].ranges, [[6, 12], [24, 30]]);
  assert.strictEqual(file.lines[1].text.slice(6, 12), 'render');
});

test('search sends no Authorization header without a key', async () => {
  const calls = [];
  await A.search({ instance: 'https://x', query: 'q', fetchImpl: fakeFetch(200, sample, calls) });
  assert.ok(!('Authorization' in calls[0].init.headers));
});

test('errors become readable codes', async () => {
  const run = (status, body, apiKey) => A.search({ instance: 'https://x', apiKey, query: 'q', fetchImpl: fakeFetch(status, body) });
  await assert.rejects(run(401, null, ''), e => e.code === 'auth' && /needs an API key/.test(e.message));
  await assert.rejects(run(403, null, 'bad'), e => e.code === 'auth' && /refused/.test(e.message));
  await assert.rejects(run(400, { message: 'bad regex' }), e => e.code === 'query' && e.message === 'bad regex');
  await assert.rejects(run(500, null), e => e.code === 'server');
  await assert.rejects(run(200, { hello: 1 }), e => e.code === 'shape');
  await assert.rejects(A.search({ instance: 'https://x', query: 'q', fetchImpl: async () => { throw new TypeError('fail'); } }), e => e.code === 'network');
});

test('multi-line and out-of-bounds ranges are clamped and merged', () => {
  const body = { files: [{ fileName: { text: 'a' }, repository: 'r', chunks: [{
    content: 'abcdef\nghij',
    contentStart: { lineNumber: 1 },
    matchRanges: [
      { start: { lineNumber: 1, column: 5 }, end: { lineNumber: 2, column: 3 } },
      { start: { lineNumber: 1, column: 2 }, end: { lineNumber: 1, column: 6 } },
      { start: { lineNumber: 2, column: 50 }, end: { lineNumber: 2, column: 90 } }
    ] }] }] };
  const lines = A.shapeResults(body).files[0].lines;
  assert.deepStrictEqual(lines[0].ranges, [[1, 6]]);
  assert.deepStrictEqual(lines[1].ranges, [[0, 2]]);
});

test('only http(s) links from the server are kept', () => {
  assert.strictEqual(A.safeHttpUrl('javascript:alert(1)'), null);
  assert.strictEqual(A.safeHttpUrl('https://a.b/c'), 'https://a.b/c');
  assert.strictEqual(A.safeHttpUrl(42), null);
  assert.strictEqual(A.withLine('https://github.com/a/b/blob/main/x#L1', 9), 'https://github.com/a/b/blob/main/x#L9');
});
