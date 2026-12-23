"use strict";
/* global ClaudeBlocklist */
// Background page: connection to the local bridge, scope (the tab, window or all tabs the
// user chose), safety checks and the activity log.
// Messages returned to Claude are in English on purpose (one protocol language); text shown
// to the user comes from _locales via browser.i18n.

const VERSION = browser.runtime.getManifest().version;
const DEFAULT_SETTINGS = { port: 18777, token: "", profile: "", extraBlocked: [] };
const LOG_MAX = 500;
const NAV_TIMEOUT_MS = 25000;
// Firefox unloads an idle MV3 background page after 30 s, which closes the WebSocket.
// Alarms can't repeat faster than every 30 s, so two 30 s alarms offset by 15 s give an
// event every 15 s while the switch is on. Both are cleared when the user pauses.
const KEEPALIVE_ALARMS = ["keepalive", "keepalive-b"];

function startKeepalive() {
  browser.alarms.create("keepalive", { periodInMinutes: 0.5 });
  browser.alarms.create("keepalive-b", { delayInMinutes: 0.75, periodInMinutes: 0.5 });
}

function stopKeepalive() {
  for (const name of KEEPALIVE_ALARMS) browser.alarms.clear(name);
}

let ws = null;
let connStatus = "off"; // off | no_token | connecting | connected | auth_failed | no_bridge
let connDetail = "";
let reconnectTimer = null;
let backoffMs = 1000;

// ---------------------------------------------------------------- estado

async function getSettings() {
  const { settings } = await browser.storage.local.get("settings");
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  if (!s.token) {
    // Versión cargada desde la carpeta del proyecto: el puente deja ahí local-token.json.
    try {
      const r = await fetch(browser.runtime.getURL("local-token.json"), { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        if (j.token) {
          s.token = j.token;
          if (!settings || !settings.port) s.port = j.port || s.port;
        }
      }
    } catch {
      /* no existe: hay que pegar el token en Ajustes */
    }
  }
  return s;
}

// enabled and scope live in storage.local: if the user leaves it on, it stays on after a
// Firefox restart. Tab and window scopes do not survive a restart (ids change); "all tabs"
// does. A missing scope means "nothing allowed" — never widen it silently.
async function getSession() {
  const s = await browser.storage.local.get(["enabled", "scope"]);
  return { enabled: !!s.enabled, scope: s.scope || null };
}

function makeScope(kind, tabId, windowId) {
  if (kind === "tab" && tabId != null) return { kind: "tab", tabIds: [tabId], currentTabId: tabId, windowId };
  if (kind === "window" && windowId != null) return { kind: "window", windowId };
  if (kind === "all") return { kind: "all" };
  return null;
}

async function setSession(patch) {
  await browser.storage.local.set(patch);
}

// ---------------------------------------------------------------- registro

async function logAction(entry) {
  const { log = [] } = await browser.storage.local.get("log");
  log.push({ t: new Date().toISOString(), ...entry });
  while (log.length > LOG_MAX) log.shift();
  await browser.storage.local.set({ log });
}

function summarize(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (typeof v === "string" && v.length > 120) out[k] = v.slice(0, 120) + "…";
    else out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------- indicador visual

const msg = (key) => browser.i18n.getMessage(key) || key;

async function refreshIcon() {
  const { enabled, scope } = await getSession();
  const state = enabled ? "on" : "off";
  await browser.action.setIcon({
    path: { 16: `icons/${state}-16.png`, 32: `icons/${state}-32.png` },
  });
  let title = msg("actionTitleOff");
  let badge = "";
  let color = "#6b7280";
  if (enabled) {
    const problem = !scope || connStatus === "no_token" || connStatus === "auth_failed";
    if (problem) {
      title = msg("actionTitleProblem");
      badge = "!";
      color = "#b42318";
    } else if (connStatus === "connected") {
      title = msg("actionTitleOn");
    } else {
      title = msg("actionTitleWaiting");
      badge = "…";
    }
  }
  await browser.action.setTitle({ title });
  await browser.action.setBadgeText({ text: badge });
  await browser.action.setBadgeBackgroundColor({ color });
  await browser.action.setBadgeTextColor({ color: "#ffffff" });
}

function inScope(scope, tab) {
  if (!scope || !tab) return false;
  if (scope.kind === "all") return true;
  if (scope.kind === "window") return tab.windowId === scope.windowId;
  return (scope.tabIds || []).includes(tab.id);
}

async function setIndicator(tabId, on) {
  try {
    const tab = await browser.tabs.get(tabId);
    if (ClaudeBlocklist.blockReason(tab.url)) return; // nunca inyectamos en páginas bloqueadas
    if (on) await injectContent(tabId);
    await browser.tabs.sendMessage(tabId, { cmd: "indicator", on }, { frameId: 0 });
  } catch {
    // pestaña cerrada, página aún cargando o sin contenido: se reintenta en el próximo onUpdated
  }
}

async function scopedTabs(scope) {
  if (!scope) return [];
  if (scope.kind === "all") return browser.tabs.query({});
  if (scope.kind === "window") {
    try {
      return await browser.tabs.query({ windowId: scope.windowId });
    } catch {
      return [];
    }
  }
  const tabs = [];
  for (const id of scope.tabIds || []) {
    try {
      tabs.push(await browser.tabs.get(id));
    } catch {
      /* cerrada */
    }
  }
  return tabs;
}

// The orange frame is shown only while Claude is actually using a tab: it turns on with each
// action on that tab and turns off after INDICATOR_IDLE_MS without activity. Which tabs Claude
// *may* use is decided by the scope, not by the indicator.
const INDICATOR_IDLE_MS = 4000;
const indicatorTimers = new Map(); // tabId -> timeout id

function hideIndicator(tabId) {
  clearTimeout(indicatorTimers.get(tabId));
  indicatorTimers.delete(tabId);
  setIndicator(tabId, false);
}

function markActivity(tabId) {
  if (tabId == null) return;
  const wasOn = indicatorTimers.has(tabId);
  clearTimeout(indicatorTimers.get(tabId));
  indicatorTimers.set(tabId, setTimeout(() => hideIndicator(tabId), INDICATOR_IDLE_MS));
  if (!wasOn) setIndicator(tabId, true);
}

// Hide the indicator right away when Claude can no longer act on a tab (paused, disconnected,
// or the tab left the scope).
async function refreshIndicators() {
  const { enabled, scope } = await getSession();
  const active = enabled && connStatus === "connected";
  for (const tabId of [...indicatorTimers.keys()]) {
    let tab = null;
    try {
      tab = await browser.tabs.get(tabId);
    } catch {
      /* closed */
    }
    if (!active || !tab || !inScope(scope, tab)) hideIndicator(tabId);
  }
}

// ---------------------------------------------------------------- conexión con el puente

function setConn(status, detail = "") {
  connStatus = status;
  connDetail = detail;
  refreshIcon();
  refreshIndicators();
}

function scheduleReconnect(ms) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, ms);
}

