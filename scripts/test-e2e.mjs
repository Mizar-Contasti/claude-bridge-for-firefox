#!/usr/bin/env node
// Prueba de punta a punta:
//   cliente MCP  →  server/index.js  →  WebSocket 127.0.0.1  →  extensión  →  Firefox
//
// Lanza un Firefox de PRUEBA (perfil temporal, headless por defecto) con geckodriver del
// snap, instala la extensión como temporal SOLO en ese perfil y la activa por WebDriver
// (equivale a pulsar el interruptor del popup). No toca tus perfiles reales.
//
// Uso:  npm run test:e2e            (headless)
//       VISIBLE=1 npm run test:e2e  (con ventana)
//       IDLE=1 npm run test:e2e     (además comprueba que la conexión sobrevive 70 s de inactividad)

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { WebSocket } from "ws";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXT_ID = JSON.parse(fs.readFileSync(path.join(ROOT, "extension/manifest.json"), "utf8")).browser_specific_settings.gecko.id;
const EXT_UUID = "6b1f3c1e-0d5a-4c84-9a8e-c1a0de0f0001";
const BRIDGE_PORT = 18799;
const BIDI_PORT = 9341;
const results = [];
let failed = 0;

function check(name, cond, extra = "") {
  results.push(`${cond ? "✔" : "✘"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failed++;
  console.log(results.at(-1));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ página de prueba
const pages = {
  "/": `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Página de prueba</title></head>
  <body style="font-family:sans-serif"><h1>Página de prueba</h1><p>Hola desde el servidor de prueba.</p>
  <p><a href="/dos" id="enlace">Ir a la página dos</a></p>
  <form action="/dos" onsubmit="return false"><label>Buscar <input name="q" id="q"></label>
  <label>Contraseña <input type="password" id="pw" value="secreto-que-no-debe-salir"></label>
  <button type="button" id="b" onclick="document.getElementById('out').textContent='botón pulsado'">Pulsar</button></form>
  <p id="out"></p></body></html>`,
  "/dos": `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Página dos</title></head>
  <body style="font-family:sans-serif;background:#fef3c7"><h1>Has llegado a la página dos</h1></body></html>`,
};
const site = http.createServer((req, res) => {
  const body = pages[req.url.split("?")[0]];
  res.writeHead(body ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
  res.end(body || "no");
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const SITE = `http://127.0.0.1:${site.address().port}`;

// ------------------------------------------------------------ servidor MCP (config aislada)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "claude-fx-e2e-"));
const env = { ...process.env, CLAUDE_FIREFOX_CONFIG_DIR: path.join(tmp, "cfg"), CLAUDE_FIREFOX_STATE_DIR: path.join(tmp, "state"), CLAUDE_FIREFOX_PORT: String(BRIDGE_PORT) };
async function mcpClient(name) {
  const transport = new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, "server/index.js")], env, stderr: "pipe" });
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(transport);
  transport.stderr.on("data", (d) => process.env.DEBUG && process.stderr.write(`[${name}] ${d}`));
  return client;
}
const mcp = await mcpClient("e2e");
const token = JSON.parse(fs.readFileSync(path.join(tmp, "cfg/config.json"), "utf8")).token;

async function tool(name, args = {}) {
  const r = await mcp.callTool({ name, arguments: args });
  const txt = r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  return { ...r, txt };
}

// ------------------------------------------------------------ Firefox de prueba (WebDriver BiDi)
execFileSync("npx", ["web-ext", "build", "--ignore-files", "local-token.json", "--source-dir", "extension", "--artifacts-dir", path.join(tmp, "dist"), "--overwrite-dest", "--filename", "ext.zip"], { cwd: ROOT, stdio: "ignore" });
const xpiB64 = fs.readFileSync(path.join(tmp, "dist/ext.zip")).toString("base64");

