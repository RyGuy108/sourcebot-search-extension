// Runs the service worker in a sandbox with a fake chrome API, to check the wiring.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '..', 'src');

function load({ settings = {}, granted = true, fetchImpl } = {}) {
  const listeners = {};
  const on = name => ({ addListener: fn => { listeners[name] = fn; } });
  const created = [];
  const sent = [];
  const fetchCalls = [];
  const chrome = {
    runtime: { id: 'ext-id', onInstalled: on('installed'), onMessage: on('message'), openOptionsPage() {} },
    storage: { local: { get: async () => settings } },
    permissions: { contains: async () => granted },
    contextMenus: { removeAll: cb => cb(), create() {}, onClicked: on('menu') },
    commands: { onCommand: on('command') },
    omnibox: { setDefaultSuggestion() {}, onInputChanged: on('omniChanged'), onInputEntered: on('omniEntered') },
    tabs: { create: o => created.push(o), update: o => created.push(o), sendMessage: (id, m) => sent.push([id, m]) }
  };
  const sandbox = {
    chrome, URL, AbortController, setTimeout, clearTimeout, console,
    fetch: async (url, init) => { fetchCalls.push({ url, init }); return fetchImpl(url, init); }
  };
  sandbox.self = sandbox;
  sandbox.importScripts = (...files) => files.forEach(f => vm.runInContext(fs.readFileSync(path.join(src, f), 'utf8'), ctx));
  const ctx = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(src, 'background.js'), 'utf8'), ctx);
  const ask = (msg, sender) => new Promise(resolve => {
    const async = listeners.message(msg, sender, resolve);
    if (!async) resolve(undefined);
  });
  return { listeners, created, sent, fetchCalls, ask };
}

const ok = async () => ({ ok: true, status: 200, json: async () => ({ files: [], stats: { totalMatchCount: 0, fileCount: 0 } }) });

test('content script searches are scoped to the page it runs on, not to what it claims', async () => {
  const bg = load({ settings: { instance: 'https://sb.example.com', apiKey: 'k' }, fetchImpl: ok });
  const res = await bg.ask(
    { type: 'sbx-search', query: 'render', scoped: true, scopeUrl: 'https://github.com/evil/other' },
    { id: 'ext-id', tab: { url: 'https://github.com/acme/web/blob/main/a.ts' } });
  assert.strictEqual(res.ok, true);
  const body = JSON.parse(bg.fetchCalls[0].init.body);
  assert.strictEqual(body.query, 'repo:^github\\.com/acme/web$ render');
  assert.strictEqual(bg.fetchCalls[0].init.headers.Authorization, 'Bearer k');
  assert.match(res.searchUrl, /^https:\/\/sb\.example\.com\/search\?query=/);
});

test('messages from other extensions are ignored', async () => {
  const bg = load({ fetchImpl: ok });
  assert.strictEqual(await bg.ask({ type: 'sbx-search', query: 'x' }, { id: 'someone-else' }), undefined);
  assert.strictEqual(bg.fetchCalls.length, 0);
});

test('no request goes out until the host is allowed', async () => {
  const bg = load({ granted: false, fetchImpl: ok });
  const res = await bg.ask({ type: 'sbx-search', query: 'render' }, { id: 'ext-id' });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.code, 'permission');
  assert.strictEqual(bg.fetchCalls.length, 0);
});

test('right-click opens the search page next to the current tab', async () => {
  const bg = load({ settings: { instance: 'sb.example.com/' }, fetchImpl: ok });
  await bg.listeners.menu({ menuItemId: 'sbx-symbol', selectionText: 'parseQuery' }, { id: 3, index: 2 });
  assert.deepStrictEqual({ ...bg.created[0] }, { url: 'https://sb.example.com/search?query=sym%3A%5CbparseQuery%5Cb', index: 3 });
  await bg.listeners.menu({ menuItemId: 'sbx-panel', selectionText: 'foo' }, { id: 7, index: 0 });
  assert.deepStrictEqual([bg.sent[0][0], { ...bg.sent[0][1] }], [7, { type: 'sbx-open-panel', text: 'foo' }]);
});

test('address bar Enter only follows links on the configured instance', async () => {
  const bg = load({ settings: { instance: 'https://sb.example.com' }, fetchImpl: ok });
  await bg.listeners.omniEntered('https://sb.example.com/acme/web/-/blob/a.ts', 'currentTab');
  await bg.listeners.omniEntered('https://evil.example/x', 'currentTab');
  assert.strictEqual(bg.created[0].url, 'https://sb.example.com/acme/web/-/blob/a.ts');
  assert.strictEqual(bg.created[1].url, 'https://sb.example.com/search?query=https%3A%2F%2Fevil.example%2Fx');
});
