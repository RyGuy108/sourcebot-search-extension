# Sourcebot Search (unofficial)

A Chrome extension that brings [Sourcebot](https://github.com/sourcebot-dev/sourcebot) code search to the places you already read code.
Point it at your Sourcebot instance (or the public demo) and search all your indexed repos without opening a new tab first.

Not affiliated with Sourcebot. It only uses Sourcebot's public search API (`POST /api/search`).

## Screenshots

These were taken in headless Chromium with this folder loaded as an unpacked extension. No live Sourcebot was reachable from that machine, so the results view (second image) is the real popup page fed the sample result from `tests/render.test.js`.

![Settings page that the extension opens on install](docs/images/options.png)

1. **Sourcebot URL:** defaults to the public demo; what you type is cleaned up into an http(s) URL before it is saved.
2. **API key:** optional, stored in `chrome.storage.local` and sent only to the URL above.
3. **Save and test:** asks for access to that one host, then runs a one-match search to check the connection.
4. **How to use it:** the four ways in: right-click, the GitHub panel, `sb` in the address bar, and the toolbar popup.

![Toolbar popup showing a result list with a highlighted match](docs/images/popup-results.png)

1. **Repo scope:** on a GitHub tab the popup offers `acme/web only`, which puts `repo:^github\.com/acme/web$` in front of the query.
2. **File header:** repo name and path, linked to the file in Sourcebot.
3. **Matched line:** the hit is highlighted and the line number links to that line on the code host. The `<img ...>` in the code is shown as text, not run as HTML.
4. **Footer:** match and file counts (`+` when the search was not exhaustive) and a link to the full search in Sourcebot.

![Toolbar popup showing a permission error](docs/images/popup-permission.png)

1. **Query:** typed into the popup of the loaded extension before any host access was granted.
2. **Error with a next step:** the service worker does not send the request, and the popup says to allow the host in Settings.

![Terminal output of the test suite](docs/images/tests.png)

1. **Scoping:** a content script can only scope a search to the GitHub page it runs on.
2. **Host permission:** no request goes out until the user has allowed the Sourcebot host.
3. **API key:** only the service worker and the settings page read the key.
4. **Rendering:** code from the server is rendered as text, never parsed as HTML.
5. **Result:** all 26 tests pass.

To reproduce the test run: `npm install && node --test --test-reporter=spec tests/*.test.js`.

## What it does

- **Right-click any selection** → *Search in Sourcebot*, or *Find where it is defined* (a `sym:` search).
- **A panel on GitHub.** Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>, or right-click a selection, to search your other repos while you stay on the page. Tick one box to stay inside the repo you are viewing.
- **Address bar.** Type `sb`, a space and a query. Matching files show up as suggestions, and Enter opens the full search.
- **Toolbar popup.** A quick search box with highlighted matches, linking each line to the code host and each file to Sourcebot.

## Install

1. Clone this repo.
2. Open `chrome://extensions`, turn on **Developer mode** and click **Load unpacked**.
3. Pick this folder. The settings page opens. Enter your Sourcebot URL and, if it needs sign-in, an API key from **Settings → API Keys** in Sourcebot.

## Privacy and security

- The extension asks for access to one host, your Sourcebot, when you save the settings. It has no access to other sites besides github.com, where the panel runs.
- The API key stays in `chrome.storage.local` and is used only by the service worker. GitHub pages never see it, and the panel can only scope a search to the page it is on.
- Matched code is rendered as text, so results can't inject markup, and only http(s) links from the server are kept.

## Notes

- Selected text with `"` or `\` is split into quoted pieces, because keyword mode keeps the backslash in `\"` today ([sourcebot#1687](https://github.com/sourcebot-dev/sourcebot/issues/1687)).
- GitHub repos are scoped with `repo:^github\.com/owner/name$`, which matches how Sourcebot names repos from GitHub connections.

## Development

```sh
npm install
npm test
```

Tests run with `node --test`. They cover query building, the API client against the documented response shape, rendering, and the service worker wiring with a fake `chrome` object.

## License

MIT
