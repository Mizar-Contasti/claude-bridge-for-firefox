"use strict";
/* global t */
const $ = (id) => document.getElementById(id);
const LEGACY = { "usuario:activar": "user:on", "usuario:pausar": "user:off", "usuario:ambito": "user:scope" };
const timeFmt = new Intl.DateTimeFormat(browser.i18n.getUILanguage(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dateFmt = new Intl.DateTimeFormat(browser.i18n.getUILanguage(), { dateStyle: "medium" });
const fullFmt = new Intl.DateTimeFormat(browser.i18n.getUILanguage(), { dateStyle: "full", timeStyle: "medium" });

let lastJson = "";

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter((k) => k != null));
  return n;
}

function kindOf(e) {
  if (e.ok) return "ok";
  return /block|protect|outside the scope|paused|sensitive|password|bloque|protegid|fuera del ámbito|contraseña/i.test(e.error || "") ? "blocked" : "error";
}

function actionLabel(method) {
  const key = `act_${method.replace(":", "_")}`;
  const label = browser.i18n.getMessage(key);
  return label || method;
}

function details(params) {
  if (!params || typeof params !== "object" || !Object.keys(params).length) return null;
  const dl = el("dl");
  for (const [k, v] of Object.entries(params)) {
    const val = typeof v === "string" ? v : JSON.stringify(v);
    dl.append(el("dt", { text: k }), el("dd", { text: val }));
  }
  return dl;
}

async function load() {
  const { log = [] } = await browser.runtime.sendMessage({ cmd: "ui:getLog" });
  const filter = $("filter").value;
  const json = JSON.stringify([log.length, log.at(-1), filter]);
  if (json === lastJson) return;
  lastJson = json;

  const entries = [...log].reverse().map((e) => ({ ...e, method: LEGACY[e.method] || e.method }))
    .filter((e) => filter === "all" || !e.ok);
  const rows = $("rows");
  rows.textContent = "";
  let lastDay = "";
  for (const e of entries) {
    const d = new Date(e.t);
    const day = dateFmt.format(d);
    if (day !== lastDay) {
      rows.append(el("tr", {}, el("td", { colspan: "4", class: "muted small", text: day })));
      lastDay = day;
    }
    const kind = kindOf(e);
    const byUser = e.method.startsWith("user:");
    const result = el("td", { class: "result" },
      el("span", { class: `badge ${kind}`, text: t(kind === "ok" ? "resultOk" : kind === "blocked" ? "resultBlocked" : "resultError") }),
      e.ok ? null : el("span", { class: "why", text: e.error || "" }));
    rows.append(el("tr", byUser ? { class: "user" } : {},
      el("td", { class: "time" }, el("time", { datetime: e.t, title: fullFmt.format(d), text: timeFmt.format(d) })),
      el("td", { class: "action" },
        el("span", { text: actionLabel(e.method) }),
        el("span", { class: "method", text: e.method })),
      el("td", { class: "details" }, details(e.params)),
      result));
  }
  const none = entries.length === 0;
  $("table").hidden = none;
  $("empty").hidden = !none;
  const filteredOut = filter !== "all" && log.length > 0;
  $("emptyTitle").textContent = t(filteredOut ? "logEmptyFiltered" : "logEmptyTitle");
  $("emptyBody").textContent = filteredOut ? "" : t("logEmptyBody");
}

$("filter").addEventListener("change", load);
$("refresh").addEventListener("click", () => {
  lastJson = "";
  load();
});
$("clear").addEventListener("click", async () => {
  // eslint-disable-next-line no-alert
  if (window.confirm(t("logClearConfirm"))) {
    await browser.runtime.sendMessage({ cmd: "ui:clearLog" });
    lastJson = "";
    load();
  }
});
load();
setInterval(load, 2000);
