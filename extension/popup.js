"use strict";
/* global t, ClaudeBlocklist */
const $ = (id) => document.getElementById(id);
const send = (msg) => browser.runtime.sendMessage(msg);
const HINTS = { tab: "scopeTabHint", window: "scopeWindowHint", all: "scopeAllHint" };
const SETUP_URL = browser.runtime.getManifest().homepage_url;

let state = null;
let busy = false;

async function currentTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function selectedKind() {
  const r = document.querySelector('input[name="scope"]:checked');
  return r ? r.value : "tab";
}

// What the status card says, from the background page's state.
function describe(s) {
  if (!s.enabled) return { tone: "idle", title: "stateOffTitle", body: "stateOffBody" };
  if (!s.scope) return { tone: "problem", title: "stateNoScopeTitle", body: "stateNoScopeBody", action: ["actionUseThisTab", useThisTab] };
  switch (s.connStatus) {
    case "connected":
      return { tone: "active", title: "stateConnectedTitle", body: "stateConnectedBody" };
    case "no_token":
      return { tone: "problem", title: "stateNoTokenTitle", body: "stateNoTokenBody", action: ["actionOpenSettings", openOptions] };
    case "auth_failed":
      return { tone: "problem", title: "stateAuthFailedTitle", body: "stateAuthFailedBody", action: ["actionOpenSettings", openOptions] };
    case "no_bridge":
      return { tone: "waiting", title: "stateNoBridgeTitle", body: "stateNoBridgeBody", action: ["actionSetupGuide", openGuide] };
    default:
      return { tone: "waiting", title: "stateConnectingTitle", body: "stateConnectingBody" };
  }
}

let actionHandler = null;
// Only touch the DOM when text changes, so screen readers don't re-announce the live region.
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
$("statusAction").addEventListener("click", () => actionHandler && actionHandler());

async function render() {
  const s = await send({ cmd: "ui:getState" });
  state = s;
  $("enabled").checked = s.enabled;
  const logo = s.enabled ? "icons/on.svg" : "icons/off.svg";
  if (!$("logo").src.endsWith(logo)) $("logo").src = logo;

  const d = describe(s);
  const card = $("status");
  card.dataset.tone = d.tone;
  setText($("statusTitle"), t(d.title));
  setText($("statusBody"), t(d.body));
  const btn = $("statusAction");
  if (d.action) {
    setText(btn, t(d.action[0]));
    actionHandler = d.action[1];
    btn.hidden = false;
  } else {
    btn.hidden = true;
    actionHandler = null;
  }

  // Scope: the live scope while on, otherwise the user's last choice.
  const kind = (s.enabled && s.scope && s.scope.kind) || s.preferredScope || "tab";
  if (!busy) {
    const radio = document.querySelector(`input[name="scope"][value="${kind}"]`);
    if (radio) radio.checked = true;
  }
  let hint = t(HINTS[selectedKind()]);
  if (s.enabled && s.scope) hint += ` ${t("scopeCount", [String(s.tabCount)])}`;
  setText($("scopeHint"), hint);

  const tab = await currentTab();
  const protectedHere = selectedKind() === "tab" && tab && ClaudeBlocklist.blockReason(tab.url) && !(s.enabled && s.scope);
  $("scopeWarn").hidden = !protectedHere;

  $("permBox").hidden = s.hostPerm;
}

async function applyScope(kind) {
  const tab = await currentTab();
  await send({ cmd: "ui:setPreferredScope", kind });
  if (state && state.enabled) await send({ cmd: "ui:setScope", kind, tabId: tab.id, windowId: tab.windowId });
}

async function useThisTab() {
  document.querySelector('input[name="scope"][value="tab"]').checked = true;
  await applyScope("tab");
  render();
}

function openOptions() {
  browser.runtime.openOptionsPage();
  window.close();
}

function openGuide() {
  browser.tabs.create({ url: SETUP_URL });
  window.close();
}

$("enabled").addEventListener("change", async (e) => {
  busy = true;
  try {
    const tab = await currentTab();
    await send({ cmd: "ui:setEnabled", on: e.target.checked, scope: selectedKind(), tabId: tab.id, windowId: tab.windowId });
  } finally {
    busy = false;
  }
  render();
});

for (const r of document.querySelectorAll('input[name="scope"]')) {
  r.addEventListener("change", async () => {
    busy = true;
    try {
      await applyScope(r.value);
    } finally {
      busy = false;
    }
    render();
  });
}

$("grantPerm").addEventListener("click", async () => {
  await browser.permissions.request({ origins: ["<all_urls>"] });
  render();
});
$("openLog").addEventListener("click", () => {
  browser.tabs.create({ url: browser.runtime.getURL("log.html") });
  window.close();
});
$("openOptions").addEventListener("click", openOptions);

render();
setInterval(render, 1500);
