const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const R = require('../src/lib/render.js');
const A = require('../src/lib/api.js');

function setup() {
  const dom = new JSDOM('<div id="c"></div>');
  return { doc: dom.window.document, c: dom.window.document.getElementById('c') };
}

const result = {
  matchCount: 2, fileCount: 1, exhaustive: false,
  files: [{
    repo: 'github.com/acme/web', path: 'src/a.ts',
    webUrl: 'https://sb.dev/acme/web/-/blob/src/a.ts',
    externalWebUrl: 'https://github.com/acme/web/blob/main/src/a.ts',
    lines: [
      { lineNumber: 1, text: 'no hit', ranges: [] },
      { lineNumber: 2, text: '<img src=x onerror=alert(1)> render', ranges: [[29, 35]] }
    ]
  }]
};

test('renders hits as text, never as HTML', () => {
  const { doc, c } = setup();
  R.renderResults(doc, c, result, { searchUrl: 'https://sb.dev/search?query=x', withLine: A.withLine });
  assert.strictEqual(c.querySelector('img'), null);
  assert.strictEqual(c.querySelector('mark').textContent, 'render');
  assert.strictEqual(c.querySelector('.sbx-repo').textContent, 'acme/web');
  assert.strictEqual(c.querySelector('.sbx-num').href, 'https://github.com/acme/web/blob/main/src/a.ts#L2');
  assert.strictEqual(c.querySelectorAll('.sbx-line').length, 1); // only lines with a hit
  assert.match(c.querySelector('.sbx-foot').textContent, /2 matches in 1 files\+/);
  for (const a of c.querySelectorAll('a')) assert.strictEqual(a.rel, 'noopener noreferrer');
});

test('empty results say so', () => {
  const { doc, c } = setup();
  R.renderResults(doc, c, { files: [], matchCount: 0, fileCount: 0, exhaustive: true }, {});
  assert.strictEqual(c.textContent, 'No matches.');
});

test('pickLines caps lines and falls back to context when nothing is highlighted', () => {
  const lines = Array.from({ length: 9 }, (_, i) => ({ lineNumber: i, text: 'x', ranges: i % 2 ? [[0, 1]] : [] }));
  assert.deepStrictEqual(R.pickLines(lines).map(l => l.lineNumber), [1, 3, 5, 7]);
  assert.strictEqual(R.pickLines(lines.map(l => ({ ...l, ranges: [] }))).length, 4);
});