// El Firefox snap solo puede escribir en ~/snap/firefox/common (su /tmp es privado).
const profileDir = path.join(os.homedir(), "snap/firefox/common", `claude-fx-e2e-${crypto.randomBytes(4).toString("hex")}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.writeFileSync(
  path.join(profileDir, "user.js"),
  [
    ["extensions.webextensions.uuids", JSON.stringify({ [EXT_ID]: EXT_UUID })],
    ["browser.shell.checkDefaultBrowser", false],
    ["browser.aboutwelcome.enabled", false],
    ["datareporting.policy.dataSubmissionEnabled", false],
    ["toolkit.telemetry.reportingpolicy.firstRun", false],
  ].map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("\n") + "\n"
);
const ff = spawn("firefox", [...(process.env.VISIBLE ? [] : ["-headless"]), "-no-remote", "-profile", profileDir, "--remote-debugging-port", String(BIDI_PORT), "--remote-allow-system-access"], { stdio: ["ignore", "ignore", "pipe"] });
let ffErr = "";
ff.stderr.on("data", (d) => (ffErr += d));
for (let i = 0; i < 80 && !ffErr.includes("WebDriver BiDi listening"); i++) await sleep(250);
const bidi = new WebSocket(`ws://127.0.0.1:${BIDI_PORT}/session`);
await new Promise((r, j) => (bidi.once("open", r), bidi.once("error", j)));
let bidiId = 0;
const bidiPending = new Map();
bidi.on("message", (m) => {
  const j = JSON.parse(m);
  if (j.id && bidiPending.has(j.id)) {
    const { resolve, reject } = bidiPending.get(j.id);
    bidiPending.delete(j.id);
    j.type === "success" ? resolve(j.result) : reject(new Error(`BiDi: ${j.error} ${j.message}`));
  }
});
const bd = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++bidiId;
    bidiPending.set(id, { resolve, reject });
    bidi.send(JSON.stringify({ id, method, params }));
  });

