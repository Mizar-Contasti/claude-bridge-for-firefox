"use strict";
/* global t, ClaudeBlocklist */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { port: 18777, token: "", profile: "", extraBlocked: [] };
const HOME = browser.runtime.getManifest().homepage_url;

const PILL = {
  off: ["idle", "stateOffTitle"],
  connected: ["active", "stateConnectedTitle"],
  connecting: ["waiting", "stateConnectingTitle"],
  no_bridge: ["waiting", "stateNoBridgeTitle"],
  no_token: ["problem", "stateNoTokenTitle"],
  auth_failed: ["problem", "stateAuthFailedTitle"],
};

async function load() {
  const { settings } = await browser.storage.local.get("settings");
  const s = { ...DEFAULTS, ...(settings || {}) };
  $("token").value = s.token;
  $("port").value = s.port;
  $("profile").value = s.profile;
  $("extra").value = (s.extraBlocked || []).join("\n");
  const list = $("builtin");
  list.textContent = "";
  for (const d of ClaudeBlocklist.BLOCKED_DOMAINS) {
    const li = document.createElement("li");
    li.textContent = d;
    list.append(li);
  }
  $("guideLink").href = `${HOME}#readme`;
  $("sourceLink").href = HOME;
}

async function renderStatus() {
  const s = await browser.runtime.sendMessage({ cmd: "ui:getState" });
  const key = s.enabled ? s.connStatus : "off";
  const [tone, label] = PILL[key] || PILL.connecting;
  const pill = $("connPill");
  pill.dataset.tone = tone;
  const text = t(label);
  if (pill.textContent !== text) pill.textContent = text;
}

function portValid() {
  const v = Number($("port").value);
  const ok = Number.isInteger(v) && v >= 1024 && v <= 65535;
  $("port").setAttribute("aria-invalid", ok ? "false" : "true");
  $("portError").hidden = ok;
  return ok;
}

$("port").addEventListener("input", () => {
  if ($("port").getAttribute("aria-invalid") === "true") portValid();
});

$("toggleToken").addEventListener("click", () => {
  const input = $("token");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  $("toggleToken").setAttribute("aria-pressed", String(show));
  $("toggleToken").textContent = t(show ? "tokenHide" : "tokenShow");
});

let savedTimer;
$("f").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!portValid()) {
    $("port").focus();
    return;
  }
  const settings = {
    token: $("token").value.trim(),
    port: Number($("port").value),
    profile: $("profile").value.trim(),
    extraBlocked: $("extra").value.split("\n").map((x) => x.trim()).filter(Boolean),
  };
  await browser.storage.local.set({ settings });
  const { enabled } = await browser.runtime.sendMessage({ cmd: "ui:getState" });
  $("saved").textContent = t(enabled ? "savedReconnect" : "saved");
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($("saved").textContent = ""), 4000);
  renderStatus();
});

load();
renderStatus();
setInterval(renderStatus, 1500);