async function connect() {
  clearTimeout(reconnectTimer);
  const { enabled } = await getSession();
  if (!enabled) return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  const settings = await getSettings();
  if (!settings.token) {
    setConn("no_token", "No bridge token set in Settings.");
    return;
  }
  setConn("connecting");
  let sock;
  try {
    // Solo 127.0.0.1: la dirección no es configurable a propósito.
    sock = new WebSocket(`ws://127.0.0.1:${Number(settings.port)}/`);
  } catch (e) {
    setConn("no_bridge", String(e));
    scheduleReconnect(5000);
    return;
  }
  ws = sock;
  sock.onopen = () => {
    sock.send(
      JSON.stringify({
        type: "hello",
        role: "extension",
        token: settings.token,
        profile: settings.profile || "Firefox",
        version: VERSION,
      })
    );
  };
  sock.onmessage = (ev) => onBridgeMessage(sock, ev.data);
  sock.onclose = async (ev) => {
    if (ws === sock) ws = null;
    const { enabled: stillOn } = await getSession();
    if (!stillOn) {
      setConn("off");
      return;
    }
    if (ev.code === 4401) {
      setConn("auth_failed", "The bridge rejected the token.");
      scheduleReconnect(30000);
    } else {
      setConn("no_bridge", "No bridge listening on 127.0.0.1.");
      backoffMs = Math.min(backoffMs * 2, 10000);
      scheduleReconnect(backoffMs);
    }
  };
  sock.onerror = () => {
    /* onclose se encarga */
  };
}

function disconnect() {
  clearTimeout(reconnectTimer);
  if (ws) {
    try {
      ws.close(1000, "paused by the user");
    } catch {
      /* nada */
    }
  }
  ws = null;
}

