const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('manifest is MV3 and asks for no host access up front', () => {
  assert.strictEqual(manifest.manifest_version, 3);
  assert.ok(!manifest.host_permissions, 'hosts are requested at runtime for the one Sourcebot URL');
  assert.deepStrictEqual(manifest.permissions.sort(), ['activeTab', 'contextMenus', 'storage']);
  for (const cs of manifest.content_scripts) assert.deepStrictEqual(cs.matches, ['https://github.com/*']);
});

test('every file the manifest, pages and service worker name exists', () => {
  const files = [manifest.background.service_worker, manifest.action.default_popup, manifest.options_page]
    .concat(Object.values(manifest.icons));
  manifest.content_scripts.forEach(cs => files.push(...(cs.js || []), ...(cs.css || [])));
  manifest.web_accessible_resources.forEach(w => files.push(...w.resources));
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f);

  const pages = path.join(root, 'src/pages');
  for (const html of fs.readdirSync(pages).filter(f => f.endsWith('.html'))) {
    const text = fs.readFileSync(path.join(pages, html), 'utf8');
    for (const m of text.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
      assert.ok(fs.existsSync(path.join(pages, m[1])), html + ' -> ' + m[1]);
    }
  }
  const sw = fs.readFileSync(path.join(root, manifest.background.service_worker), 'utf8');
  for (const m of sw.matchAll(/importScripts\(([^)]*)\)/g)) {
    for (const f of m[1].match(/'[^']+'/g)) {
      assert.ok(fs.existsSync(path.join(root, 'src', f.slice(1, -1))), f);
    }
  }
});

test('the API key is only read in the service worker and settings page', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
  const readers = walk(path.join(root, 'src'))
    .filter(f => f.endsWith('.js') && /apiKey/.test(fs.readFileSync(f, 'utf8')))
    .map(f => path.relative(root, f)).sort();
  assert.deepStrictEqual(readers, ['src/background.js', 'src/lib/api.js', 'src/pages/options.js']);
});
