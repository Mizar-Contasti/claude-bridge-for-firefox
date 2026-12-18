# Cómo publicar Claude Bridge for Firefox en addons.mozilla.org (AMO)

Guía para quien tiene la cuenta de desarrollador. Las claves de API y la contraseña de AMO son tuyas: no las pegues en ningún chat ni archivo del repositorio.

## 0. Antes de empezar

- **El repositorio público debe existir primero.** La ficha, los Ajustes de la extensión (`homepage_url`) y la política de privacidad enlazan a
  `https://github.com/Mizar-Contasti/claude-bridge-for-firefox`. Si eliges otro nombre de repositorio, cámbialo en
  `extension/manifest.json` (`homepage_url`), `README.md`, `README.es.md`, `PRIVACY.md`, `store/LISTING.md` y `package.json`, y vuelve a generar el `.zip`.
- El identificador de la extensión es `claude-bridge-for-firefox@mizar-contasti.github.io`. Es nuevo: si antes cargaste la versión
  personal (`claude-firefox-bridge@personal.local`), quítala de `about:debugging` para no tener dos.

## 1. Comprobar y empaquetar

```bash
cd ~/Proyectos/claude-linux/firefox
npm run lint:ext        # debe decir: errors 0, warnings 0, notices 0
npm run test:e2e        # debe decir: 32/32 comprobaciones correctas
npm run build:ext       # crea dist/claude-bridge-for-firefox-0.2.0.zip
```

## 2. Primer envío (por la web, recomendado para la versión listada)

1. Entra en <https://addons.mozilla.org/developers/> con tu cuenta y pulsa **Submit a New Add-on**.
2. **How to Distribute this Version:** elige **On this site** (pública, listada). Continúa.
3. **Upload Version:** sube `dist/claude-bridge-for-firefox-0.2.0.zip`.
   - **Compatible platforms:** marca solo **Firefox** (escritorio). No marques Android: no está probada allí.
   - Espera a que termine la validación automática (debe salir sin errores).
4. **Source code:** a la pregunta *"Do you need to submit source code?"* responde **No**. No hay compilación, minificación ni código generado.
5. **Describe Add-on:** copia los textos en inglés de [`store/LISTING.md`](LISTING.md):
   - Name, Add-on URL (`claude-bridge-for-firefox`), Summary, Description.
   - Categories: **Web Development** y **Tabs**.
   - Support website: la página de *issues* del repositorio. Support email: el que quieras (opcional).
   - License: **MIT License**.
   - Privacy policy: marca que tiene política y pega la parte en inglés de [`PRIVACY.md`](../PRIVACY.md).
   - **Notes to Reviewer:** pega el bloque *Notes to reviewer* de `LISTING.md` y debajo la tabla *Permission justifications*.
6. Pulsa **Submit Version**. La versión queda *Awaiting Review*. Firmar es automático, pero las versiones listadas pueden pasar además por una revisión humana: puede tardar de horas a varios días. AMO te escribe por correo.

## 3. Completar la ficha (mientras espera la revisión)

En **Manage My Submissions** → la extensión → **Edit Product Page**:

1. **Images → Screenshots:** sube las de `store/screenshots/en/` en orden (01 → 06) con los pies de foto de `LISTING.md`.
2. Cambia el idioma de la página de edición a **Español** (selector arriba a la derecha) y completa:
   Summary, Description y Privacy policy en español (están en `LISTING.md` y `PRIVACY.md`); las capturas de `store/screenshots/es/`.
3. **Tags:** `automation`, `ai`, `mcp`, `developer tools`, `claude`.
4. El icono lo toma AMO del manifiesto (`icons/on-128.png`). Si te pide uno aparte, usa `extension/icons/on-128.png`.

## 4. Instalarla en tus 5 perfiles

Cuando AMO la apruebe:

1. En cada perfil, abre la página de la extensión en AMO y pulsa **Add to Firefox**.
2. Quita la versión temporal de `about:debugging` si la tenías.
3. Botón de la extensión → **Ajustes** → pega el token (`npm run token`) → **Guardar cambios**. La versión de AMO no lee `local-token.json`, así que el token se pega a mano una vez por perfil.
4. Pon un nombre a cada perfil (por ejemplo «Personal» o «Trabajo»).

## 5. Versiones siguientes

1. Sube el número de versión en `extension/manifest.json`, `package.json` y `server/index.js` (`VERSION`).
2. `npm run lint:ext && npm run test:e2e && npm run build:ext`
3. Envíala de una de estas dos formas:
   - **Web:** en tu extensión en AMO → **Upload New Version** → el `.zip` nuevo.
   - **Terminal**, con tus claves de API (créalas en <https://addons.mozilla.org/developers/addon/api/key/>; no las guardes en el repositorio):

     ```bash
     WEB_EXT_API_KEY='tu-jwt-issuer' WEB_EXT_API_SECRET='tu-jwt-secret' npm run sign:listed
     ```

     `sign:listed` envía la versión a la ficha pública ya existente. La primera versión listada es mejor enviarla por la web (paso 2), porque por terminal exige además un archivo `--amo-metadata` con la categoría y el resumen.

## Si quieres además un .xpi firmado sin publicar

`npm run sign:unlisted` (mismas variables de entorno) firma una versión **no listada** y deja el `.xpi` en `dist/`. Para el uso público no hace falta.
