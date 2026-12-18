// Puente WebSocket entre el servidor MCP y la extensión de Firefox.
//
// - Escucha SOLO en 127.0.0.1 (nunca en 0.0.0.0).
// - Cada conexión debe autenticarse con el token compartido en los primeros 5 s.
// - Se rechaza cualquier conexión que venga de una página web (cabecera Origin http/https)
//   y cualquier petición con un Host distinto de 127.0.0.1/localhost (anti DNS rebinding).
// - Si el puerto ya está ocupado por otro proceso del puente (otra sesión de Claude Code),
//   este proceso se conecta a él como "cliente" y le reenvía las llamadas.

import http from "node:http";
import crypto from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";

const HELLO_TIMEOUT_MS = 5000;
const PING_EVERY_MS = 20000;

function tokenOk(given, expected) {
  if (typeof given !== "string" || !given) return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export class Bridge {
  constructor({ port, token, log = () => {} }) {
    this.port = port;
    this.token = token;
    this.log = log;
    this.mode = "starting"; // primary | secondary | starting
    this.extensions = new Map(); // id -> { ws, profile, version, enabled, scope, connectedAt }
    this.pending = new Map(); // id -> { resolve, reject, timer }
    this.nextId = 1;
    this.upstream = null; // WebSocket hacia el primario cuando somos secundarios
    this.closed = false;
  }

  async start() {
    try {
      await this.#listen();
      this.mode = "primary";
      this.log(`puente primario escuchando en 127.0.0.1:${this.port}`);
    } catch (e) {
      if (e.code !== "EADDRINUSE") throw e;
      await this.#connectUpstream();
    }
  }

  // ------------------------------------------------------------ modo primario

  #listen() {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        res.writeHead(426, { "content-type": "text/plain; charset=utf-8" });
        res.end("Solo WebSocket\n");
      });
      server.once("error", reject);
      server.listen(this.port, "127.0.0.1", () => {
        server.off("error", reject);
        server.on("error", (e) => this.log(`error del servidor: ${e.message}`));
        // El WebSocketServer se crea solo después de obtener el puerto.
        this.wss = this.#makeWss(server);
        this.server = server;
        this.pingTimer = setInterval(() => this.#pingAll(), PING_EVERY_MS);
        resolve();
      });
    });
  }

  #makeWss(server) {
    const wss = new WebSocketServer({
      server,
      maxPayload: 64 * 1024 * 1024,
      verifyClient: (info, cb) => {
        const host = String(info.req.headers.host || "");
        const origin = info.origin || info.req.headers.origin || "";
        if (host !== `127.0.0.1:${this.port}` && host !== `localhost:${this.port}`) {
          this.log(`connection refused: Host not allowed (${host})`);
          return cb(false, 403, "Host no permitido");
        }
        if (origin && !origin.startsWith("moz-extension://")) {
          this.log(`connection refused: Origin not allowed (${origin})`);
          return cb(false, 403, "Origen no permitido");
        }
        cb(true);
      },
    });
    wss.on("connection", (ws, req) => this.#onConnection(ws, req));
    wss.on("error", (e) => this.log(`error del WebSocket: ${e.message}`));
    return wss;
  }

  #onConnection(ws, req) {
    const origin = req.headers.origin || "";
    let authed = false;
    const helloTimer = setTimeout(() => ws.close(4401, "not authenticated"), HELLO_TIMEOUT_MS);
    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!authed) {
        clearTimeout(helloTimer);
        if (msg.type !== "hello" || !tokenOk(msg.token, this.token)) {
          this.log(`connection refused (bad token) origin=${origin || "-"}`);
          ws.close(4401, "bad token");
          return;
        }
        if (msg.role === "extension" && origin.startsWith("moz-extension://")) {
          authed = true;
          const id = `ext${this.nextId++}`;
          ws.alive = true;
          this.extensions.set(id, { ws, profile: String(msg.profile || "Firefox").slice(0, 60), version: msg.version, enabled: null, scope: null, connectedAt: new Date().toISOString() });
          ws.on("close", (code) => {
            this.extensions.delete(id);
            this.#failPendingFor(id, "Firefox disconnected from the bridge");
            this.log(`extension disconnected: ${id} (code ${code})`);
          });
          ws.send(JSON.stringify({ type: "welcome", id }));
          this.log(`extension connected: ${id} (${msg.profile})`);
          return;
        }
        if (msg.role === "client" && !origin) {
          authed = true;
          ws.send(JSON.stringify({ type: "welcome" }));
          return;
        }
        ws.close(4401, "rol no permitido");
        return;
      }
      this.#onAuthedMessage(ws, msg);
    });
    ws.on("pong", () => (ws.alive = true));
  }

  #onAuthedMessage(ws, msg) {
    if (msg.type === "pong") {
      ws.alive = true;
      return;
    }
    if (msg.type === "response") {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(msg.error || "error in the extension"));
      return;
    }
    if (msg.type === "status") {
      for (const ext of this.extensions.values()) {
        if (ext.ws === ws) {
          ext.enabled = msg.enabled;
          ext.scope = msg.scope;
        }
      }
      return;
    }
    // Mensajes de clientes secundarios
    if (msg.type === "call") {
      this.call(msg.method, msg.params, { browser: msg.browser, timeoutMs: msg.timeoutMs }).then(
        (result) => ws.send(JSON.stringify({ type: "result", id: msg.id, ok: true, result })),
        (e) => ws.send(JSON.stringify({ type: "result", id: msg.id, ok: false, error: e.message }))
      );
      return;
    }
    if (msg.type === "list") {
      ws.send(JSON.stringify({ type: "result", id: msg.id, ok: true, result: this.#listLocal() }));
    }
  }

  #pingAll() {
    for (const [id, ext] of this.extensions) {
      if (!ext.ws.alive) {
        this.log(`extension did not answer the last ping, closing: ${id}`);
        ext.ws.terminate();
        continue;
      }
      ext.ws.alive = false;
      ext.ws.ping();
      try {
        ext.ws.send(JSON.stringify({ type: "ping" }));
      } catch {
        /* nada */
      }
    }
  }

  #failPendingFor(extId, reason) {
    for (const [id, p] of this.pending) {
      if (p.extId === extId) {
        clearTimeout(p.timer);
        this.pending.delete(id);
        p.reject(new Error(reason));
      }
    }
  }

  #listLocal() {
    return [...this.extensions.entries()].map(([id, e]) => ({ id, profile: e.profile, version: e.version, enabled: e.enabled, scope: e.scope, connectedAt: e.connectedAt }));
  }

  #pick(browserName) {
    const all = [...this.extensions.entries()];
    if (!all.length) {
      throw new Error(
        "No Firefox is connected. Ask the user to click the Claude Bridge button in Firefox, switch it on and choose what Claude can use."
      );
    }
    if (browserName) {
      const want = String(browserName).toLowerCase();
      const hit = all.find(([id, e]) => e.profile.toLowerCase() === want || id === browserName);
      if (!hit) throw new Error(`No connected Firefox is called "${browserName}". Connected: ${all.map(([, e]) => e.profile).join(", ")}`);
      return hit;
    }
    if (all.length === 1) return all[0];
    const ready = all.filter(([, e]) => e.enabled && e.scope);
    if (ready.length === 1) return ready[0];
    throw new Error(`Several Firefox profiles are connected (${all.map(([, e]) => e.profile).join(", ")}). Pick one with the "browser" parameter.`);
  }

  // ------------------------------------------------------------ modo secundario

  #connectUpstream() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/`);
      let welcomed = false;
      ws.on("open", () => ws.send(JSON.stringify({ type: "hello", role: "client", token: this.token })));
      ws.on("message", (raw) => {
        let msg;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        if (msg.type === "welcome") {
          welcomed = true;
          this.upstream = ws;
          this.mode = "secondary";
          this.log(`puerto ${this.port} ocupado por otro puente: funcionando como cliente suyo`);
          resolve();
          return;
        }
        if (msg.type === "result") {
          const p = this.pending.get(msg.id);
          if (!p) return;
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.ok) p.resolve(msg.result);
          else p.reject(new Error(msg.error));
        }
      });
      ws.on("close", (code) => {
        if (!welcomed) {
          reject(new Error(code === 4401 ? "The bridge already running on that port rejected the token (different config?)" : `Could not use port ${this.port}: another program is using it`));
          return;
        }
        this.upstream = null;
        this.mode = "starting";
        for (const [id, p] of this.pending) {
          clearTimeout(p.timer);
          this.pending.delete(id);
          p.reject(new Error("Lost the connection to the primary bridge"));
        }
        if (!this.closed) setTimeout(() => this.start().catch((e) => this.log(`reintento fallido: ${e.message}`)), 500 + Math.random() * 1000);
      });
      ws.on("error", () => {
        /* close se encarga */
      });
    });
  }

  async #ensureStarted() {
    if (this.mode === "primary" || this.mode === "secondary") return;
    for (let i = 0; i < 20 && this.mode === "starting"; i++) await new Promise((r) => setTimeout(r, 250));
    if (this.mode === "starting") await this.start();
  }

  #upstreamRequest(payload, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Tiempo de espera agotado"));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.upstream.send(JSON.stringify({ ...payload, id }));
    });
  }

  // ------------------------------------------------------------ API pública

  async list() {
    await this.#ensureStarted();
    if (this.mode === "secondary") return this.#upstreamRequest({ type: "list" }, 5000);
    return this.#listLocal();
  }

  async call(method, params = {}, { browser, timeoutMs = 45000 } = {}) {
    await this.#ensureStarted();
    if (this.mode === "secondary") return this.#upstreamRequest({ type: "call", method, params, browser, timeoutMs }, timeoutMs + 2000);
    const [extId, ext] = this.#pick(browser);
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Firefox did not answer "${method}" in time`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, extId });
      ext.ws.send(JSON.stringify({ type: "request", id, method, params }));
    });
  }

  close() {
    this.closed = true;
    clearInterval(this.pingTimer);
    if (this.upstream) this.upstream.close();
    if (this.wss) for (const c of this.wss.clients) c.close(1001, "puente cerrado");
    if (this.server) this.server.close();
  }
}
