// Source of truth for the UI strings. Writes extension/_locales/{en,es}/messages.json.
// Usage: node scripts/locales.mjs   (run after editing the table below)
import fs from "node:fs";
import path from "node:path";

const T = {
  // ---------------------------------------------------------------- manifest
  extName: ["Claude Bridge for Firefox", "Claude Bridge for Firefox"],
  extShortName: ["Claude Bridge", "Claude Bridge"],
  extDescription: [
    "Let Claude Code use the Firefox tabs you choose, via a bridge on your own computer. Independent project, not made by Anthropic.",
    "Deja que Claude Code use las pestañas que elijas, con un puente en tu propio equipo. Proyecto independiente, no es de Anthropic.",
  ],

  // ---------------------------------------------------------------- toolbar button
  actionTitleOff: ["Claude Bridge: paused", "Claude Bridge: en pausa"],
  actionTitleOn: ["Claude Bridge: Claude is connected", "Claude Bridge: Claude está conectado"],
  actionTitleWaiting: ["Claude Bridge: on, waiting for Claude Code", "Claude Bridge: activo, esperando a Claude Code"],
  actionTitleProblem: ["Claude Bridge: needs your attention", "Claude Bridge: necesita tu atención"],

  // ---------------------------------------------------------------- in-page indicator
  indicatorLabel: ["Claude is using this tab", "Claude está usando esta pestaña"],

  // ---------------------------------------------------------------- popup
  popupTitle: ["Claude Bridge", "Claude Bridge"],
  popupSubtitle: ["for Claude Code", "para Claude Code"],
  toggleLabel: ["Let Claude use Firefox", "Dejar que Claude use Firefox"],
  stateOffTitle: ["Paused", "En pausa"],
  stateOffBody: ["Claude can’t see or do anything in Firefox. Turn it on when you need it.", "Claude no puede ver ni hacer nada en Firefox. Actívalo cuando lo necesites."],
  stateConnectedTitle: ["Connected", "Conectado"],
  stateConnectedBody: ["Claude can act in the tabs you allow. They show an orange frame while it works.", "Claude puede actuar en las pestañas que permitas. Llevan un marco naranja mientras trabaja."],
  stateConnectingTitle: ["Connecting…", "Conectando…"],
  stateConnectingBody: ["Looking for the bridge on this computer.", "Buscando el puente en este equipo."],
  stateNoBridgeTitle: ["Waiting for Claude Code", "Esperando a Claude Code"],
  stateNoBridgeBody: ["The bridge starts with Claude Code. Open Claude Code and this connects by itself.", "El puente se inicia con Claude Code. Abre Claude Code y esto se conectará solo."],
  stateNoTokenTitle: ["Add your bridge token", "Falta el token del puente"],
  stateNoTokenBody: ["Firefox needs the token from the bridge before it can connect.", "Firefox necesita el token del puente para poder conectarse."],
  stateAuthFailedTitle: ["Token not accepted", "Token no aceptado"],
  stateAuthFailedBody: ["The bridge rejected this token. Copy it again and paste it in Settings.", "El puente rechazó este token. Cópialo otra vez y pégalo en Ajustes."],
  stateNoScopeTitle: ["Choose what Claude can use", "Elige qué puede usar Claude"],
  stateNoScopeBody: ["The tab or window you picked before is closed.", "La pestaña o ventana que elegiste antes ya está cerrada."],
  actionOpenSettings: ["Open Settings", "Abrir Ajustes"],
  actionSetupGuide: ["Setup guide", "Guía de instalación"],
  actionUseThisTab: ["Use this tab", "Usar esta pestaña"],
  scopeLegend: ["Claude can use", "Claude puede usar"],
  scopeTab: ["This tab", "Esta pestaña"],
  scopeWindow: ["This window", "Esta ventana"],
  scopeAll: ["All tabs", "Todas"],
  scopeTabHint: ["Only this tab, plus tabs Claude opens from it.", "Solo esta pestaña y las que Claude abra desde ella."],
  scopeWindowHint: ["Every tab in this window, including new ones.", "Todas las pestañas de esta ventana, también las nuevas."],
  scopeAllHint: ["Every tab in every window of this profile.", "Todas las pestañas de todas las ventanas de este perfil."],
  scopeCount: ["Tabs Claude can use: $1", "Pestañas que Claude puede usar: $1"],
  scopeProtectedTab: ["This page is protected, so Claude can’t use it. Open a normal website first.", "Esta página está protegida y Claude no puede usarla. Abre antes una web normal."],
  guardTitle: ["Always off-limits", "Siempre fuera de su alcance"],
  guardBody: ["Password fields, one-time codes, card numbers, password managers and Firefox’s own pages.", "Campos de contraseña, códigos de un solo uso, datos de tarjeta, gestores de contraseñas y las páginas internas de Firefox."],
  permTitle: ["Website access is off", "El acceso a sitios web está desactivado"],
  permBody: ["Without it, Claude can’t read pages or take screenshots.", "Sin él, Claude no puede leer páginas ni hacer capturas."],
  permButton: ["Allow website access", "Permitir acceso a sitios"],
  navLog: ["Activity log", "Registro"],
  navSettings: ["Settings", "Ajustes"],

  // ---------------------------------------------------------------- settings
  optionsTitle: ["Settings", "Ajustes"],
  optionsLead: ["Claude Bridge connects this Firefox profile to Claude Code through a small bridge that runs on your computer and listens only on 127.0.0.1. Claude Code then sends what it reads to its AI provider.", "Claude Bridge conecta este perfil de Firefox con Claude Code mediante un pequeño puente que funciona en tu equipo y solo escucha en 127.0.0.1. Después, Claude Code envía lo que lee a su proveedor de IA."],
  disclaimer: ["Independent open-source project. Not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic.", "Proyecto independiente de código abierto. No está afiliado a Anthropic ni cuenta con su respaldo. Claude y Claude Code son marcas de Anthropic."],
  connTitle: ["Connection", "Conexión"],
  connStatusLabel: ["Status:", "Estado:"],
  setupStep1: ["Install the bridge and register it with Claude Code.", "Instala el puente y regístralo en Claude Code."],
  setupStep1Link: ["Open the setup guide", "Abrir la guía de instalación"],
  setupStep2a: ["Show your token: in the bridge folder, run", "Muestra tu token: en la carpeta del puente, ejecuta"],
  setupStep3: ["Paste the token below and save.", "Pega el token abajo y guarda."],
  tokenLabel: ["Bridge token", "Token del puente"],
  tokenHelp: ["Keeps other programs from using the bridge. Stored only in this Firefox profile.", "Impide que otros programas usen el puente. Se guarda solo en este perfil de Firefox."],
  tokenPlaceholder: ["Paste the token here", "Pega aquí el token"],
  tokenShow: ["Show", "Mostrar"],
  tokenHide: ["Hide", "Ocultar"],
  portLabel: ["Port", "Puerto"],
  portHelp: ["Only change it if you changed it in the bridge. Default: 18777.", "Cámbialo solo si lo cambiaste en el puente. Por defecto: 18777."],
  portError: ["Use a number between 1024 and 65535.", "Usa un número entre 1024 y 65535."],
  profileTitle: ["This profile", "Este perfil"],
  profileLabel: ["Profile name", "Nombre del perfil"],
  profileHelp: ["Helps Claude tell your Firefox profiles apart, for example “Work” or “Personal”.", "Ayuda a Claude a distinguir tus perfiles de Firefox, por ejemplo «Trabajo» o «Personal»."],
  profilePlaceholder: ["Work", "Trabajo"],
  blockedTitle: ["Blocked sites", "Sitios bloqueados"],
  blockedLabel: ["Extra sites Claude must never open", "Sitios extra que Claude nunca debe abrir"],
  blockedHelp: ["One domain per line. Subdomains are included.", "Un dominio por línea. Incluye sus subdominios."],
  blockedPlaceholder: ["bank.example.com", "banco.ejemplo.com"],
  builtinSummary: ["Always blocked, whatever you set here", "Siempre bloqueado, pongas lo que pongas aquí"],
  builtinPages: ["Firefox’s own pages (about:, settings, add-ons, saved passwords), pages of other extensions (including password managers), local files, and these sites:", "Las páginas internas de Firefox (about:, ajustes, complementos, contraseñas guardadas), las páginas de otras extensiones (incluidos los gestores de contraseñas), los archivos locales y estos sitios:"],
  builtinFields: ["On every page: password fields, one-time codes and card numbers are never read or typed into.", "En cualquier página: nunca se leen ni se escriben campos de contraseña, códigos de un solo uso ni datos de tarjeta."],
  save: ["Save changes", "Guardar cambios"],
  saved: ["Saved.", "Guardado."],
  savedReconnect: ["Saved. Reconnecting…", "Guardado. Reconectando…"],
  privacyTitle: ["Privacy", "Privacidad"],
  privacyBody: ["When Claude asks, the extension passes the address, title, content and screenshots of the tabs you allow to the bridge on 127.0.0.1, and to no other server. Claude Code then sends them to its AI provider (usually Anthropic). The extension’s developer receives nothing, and there are no analytics.", "Cuando Claude lo pide, la extensión pasa la dirección, el título, el contenido y las capturas de las pestañas que permitas al puente en 127.0.0.1, y a ningún otro servidor. Después, Claude Code los envía a su proveedor de IA (normalmente Anthropic). El desarrollador de la extensión no recibe nada y no hay analítica."],
  sourceLink: ["Source code and help", "Código fuente y ayuda"],

  // ---------------------------------------------------------------- activity log
  logTitle: ["Activity log", "Registro de actividad"],
  logLead: ["The last 500 actions in this profile, newest first. The bridge also keeps its own log on your computer.", "Las últimas 500 acciones en este perfil, de la más reciente a la más antigua. El puente también guarda su propio registro en tu equipo."],
  logFilterAll: ["All", "Todo"],
  logFilterProblems: ["Blocked or failed", "Bloqueadas o fallidas"],
  logFilterLabel: ["Show", "Mostrar"],
  logRefresh: ["Refresh", "Actualizar"],
  logClear: ["Clear log…", "Vaciar registro…"],
  logClearConfirm: ["Clear the activity log for this profile? This can’t be undone.", "¿Vaciar el registro de actividad de este perfil? No se puede deshacer."],
  logColTime: ["Time", "Hora"],
  logColAction: ["Action", "Acción"],
  logColDetails: ["Details", "Detalles"],
  logColResult: ["Result", "Resultado"],
  logEmptyTitle: ["No activity yet", "Aún no hay actividad"],
  logEmptyBody: ["When Claude does something in Firefox, it shows up here.", "Cuando Claude haga algo en Firefox, aparecerá aquí."],
  logEmptyFiltered: ["Nothing was blocked or failed.", "No hay nada bloqueado ni fallido."],
  logCaption: ["Actions requested in this profile", "Acciones pedidas en este perfil"],
  resultOk: ["Done", "Hecho"],
  resultBlocked: ["Blocked", "Bloqueado"],
  resultError: ["Failed", "Falló"],
  act_status: ["Checked status", "Consultó el estado"],
  act_tabs_list: ["Listed tabs", "Listó pestañas"],
  act_tab_open: ["Opened a tab", "Abrió una pestaña"],
  act_tab_close: ["Closed a tab", "Cerró una pestaña"],
  act_tab_select: ["Switched tab", "Cambió de pestaña"],
  act_navigate: ["Went to a page", "Fue a una página"],
  act_reload: ["Reloaded", "Recargó"],
  act_get_text: ["Read page text", "Leyó el texto"],
  act_read_page: ["Read page structure", "Leyó la estructura"],
  act_find: ["Searched the page", "Buscó en la página"],
  act_click: ["Clicked", "Hizo clic"],
  act_type: ["Typed", "Escribió"],
  act_press_key: ["Pressed a key", "Pulsó una tecla"],
  act_scroll: ["Scrolled", "Se desplazó"],
  act_screenshot: ["Took a screenshot", "Hizo una captura"],
  act_user_on: ["You turned it on", "Lo activaste"],
  act_user_off: ["You paused it", "Lo pausaste"],
  act_user_scope: ["You changed what Claude can use", "Cambiaste lo que Claude puede usar"],
};

const DESC = {
  extName: "Add-on name. Keep “Claude Code” as is (product name).",
  extDescription: "Max 132 characters. Must say it is independent and not made by Anthropic.",
  scopeAll: "Short label in a 3-option segmented control; keep it short.",
  scopeTab: "Short label in a 3-option segmented control; keep it short.",
  scopeWindow: "Short label in a 3-option segmented control; keep it short.",
  scopeCount: "$1 is a number of tabs.",
  indicatorLabel: "Badge shown on web pages while Claude controls the tab.",
};

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../extension/_locales");
["en", "es"].forEach((lang, i) => {
  const out = {};
  for (const [k, v] of Object.entries(T)) {
    out[k] = { message: v[i] };
    if (lang === "en" && DESC[k]) out[k].description = DESC[k];
  }
  fs.mkdirSync(path.join(root, lang), { recursive: true });
  fs.writeFileSync(path.join(root, lang, "messages.json"), JSON.stringify(out, null, 2) + "\n");
});
for (const k of ["extDescription"]) for (const v of T[k]) if (v.length > 132) console.log("too long", k, v.length);
console.log("ok", Object.keys(T).length, "keys");
