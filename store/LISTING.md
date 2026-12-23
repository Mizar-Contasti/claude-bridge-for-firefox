# addons.mozilla.org listing — Claude Bridge for Firefox

Copy-paste texts for the AMO submission form. English is the default locale; Spanish is the translation
(on AMO: *Edit Product Page* → language selector → *Español*).

First listed version: **0.2.1**, submitted to the existing entry (Addon 3177939; 0.2.0 was unlisted). Steps: [`PUBLICAR.md`](PUBLICAR.md).

---

## Basic fields

| Field | Value |
|---|---|
| Name | Claude Bridge for Firefox |
| Add-on URL (slug) | `claude-bridge-for-firefox` |
| Categories (Firefox) | **Web Development**, **Tabs** |
| Tags | `automation`, `ai`, `mcp`, `developer tools`, `claude` |
| Homepage | https://github.com/Mizar-Contasti/claude-bridge-for-firefox |
| Support site | https://github.com/Mizar-Contasti/claude-bridge-for-firefox/issues |
| Support email | *(optional — your choice)* |
| License | MIT License |
| Privacy policy | Yes — paste the English part of [`PRIVACY.md`](../PRIVACY.md) (and the Spanish part in the Spanish locale) |
| Requires payment / account | No |
| This add-on is experimental | No |
| Requires additional software | **Yes** — mention it in the description (done below) |

## Summary (max 250 characters)

**EN**
> Let Claude Code use the Firefox tabs you choose — read pages, click, type and take screenshots — through a bridge that runs only on your computer. Passwords are always off-limits. Independent project, not made by Anthropic.

**ES**
> Deja que Claude Code use las pestañas de Firefox que elijas —leer páginas, hacer clic, escribir y capturar— mediante un puente que funciona solo en tu equipo. Las contraseñas quedan siempre fuera. Proyecto independiente, no es de Anthropic.

## Description

**EN**

```
Claude Bridge connects Firefox to Claude Code, the command-line coding assistant, so Claude can work in the tabs you allow: open pages, read them, click, type and take screenshots.

You stay in control
• Choose what Claude can use: this tab, this window, or all tabs.
• While Claude is acting in a tab, it shows an orange frame and a "Claude is using this tab" badge.
• One switch pauses everything.
• Every action is listed in the activity log.

Off-limits, always
• Password fields, one-time codes and card numbers are never read or typed into.
• Password managers, Firefox's own pages (settings, add-ons, saved passwords), other extensions' pages and local files are blocked. You can block more sites in Settings.

What data it passes on
• When Claude asks, the extension passes website content (page text and structure, form values, screenshots) and browsing activity (tab addresses and titles) from the tabs you allow to a small bridge on your own computer (127.0.0.1), protected by a random token.
• Claude Code then sends that content to its AI provider (usually Anthropic) to do what you asked. Only allow tabs you are happy to share.
• The extension itself contacts no other server. Its developer receives nothing, and there are no analytics or ads.

Requires the free, open-source bridge
This add-on does nothing on its own. It needs the companion bridge (an MCP server for Claude Code, Node.js 20+), which you install from the project page:
https://github.com/Mizar-Contasti/claude-bridge-for-firefox

Independent open-source project (MIT). Not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic.
```

**ES**

```
Claude Bridge conecta Firefox con Claude Code, el asistente de programación de línea de comandos, para que Claude trabaje en las pestañas que permitas: abrir páginas, leerlas, hacer clic, escribir y tomar capturas.

Tú tienes el control
• Elige qué puede usar Claude: esta pestaña, esta ventana o todas.
• Mientras Claude actúa en una pestaña, esta muestra un marco naranja y la etiqueta «Claude está usando esta pestaña».
• Un interruptor lo pausa todo.
• Cada acción queda en el registro de actividad.

Siempre fuera de su alcance
• Nunca lee ni escribe campos de contraseña, códigos de un solo uso ni datos de tarjeta.
• Los gestores de contraseñas, las páginas internas de Firefox (ajustes, complementos, contraseñas guardadas), las páginas de otras extensiones y los archivos locales están bloqueados. Puedes bloquear más sitios en Ajustes.

Qué datos pasa
• Cuando Claude lo pide, la extensión pasa contenido de los sitios (texto y estructura de la página, valores de formularios, capturas) y actividad de navegación (direcciones y títulos de las pestañas) de las pestañas que permitas a un pequeño puente en tu propio equipo (127.0.0.1), protegido por un token aleatorio.
• Después, Claude Code envía ese contenido a su proveedor de IA (normalmente Anthropic) para hacer lo que pediste. Permite solo pestañas que no te importe compartir.
• La extensión no contacta con ningún otro servidor. Su desarrollador no recibe nada, y no hay analítica ni anuncios.

Necesita el puente, gratuito y de código abierto
Este complemento no hace nada por sí solo. Necesita el puente (un servidor MCP para Claude Code, Node.js 20+), que se instala desde la página del proyecto:
https://github.com/Mizar-Contasti/claude-bridge-for-firefox

Proyecto independiente de código abierto (MIT). No está afiliado a Anthropic ni cuenta con su respaldo. Claude y Claude Code son marcas de Anthropic.
```

## Screenshots (1280×800)

Upload in this order. Captions:

