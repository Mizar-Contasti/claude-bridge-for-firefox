#!/usr/bin/env node
// MCP server (stdio) with tools to drive Firefox through the "Claude Bridge for Firefox"
// extension. See README.md. Independent project, not affiliated with Anthropic.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Bridge } from "./bridge.js";

const VERSION = "0.2.0";
const CONFIG_DIR = process.env.CLAUDE_FIREFOX_CONFIG_DIR || path.join(os.homedir(), ".config", "claude-firefox");
const STATE_DIR = process.env.CLAUDE_FIREFOX_STATE_DIR || path.join(os.homedir(), ".local", "state", "claude-firefox");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const LOG_FILE = path.join(STATE_DIR, "acciones.log");

// ------------------------------------------------------------ configuración y token

function loadConfig() {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  let cfg = {};
  if (fs.existsSync(CONFIG_FILE)) cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  let changed = false;
  if (!cfg.token) {
    cfg.token = crypto.randomBytes(24).toString("base64url");
    changed = true;
  }
  if (!cfg.port) {
    cfg.port = 18777;
    changed = true;
  }
  if (changed) fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  fs.chmodSync(CONFIG_FILE, 0o600);
  if (process.env.CLAUDE_FIREFOX_PORT) cfg.port = Number(process.env.CLAUDE_FIREFOX_PORT);
  // Copia el token dentro de la carpeta de la extensión (solo la usa la versión cargada
  // desde about:debugging; no se incluye al empaquetar). Así no hay que pegarlo a mano.
  if (!process.env.CLAUDE_FIREFOX_CONFIG_DIR) {
    const extDir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "extension");
    const f = path.join(extDir, "local-token.json");
    const body = JSON.stringify({ token: cfg.token, port: cfg.port }) + "\n";
    try {
      if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== body) fs.writeFileSync(f, body, { mode: 0o600 });
    } catch {
      /* opcional */
    }
  }
  return cfg;
}

const cfg = loadConfig();

if (process.argv.includes("--print-token")) {
  console.log(`Token: ${cfg.token}\nPort:  ${cfg.port}\n(stored in ${CONFIG_FILE})`);
  process.exit(0);
}

// ------------------------------------------------------------ registro

fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
function stderr(msg) {
  process.stderr.write(`[claude-firefox] ${msg}\n`);
}
function summarize(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (k === "save_to") continue;
    out[k] = typeof v === "string" && v.length > 120 ? v.slice(0, 120) + "…" : v;
  }
  return out;
}
function audit(entry) {
  try {
    fs.appendFileSync(LOG_FILE, JSON.stringify({ t: new Date().toISOString(), pid: process.pid, ...entry }) + "\n", { mode: 0o600 });
  } catch (e) {
    stderr(`could not write the log: ${e.message}`);
  }
}

// ------------------------------------------------------------ puente

const bridge = new Bridge({ port: cfg.port, token: cfg.token, log: stderr });
await bridge.start();

// ------------------------------------------------------------ MCP

const server = new McpServer(
  { name: "firefox", version: VERSION },
  {
    instructions:
      "Tools to drive the user's real Firefox through the Claude Bridge extension. " +
      "They only work in the tab, window or all tabs the user allowed, and only while the extension is switched on. " +
      "Password fields, password managers and Firefox's internal pages can never be read or written. " +
      "Typical flow: status → navigate → read_page (or get_page_text) → click/type using ref_N → screenshot.",
  }
);

const browserParam = z.string().optional().describe("Firefox profile name (only needed when several are connected; see status)");
const tabParam = z.number().int().optional().describe("Tab id (from tabs_list). Defaults to the current tab in the allowed scope");

function text(obj) {
  return { content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) }] };
}

