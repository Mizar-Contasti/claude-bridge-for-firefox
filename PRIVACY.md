# Privacy policy — Claude Bridge for Firefox

*Last updated: 22 December 2026* · [Español](#política-de-privacidad)

**Claude Bridge for Firefox passes data from the tabs you allow to Claude Code, through a program on your own computer.** That is its only purpose. The extension contacts no server on the internet, its developer receives none of your data, and it has no analytics, telemetry, ads or accounts.

## What it stores, and where

Everything stays in your Firefox profile (`browser.storage.local`) on your computer:

- the bridge token and port you enter in Settings;
- the profile name you choose and your extra blocked sites;
- whether the extension is on, and which tab, window or all tabs you allowed;
- the activity log: the last 500 actions Claude requested in this profile (action name, its parameters such as the URL or typed text, and the result).

You can clear the activity log at any time from the log page. Removing the extension deletes all of it.

## What it sends, and to whom

The extension talks only to the local bridge at `ws://127.0.0.1` (your own computer), and only while you have it switched on. The bridge is a separate open-source program that you install yourself and that Claude Code starts. When Claude asks, the extension passes this to Claude Code **from the tabs you allowed**. Firefox shows both types when you install it:

- **Website content:** page text, a simplified page structure (including values in ordinary form fields), screenshots and the results of clicks and typing. This can include personal information if the page shows it, such as messages or account details.
- **Browsing activity:** the addresses and titles of those tabs.

To run the connection, it also gives the bridge your token, the profile name you chose, the extension version, and whether it is on and for which tabs.

### What happens next

- **The bridge** keeps a log on your computer, in `~/.local/state/claude-firefox/acciones.log`, of the actions requested and their parameters, such as addresses or the start of the text Claude typed. Removing the extension does not delete it; you can delete that file yourself.
- **Claude Code** sends the content it reads to its AI provider (Anthropic, or another one you have set up) and may keep it in your conversation history. That is governed by Claude Code's settings and your agreement with that provider, not by this extension.

You can stop all of this at any time with the switch, or by removing the extension. This extension is an independent project and is not affiliated with Anthropic.

## What it never does

- It never reads or types into password fields, one-time-code fields or payment card fields.
- It never opens Firefox's own pages, other extensions' pages (including password managers), local files, or the web vaults of password managers.
- The extension itself never contacts a remote server, and it never loads remote code.
- It never sells your data, and it does not record your own clicks or typing.

## Contact

Questions and issues: <https://github.com/Mizar-Contasti/claude-bridge-for-firefox/issues>

---

# Política de privacidad

*Última actualización: 22 de diciembre de 2026*

**Claude Bridge for Firefox pasa datos de las pestañas que permitas a Claude Code, mediante un programa en tu propio equipo.** Es su única función. La extensión no contacta con ningún servidor de internet, su desarrollador no recibe ningún dato tuyo, y no tiene analítica, telemetría, anuncios ni cuentas.

## Qué guarda y dónde

Todo se queda en tu perfil de Firefox (`browser.storage.local`), en tu equipo:

- el token y el puerto del puente que escribes en Ajustes;
- el nombre de perfil que elijas y tus sitios bloqueados extra;
- si la extensión está activa y qué pestaña, ventana o pestañas permitiste;
- el registro de actividad: las últimas 500 acciones que Claude pidió en este perfil (nombre de la acción, sus parámetros, como la URL o el texto escrito, y el resultado).

Puedes vaciar el registro cuando quieras desde su página. Al quitar la extensión se borra todo.

## Qué envía y a quién

La extensión solo habla con el puente local en `ws://127.0.0.1` (tu propio equipo), y solo mientras la tengas activada. El puente es un programa aparte, de código abierto, que instalas tú y que inicia Claude Code. Cuando Claude lo pide, la extensión le pasa a Claude Code lo siguiente **de las pestañas que permitiste**. Firefox muestra los dos tipos al instalarla:

- **Contenido de los sitios:** el texto de la página, una estructura simplificada (con los valores de los campos de formulario normales), capturas y el resultado de clics y escritura. Puede incluir información personal si la página la muestra, como mensajes o datos de una cuenta.
- **Actividad de navegación:** las direcciones y los títulos de esas pestañas.

Para que la conexión funcione, también le da al puente tu token, el nombre de perfil que elegiste, la versión de la extensión, y si está activa y para qué pestañas.

### Qué pasa después

- **El puente** guarda en tu equipo, en `~/.local/state/claude-firefox/acciones.log`, un registro de las acciones pedidas y sus parámetros, como las direcciones o el principio del texto que Claude escribió. Al quitar la extensión no se borra; puedes borrar ese archivo tú.
- **Claude Code** envía el contenido que lee a su proveedor de IA (Anthropic, u otro que hayas configurado) y puede guardarlo en el historial de tu conversación. Eso se rige por los ajustes de Claude Code y por tu acuerdo con ese proveedor, no por esta extensión.

Puedes detenerlo todo en cualquier momento con el interruptor o quitando la extensión. Esta extensión es un proyecto independiente y no está afiliada a Anthropic.

## Lo que nunca hace

- Nunca lee ni escribe en campos de contraseña, de códigos de un solo uso ni de tarjetas de pago.
- Nunca abre las páginas internas de Firefox, las de otras extensiones (incluidos los gestores de contraseñas), archivos locales ni las bóvedas web de gestores de contraseñas.
- La extensión nunca contacta por sí misma con un servidor remoto ni carga código remoto.
- Nunca vende tus datos ni registra tus propios clics o lo que escribes.

## Contacto

Preguntas e incidencias: <https://github.com/Mizar-Contasti/claude-bridge-for-firefox/issues>
