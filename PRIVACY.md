# Privacy policy — Claude Bridge for Firefox

*Last updated: 17 December 2026* · [Español](#política-de-privacidad)

**Claude Bridge for Firefox collects no data.** It has no analytics, no telemetry, no ads and no accounts, and it never contacts any server on the internet.

## What it stores, and where

Everything stays in your Firefox profile (`browser.storage.local`) on your computer:

- the bridge token and port you enter in Settings;
- the profile name you choose and your extra blocked sites;
- whether the extension is on, and which tab, window or all tabs you allowed;
- the activity log: the last 500 actions Claude requested in this profile (action name, its parameters such as the URL or typed text, and the result).

You can clear the activity log at any time from the log page. Removing the extension deletes all of it.

## What it sends, and to whom

The extension talks only to the local bridge at `ws://127.0.0.1` (your own computer), and only while you have it switched on. The bridge is a separate open-source program that you install yourself and that Claude Code starts. Through it, the extension passes to Claude Code the content Claude asks for **from the tabs you allowed**: page text, a simplified page structure, screenshots and the results of clicks and typing.

What Claude Code then does with that content is governed by Claude Code and by your agreement with its provider, not by this extension. This extension is an independent project and is not affiliated with Anthropic.

## What it never does

- It never reads or types into password fields, one-time-code fields or payment card fields.
- It never opens Firefox's own pages, other extensions' pages (including password managers), local files, or the web vaults of password managers.
- It never sends anything to a remote server, and it never loads remote code.

## Contact

Questions and issues: <https://github.com/Mizar-Contasti/claude-bridge-for-firefox/issues>

---

# Política de privacidad

*Última actualización: 17 de diciembre de 2026*

**Claude Bridge for Firefox no recoge ningún dato.** No tiene analítica, telemetría, anuncios ni cuentas, y nunca contacta con ningún servidor de internet.

## Qué guarda y dónde

Todo se queda en tu perfil de Firefox (`browser.storage.local`), en tu equipo:

- el token y el puerto del puente que escribes en Ajustes;
- el nombre de perfil que elijas y tus sitios bloqueados extra;
- si la extensión está activa y qué pestaña, ventana o pestañas permitiste;
- el registro de actividad: las últimas 500 acciones que Claude pidió en este perfil (nombre de la acción, sus parámetros, como la URL o el texto escrito, y el resultado).

Puedes vaciar el registro cuando quieras desde su página. Al quitar la extensión se borra todo.

## Qué envía y a quién

La extensión solo habla con el puente local en `ws://127.0.0.1` (tu propio equipo), y solo mientras la tengas activada. El puente es un programa aparte, de código abierto, que instalas tú y que inicia Claude Code. A través de él, la extensión le pasa a Claude Code el contenido que Claude pide **de las pestañas que permitiste**: el texto de la página, una estructura simplificada, capturas y el resultado de clics y escritura.

Lo que Claude Code haga después con ese contenido se rige por Claude Code y por tu acuerdo con su proveedor, no por esta extensión. Esta extensión es un proyecto independiente y no está afiliada a Anthropic.

## Lo que nunca hace

- Nunca lee ni escribe en campos de contraseña, de códigos de un solo uso ni de tarjetas de pago.
- Nunca abre las páginas internas de Firefox, las de otras extensiones (incluidos los gestores de contraseñas), archivos locales ni las bóvedas web de gestores de contraseñas.
- Nunca envía nada a un servidor remoto ni carga código remoto.

## Contacto

Preguntas e incidencias: <https://github.com/Mizar-Contasti/claude-bridge-for-firefox/issues>