async function sendStatus() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const { enabled, scope } = await getSession();
  ws.send(JSON.stringify({ type: "status", enabled, scope: describeScope(scope) }));
}

function describeScope(scope) {
  if (!scope) return null;
  if (scope.kind === "all") return { kind: "all" };
  return scope.kind === "window"
    ? { kind: "window", windowId: scope.windowId }
    : { kind: "tab", tabIds: scope.tabIds };
}

async function onBridgeMessage(sock, raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  if (msg.type === "welcome") {
    backoffMs = 1000;
    setConn("connected");
    sendStatus();
    return;
  }
  if (msg.type === "ping") {
    sock.send(JSON.stringify({ type: "pong" }));
    return;
  }
  if (msg.type !== "request") return;
  const { id, method, params = {} } = msg;
  let reply;
  try {
    const result = await handleRequest(method, params);
    reply = { type: "response", id, ok: true, result };
    await logAction({ method, params: summarize(params), ok: true });
  } catch (e) {
    const error = e && e.message ? e.message : String(e);
    reply = { type: "response", id, ok: false, error };
    await logAction({ method, params: summarize(params), ok: false, error });
  }
  if (sock.readyState === WebSocket.OPEN) sock.send(JSON.stringify(reply));
}

// ---------------------------------------------------------------- comprobaciones

class Refused extends Error {}

async function requireActive() {
  const { enabled, scope } = await getSession();
  if (!enabled) throw new Refused("The extension is paused. Ask the user to turn it on from its toolbar button.");
  if (!scope) throw new Refused("The user has not chosen a tab, window or all tabs for Claude. Ask them to choose one in the extension's popup.");
  return scope;
}

// Every action that targets a tab goes through here, so this is where the indicator turns on.
async function resolveTab(params) {
  const tab = await resolveTabInScope(params);
  markActivity(tab.id);
  return tab;
}

async function resolveTabInScope(params) {
  const scope = await requireActive();
  let tab;
  if (params.tabId != null) {
    try {
      tab = await browser.tabs.get(Number(params.tabId));
    } catch {
      throw new Refused(`Tab ${params.tabId} does not exist`);
    }
    if (!inScope(scope, tab)) throw new Refused(`Tab ${params.tabId} is outside the scope the user allowed`);
    return tab;
  }
  if (scope.kind === "all") {
    const [t] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!t) throw new Refused("Cannot find the active tab");
    return t;
  }
  if (scope.kind === "window") {
    const [t] = await browser.tabs.query({ windowId: scope.windowId, active: true });
    if (!t) throw new Refused("Cannot find the active tab of the allowed window");
    return t;
  }
  const ids = scope.tabIds || [];
  const pref = scope.currentTabId != null && ids.includes(scope.currentTabId) ? scope.currentTabId : ids[0];
  if (pref == null) throw new Refused("No tabs left in the allowed scope");
  return browser.tabs.get(pref);
}

async function extraBlocked() {
  return (await getSettings()).extraBlocked || [];
}

async function assertAllowedPage(tab) {
  const reason = ClaudeBlocklist.blockReason(tab.url, await extraBlocked());
  if (reason) throw new Refused(`Protected page (${safeOrigin(tab.url)}): ${reason}`);
}

// Solo el sitio (o el protocolo en páginas internas), sin ruta ni parámetros.
function safeOrigin(url) {
  try {
    const u = new URL(url);
    return u.origin === "null" ? u.protocol : u.origin;
  } catch {
    return "";
  }
}

// Lo que Claude puede saber de una pestaña: de las páginas protegidas, ni la dirección completa ni el título.
function visibleTab(t, extra) {
  if (isBlankish(t.url) || !ClaudeBlocklist.blockReason(t.url, extra)) return { title: t.title, url: t.url };
  return { title: "(protected page)", url: safeOrigin(t.url), protected: true };
}

async function assertAllowedUrl(url) {
  const reason = ClaudeBlocklist.blockReason(url, await extraBlocked());
  if (reason) throw new Refused(`Cannot open ${url}: ${reason}`);
}

function isBlankish(url) {
  return !url || url === "about:blank" || url === "about:newtab" || url === "about:home";
}

// ---------------------------------------------------------------- utilidades de pestañas

