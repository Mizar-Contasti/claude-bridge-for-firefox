"use strict";
// Lista de lugares que Claude nunca puede tocar. Se carga antes de background.js.

// Solo se permiten páginas web normales. Todo lo demás (about:, moz-extension:,
// file:, view-source:, data:, chrome:, resource:...) queda bloqueado, lo que cubre
// about:addons, about:preferences, about:config, about:debugging, about:logins
// y las páginas internas de cualquier extensión (incluidos los gestores de contraseñas).
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

// Dominios bloqueados (incluye subdominios).
const BLOCKED_DOMAINS = [
  // Mozilla: gestión de extensiones y cuenta/sincronización (contraseñas sincronizadas)
  "addons.mozilla.org",
  "accounts.firefox.com",
  "monitor.firefox.com",
  // Gestores de contraseñas (bóvedas web)
  "bitwarden.com",
  "bitwarden.eu",
  "bitwarden.net",
  "1password.com",
  "1password.eu",
  "1password.ca",
  "lastpass.com",
  "dashlane.com",
  "keepersecurity.com",
  "keepersecurity.eu",
  "nordpass.com",
  "pass.proton.me",
  "roboform.com",
  "enpass.io",
  "passbolt.com",
  "zoho.com/vault",
  "myki.com",
  "keeper.io",
  "passwords.google.com",
];

function hostMatches(host, path, rule) {
  const [rHost, ...rPath] = rule.split("/");
  const hostOk = host === rHost || host.endsWith("." + rHost);
  if (!hostOk) return false;
  if (rPath.length === 0) return true;
  return path.startsWith("/" + rPath.join("/"));
}

/**
 * Devuelve null si la URL está permitida o un texto con el motivo del bloqueo.
 * extraDomains: dominios que el usuario añadió en Ajustes.
 */
function blockReason(url, extraDomains = []) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "invalid URL";
  }
  if (!ALLOWED_PROTOCOLS.has(u.protocol)) {
    return `the ${u.protocol} protocol is blocked (only http and https are allowed)`;
  }
  const host = u.hostname.toLowerCase();
  for (const rule of [...BLOCKED_DOMAINS, ...extraDomains]) {
    const r = String(rule).trim().toLowerCase();
    if (r && hostMatches(host, u.pathname, r)) {
      return `${host} is on the blocklist`;
    }
  }
  return null;
}

if (typeof globalThis !== "undefined") {
  globalThis.ClaudeBlocklist = { blockReason, BLOCKED_DOMAINS };
}
