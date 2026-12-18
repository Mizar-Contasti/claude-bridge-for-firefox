#!/usr/bin/env node
// Takes screenshots of the extension's own pages (popup, settings, activity log) and of a
// controlled tab, in a throwaway Firefox profile. Used to review the UI and to produce the
// screenshots for the addons.mozilla.org listing. It never touches your real profiles.
//
// Usage:  node scripts/screenshots.mjs [outDir]
//         SCHEME=dark|light   (default: both)
//         LOCALE=en-US|es-ES  (default: en-US; es-ES needs the Spanish language pack in Firefox)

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
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "extension/manifest.json"), "utf8"));
const EXT_ID = manifest.browser_specific_settings.gecko.id;
const EXT_UUID = "6b1f3c1e-0d5a-4c84-9a8e-c1a0de0f0002";
const BRIDGE_PORT = 18798;
const BIDI_PORT = 9342;
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "dist/screens"));
const LOCALE = process.env.LOCALE || "en-US";
const SCHEMES = process.env.SCHEME ? [process.env.SCHEME] : ["light", "dark"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

// A neutral demo page for the "controlled tab" shots.
const demo = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Weekly groceries — Notes</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f6f7f9;color:#1f2328}
header{background:#fff;border-bottom:1px solid #e3e6ea;padding:14px 32px;font-weight:600}
main{max-width:760px;margin:32px auto;background:#fff;border:1px solid #e3e6ea;border-radius:12px;padding:28px 36px}
h1{font-size:26px;margin:0 0 8px}li{margin:6px 0}.muted{color:#667085}
input{font:inherit;padding:8px 10px;border:1px solid #c9ced6;border-radius:8px;width:60%}
button{font:inherit;padding:8px 14px;border-radius:8px;border:0;background:#2563eb;color:#fff}</style></head>
<body><header>Notes</header><main><h1>Weekly groceries</h1><p class="muted">Shared list · edited just now</p>
<ul><li>Oat milk</li><li>Tomatoes</li><li>Coffee beans</li><li>Rice</li></ul>
<p><input id="q" placeholder="Add an item" value="Lemons"> <button>Add</button></p></main></body></html>`;
let composite = "";
const site = http.createServer((req, res) => {
  const body = req.url.startsWith("/composite") ? composite : demo;
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(body);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const SITE = `http://127.0.0.1:${site.address().port}`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "claude-fx-shots-"));
const env = { ...process.env, CLAUDE_FIREFOX_CONFIG_DIR: path.join(tmp, "cfg"), CLAUDE_FIREFOX_STATE_DIR: path.join(tmp, "state"), CLAUDE_FIREFOX_PORT: String(BRIDGE_PORT) };
const transport = new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, "server/index.js")], env, stderr: "pipe" });
const mcp = new Client({ name: "shots", version: "1.0.0" });
await mcp.connect(transport);
const token = JSON.parse(fs.readFileSync(path.join(tmp, "cfg/config.json"), "utf8")).token;
const tool = async (name, args = {}) => mcp.callTool({ name, arguments: args });

execFileSync("npx", ["web-ext", "build", "--ignore-files", "local-token.json", "--source-dir", "extension", "--artifacts-dir", path.join(tmp, "dist"), "--overwrite-dest", "--filename", "ext.zip"], { cwd: ROOT, stdio: "ignore" });
const xpiB64 = fs.readFileSync(path.join(tmp, "dist/ext.zip")).toString("base64");

async function withFirefox(scheme, fn) {
  const profileDir = path.join(os.homedir(), "snap/firefox/common", `claude-fx-shots-${crypto.randomBytes(4).toString("hex")}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const prefs = [
    ["extensions.webextensions.uuids", JSON.stringify({ [EXT_ID]: EXT_UUID })],
    ["browser.shell.checkDefaultBrowser", false],
    ["browser.aboutwelcome.enabled", false],
    ["datareporting.policy.dataSubmissionEnabled", false],
    ["toolkit.telemetry.reportingpolicy.firstRun", false],
    ["intl.locale.requested", LOCALE],
    ["layout.css.prefers-color-scheme.content-override", scheme === "dark" ? 0 : 1],
    ["ui.systemUsesDarkTheme", scheme === "dark" ? 1 : 0],
  ];
  fs.writeFileSync(path.join(profileDir, "user.js"), prefs.map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("\n") + "\n");
  const ff = spawn("firefox", ["-headless", "-no-remote", "-profile", profileDir, "--remote-debugging-port", String(BIDI_PORT), "--remote-allow-system-access"], { stdio: ["ignore", "ignore", "pipe"] });
  let ffErr = "";
  ff.stderr.on("data", (d) => (ffErr += d));
  for (let i = 0; i < 80 && !ffErr.includes("WebDriver BiDi listening"); i++) await sleep(250);
  const bidi = new WebSocket(`ws://127.0.0.1:${BIDI_PORT}/session`);
  await new Promise((r, j) => (bidi.once("open", r), bidi.once("error", j)));
  let id = 0;
  const pending = new Map();
  bidi.on("message", (m) => {
    const j = JSON.parse(m);
    if (j.id && pending.has(j.id)) {
      const { resolve, reject } = pending.get(j.id);
      pending.delete(j.id);
      j.type === "success" ? resolve(j.result) : reject(new Error(`BiDi: ${j.error} ${j.message}`));
    }
  });
  const bd = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    bidi.send(JSON.stringify({ id: n, method, params }));
  });
  try {
    await bd("session.new", { capabilities: {} });
    await bd("webExtension.install", { extensionData: { type: "base64", value: xpiB64 } });
    await fn(bd);
  } finally {
    await bd("browser.close").catch(() => {});
    bidi.close();
    await sleep(800);
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

async function run(bd, context, body, args = []) {
  const r = await bd("script.callFunction", {
    functionDeclaration: `async (argsJson) => { const a = JSON.parse(argsJson); const v = await (async () => { ${body} })(); return JSON.stringify(v ?? null); }`,
    arguments: [{ type: "string", value: JSON.stringify(args) }],
    awaitPromise: true,
    target: { context },
  });
  if (r.type === "exception") throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return JSON.parse(r.result.value);
}

async function shoot(bd, context, file, { width, height, fit } = {}) {
  if (width) await bd("browsingContext.setViewport", { context, viewport: { width, height: fit ? 200 : height || 600 } });
  await sleep(250);
  if (fit) {
    const h = await run(bd, context, `return Math.ceil(Math.max(document.body.getBoundingClientRect().height, document.body.scrollHeight));`);
    await bd("browsingContext.setViewport", { context, viewport: { width, height: h } });
    await sleep(200);
  }
  const { data } = await bd("browsingContext.captureScreenshot", { context });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(data, "base64"));
  console.log("✔", file);
  return data;
}

const ext = (p) => `moz-extension://${EXT_UUID}/${p}`;

for (const scheme of SCHEMES) {
  await withFirefox(scheme, async (bd) => {
    const tree = await bd("browsingContext.getTree", { maxDepth: 0 });
    const main = tree.contexts[0].context;
    await bd("browsingContext.navigate", { context: main, url: SITE + "/", wait: "complete" });
    const { context: ui } = await bd("browsingContext.create", { type: "tab", background: true });
    await bd("browsingContext.navigate", { context: ui, url: ext("options.html"), wait: "complete" });
    const setSettings = (tok, port) => run(bd, ui, `await browser.storage.local.set({ settings: { token: a[0], port: a[1], profile: "Work", extraBlocked: [] } }); return true;`, [tok, port]);
    const enable = (on) => run(bd, ui, `
      const [t] = await browser.tabs.query({ url: "http://127.0.0.1/*" });
      await browser.runtime.sendMessage({ cmd: "ui:setEnabled", on: a[0], scope: "tab", tabId: t.id, windowId: t.windowId });
      return true;`, [on]);
    const popup = async (name) => {
      // Background tabs don't run CSS transitions in headless Firefox: bring it to the front.
      await bd("browsingContext.activate", { context: ui });
      await bd("browsingContext.navigate", { context: ui, url: ext("popup.html"), wait: "complete" });
      await sleep(700);
      const sw = await run(bd, ui, `return document.getElementById("enabled").checked;`);
      console.log(`  ${name}: switch ${sw ? "on" : "off"}`);
      return shoot(bd, ui, `popup-${name}-${scheme}.png`, { width: 360, fit: true });
    };

    // Paused. (In this harness the active tab is the extension page itself, which is protected;
    // pick "This window" so the popup doesn't show the "protected page" hint.)
    await setSettings(token, BRIDGE_PORT);
    await run(bd, ui, `await browser.runtime.sendMessage({ cmd: "ui:setPreferredScope", kind: "window" }); return true;`);
    await popup("paused");
    // No token
    await setSettings("", BRIDGE_PORT);
    await enable(true);
    await sleep(800);
    await popup("no-token");
    // Wrong token
    await setSettings("wrong-token", BRIDGE_PORT);
    await sleep(1500);
    await popup("auth-failed");
    // No bridge (nothing listening on this port)
    await setSettings(token, 18797);
    await sleep(1500);
    await popup("no-bridge");
    // Connected
    await setSettings(token, BRIDGE_PORT);
    for (let i = 0; i < 20; i++) {
      const s = await run(bd, ui, `return browser.runtime.sendMessage({ cmd: "ui:getState" });`);
      if (s.connStatus === "connected") break;
      await sleep(400);
    }
    // a few actions so the log has content
    await tool("navigate", { url: SITE + "/" });
    await tool("get_page_text");
    await tool("read_page");
    await tool("type", { selector: "#q", text: "Lemons", clear: true });
    await tool("navigate", { url: "about:addons" });
    await tool("screenshot");
    const popupData = await popup("connected");

    await bd("browsingContext.navigate", { context: ui, url: ext("options.html"), wait: "complete" });
    await shoot(bd, ui, `options-${scheme}.png`, { width: 1280, height: 800 });
    await shoot(bd, ui, `options-full-${scheme}.png`, { width: 1280, fit: true });
    await bd("browsingContext.navigate", { context: ui, url: ext("log.html"), wait: "complete" });
    await sleep(500);
    await shoot(bd, ui, `log-${scheme}.png`, { width: 1280, height: 800 });

    // Controlled tab with the orange frame
    await bd("browsingContext.activate", { context: main });
    await bd("browsingContext.setViewport", { context: main, viewport: { width: 1280, height: 800 } });
    await tool("get_page_text"); // the orange frame only shows while Claude acts on the tab
    await sleep(500);
    const pageData = await shoot(bd, main, `tab-controlled-${scheme}.png`);

    // Store screenshot: controlled tab with the popup drawn on top (1280×800)
    composite = `<!doctype html><html><body style="margin:0;width:1280px;height:800px;overflow:hidden;position:relative">
      <img src="data:image/png;base64,${pageData}" style="position:absolute;inset:0;width:1280px;height:800px">
      <img src="data:image/png;base64,${popupData}" style="position:absolute;top:48px;right:24px;width:360px;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.35)">
      </body></html>`;
    await bd("browsingContext.navigate", { context: main, url: SITE + "/composite", wait: "complete" });
    await sleep(500);
    await shoot(bd, main, `store-popup-${scheme}.png`);
    await enable(false);
  });
}

await mcp.close().catch(() => {});
site.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nScreenshots in ${OUT}`);
process.exit(0);