function tool(name, description, shape, handler) {
  server.registerTool(name, { description, inputSchema: shape }, async (args) => {
    const started = Date.now();
    try {
      const res = await handler(args);
      audit({ tool: name, browser: args.browser, params: summarize(args), ok: true, ms: Date.now() - started });
      return res;
    } catch (e) {
      audit({ tool: name, browser: args.browser, params: summarize(args), ok: false, error: e.message, ms: Date.now() - started });
      return { isError: true, content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  });
}

const call = (method, args, params, opts = {}) => bridge.call(method, params, { browser: args.browser, ...opts });

tool("status", "Shows the connected Firefox profiles, whether the extension is on, and which tab, window or all tabs the user allowed.", { browser: browserParam }, async (args) => {
  const list = await bridge.list();
  const out = { bridge: { mode: bridge.mode, port: cfg.port }, browsers: list };
  if (list.length) {
    try {
      out.detail = await call("status", args, {}, { timeoutMs: 8000 });
    } catch (e) {
      out.detail = `(${e.message})`;
    }
  }
  return text(out);
});

tool("tabs_list", "Lists the tabs inside the scope the user allowed.", { browser: browserParam }, async (args) => text(await call("tabs_list", args, {})));

tool(
  "tab_open",
  "Opens a new tab (inside the allowed window) and adds it to the scope. Waits for it to load.",
  { url: z.string().optional().describe("http(s) URL. Empty = blank tab"), active: z.boolean().optional(), browser: browserParam },
  async (args) => text(await call("tab_open", args, { url: args.url, active: args.active }))
);

tool("tab_close", "Closes a tab in the scope.", { tabId: z.number().int(), browser: browserParam }, async (args) => text(await call("tab_close", args, { tabId: args.tabId })));

tool("tab_select", "Brings a tab in the scope to the front and makes it the current tab.", { tabId: z.number().int(), browser: browserParam }, async (args) =>
  text(await call("tab_select", args, { tabId: args.tabId }))
);

tool(
  "navigate",
  'Goes to a URL in the current tab (or tabId) and waits for it to load. Use "back" or "forward" for history.',
  { url: z.string().describe('http(s) URL, "back" or "forward"'), tabId: tabParam, browser: browserParam },
  async (args) => text(await call("navigate", args, { url: args.url, tabId: args.tabId }))
);

tool("reload", "Reloads the tab.", { tabId: tabParam, browser: browserParam }, async (args) => text(await call("reload", args, { tabId: args.tabId })));

tool(
  "get_page_text",
  "Returns the visible text of the page (without form field values).",
  { tabId: tabParam, max_chars: z.number().int().positive().optional().describe("Maximum characters (default 30000)"), browser: browserParam },
  async (args) => {
    const r = await call("get_text", args, { tabId: args.tabId, maxChars: args.max_chars });
    return text(`URL: ${r.url}\nTitle: ${r.title}\n${r.truncated ? `(truncated to ${r.text.length} of ${r.length} characters)\n` : ""}\n${r.text}`);
  }
);

tool(
  "read_page",
  'Simplified accessibility tree. Each interactive element has a ref_N to use with click/type. filter="interactive" (default) or "all" (adds paragraphs, lists and regions).',
  { filter: z.enum(["interactive", "all"]).optional(), tabId: tabParam, max_chars: z.number().int().positive().optional(), browser: browserParam },
  async (args) => {
    const r = await call("read_page", args, { tabId: args.tabId, filter: args.filter, maxChars: args.max_chars });
    return text(`URL: ${r.url}\nTitle: ${r.title}\n${r.refsNote}${r.truncated ? "\n(truncated)" : ""}\n\n${r.tree || "(no elements)"}`);
  }
);

tool("find", "Finds visible elements by text, label, placeholder or href. Returns lines with ref_N.", { query: z.string(), tabId: tabParam, browser: browserParam }, async (args) => {
  const r = await call("find", args, { query: args.query, tabId: args.tabId });
  return text(`${r.count} match(es):\n${r.matches}`);
});

tool(
  "click",
  "Clicks an element (by ref_N from read_page/find, by CSS selector, or by x,y viewport coordinates in CSS pixels). Waits if the click starts a navigation.",
  { ref: z.string().optional(), selector: z.string().optional(), x: z.number().optional(), y: z.number().optional(), tabId: tabParam, browser: browserParam },
  async (args) => text(await call("click", args, { ref: args.ref, selector: args.selector, x: args.x, y: args.y, tabId: args.tabId }))
);

tool(
  "type",
  "Types text into a field (ref_N or selector; if omitted, the focused field). Never works on password fields. On a <select>, picks the option by text or value.",
  {
    text: z.string(),
    ref: z.string().optional(),
    selector: z.string().optional(),
    clear: z.boolean().optional().describe("Clear the field before typing"),
    submit: z.boolean().optional().describe("Press Enter / submit the form afterwards"),
    tabId: tabParam,
    browser: browserParam,
  },
  async (args) => text(await call("type", args, { text: args.text, ref: args.ref, selector: args.selector, clear: args.clear, submit: args.submit, tabId: args.tabId }))
);

tool(
  "press_key",
  "Sends a key (Enter, Escape, Tab, ArrowDown…) to the focused element or to ref_N. These are synthetic events: they do not trigger browser shortcuts.",
  { key: z.string(), ref: z.string().optional(), tabId: tabParam, browser: browserParam },
  async (args) => text(await call("press_key", args, { key: args.key, ref: args.ref, tabId: args.tabId }))
);

tool(
  "scroll",
  "Scrolls the page (up/down/left/right, amount in screens, default 0.8) or scrolls a ref_N into view.",
  { direction: z.enum(["up", "down", "left", "right"]).optional(), amount: z.number().positive().optional(), ref: z.string().optional(), tabId: tabParam, browser: browserParam },
  async (args) => text(await call("scroll", args, { direction: args.direction, amount: args.amount, ref: args.ref, tabId: args.tabId }))
);

tool(
  "screenshot",
  "Captures the visible part of the tab and returns it as a PNG image. save_to also saves a copy to disk.",
  { tabId: tabParam, save_to: z.string().optional().describe("Absolute path where the PNG is saved"), browser: browserParam },
  async (args) => {
    const r = await call("screenshot", args, { tabId: args.tabId });
    const b64 = String(r.dataUrl).replace(/^data:image\/png;base64,/, "");
    let saved = "";
    if (args.save_to) {
      const dest = path.resolve(args.save_to);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(b64, "base64"));
      saved = `\nSaved to ${dest}`;
    }
    const vp = r.viewport ? `\nViewport: ${r.viewport.width}x${r.viewport.height} CSS px, devicePixelRatio ${r.viewport.devicePixelRatio}, scrollY ${r.viewport.scrollY}` : "";
    return {
      content: [
        { type: "image", data: b64, mimeType: "image/png" },
        { type: "text", text: `Screenshot of ${r.url} (${r.title})${vp}${saved}` },
      ],
    };
  }
);

tool("wait", "Waits a few seconds (max 30) for the page to finish something.", { seconds: z.number().positive().max(30) }, async (args) => {
  await new Promise((r) => setTimeout(r, args.seconds * 1000));
  return text(`Waited ${args.seconds} s`);
});

tool("action_log", "Shows the latest actions logged by the bridge (file ~/.local/state/claude-firefox/acciones.log).", { lines: z.number().int().positive().max(200).optional() }, async (args) => {
  if (!fs.existsSync(LOG_FILE)) return text("(log is empty)");
  const lines = fs.readFileSync(LOG_FILE, "utf8").trim().split("\n");
  return text(lines.slice(-(args.lines || 30)).join("\n"));
});

const transport = new StdioServerTransport();
await server.connect(transport);
stderr(`MCP ready (bridge ${bridge.mode}, port ${cfg.port})`);

const shutdown = () => {
  bridge.close();
  process.exit(0);
};
process.stdin.on("close", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
