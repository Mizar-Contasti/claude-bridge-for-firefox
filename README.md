# Claude Bridge for Firefox

[Español](README.es.md)

A Firefox extension plus a small local [MCP](https://modelcontextprotocol.io) server that let **Claude Code** use the Firefox tabs *you* choose: open pages, read them, click, type and take screenshots.

> **Independent project.** Not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic. MIT licensed.

```
Claude Code ──stdio──▶ server/index.js (MCP) ──WebSocket 127.0.0.1 + token──▶ extension ──▶ the tabs you allowed
```

![The popup over a tab Claude is using](store/screenshots/en/01-controlled-tab-light.png)

## Highlights

- **You choose the scope**: this tab, this window or all tabs. Nothing else is visible to Claude, not even in tab lists.
- **You can always see it**: while Claude is acting in a tab, that tab shows an orange frame and a “Claude is using this tab” badge (it fades out a few seconds after the last action); the toolbar icon is orange whenever the switch is on.
- **One switch** pauses everything.
- **Off-limits, always**: password fields, one-time codes, card numbers, password managers (their extension pages and web vaults), Firefox's own pages and local files.
- **Local only**: the bridge listens on `127.0.0.1` and requires a random token. The extension contacts no other server and has no analytics; Claude Code then sends what it reads to its AI provider. See [PRIVACY.md](PRIVACY.md).
- **Everything is logged**: in the extension (last 500 actions per profile) and by the bridge in `~/.local/state/claude-firefox/acciones.log`.
- English and Spanish interface, light and dark themes.

## Install

You need Firefox 142 or later, Node.js 20 or later, and [Claude Code](https://docs.claude.com/en/docs/claude-code).

### 1. The bridge (MCP server)

```bash
git clone https://github.com/Mizar-Contasti/claude-bridge-for-firefox.git
cd claude-bridge-for-firefox
npm install --omit=dev
claude mcp add --scope user firefox -- node "$PWD/server/index.js"
npm run token          # creates your token the first time and prints it
```

Claude Code starts the bridge by itself. If several Claude Code sessions are open, the first one owns the port and the others connect through it.

The token and port live in `~/.config/claude-firefox/config.json` (mode `0600`).

### 2. The extension

Install **Claude Bridge for Firefox** from [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/claude-bridge-for-firefox/), then:

1. Click the bridge icon in the toolbar → **Settings**.
2. Paste the token from `npm run token` and click **Save changes**. Give the profile a name if you use several.
3. If the popup says *Website access is off*, click **Allow website access**.

### 3. Use it

1. Go to the tab you want Claude to use.
2. Open the popup, pick **This tab**, **This window** or **All tabs**, and turn the switch on.
3. Ask Claude Code, for example: *“Open example.com in Firefox, tell me what it says and take a screenshot.”*
4. Turn the switch off when you are done.

## MCP tools

| Tool | What it does |
|---|---|
| `status` | Connected Firefox profiles, whether the switch is on, and the allowed scope |
| `tabs_list`, `tab_open`, `tab_close`, `tab_select` | Manage tabs, always inside the allowed scope |
| `navigate` | Go to a URL, or `"back"` / `"forward"` |
| `reload` | Reload the tab |
| `get_page_text` | Visible text of the page (never field values) |
| `read_page` | Simplified accessibility tree with `ref_N` handles |
| `find` | Find elements by text, label or link |
| `click` | Click by `ref_N`, CSS selector or `x,y` |
| `type` | Type into a field, or pick an option in a `<select>` |
| `press_key` | Enter, Escape, Tab, arrows… |
| `scroll` | Scroll the page or bring an element into view |
| `screenshot` | PNG of the visible part of the tab (`save_to` also writes it to disk) |
| `wait` | Wait a few seconds |
| `action_log` | Latest actions logged by the bridge |

## Security model

Firefox holds your real sessions, so these rules are enforced in code and covered by `scripts/test-e2e.mjs`:

- **Loopback only.** The bridge binds to `127.0.0.1`, never `0.0.0.0`. It rejects connections with an http(s) `Origin` (web pages) and `Host` headers other than `127.0.0.1`/`localhost` (DNS rebinding).
- **Token.** Random, created on first run, required on every connection (close code 4401 otherwise).
- **Keep-alive.** Firefox unloads an idle MV3 background page after 30 s, which would drop the connection. While the switch is on, two 30-second alarms offset by 15 s keep it loaded; they are cleared when you pause.
- **Scope chosen by the user.** Tab scope also includes tabs Claude opens or that open from an allowed tab. After a Firefox restart, tab and window scopes are cleared and must be chosen again; nothing is ever widened silently.
- **Sensitive fields are untouchable**: `type=password`, `autocomplete` values for passwords, one-time codes and cards, and fields whose name looks like a password or PIN. `read_page` marks them as protected without their value.
- **Blocked pages**: anything that is not `http`/`https` (`about:`, `moz-extension:`, `file:`, `view-source:`, `data:` …), addons.mozilla.org, Firefox accounts and the web vaults of the major password managers (see `extension/blocklist.js`). You can add more domains in Settings.
- **Visible and switchable**: orange frame and badge on a tab only while Claude is acting in it (they turn off 4 s after the last action); one switch to pause.

Claude never handles your passwords, never exports or imports credentials and never approves extension installs for you.

### Why WebSocket and not native messaging?

With native messaging, Firefox launches the helper (on the Ubuntu snap, through the `xdg-desktop-portal` WebExtensions portal, with its own dialog and version quirks). Here the MCP server is launched by Claude Code instead, so the extension simply connects to it on loopback. The cost is an open local port while Claude Code runs, which is why the token, the `Origin`/`Host` checks and the loopback-only bind are mandatory.

Firefox's default MV3 CSP includes `upgrade-insecure-requests`, which would turn `ws://127.0.0.1` into `wss://`. The manifest therefore declares its own CSP that only allows `connect-src ws://127.0.0.1:*`.

## Known limitations

- Clicks and keys are synthetic events (`isTrusted = false`): most sites accept them, some anti-bot or payment buttons don't, and browser shortcuts are not triggered.
- No access to cross-origin iframes.
- `ref_N` handles expire when the page changes; call `read_page` or `find` again.
- `screenshot` captures only the visible part of the tab.

## Development

```bash
npm install
npm run lint:ext                 # web-ext lint
npm run test:e2e                 # end-to-end test in a throwaway headless Firefox profile
npm run screenshots              # UI screenshots (light and dark) into dist/screens
npm run build:ext                # zip for addons.mozilla.org into dist/
```

- Load the extension temporarily from `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → `extension/manifest.json`. When loaded from the project folder, the extension reads the token from `extension/local-token.json`, which the bridge writes there (mode `0600`); that file is excluded from builds.
- UI strings live in `scripts/locales.mjs` (English and Spanish side by side). Run `node scripts/locales.mjs` after editing to regenerate `extension/_locales/*/messages.json`.
- Icons are drawn by `scripts/make-icons.py`; store images by `scripts/store-images.py`.
- There is no build step: the files in `extension/` are exactly what ships.
- The end-to-end test is written for Firefox on Ubuntu (snap). It needs `firefox` on `PATH` and writes its temporary profile to `~/snap/firefox/common/`.

```
extension/   MV3 WebExtension: background.js (bridge link, scope, checks, log), content.js (page reading and actions),
             blocklist.js, popup.*, options.*, log.*, i18n.js, _locales/, icons/
server/      index.js (MCP over stdio), bridge.js (WebSocket on 127.0.0.1 + token)
scripts/     test-e2e.mjs, screenshots.mjs, locales.mjs, make-icons.py, store-images.py
store/       addons.mozilla.org listing texts, screenshots and publishing steps (PUBLICAR.md, Spanish)
docs/        ui-review.md (design, copy and accessibility review)
```

## License

[MIT](LICENSE)
