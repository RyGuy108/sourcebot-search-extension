// A small search panel on github.com pages, opened with Alt+Shift+S or from the
// right-click menu. It lives in a shadow root so GitHub's styles and ours don't mix.
(function () {
  'use strict';
  let host = null;
  let box = null;

  function build() {
    host = document.createElement('div');
    host.id = 'sourcebot-extension-panel';
    host.style.cssText = 'position:fixed;top:72px;right:16px;z-index:2147483000;';
    const shadow = host.attachShadow({ mode: 'closed' });

    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = chrome.runtime.getURL('src/lib/results.css');
    shadow.appendChild(css);

    const style = document.createElement('style');
    style.textContent = [
      '.sbx-panel{width:min(560px,calc(100vw - 32px));max-height:70vh;overflow:auto;padding:10px 12px;',
      'border:1px solid var(--sbx-line);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.2);}',
      '.sbx-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:600;}',
      '.sbx-close{border:0;background:none;color:var(--sbx-muted);font-size:18px;cursor:pointer;line-height:1;}'
    ].join('');
    shadow.appendChild(style);

    const panel = document.createElement('div');
    panel.className = 'sbx-root sbx-panel';

    const top = document.createElement('div');
    top.className = 'sbx-top';
    top.appendChild(document.createTextNode('Sourcebot'));
    const close = document.createElement('button');
    close.className = 'sbx-close';
    close.title = 'Close (Esc)';
    close.textContent = '×';
    close.addEventListener('click', hide);
    top.appendChild(close);

    const bar = document.createElement('div');
    bar.className = 'sbx-bar';
    const input = document.createElement('input');
    input.className = 'sbx-input';
    input.placeholder = 'Search code across your repos';
    input.spellcheck = false;
    const label = document.createElement('label');
    label.className = 'sbx-scope';
    const scoped = document.createElement('input');
    scoped.type = 'checkbox';
    const scopeName = document.createElement('span');
    label.append(scoped, scopeName);
    bar.append(input, label);

    const status = document.createElement('p');
    status.className = 'sbx-status';
    const results = document.createElement('div');
    results.className = 'sbx-results';

    panel.append(top, bar, status, results);
    shadow.appendChild(panel);

    panel.addEventListener('keydown', e => {
      if (e.key === 'Escape') hide();
      e.stopPropagation(); // keep GitHub's own shortcuts from firing while typing
    });

    box = SBClient.createSearchBox({
      doc: document, input, statusEl: status, resultsEl: results,
      isScoped: () => scoped.checked
    });
    scoped.addEventListener('change', box.run);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') box.run(); });
    box.input = input;
    box.scoped = scoped;
    box.scopeName = scopeName;
    document.documentElement.appendChild(host);
  }

  function show(text) {
    if (!host) build();
    host.style.display = '';
    // GitHub navigates without reloading, so read the repo each time the panel opens.
    const scope = SBQuery.parseGitHubUrl(location.href);
    box.scoped.parentElement.style.display = scope ? '' : 'none';
    box.scoped.checked = false;
    if (scope) box.scopeName.textContent = scope.owner + '/' + scope.repo + ' only';
    if (text) {
      box.input.value = SBQuery.buildQuery({ text });
      box.run();
    }
    box.input.focus();
    box.input.select();
  }

  function hide() {
    if (host) host.style.display = 'none';
  }

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id !== chrome.runtime.id || !msg || msg.type !== 'sbx-open-panel') return;
    show(typeof msg.text === 'string' ? msg.text.slice(0, 500) : '');
  });
})();
