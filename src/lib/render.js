// Builds the results list with DOM calls only. Code from the server is set with
// textContent and never parsed as HTML, so a matched line can't inject markup.
(function (root) {
  'use strict';

  const MAX_LINES_PER_FILE = 4;

  function el(doc, tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function link(doc, href, className, text) {
    const a = el(doc, 'a', className, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  // Splits a line into plain and highlighted spans using [start, end) ranges.
  function lineNode(doc, line) {
    const code = el(doc, 'code', 'sbx-code');
    let at = 0;
    for (const [a, b] of line.ranges) {
      if (a > at) code.appendChild(doc.createTextNode(line.text.slice(at, a)));
      code.appendChild(el(doc, 'mark', 'sbx-hit', line.text.slice(a, b)));
      at = b;
    }
    if (at < line.text.length) code.appendChild(doc.createTextNode(line.text.slice(at)));
    return code;
  }

  // Picks the lines to show: the ones with a hit first, in order, up to the cap.
  function pickLines(lines) {
    const hits = lines.filter(l => l.ranges.length);
    return (hits.length ? hits : lines).slice(0, MAX_LINES_PER_FILE);
  }

  function shortRepo(repo) {
    return String(repo || '').replace(/^(github\.com|gitlab\.com|bitbucket\.org)\//, '');
  }

  function renderResults(doc, container, result, { searchUrl, withLine } = {}) {
    container.textContent = '';
    if (!result.files.length) {
      container.appendChild(el(doc, 'p', 'sbx-empty', 'No matches.'));
    }
    const files = el(doc, 'ul', 'sbx-files');
    container.appendChild(files);
    for (const file of result.files) {
      const item = el(doc, 'li', 'sbx-file');
      const head = el(doc, 'div', 'sbx-file-head');
      head.appendChild(el(doc, 'span', 'sbx-repo', shortRepo(file.repo)));
      const title = file.webUrl ? link(doc, file.webUrl, 'sbx-path', file.path) : el(doc, 'span', 'sbx-path', file.path);
      head.appendChild(title);
      item.appendChild(head);

      const list = el(doc, 'ol', 'sbx-lines');
      for (const line of pickLines(file.lines)) {
        const row = el(doc, 'li', 'sbx-line');
        const target = file.externalWebUrl && withLine ? withLine(file.externalWebUrl, line.lineNumber) : file.webUrl;
        const num = target ? link(doc, target, 'sbx-num', String(line.lineNumber)) : el(doc, 'span', 'sbx-num', String(line.lineNumber));
        row.appendChild(num);
        row.appendChild(lineNode(doc, line));
        list.appendChild(row);
      }
      item.appendChild(list);
      files.appendChild(item);
    }
    if (searchUrl) {
      const foot = el(doc, 'p', 'sbx-foot');
      const count = result.matchCount != null ? result.matchCount + ' matches in ' + result.fileCount + ' files' : result.files.length + ' files';
      foot.appendChild(doc.createTextNode(count + (result.exhaustive ? '' : '+') + ' · '));
      foot.appendChild(link(doc, searchUrl, 'sbx-more', 'Open in Sourcebot'));
      container.appendChild(foot);
    }
  }

  function renderMessage(doc, container, text, className) {
    container.textContent = '';
    container.appendChild(el(doc, 'p', className || 'sbx-empty', text));
  }

  const api = { renderResults, renderMessage, pickLines, shortRepo, lineNode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SBRender = api;
})(typeof self !== 'undefined' ? self : this);
