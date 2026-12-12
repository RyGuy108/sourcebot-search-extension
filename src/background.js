// Service worker: context menus, the "sb" address-bar keyword, the panel shortcut,
// and the one place that calls the Sourcebot API (so the key stays out of web pages).
importScripts('lib/query.js', 'lib/api.js');

const { normalizeInstance, originPattern, parseGitHubUrl, buildQuery, scopeRawQuery, searchPageUrl, DEFAULT_INSTANCE } = self.SBQuery;
const { search, SourcebotError } = self.SBApi;

async function getSettings() {
  const { instance, apiKey } = await chrome.storage.local.get(['instance', 'apiKey']);
  return { instance: normalizeInstance(instance) || DEFAULT_INSTANCE, apiKey: apiKey || '' };
}

async function hasHostPermission(instance) {
  return chrome.permissions.contains({ origins: [originPattern(instance)] });
}

async function runSearch(query) {
  const { instance, apiKey } = await getSettings();
  if (!(await hasHostPermission(instance))) {
    throw new SourcebotError('permission', 'Allow the extension to reach ' + instance + ' in its settings.');
  }
  return search({ instance, apiKey, query });
}

// ---- Context menus: selected text -> Sourcebot search page ----

chrome.runtime.onInstalled.addListener(details => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'sbx-text', title: 'Search “%s” in Sourcebot', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'sbx-symbol', title: 'Find where “%s” is defined', contexts: ['selection'] });
    chrome.contextMenus.create({
      id: 'sbx-panel', title: 'Search “%s” across repos here', contexts: ['selection'],
      documentUrlPatterns: ['https://github.com/*']
    });
  });
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const text = info.selectionText || '';
  if (info.menuItemId === 'sbx-panel' && tab && tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'sbx-open-panel', text });
    return;
  }
  const kind = info.menuItemId === 'sbx-symbol' ? 'symbol' : 'text';
  const query = buildQuery({ text, kind });
  if (!query) return;
  const { instance } = await getSettings();
  chrome.tabs.create({ url: searchPageUrl(instance, query), index: tab ? tab.index + 1 : undefined });
});

// ---- Keyboard shortcut: open the in-page panel on GitHub ----

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'open-panel' || !tab || !parseGitHubUrl(tab.url || '')) return;
  chrome.tabs.sendMessage(tab.id, { type: 'sbx-open-panel', text: '' });
});

// ---- Address bar: "sb <query>" ----

chrome.omnibox.setDefaultSuggestion({ description: 'Search Sourcebot for %s' });

let omniboxTimer = null;
chrome.omnibox.onInputChanged.addListener((text, suggest) => {
  clearTimeout(omniboxTimer);
  if (text.trim().length < 2) return;
  omniboxTimer = setTimeout(async () => {
    try {
      const result = await runSearch(text);
      suggest(result.files.slice(0, 6).filter(f => f.webUrl).map(f => {
        const hit = f.lines.find(l => l.ranges.length) || f.lines[0];
        const snippet = hit ? ' — ' + hit.text.trim().slice(0, 80) : '';
        return {
          content: f.webUrl,
          description: '<url>' + xml(f.path) + '</url> <dim>' + xml(f.repo + snippet) + '</dim>'
        };
      }));
    } catch (e) {
      // No suggestions without a key or permission; Enter still opens the search page.
    }
  }, 250);
});

chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  const { instance } = await getSettings();
  const url = /^https?:\/\//.test(text) && text.startsWith(instance + '/') ? text : searchPageUrl(instance, text);
  if (disposition === 'currentTab') chrome.tabs.update({ url });
  else chrome.tabs.create({ url, active: disposition === 'newForegroundTab' });
});

function xml(text) {
  return String(text).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}

// ---- Messages from the popup and the GitHub panel ----

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || msg.type !== 'sbx-search') return false;
  // A content script may only scope to the GitHub page it runs on.
  const pageUrl = sender.tab ? sender.tab.url : msg.scopeUrl;
  const scope = msg.scoped ? parseGitHubUrl(pageUrl || '') : null;
  const query = scopeRawQuery(String(msg.query || '').slice(0, 1000), scope);
  (async () => {
    const { instance } = await getSettings();
    try {
      const result = await runSearch(query);
      sendResponse({ ok: true, result, searchUrl: searchPageUrl(instance, query) });
    } catch (e) {
      sendResponse({ ok: false, code: e.code || 'error', message: e.message, searchUrl: searchPageUrl(instance, query) });
    }
  })();
  return true;
});
