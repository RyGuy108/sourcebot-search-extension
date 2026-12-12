(async function () {
  const $ = id => document.getElementById(id);
  const saved = await chrome.storage.local.get(['instance', 'apiKey']);
  $('instance').value = saved.instance || SBQuery.DEFAULT_INSTANCE;
  $('key').value = saved.apiKey || '';

  function setStatus(text, kind) {
    $('status').textContent = text;
    $('status').className = 'sbx-status' + (kind ? ' sbx-' + kind : '');
  }

  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    const instance = SBQuery.normalizeInstance($('instance').value);
    if (!instance) {
      setStatus('That is not an http(s) URL.', 'error');
      return;
    }
    const apiKey = $('key').value.trim();
    if (apiKey && !instance.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(instance)) {
      setStatus('Use https so the API key is not sent in the clear.', 'error');
      return;
    }
    // Ask for access to just this host. It has to happen inside the click.
    const granted = await chrome.permissions.request({ origins: [SBQuery.originPattern(instance)] });
    await chrome.storage.local.set({ instance, apiKey });
    $('instance').value = instance;
    if (!granted) {
      setStatus('Saved, but searches from the extension need access to that site.', 'error');
      return;
    }
    setStatus('Testing…');
    try {
      const res = await SBApi.search({ instance, apiKey, query: 'a', matches: 1 });
      setStatus('Connected. ' + (res.fileCount ? 'Search works.' : 'No repos indexed yet.'), 'ok');
    } catch (err) {
      setStatus(err.message, 'error');
    }
  });
})();
