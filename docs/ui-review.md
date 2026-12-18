# UI review — popup, Settings and Activity log (v0.1 → v0.2)

Done with the `design-critique`, `ux-copy` and `accessibility-review` checklists, on screenshots taken by
`scripts/screenshots.mjs` in a throwaway Firefox profile (light and dark, English and Spanish).

## Findings in v0.1 and what changed

| # | Finding (v0.1) | Severity | Change in v0.2 |
|---|---|---|---|
| 1 | The popup had only an on/off switch. Turning it on gave Claude **all tabs**; the copy said "any tab". The background page supported tab/window scopes but the UI never offered them. | 🔴 Critical (safety) | Segmented control **This tab / This window / All tabs**, default *This tab*, remembered per profile, with a one-line explanation and the number of tabs in scope. |
| 2 | After a Firefox restart a lost tab/window scope silently became "all tabs" (`scope \|\| {kind:"all"}`). | 🔴 Critical (safety) | A missing scope now means "nothing allowed". The popup shows *Choose what Claude can use* with a **Use this tab** button and the toolbar badge shows `!`. |
| 3 | Error states (no token, token rejected, no bridge) had text only, no way forward. | 🟡 Moderate | Status card with title + explanation + action: **Open Settings**, **Setup guide**, **Use this tab**. |
| 4 | Status was a grey/red/orange strip; easy to miss. Toolbar badge said `ON`/`…` only. | 🟡 Moderate | Tone-coded card with a dot (grey paused, amber waiting, red needs attention, orange connected), icon tile turns orange, badge `!`/`…`. |
| 5 | Orange links on white: 3.2:1 (fails WCAG 1.4.3). Indicator tag white on `#d97706`: 3.2:1. | 🟡 Moderate (a11y) | Orange-700 `#c2410c` (5.2:1) in light, orange-400 `#fb923c` (7.6:1) in dark; indicator tag on `#c2410c`. All text pairs checked ≥ 4.5:1 in both themes. |
| 6 | Switch had no accessible name and no focus ring (hidden checkbox). Links with `href="#"` acting as buttons. Status changes not announced. | 🟡 Moderate (a11y) | `role="switch"` + `aria-label`, visible `:focus-visible` rings everywhere, real `<button>`s, `aria-live` status that only updates when the text changes, radios in a `<fieldset>` with a `<legend>`. |
| 7 | Settings showed a path that exists only on the author's machine; token in plain text; no validation. | 🟡 Moderate | Three numbered setup steps with a link to the guide; token hidden with Show/Hide (`aria-pressed`); port validated with an inline error; live connection pill; one primary **Save changes**. |
| 8 | Activity log: raw JSON, 2-line timestamps, no empty state, user actions mixed with Claude's, `ok` / red text only. | 🟢 Minor | Human action names (+ method in mono), key/value details, date separators, badges *Done / Blocked / Failed* with the reason, filter *Blocked or failed*, empty states, `confirm()` that says it can't be undone. |
| 9 | Spanish-only UI and Claude-facing messages. | 🟢 Minor (AMO) | `_locales/en` (default) + `_locales/es`; messages returned to Claude are in English. |
| 10 | Icons were a generic badge; the name read like an official Claude product. | 🟢 Minor (AMO/trademark) | Own icon (a suspension bridge on an orange/grey tile) and the name *Claude Bridge for Firefox* (Mozilla allows "… for Firefox" only at the end), with an "independent project, not affiliated with Anthropic" notice in the description, Settings and README. |
| 11 | The orange frame stayed on every tab in scope for as long as the switch was on, even when Claude was idle. | 🟡 Moderate (requested by the user) | The frame and badge show only while Claude acts on that tab and turn off 4 s after the last action (navigation started by Claude keeps it on). Covered by 4 e2e checks. |
| 12 | (Found while testing, not UI) Firefox unloaded the idle MV3 background page after 30 s (close code 1001); the single 30 s keep-alive alarm raced it, so the connection dropped and came back ~30 s later. | 🟡 Moderate | Two 30 s alarms offset by 15 s while the switch is on (respects Firefox's 30 s alarm minimum). The 70 s idle e2e check passes again. |

## Contrast (WCAG 2.1 AA)

Checked with the WCAG relative-luminance formula for every text/background pair in `ui.css`:
light theme 4.55–16.7:1, dark theme 5.36–15.6:1 for text; switch tracks and focus rings ≥ 4.8:1 (non-text, needs 3:1).

## Not covered

- No test with a real screen reader (Orca) yet; semantics were checked in code only.
- Popup at 200 % zoom not checked (the popup width is fixed by Firefox).