let exitCode = 1;
try {
  await bd("session.new", { capabilities: {} });
  await bd("webExtension.install", { extensionData: { type: "base64", value: xpiB64 } });
  const tree = await bd("browsingContext.getTree", { maxDepth: 0 });
  const main = tree.contexts[0].context;
  await bd("browsingContext.navigate", { context: main, url: SITE + "/", wait: "complete" });

  // Ejecuta código en una página propia de la extensión (como hace el popup cuando el
  // usuario pulsa el interruptor) y cierra esa pestaña.
  async function extPage(body, args = []) {
    const { context } = await bd("browsingContext.create", { type: "tab", background: true });
    try {
      await bd("browsingContext.navigate", { context, url: `moz-extension://${EXT_UUID}/options.html`, wait: "complete" });
    } catch {
      // Si BiDi no deja navegar a moz-extension:, la abrimos desde el contexto privilegiado.
      await bd("browsingContext.close", { context });
      throw new Error("No pude abrir la página de la extensión por BiDi");
    }
    const r = await bd("script.callFunction", {
      functionDeclaration: `async (argsJson) => { const a = JSON.parse(argsJson); try { const v = await (async () => { ${body} })(); return JSON.stringify(v); } catch (e) { return JSON.stringify({ error: String(e) }); } }`,
      arguments: [{ type: "string", value: JSON.stringify(args) }],
      awaitPromise: true,
      target: { context },
    });
    await bd("browsingContext.close", { context });
    await bd("browsingContext.activate", { context: main });
    if (r.type === "exception") throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
    return JSON.parse(r.result.value);
  }

  // Configurar y activar la extensión desde una página propia (como haría el usuario en el popup).
  const setup = await extPage(`
        const [token, port] = a;
        await browser.storage.local.set({ settings: { token, port, profile: "Prueba", extraBlocked: [] } });
        const [t] = await browser.tabs.query({ url: "http://127.0.0.1/*" });
        await browser.runtime.sendMessage({ cmd: "ui:setScope", kind: "tab", tabId: t.id, windowId: t.windowId });
        await browser.runtime.sendMessage({ cmd: "ui:setEnabled", on: true, scope: "tab", tabId: t.id, windowId: t.windowId });
        const perm = await browser.permissions.contains({ origins: ["<all_urls>"] });
        return { tabId: t.id, perm };`, [token, BRIDGE_PORT]);
  check("extensión configurada y activada en el perfil de prueba", setup && setup.tabId != null && setup.perm, JSON.stringify(setup));

  // Esperar a que la extensión se conecte al puente
  let st;
  for (let i = 0; i < 30; i++) {
    st = await tool("status");
    if (st.txt.includes('"profile": "Prueba"') && st.txt.includes('"enabled": true')) break;
    await sleep(500);
  }
  const okConn = st.txt.includes('"profile": "Prueba"');
  check("status: Firefox conectado al puente", okConn, okConn ? "" : JSON.stringify(await extPage(`return browser.runtime.sendMessage({ cmd: "ui:getState" });`)));
  if (!okConn) throw new Error("La extensión no se conectó; abandono la prueba");

  // El aviso naranja ("Claude está usando esta pestaña") solo se ve mientras Claude actúa.
  const hasIndicator = async () =>
    (await bd("script.evaluate", { expression: '!!document.querySelector("claude-bridge-indicator")', target: { context: main }, awaitPromise: false })).result.value;
  await sleep(1000);
  check("aviso naranja oculto mientras Claude no actúa", !(await hasIndicator()));

  // --- El flujo pedido: abrir página, leer texto, clic en enlace, captura
  const nav = await tool("navigate", { url: SITE + "/" });
  check("navigate abre la página", !nav.isError && nav.txt.includes("Página de prueba"), nav.isError ? nav.txt : "");

  const t1 = await tool("get_page_text");
  check("get_page_text lee el texto", t1.txt.includes("Hola desde el servidor de prueba"));
  check("get_page_text no filtra la contraseña", !t1.txt.includes("secreto-que-no-debe-salir"));

  const rp = await tool("read_page");
  const linkRef = (rp.txt.match(/link "Ir a la página dos" \[(ref_\d+)\]/) || [])[1];
  const pwRef = (rp.txt.match(/\[(ref_\d+)\] \((?:campo protegido|protected field)/) || [])[1];
  const qRef = (rp.txt.match(/textbox "Buscar" \[(ref_\d+)\]/) || [])[1];
  check("read_page da refs para enlace y campos", !!linkRef && !!qRef && !!pwRef, `${linkRef} ${qRef} ${pwRef}`);
  check("read_page no muestra el valor de la contraseña", !rp.txt.includes("secreto-que-no-debe-salir"));

  const typePw = await tool("type", { ref: pwRef, text: "x" });
  check("type en contraseña es rechazado", typePw.isError && /contraseña|password/.test(typePw.txt), typePw.txt.slice(0, 90));
  const typeQ = await tool("type", { ref: qRef, text: "hola mundo" });
  check("type en campo normal funciona", !typeQ.isError);
  const rp2 = await tool("find", { query: "Buscar" });
  check("el valor escrito se ve", /(valor|value)="hola mundo"/.test(rp2.txt), rp2.txt.split("\n")[1]);
  const btn = await tool("click", { selector: "#b" });
  const out = await tool("get_page_text");
  check("click en botón ejecuta su acción", !btn.isError && out.txt.includes("botón pulsado"));

  const clk = await tool("click", { ref: linkRef });
  check("click en el enlace navega", !clk.isError && clk.txt.includes("/dos"), clk.isError ? clk.txt : "");
  const t2 = await tool("get_page_text");
  check("texto de la página nueva", t2.txt.includes("Has llegado a la página dos"));
  await sleep(300);
  check("aviso naranja visible justo después de una acción", await hasIndicator());
  await sleep(5500);
  check("aviso naranja se apaga tras unos segundos sin acciones", !(await hasIndicator()));
  await tool("scroll", { direction: "down" });
  await sleep(300);
  check("aviso naranja vuelve con la siguiente acción", await hasIndicator());

  const shotPath = path.join(ROOT, "dist", "captura-e2e.png");
  const shot = await tool("screenshot", { save_to: shotPath });
  const img = shot.content.find((c) => c.type === "image");
  const isPng = img && Buffer.from(img.data, "base64").subarray(1, 4).toString() === "PNG";
  check("screenshot devuelve un PNG", !shot.isError && isPng, shot.isError ? shot.txt : `${Math.round(Buffer.from(img.data, "base64").length / 1024)} KB → ${shotPath}`);

  // --- Bloqueos
  for (const url of ["about:addons", "about:preferences", "about:debugging", `moz-extension://${EXT_UUID}/options.html`, "https://vault.bitwarden.com/", "https://addons.mozilla.org/"]) {
    const r = await tool("navigate", { url });
    check(`bloquea ${url}`, r.isError && /bloque|protegid|blocked|blocklist|protected/.test(r.txt), r.txt.slice(0, 110));
  }
  const back = await tool("navigate", { url: "back" });
  check("navigate back", !back.isError && back.txt.includes(SITE + "/"), back.isError ? back.txt : "");

  // --- Ámbito: una pestaña nueva abierta por el usuario fuera del ámbito no es accesible
  const userTab = await bd("browsingContext.create", { type: "tab", background: true });
  const allTabs = await extPage(`return (await browser.tabs.query({})).map((t) => t.id);`);
  const scopedIds = JSON.parse((await tool("tabs_list")).txt).map((t) => t.tabId);
  const foreign = allTabs.find((id) => !scopedIds.includes(id));
  const outside = await tool("get_page_text", { tabId: foreign });
  check("una pestaña fuera del ámbito es rechazada", outside.isError && /fuera del ámbito|outside the scope/.test(outside.txt), outside.txt.slice(0, 90));
  const tl0 = await tool("tabs_list");
  check("la pestaña abierta por el usuario no aparece en tabs_list", (tl0.txt.match(/"tabId"/g) || []).length === 1);
  await bd("browsingContext.close", { context: userTab.context });
  const opened = await tool("tab_open", { url: SITE + "/dos" });
  const tl = await tool("tabs_list");
  check("tab_open añade la pestaña al ámbito", !opened.isError && (tl.txt.match(/"tabId"/g) || []).length === 2, `${(tl.txt.match(/"tabId"/g) || []).length} pestañas`);
  const openedId = JSON.parse(opened.txt).tabId;
  const closed = await tool("tab_close", { tabId: openedId });
  check("tab_close", !closed.isError);

  // --- Sitio bloqueado con la pestaña dentro del ámbito: ni dirección completa ni título
  await tool("navigate", { url: SITE + "/dos?clave=dato-privado" });
  const visible = await tool("status");
  check("status muestra dirección y título de una pestaña normal", visible.txt.includes("clave=dato-privado") && visible.txt.includes("Página dos"));
  const setBlocked = async (list) => {
    await extPage(`
        const { settings } = await browser.storage.local.get("settings");
        await browser.storage.local.set({ settings: { ...settings, extraBlocked: a[0] } });
        return true;`, [list]);
    // Guardar ajustes reconecta la extensión: esperamos a que vuelva.
    await sleep(500);
    for (let i = 0; i < 30 && !(await tool("status")).txt.includes('"tabs"'); i++) await sleep(300);
  };
  await setBlocked(["127.0.0.1"]);
  const blockedId = setup.tabId;
  for (const [name, args] of [["status", {}], ["tabs_list", {}], ["tab_select", { tabId: blockedId }], ["get_page_text", {}]]) {
    const r = await tool(name, args);
    const leaks = /dato-privado|\/dos|Página dos/.test(r.txt);
    check(`${name} no revela la dirección ni el título de un sitio bloqueado`, !leaks && /protected page/i.test(r.txt) && r.txt.includes(SITE), leaks ? r.txt.slice(0, 200) : "");
  }
  await setBlocked([]);

  // --- Segunda sesión de Claude Code (proceso secundario que reutiliza el puente)
  const mcp2 = await mcpClient("e2e-2");
  const r2 = await mcp2.callTool({ name: "get_page_text", arguments: {} });
  check("una segunda sesión MCP reutiliza el puente", !r2.isError && r2.content[0].text.includes("página"), r2.content[0].text.slice(0, 60));
  await mcp2.close();

  // --- Seguridad del puerto
  const evil = await new Promise((resolve) => {
    const w = new WebSocket(`ws://127.0.0.1:${BRIDGE_PORT}/`, { headers: { Origin: "https://evil.example" } });
    w.on("open", () => resolve("abierto"));
    w.on("error", (e) => resolve(e.message));
  });
  check("rechaza conexiones desde páginas web (Origin http/https)", evil !== "abierto", evil);
  const badTok = await new Promise((resolve) => {
    const w = new WebSocket(`ws://127.0.0.1:${BRIDGE_PORT}/`);
    w.on("open", () => w.send(JSON.stringify({ type: "hello", role: "client", token: "malo" })));
    w.on("close", (code) => resolve(code));
    w.on("message", () => resolve("aceptado"));
  });
  check("rechaza token incorrecto", badTok === 4401, String(badTok));
  const listening = execFileSync("ss", ["-ltn", `sport = :${BRIDGE_PORT}`]).toString();
  check("solo escucha en 127.0.0.1", listening.includes(`127.0.0.1:${BRIDGE_PORT}`) && !listening.includes(`0.0.0.0:${BRIDGE_PORT}`) && !listening.includes(`*:${BRIDGE_PORT}`));

  // --- Pausa: con el interruptor apagado no se puede hacer nada
  const logState = await extPage(`
        const { log } = await browser.runtime.sendMessage({ cmd: "ui:getLog" });
        await browser.runtime.sendMessage({ cmd: "ui:setEnabled", on: false });
        return { entries: log.length, last: log.slice(-3).map((e) => e.method) };`);
  check("registro de acciones en la extensión", logState.entries > 10, JSON.stringify(logState));
  await sleep(800);
  const paused = await tool("get_page_text");
  check("en pausa, Claude no puede actuar", paused.isError, paused.txt.slice(0, 90));
  const auditLines = fs.readFileSync(path.join(tmp, "state/acciones.log"), "utf8").trim().split("\n").length;
  check("registro de acciones del puente", auditLines > 10, `${auditLines} líneas`);

  if (process.env.IDLE) {
    // reactivar y esperar 70 s sin tráfico para ver si la página de fondo sigue conectada
    await extPage(`
        const [t] = await browser.tabs.query({ url: "http://127.0.0.1/*" });
        await browser.runtime.sendMessage({ cmd: "ui:setScope", kind: "tab", tabId: t.id, windowId: t.windowId });
        await browser.runtime.sendMessage({ cmd: "ui:setEnabled", on: true, scope: "tab", tabId: t.id });
        return true;`);
    await sleep(3000);
    const before = await tool("status");
    console.log("… esperando 70 s de inactividad");
    await sleep(70000);
    const after = await tool("status");
    const conn = (s) => (s.txt.match(/"connectedAt": "([^"]+)"/) || [])[1];
    check("la conexión sobrevive 70 s de inactividad", conn(before) && conn(before) === conn(after), `${conn(before)} → ${conn(after)}`);
    const tx = await tool("get_page_text");
    check("tras la inactividad sigue respondiendo", !tx.isError);
  }

  exitCode = failed ? 1 : 0;
} catch (e) {
  console.error("Fallo inesperado:", e);
} finally {
  await bd("browser.close").catch(() => {});
  bidi.close();
  await sleep(1000);
  fs.rmSync(profileDir, { recursive: true, force: true });
  await mcp.close().catch(() => {});
  site.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${results.length - failed}/${results.length} comprobaciones correctas`);
  process.exit(exitCode);
}
