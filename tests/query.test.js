const test = require('node:test');
const assert = require('node:assert');
const Q = require('../src/lib/query.js');

test('normalizeInstance cleans up what people type', () => {
  assert.strictEqual(Q.normalizeInstance('sourcebot.example.com/'), 'https://sourcebot.example.com');
  assert.strictEqual(Q.normalizeInstance(' https://x.dev/base// '), 'https://x.dev/base');
  assert.strictEqual(Q.normalizeInstance('http://localhost:3000'), 'http://localhost:3000');
  assert.strictEqual(Q.normalizeInstance('javascript:alert(1)'), null);
  assert.strictEqual(Q.normalizeInstance('ftp://x.dev'), null);
  assert.strictEqual(Q.normalizeInstance('https://user:pw@x.dev'), null);
  assert.strictEqual(Q.normalizeInstance(''), null);
});

test('originPattern drops the port and path', () => {
  assert.strictEqual(Q.originPattern('https://x.dev:8443/base'), 'https://x.dev/*');
});

test('parseGitHubUrl reads repo, ref and path', () => {
  assert.deepStrictEqual(Q.parseGitHubUrl('https://github.com/sourcebot-dev/sourcebot'),
    { host: 'github.com', owner: 'sourcebot-dev', repo: 'sourcebot', ref: null, path: null });
  const f = Q.parseGitHubUrl('https://github.com/a/b/blob/main/src/x.ts#L3');
  assert.strictEqual(f.ref, 'main');
  assert.strictEqual(f.path, 'src/x.ts');
  assert.strictEqual(Q.parseGitHubUrl('https://github.com/a/b.git').repo, 'b');
  assert.strictEqual(Q.parseGitHubUrl('https://github.com/settings/profile'), null);
  assert.strictEqual(Q.parseGitHubUrl('https://github.com/a'), null);
  assert.strictEqual(Q.parseGitHubUrl('https://gitlab.com/a/b'), null);
  assert.strictEqual(Q.parseGitHubUrl('not a url'), null);
});

test('repoFilter escapes regex characters', () => {
  assert.strictEqual(Q.repoFilter({ host: 'github.com', owner: 'a.b', repo: 'c+d' }), 'repo:^github\\.com/a\\.b/c\\+d$');
});

test('quoteTerm keeps plain words and quotes the rest', () => {
  assert.strictEqual(Q.quoteTerm('useState'), 'useState');
  assert.strictEqual(Q.quoteTerm('  foo   bar '), '"foo bar"');
  assert.strictEqual(Q.quoteTerm('fn(x)'), '"fn(x)"');
  assert.strictEqual(Q.quoteTerm('repo:linux'), '"repo:linux"');
  assert.strictEqual(Q.quoteTerm('-flag'), '"-flag"');
  assert.strictEqual(Q.quoteTerm('or'), '"or"');
  assert.strictEqual(Q.quoteTerm(''), '');
});

test('quoteTerm splits on quotes and backslashes (sourcebot#1687)', () => {
  assert.strictEqual(Q.quoteTerm('foo "bar"'), 'foo bar');
  assert.strictEqual(Q.quoteTerm('print("hello world")'), '"print(" "hello world" ")"');
  assert.strictEqual(Q.quoteTerm('a\\nb'), 'a nb');
  assert.ok(!Q.quoteTerm('say "hi there" now').includes('\\'));
});

test('symbolTerm keeps one identifier on word boundaries', () => {
  assert.strictEqual(Q.symbolTerm('  parseQuery( '), 'sym:\\bparseQuery\\b');
  assert.strictEqual(Q.symbolTerm('$store'), 'sym:\\b\\$store\\b');
  assert.strictEqual(Q.symbolTerm('123'), '');
});

test('buildQuery adds the repo scope', () => {
  const scope = Q.parseGitHubUrl('https://github.com/a/b');
  assert.strictEqual(Q.buildQuery({ text: 'foo bar', scope }), 'repo:^github\\.com/a/b$ "foo bar"');
  assert.strictEqual(Q.buildQuery({ text: 'Foo', kind: 'symbol' }), 'sym:\\bFoo\\b');
  assert.strictEqual(Q.buildQuery({ text: '   ' }), '');
});

test('scopeRawQuery respects a repo filter the user already wrote', () => {
  const scope = Q.parseGitHubUrl('https://github.com/a/b');
  assert.strictEqual(Q.scopeRawQuery('x lang:Go', scope), 'repo:^github\\.com/a/b$ x lang:Go');
  assert.strictEqual(Q.scopeRawQuery('repo:other x', scope), 'repo:other x');
  assert.strictEqual(Q.scopeRawQuery('x -repo:tests', scope), 'x -repo:tests');
  assert.strictEqual(Q.scopeRawQuery('x', null), 'x');
});

test('searchPageUrl encodes the query', () => {
  assert.strictEqual(Q.searchPageUrl('https://x.dev', 'a b&c'), 'https://x.dev/search?query=a%20b%26c');
});