function waitForComplete(tabId, timeoutMs = NAV_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (timedOut) => {
      if (done) return;
      done = true;
      browser.tabs.onUpdated.removeListener(listener);
      clearTimeout(timer);
      resolve(timedOut);
    };
    const listener = (id, info) => {
      if (id === tabId && info.status === "complete") finish(false);
    };
    const timer = setTimeout(() => finish(true), timeoutMs);
    browser.tabs.onUpdated.addListener(listener);
    browser.tabs.get(tabId).then(
      (t) => {
        if (t.status === "complete") {
          // puede que ya haya terminado; le damos un margen por si empieza a cargar
          setTimeout(() => browser.tabs.get(tabId).then((t2) => t2.status === "complete" && finish(false), () => finish(false)), 300);
        }
      },
      () => finish(false)
    );
  });
}

async function tabInfo(tabId) {
  const t = await browser.tabs.get(tabId);
  return { tabId: t.id, windowId: t.windowId, ...visibleTab(t, await extraBlocked()), active: t.active, status: t.status };
}

async function injectContent(tabId) {
  await browser.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ["content.js"] });
}

async function content(tab, msg) {
  await assertAllowedPage(tab);
  await injectContent(tab.id);
  const res = await browser.tabs.sendMessage(tab.id, msg, { frameId: 0 });
  if (res && res.error) throw new Refused(res.error);
  return res;
}

async function rememberCurrent(tabId) {
  const { scope } = await getSession();
  if (scope && scope.kind === "tab") {
    scope.currentTabId = tabId;
    await setSession({ scope });
  }
}

async function addTabToScope(tabId) {
  const { scope } = await getSession();
  if (scope && scope.kind === "tab" && !scope.tabIds.includes(tabId)) {
    scope.tabIds.push(tabId);
    await setSession({ scope });
  }
}

// Tras un clic o tecla: si la pestaña empezó a navegar, espera a que termine.
async function settleAfterAction(tabId, beforeUrl) {
  await new Promise((r) => setTimeout(r, 350));
  const t = await browser.tabs.get(tabId);
  if (t.status === "loading" || t.url !== beforeUrl) {
    await waitForComplete(tabId, 15000);
  }
  return tabInfo(tabId);
}

// ---------------------------------------------------------------- acciones