| File (`store/screenshots/en/`) | Caption EN | Caption ES (`store/screenshots/es/`) |
|---|---|---|
| `01-controlled-tab-light.png` | Pick what Claude can use. An orange frame shows while Claude is acting. | Elige qué puede usar Claude. Un marco naranja se ve mientras Claude actúa. |
| `02-states-light.png` | Always clear: paused, waiting, needs a token, connected. | Siempre claro: en pausa, esperando, falta el token, conectado. |
| `03-controlled-tab-dark.png` | Works with light and dark themes. | *(EN only)* |
| `04-states-dark.png` | The same states in the dark theme. | *(EN only)* |
| `05-settings.png` | Settings: connect to the local bridge and block extra sites. | `03-settings.png` — Ajustes: conecta con el puente local y bloquea más sitios. |
| `06-activity-log.png` | Every action Claude takes is logged. Blocked ones are flagged. | `04-activity-log.png` — Cada acción queda registrada; las bloqueadas se marcan. |

The demo page in the screenshots is a local test page created by `scripts/screenshots.mjs`; no real site or account is shown.

---

## Permission justifications

Paste into *Notes to reviewer* (it is also a good reference if a reviewer asks).

| Permission | Why it is needed |
|---|---|
| `tabs` | List the tabs inside the scope the user allowed, read their URL and title, open, switch, reload and close tabs when Claude asks, and keep the scope up to date when tabs open or close. URLs are also checked against the blocklist before any action. |
| `scripting` | Inject the extension's own `content.js` into an allowed tab, only when Claude acts on it, to read the page text/structure, click, type and scroll, and to draw the orange "Claude is using this tab" frame. No remote or dynamically built code is ever injected. |
| `storage` | Keep the settings (bridge token, port, profile name, extra blocked sites), the on/off state and chosen scope, and the local activity log, in `storage.local` on the user's computer. |
| `alarms` | Only while the switch is on: two 30-second alarms (offset by 15 s) keep the MV3 background page loaded so its WebSocket to the local bridge stays open, and reconnect it if Claude Code restarts. Both are cleared when the user pauses the extension. |
| Host permission `<all_urls>` | The user decides at run time which tab, window or all tabs Claude may use, so the extension cannot know the sites in advance. It is needed to inject `content.js` and to capture screenshots (`tabs.captureTab`) in those tabs. Non-http(s) pages, password managers, addons.mozilla.org and Firefox accounts are blocked in code (`blocklist.js`). If the user withholds this permission, the popup explains what will not work and offers to grant it. |
| `content_security_policy` with `connect-src ws://127.0.0.1:*` | The only network destination is the local bridge on loopback. A custom CSP is required because the default MV3 CSP's `upgrade-insecure-requests` would rewrite `ws://127.0.0.1` to `wss://`. |
| `data_collection_permissions`: `websiteContent`, `browsingActivity` (required) | Both are the add-on's single purpose: on request, page text, structure, form values and screenshots (`websiteContent`) and tab URLs and titles (`browsingActivity`) of the allowed tabs go to the local bridge on 127.0.0.1, and from there to Claude Code. They are required, not optional, because nothing works without them. The user's own clicks and keystrokes are not monitored, so `websiteActivity` is not declared. The add-on also tells the bridge its version, the profile name and the chosen scope, only to run the connection; there are no analytics. |

## Notes to reviewer

```
Claude Bridge lets the user's local Claude Code session (a command-line tool) drive tabs the user explicitly allows. It only talks to a companion bridge on ws://127.0.0.1 (open source, same repository), authenticated with a random token. Website content and browsing activity from the allowed tabs are passed to that bridge and declared in data_collection_permissions; Claude Code then sends them to the user's AI provider. The add-on itself contacts no remote servers: no analytics, no remote code, no minified or generated code: the files in the package are the source (there is no build step).

How to test
1. git clone https://github.com/Mizar-Contasti/claude-bridge-for-firefox && cd claude-bridge-for-firefox && npm install
2. npm run token   → prints the token (and creates ~/.config/claude-firefox/config.json)
3. Start the bridge with the MCP Inspector (no Claude account needed):
   npx @modelcontextprotocol/inspector node server/index.js
4. In Firefox: toolbar button → Settings → paste the token → Save changes.
5. Open any website, open the popup, keep "This tab" and turn the switch on.
6. In the Inspector, call tools such as status, get_page_text, read_page, click, screenshot. While they run, the tab shows an orange frame (it fades 4 s after the last action).
   Try navigate to about:addons or a password field with type: both are refused.
7. Open the Activity log from the popup to see every action.

The repository also has an automated end-to-end test (npm run test:e2e) that runs a throwaway Firefox profile.

Permissions: see the table in store/LISTING.md in the repository (tabs, scripting, storage, alarms, <all_urls> — the user chooses tabs at run time).
"Claude" and "Claude Code" are used only to say what the add-on works with; the listing and the add-on state that it is an independent project, not affiliated with Anthropic.
```

## Source code submission

**Not needed.** When AMO asks *"Do you need to submit source code?"*, answer **No**: there is no transpiler, bundler, minifier or code generator. The `_locales/*/messages.json` files are plain JSON written by `scripts/locales.mjs` from a readable table, and the PNG icons are drawn by `scripts/make-icons.py`; both scripts are in the public repository for reference.
