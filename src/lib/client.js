// Search box behaviour shared by the popup and the GitHub panel:
// debounced search through the service worker, then render.
(function (root) {
  'use strict';

  const ERROR_HINTS = {
    permission: 'Open Settings to allow the extension to reach your Sourcebot.',
    auth: 'Open Settings to add or replace your API key.'
  };

  function createSearchBox({ doc, input, statusEl, resultsEl, isScoped, scopeUrl, onSettings }) {
    let timer = null;
    let seq = 0;

    function setStatus(text, isError) {
      statusEl.textContent = text;
      statusEl.className = 'sbx-status' + (isError ? ' sbx-error' : '');
    }

    function run() {
      const query = input.value.trim();
      const mine = ++seq;
      if (query.length < 2) {
        setStatus('');
        resultsEl.textContent = '';
        return;
      }
      setStatus('Searching…');
      chrome.runtime.sendMessage({ type: 'sbx-search', query, scoped: isScoped(), scopeUrl }, res => {
        if (mine !== seq) return; // a newer search started
        if (chrome.runtime.lastError || !res) {
          setStatus('The extension did not answer. Try reloading the page.', true);
          return;
        }
        if (!res.ok) {
          setStatus(res.message + (ERROR_HINTS[res.code] ? ' ' + ERROR_HINTS[res.code] : ''), true);
          resultsEl.textContent = '';
          if ((res.code === 'permission' || res.code === 'auth') && onSettings) onSettings();
          return;
        }
        setStatus('');
        root.SBRender.renderResults(doc, resultsEl, res.result, { searchUrl: res.searchUrl, withLine: root.SBApi.withLine });
      });
    }

    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(run, 300);
    });
    return { run, setStatus };
  }

  root.SBClient = { createSearchBox };
})(typeof self !== 'undefined' ? self : this);