async function handleRequest(method, p) {
  switch (method) {
    case "status": {
      const { enabled, scope } = await getSession();
      const extra = await extraBlocked();
      const tabs = enabled ? (await scopedTabs(scope)).map((t) => ({ tabId: t.id, ...visibleTab(t, extra), active: t.active })) : [];
      return { enabled, scope: describeScope(scope), tabs, version: VERSION };
    }

    case "tabs_list": {
      const scope = await requireActive();
      const current = await resolveTabInScope({}).catch(() => null);
      const extra = await extraBlocked();
      return (await scopedTabs(scope)).map((t) => ({
        tabId: t.id,
        ...visibleTab(t, extra),
        active: t.active,
        current: current ? current.id === t.id : false,
      }));
    }

    case "tab_open": {
      const scope = await requireActive();
      const url = p.url || "about:blank";
      if (p.url) await assertAllowedUrl(url);
      const base = await resolveTabInScope({}).catch(() => null);
      const windowId = scope.kind === "window" ? scope.windowId : base ? base.windowId : undefined;
      const tab = await browser.tabs.create({ url: p.url ? url : undefined, windowId, active: p.active !== false, openerTabId: base ? base.id : undefined });
      await addTabToScope(tab.id);
      await rememberCurrent(tab.id);
      markActivity(tab.id);
      if (p.url) await waitForComplete(tab.id);
      return tabInfo(tab.id);
    }

    case "tab_close": {
      const tab = await resolveTab(p);
      if (p.tabId == null) throw new Refused("Pass tabId to close a tab");
      await browser.tabs.remove(tab.id);
      return { closed: tab.id };
    }

    case "tab_select": {
      const tab = await resolveTab(p);
      await browser.tabs.update(tab.id, { active: true });
      await rememberCurrent(tab.id);
      return tabInfo(tab.id);
    }

    case "navigate": {
      const tab = await resolveTab(p);
      if (!isBlankish(tab.url)) await assertAllowedPage(tab);
      if (p.url === "back" || p.url === "forward") {
        const before = tab.url;
        if (p.url === "back") await browser.tabs.goBack(tab.id);
        else await browser.tabs.goForward(tab.id);
        const info = await settleAfterAction(tab.id, before);
        if (info.protected) return { ...info, warning: "The resulting page is protected; it cannot be read or used." };
        return info;
      }
      await assertAllowedUrl(p.url);
      await browser.tabs.update(tab.id, { url: p.url });
      await rememberCurrent(tab.id);
      const timedOut = await waitForComplete(tab.id);
      return { ...(await tabInfo(tab.id)), timedOut };
    }

    case "reload": {
      const tab = await resolveTab(p);
      await assertAllowedPage(tab);
      await browser.tabs.reload(tab.id);
      await waitForComplete(tab.id);
      return tabInfo(tab.id);
    }

    case "get_text": {
      const tab = await resolveTab(p);
      const r = await content(tab, { cmd: "get_text", maxChars: p.maxChars });
      return { tabId: tab.id, url: tab.url, title: tab.title, ...r };
    }

    case "read_page": {
      const tab = await resolveTab(p);
      const r = await content(tab, { cmd: "read_page", filter: p.filter, maxChars: p.maxChars });
      return { tabId: tab.id, url: tab.url, title: tab.title, ...r };
    }

    case "find": {
      const tab = await resolveTab(p);
      return content(tab, { cmd: "find", query: p.query });
    }

    case "click": {
      const tab = await resolveTab(p);
      const before = tab.url;
      const r = await content(tab, { cmd: "click", ref: p.ref, selector: p.selector, x: p.x, y: p.y });
      await rememberCurrent(tab.id);
      const after = await settleAfterAction(tab.id, before);
      return { clicked: r.target, page: after };
    }

    case "type": {
      const tab = await resolveTab(p);
      const before = tab.url;
      const r = await content(tab, { cmd: "type", ref: p.ref, selector: p.selector, text: p.text, clear: p.clear, submit: p.submit });
      const after = p.submit ? await settleAfterAction(tab.id, before) : await tabInfo(tab.id);
      return { typedInto: r.target, page: after };
    }

    case "press_key": {
      const tab = await resolveTab(p);
      const before = tab.url;
      const r = await content(tab, { cmd: "press_key", key: p.key, ref: p.ref });
      const after = await settleAfterAction(tab.id, before);
      return { ...r, page: after };
    }

    case "scroll": {
      const tab = await resolveTab(p);
      return content(tab, { cmd: "scroll", direction: p.direction, amount: p.amount, ref: p.ref });
    }

    case "screenshot": {
      const tab = await resolveTab(p);
      await assertAllowedPage(tab);
      let dataUrl;
      try {
        dataUrl = await browser.tabs.captureTab(tab.id, { format: "png" });
      } catch {
        await browser.tabs.update(tab.id, { active: true });
        await new Promise((r) => setTimeout(r, 200));
        dataUrl = await browser.tabs.captureVisibleTab(tab.windowId, { format: "png" });
      }
      let viewport = null;
      try {
        viewport = await content(tab, { cmd: "viewport" });
      } catch {
        /* opcional */
      }
      return { tabId: tab.id, url: tab.url, title: tab.title, dataUrl, viewport };
    }

    default:
      throw new Refused(`Unknown action: ${method}`);
  }
}

// ---------------------------------------------------------------- mensajes del popup / ajustes

function fromOwnUi(sender) {
  return sender.id === browser.runtime.id && typeof sender.url === "string" && sender.url.startsWith(browser.runtime.getURL(""));
}

browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || typeof msg.cmd !== "string" || !msg.cmd.startsWith("ui:")) return undefined;
  if (!fromOwnUi(sender)) return Promise.resolve({ error: "not allowed" });
  return handleUi(msg).catch((e) => ({ error: e.message || String(e) }));
});

