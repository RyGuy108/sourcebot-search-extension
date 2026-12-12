# Sourcebot Search (unofficial)

A Chrome extension that brings [Sourcebot](https://github.com/sourcebot-dev/sourcebot) code search to the places you already read code.
Point it at your Sourcebot instance (or the public demo) and search all your indexed repos without opening a new tab first.

Not affiliated with Sourcebot. It only uses Sourcebot's public search API (`POST /api/search`).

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
