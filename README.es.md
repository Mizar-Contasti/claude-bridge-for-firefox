# Claude Bridge for Firefox

[English](README.md)

Una extensión de Firefox y un pequeño servidor [MCP](https://modelcontextprotocol.io) local para que **Claude Code** use las pestañas de Firefox que *tú* elijas: abrir páginas, leerlas, hacer clic, escribir y tomar capturas.

> **Proyecto independiente.** No está afiliado a Anthropic ni cuenta con su respaldo. Claude y Claude Code son marcas de Anthropic. Licencia MIT.

```
Claude Code ──stdio──▶ server/index.js (MCP) ──WebSocket 127.0.0.1 + token──▶ extensión ──▶ las pestañas que permitiste
```

![El popup sobre una pestaña que Claude está usando](store/screenshots/es/01-controlled-tab-light.png)

## Lo principal

- **Tú eliges el ámbito**: esta pestaña, esta ventana o todas. Claude no ve nada más, ni siquiera en la lista de pestañas.
- **Siempre se ve**: mientras Claude actúa en una pestaña, esta muestra un marco naranja y la etiqueta «Claude está usando esta pestaña» (desaparecen unos segundos después de la última acción); el icono de la barra está naranja siempre que el interruptor esté activo.
- **Un interruptor** lo pausa todo.
- **Siempre fuera de su alcance**: campos de contraseña, códigos de un solo uso, datos de tarjeta, gestores de contraseñas (sus páginas de extensión y sus bóvedas web), las páginas internas de Firefox y los archivos locales.
- **Solo local**: el puente escucha en `127.0.0.1` y exige un token aleatorio. La extensión no contacta con ningún otro servidor ni tiene analítica; después, Claude Code envía lo que lee a su proveedor de IA. Consulta [PRIVACY.md](PRIVACY.md).
- **Todo queda registrado**: en la extensión (últimas 500 acciones por perfil) y en el puente, en `~/.local/state/claude-firefox/acciones.log`.
- Interfaz en inglés y español, con tema claro y oscuro.

## Instalación

Necesitas Firefox 142 o posterior, Node.js 20 o posterior y [Claude Code](https://docs.claude.com/en/docs/claude-code).

### 1. El puente (servidor MCP)

```bash
git clone https://github.com/Mizar-Contasti/claude-bridge-for-firefox.git
cd claude-bridge-for-firefox
npm install --omit=dev
claude mcp add --scope user firefox -- node "$PWD/server/index.js"
npm run token          # crea el token la primera vez y lo muestra
```

Claude Code inicia el puente por su cuenta. Si tienes varias sesiones abiertas, la primera ocupa el puerto y las demás se conectan a través de ella.

El token y el puerto se guardan en `~/.config/claude-firefox/config.json` (permisos `0600`).

### 2. La extensión

Instala **Claude Bridge for Firefox** desde [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/claude-bridge-for-firefox/) y después:

1. Pulsa el icono del puente en la barra → **Ajustes**.
2. Pega el token que muestra `npm run token` y pulsa **Guardar cambios**. Si usas varios perfiles, ponle un nombre a cada uno.
3. Si el popup dice *El acceso a sitios web está desactivado*, pulsa **Permitir acceso a sitios**.

### 3. Úsala

1. Ve a la pestaña que quieres que use Claude.
2. Abre el popup, elige **Esta pestaña**, **Esta ventana** o **Todas** y activa el interruptor.
3. Pídele algo a Claude Code, por ejemplo: *«Abre example.com en Firefox, dime qué dice y haz una captura»*.
4. Cuando termines, apaga el interruptor.

## Herramientas MCP

| Herramienta | Qué hace |
|---|---|
| `status` | Perfiles de Firefox conectados, si el interruptor está activo y el ámbito permitido |
| `tabs_list`, `tab_open`, `tab_close`, `tab_select` | Gestiona pestañas, siempre dentro del ámbito |
| `navigate` | Va a una URL, o `"back"` / `"forward"` |
| `reload` | Recarga la pestaña |
| `get_page_text` | Texto visible de la página (nunca el valor de los campos) |
| `read_page` | Árbol de accesibilidad simplificado con referencias `ref_N` |
| `find` | Busca elementos por texto, etiqueta o enlace |
| `click` | Clic por `ref_N`, selector CSS o `x,y` |
| `type` | Escribe en un campo o elige una opción de un `<select>` |
| `press_key` | Enter, Escape, Tab, flechas… |
| `scroll` | Desplaza la página o lleva un elemento a la vista |
| `screenshot` | PNG de la parte visible (`save_to` también lo guarda en disco) |
| `wait` | Espera unos segundos |
| `action_log` | Últimas acciones registradas por el puente |

## Seguridad

Firefox tiene tus sesiones reales abiertas, así que estas reglas están en el código y las cubre `scripts/test-e2e.mjs`:

- **Solo loopback.** El puente escucha en `127.0.0.1`, nunca en `0.0.0.0`. Rechaza conexiones con `Origin` http(s) (páginas web) y cabeceras `Host` distintas de `127.0.0.1`/`localhost` (*DNS rebinding*).
- **Token.** Aleatorio, se crea la primera vez y se exige en cada conexión (si no, se cierra con el código 4401).
- **Conexión estable.** Firefox descarga la página de fondo MV3 tras 30 s sin eventos, lo que cortaría la conexión. Con el interruptor activo, dos alarmas de 30 s desfasadas 15 s la mantienen cargada; se borran al pausar.
- **El ámbito lo elige el usuario.** El ámbito de pestaña incluye también las que abre Claude o las que se abren desde una pestaña permitida. Al reiniciar Firefox se borran los ámbitos de pestaña y ventana y hay que volver a elegir; nunca se amplía sin avisar.
- **Los campos sensibles no se tocan**: `type=password`, valores de `autocomplete` de contraseñas, códigos de un solo uso y tarjetas, y campos cuyo nombre parece de contraseña o PIN. `read_page` los marca como protegidos sin mostrar su valor.
- **Páginas bloqueadas**: todo lo que no sea `http`/`https` (`about:`, `moz-extension:`, `file:`, `view-source:`, `data:`…), addons.mozilla.org, la cuenta de Firefox y las bóvedas web de los principales gestores de contraseñas (ver `extension/blocklist.js`). En Ajustes puedes añadir más dominios.
- **Visible y con interruptor**: marco y etiqueta naranjas en una pestaña solo mientras Claude actúa en ella (se apagan 4 s después de la última acción), y un interruptor para pausar.

Claude no maneja tus contraseñas, no exporta ni importa credenciales y no aprueba por ti la instalación de extensiones.

## Limitaciones conocidas

- Los clics y las teclas son eventos sintéticos (`isTrusted = false`): la mayoría de los sitios los aceptan; algunos botones antibot o de pago no, y no disparan atajos del navegador.
- No entra en iframes de otros dominios.
- Los `ref_N` caducan cuando cambia la página; hay que volver a llamar a `read_page` o `find`.
- `screenshot` captura solo la parte visible de la pestaña.

## Desarrollo

```bash
npm install
npm run lint:ext                 # web-ext lint
npm run test:e2e                 # prueba de punta a punta en un Firefox headless desechable
npm run screenshots              # capturas de la interfaz (claro y oscuro) en dist/screens
npm run build:ext                # .zip para addons.mozilla.org en dist/
```

- Para cargarla de forma temporal: `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal…* → `extension/manifest.json`. Cargada desde la carpeta del proyecto, la extensión lee el token de `extension/local-token.json`, que el puente deja ahí (permisos `0600`); ese archivo no se incluye al empaquetar.
- Los textos de la interfaz están en `scripts/locales.mjs` (inglés y español lado a lado). Tras editarlos, ejecuta `node scripts/locales.mjs` para regenerar `extension/_locales/*/messages.json`.
- Los iconos los dibuja `scripts/make-icons.py` y las imágenes de la tienda `scripts/store-images.py`.
- No hay paso de compilación: lo que hay en `extension/` es exactamente lo que se publica.
- La prueba de punta a punta está pensada para el Firefox snap de Ubuntu: necesita `firefox` en el `PATH` y crea su perfil temporal en `~/snap/firefox/common/`.

## Licencia

[MIT](LICENSE)