async function handleUi(msg) {
  switch (msg.cmd) {
    case "ui:getState": {
      const { enabled, scope } = await getSession();
      const hostPerm = await browser.permissions.contains({ origins: ["<all_urls>"] });
      const settings = await getSettings();
      let tabCount = 0;
      if (scope) tabCount = (await scopedTabs(scope)).length;
      const { preferredScope = "tab" } = await browser.storage.local.get("preferredScope");
      return { enabled, scope, tabCount, connStatus, connDetail, hostPerm, hasToken: !!settings.token, profile: settings.profile, preferredScope, port: settings.port };
    }
    case "ui:setEnabled": {
      if (msg.on) {
        // The user picks the scope in the popup; the safest one (this tab) is the default.
        const scope = makeScope(msg.scope || "tab", msg.tabId, msg.windowId);
        await setSession({ enabled: true, scope });
        await logAction({ method: "user:on", params: describeScope(scope) || { kind: "none" }, ok: true });
        startKeepalive();
        backoffMs = 1000;
        connect();
      } else {
        await setSession({ enabled: false });
        await logAction({ method: "user:off", ok: true });
        stopKeepalive();
        disconnect();
        setConn("off");
      }
      await refreshIcon();
      await refreshIndicators();
      sendStatus();
      return { ok: true };
    }
    case "ui:setScope": {
      const scope = makeScope(msg.kind, msg.tabId, msg.windowId);
      await setSession({ scope });
      await logAction({ method: "user:scope", params: describeScope(scope) || { kind: "none" }, ok: true });
      await refreshIcon();
      await refreshIndicators();
      sendStatus();
      return { ok: true };
    }
    case "ui:setPreferredScope":
      if (["tab", "window", "all"].includes(msg.kind)) await browser.storage.local.set({ preferredScope: msg.kind });
      return { ok: true };
    case "ui:reconnect":
      disconnect();
      backoffMs = 1000;
      connect();
      return { ok: true };
    case "ui:getLog": {
      const { log = [] } = await browser.storage.local.get("log");
      return { log };
    }
    case "ui:clearLog":
      await browser.storage.local.set({ log: [] });
      return { ok: true };
    default:
      return { error: "unknown command" };
  }
}

// ---------------------------------------------------------------- eventos del navegador

browser.tabs.onCreated.addListener(async (tab) => {
  const { scope } = await getSession();
  if (scope && scope.kind === "tab" && tab.openerTabId != null && scope.tabIds.includes(tab.openerTabId)) {
    await addTabToScope(tab.id); // p. ej. un enlace con target=_blank desde una pestaña permitida
  }
});

browser.tabs.onRemoved.addListener(async (tabId) => {
  const { scope } = await getSession();
  if (scope && scope.kind === "tab" && scope.tabIds.includes(tabId)) {
    scope.tabIds = scope.tabIds.filter((id) => id !== tabId);
    if (scope.currentTabId === tabId) scope.currentTabId = scope.tabIds[0];
    await setSession({ scope: scope.tabIds.length ? scope : null });
    refreshIcon();
    sendStatus();
  }
});

browser.windows.onRemoved.addListener(async (windowId) => {
  const { scope } = await getSession();
  if (scope && scope.kind === "window" && scope.windowId === windowId) {
    await setSession({ scope: null });
    refreshIcon();
    sendStatus();
  }
});

// A page load inside a tab Claude is using (usually caused by Claude's own click or navigate)
// keeps the indicator on, and redraws it once the new page has loaded.
browser.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (!indicatorTimers.has(tabId) || !info.status) return;
  const { enabled, scope } = await getSession();
  if (!(enabled && connStatus === "connected" && inScope(scope, tab))) return hideIndicator(tabId);
  markActivity(tabId);
  if (info.status === "complete") setIndicator(tabId, true);
});

browser.tabs.onRemoved.addListener((tabId) => {
  clearTimeout(indicatorTimers.get(tabId));
  indicatorTimers.delete(tabId);
});

browser.alarms.onAlarm.addListener(async (a) => {
  if (!KEEPALIVE_ALARMS.includes(a.name)) return;
  const { enabled } = await getSession();
  if (enabled) connect();
  else stopKeepalive();
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    disconnect();
    backoffMs = 1000;
    connect();
  }
});

// Al cargar (inicio de Firefox o al despertar la página de fondo)
browser.runtime.onStartup.addListener(async () => {
  const { scope } = await getSession();
  if (scope && scope.kind !== "all") await setSession({ scope: null }); // stale ids
  refreshIcon();
});

(async () => {
  await refreshIcon();
  const { enabled } = await getSession();
  if (enabled) {
    // Recreate only if missing, so waking up doesn't reset the 15 s offset between the two alarms.
    const existing = new Set((await browser.alarms.getAll()).map((x) => x.name));
    if (!KEEPALIVE_ALARMS.every((n) => existing.has(n))) startKeepalive();
    connect();
  }
})();
