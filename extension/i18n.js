"use strict";
// Fills in translated text for the extension's own pages.
//   data-i18n="key"                 → element text
//   data-i18n-attr="attr:key;attr2:key2" → attributes (placeholder, title, aria-label…)
// Text is always set with textContent, never as HTML.

const t = (key, subs) => browser.i18n.getMessage(key, subs) || key;

function applyI18n(root = document) {
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  }
  const lang = browser.i18n.getUILanguage();
  document.documentElement.lang = lang;
  document.documentElement.dir = t("@@bidi_dir") === "rtl" ? "rtl" : "ltr";
}

applyI18n();
