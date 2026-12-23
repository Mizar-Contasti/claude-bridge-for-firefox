# Cómo publicar Claude Bridge for Firefox en addons.mozilla.org (AMO)

Guía para quien tiene la cuenta de desarrollador. Las claves de API y la contraseña de AMO son tuyas: no las pegues en ningún chat ni archivo del repositorio.

## 0. Situación y qué ficha usar

- La **0.2.0** se envió como **On your own** (no listada) y Mozilla la firmó el 21-dic-2026. No aparece en la tienda.
- La **0.2.1** es la primera versión **listada** (pública). Cambia el número de versión, la declaración de datos, los textos de privacidad y que Claude ya no ve la dirección completa ni el título de los sitios bloqueados.
- **Se usa la misma ficha** (Addon 3177939, en el panel `b038958f8f7443dc88c9`). **No crees una nueva**: el identificador
  `claude-bridge-for-firefox@mizar-contasti.github.io` ya está registrado en ella. AMO guarda el canal por versión, no por ficha.
- No se puede reutilizar el número 0.2.0: AMO rechaza un número ya subido, aunque fuera en el otro canal.
- **No pulses «Delete Add-on»**: borraría la ficha y el identificador quedaría inservible para siempre.
- El repositorio <https://github.com/Mizar-Contasti/claude-bridge-for-firefox> ya es público y la ficha enlaza a él.

### Declaración de datos

El manifiesto declara dos tipos obligatorios, `websiteContent` y `browsingActivity`: para Mozilla, pasar datos a un programa local cuenta como
transmitirlos. Firefox los muestra al instalar y hay que aceptarlos. Si AMO o un revisor pregunta por los datos, la respuesta es:

- **Sí** transmite datos: contenido de los sitios y actividad de navegación de las pestañas que el usuario permite.
- **A quién:** solo al puente local en 127.0.0.1. Después, Claude Code los envía a su proveedor de IA.
- **Para qué:** es la función de la extensión. Nada va al desarrollador; sin analítica, anuncios ni venta de datos.

Fuentes: <https://extensionworkshop.com/documentation/publish/add-on-policies/> y
<https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/>.

## 1. Comprobar y empaquetar

```bash
cd ~/Proyectos/claude-linux/firefox
npm run lint:ext        # errors 0, warnings 0, notices 0
npm run test:e2e        # todas las comprobaciones correctas
npm run build:ext       # crea dist/claude-bridge-for-firefox-0.2.1.zip
```

## 2. Enviar la 0.2.1 como listada (por la web)

1. Con tu sesión iniciada en AMO, abre directamente:
   <https://addons.mozilla.org/en-US/developers/addon/b038958f8f7443dc88c9/versions/submit/distribution?channel=listed>
   - Si entras por el botón **Upload a New Version**, AMO repite el canal de la última versión (**On your own**) sin preguntar.
     Pulsa **Change**, junto a ese texto, para llegar a la misma página.
2. Elige **On this site** → **Continue**. Antes de subir nada, comprueba que la página siguiente dice **On this site**.
3. **Select a file…** → `dist/claude-bridge-for-firefox-0.2.1.zip`. Espera a la validación, deja marcado solo **Firefox** (no Android) → **Continue**.
4. **Describe Add-on** (sale porque es la primera versión listada). Copia los textos en inglés de [`store/LISTING.md`](LISTING.md):
   - **Name:** `Claude Bridge for Firefox`. **Add-on URL:** cambia el código por `claude-bridge-for-firefox`.
   - **Summary** y **Description**.
   - **Categories:** **Web Development** y **Tabs** (se permiten dos como máximo).
   - **Support website:** la página de *issues* del repositorio. **Support email:** opcional; sería público.
   - **License:** **MIT License**.
   - **Privacy policy:** marca la casilla (**obligatorio**, porque se transmiten datos) y pega la parte en inglés de [`PRIVACY.md`](../PRIVACY.md).
   - **Notes to Reviewer:** el bloque *Notes to reviewer* de `LISTING.md` y debajo la tabla *Permission justifications*.
5. **Source code:** responde **No** y envía.
6. En **Manage Status & Versions** debe aparecer la 0.2.1 con la etiqueta de listada. Las versiones listadas pueden pasar por revisión humana:
   puede tardar días, y AMO avisaba el 21-dic de retrasos por las fiestas. El resultado llega por correo.

## 3. Completar la ficha (mientras espera la revisión)

En <https://addons.mozilla.org/en-US/developers/addon/> → la extensión → **Edit Product Page**:

1. **Images → Screenshots:** sube las de `store/screenshots/en/` en orden (01 → 06) con los pies de foto de `LISTING.md`.
2. Cambia el idioma de la página de edición a **Español** (selector arriba a la derecha) y completa:
   Summary, Description y Privacy policy en español (están en `LISTING.md` y `PRIVACY.md`); las capturas de `store/screenshots/es/`.
3. **Tags:** `automation`, `ai`, `mcp`, `developer tools`, `claude`.
4. El icono lo toma AMO del manifiesto (`icons/on-128.png`). Si te pide uno aparte, usa `extension/icons/on-128.png`.

## 4. Instalarla en tus perfiles

- **Perfil principal:** ya tiene la 0.2.0 firmada. Como no lleva `update_url`, Firefox busca actualizaciones en AMO y debería pasar a la
  versión pública cuando se apruebe. Firefox te pedirá aceptar los dos tipos de datos nuevos; hasta entonces puede quedarse en la 0.2.0. Para no esperar: `about:addons` → rueda → **Check for Updates**.
- **Otros perfiles:** abre la página de la extensión en AMO → **Add to Firefox** → **Ajustes** → pega el token (`npm run token`) → **Guardar cambios**.
  Pon un nombre a cada perfil (por ejemplo «Personal» o «Trabajo»).

## 5. Versiones siguientes

1. Sube el número de versión en `extension/manifest.json`, `package.json` y `server/index.js` (`VERSION`).
2. `npm run lint:ext && npm run test:e2e && npm run build:ext`
3. Envíala de una de estas dos formas:
   - **Web:** en tu extensión en AMO → **Upload a New Version** → comprueba que dice **On this site** → el `.zip` nuevo.
   - **Terminal**, con tus claves de API (créalas en <https://addons.mozilla.org/developers/addon/api/key/>; no las guardes en el repositorio):

     ```bash
     WEB_EXT_API_KEY='tu-jwt-issuer' WEB_EXT_API_SECRET='tu-jwt-secret' npm run sign:listed
     ```

     `sign:listed` envía la versión a la ficha pública ya existente. La primera versión listada es mejor enviarla por la web (paso 2), porque por terminal exige además un archivo `--amo-metadata` con la categoría y el resumen.

## Si quieres además un .xpi firmado sin publicar

`npm run sign:unlisted` (mismas variables de entorno) firma una versión **no listada** y deja el `.xpi` en `dist/`. Para el uso público no hace falta.
