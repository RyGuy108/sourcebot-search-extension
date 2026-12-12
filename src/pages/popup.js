(async function () {
  const $ = id => document.getElementById(id);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const scope = tab && tab.url ? SBQuery.parseGitHubUrl(tab.url) : null;

  if (scope) {
    $('scope-wrap').hidden = false;
    $('scope-name').textContent = scope.owner + '/' + scope.repo + ' only';
  }

  $('settings').addEventListener('click', e => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  const box = SBClient.createSearchBox({
    doc: document,
    input: $('q'),
    statusEl: $('status'),
    resultsEl: $('results'),
    isScoped: () => Boolean(scope) && $('scoped').checked,
    scopeUrl: tab ? tab.url : null
  });
  $('scoped').addEventListener('change', box.run);
  $('form').addEventListener('submit', e => { e.preventDefault(); box.run(); });
  $('q').focus();
})();
