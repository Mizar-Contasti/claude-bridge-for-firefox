"use strict";
// Script de contenido: se inyecta solo en pestañas del ámbito y solo cuando Claude actúa.
// Nunca lee ni escribe campos de contraseña (ni otros campos sensibles).

(() => {
  if (window.__claudeBridge) return; // ya inyectado
  const state = { refs: new Map(), elRef: new WeakMap(), next: 1, indicator: null };
  window.__claudeBridge = state;

  // ------------------------------------------------------------ campos sensibles

  const SENSITIVE_AUTOCOMPLETE = /(current-password|new-password|one-time-code|cc-number|cc-csc|cc-exp|cc-exp-month|cc-exp-year)/i;
  const SENSITIVE_NAME = /(passw|contrase|clave|pwd|passcode|\bpin\b|cvv|cvc)/i;

  function isSensitive(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === "INPUT") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (type === "password") return true;
      if (SENSITIVE_AUTOCOMPLETE.test(el.getAttribute("autocomplete") || "")) return true;
      if (["text", "tel", "number", ""].includes(type)) {
        const hint = `${el.name || ""} ${el.id || ""}`;
        if (SENSITIVE_NAME.test(hint)) return true;
      }
    }
    if (tag === "TEXTAREA" && SENSITIVE_AUTOCOMPLETE.test(el.getAttribute("autocomplete") || "")) return true;
    return false;
  }

  function sensitiveNear(el) {
    // Un <label> que apunta a un campo sensible también cuenta.
    if (isSensitive(el)) return true;
    if (el && el.tagName === "LABEL" && el.control && isSensitive(el.control)) return true;
    return false;
  }

  // ------------------------------------------------------------ indicador visual

  function showIndicator(on) {
    if (!on) {
      if (state.indicator) state.indicator.remove();
      state.indicator = null;
      return;
    }
    if (state.indicator && state.indicator.isConnected) return;
    const host = document.createElement("claude-bridge-indicator");
    host.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>
        .frame{position:fixed;inset:0;border:3px solid #ea580c;box-shadow:inset 0 0 14px rgba(234,88,12,.45);pointer-events:none}
        .tag{position:fixed;top:8px;right:10px;display:flex;align-items:center;gap:6px;background:#c2410c;color:#fff;
             font:600 12px/1.2 system-ui,sans-serif;padding:5px 10px 5px 8px;border-radius:999px;
             box-shadow:0 2px 8px rgba(0,0,0,.3);pointer-events:none}
        .dot{width:7px;height:7px;border-radius:50%;background:#fff}
      </style>
      <div class="frame"></div><div class="tag"><span class="dot"></span><span class="label"></span></div>`;
    // Text set with textContent (never as HTML).
    root.querySelector(".label").textContent = browser.i18n.getMessage("indicatorLabel") || "Claude is using this tab";
    (document.body || document.documentElement).appendChild(host);
    state.indicator = host;
  }

  // ------------------------------------------------------------ accesibilidad simplificada

  const INTERACTIVE_ROLES = new Set([
    "link", "button", "textbox", "searchbox", "checkbox", "radio", "combobox", "listbox", "option",
    "slider", "spinbutton", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "treeitem",
  ]);
  const LANDMARKS = new Set(["navigation", "main", "banner", "contentinfo", "form", "search", "complementary", "dialog", "region"]);

  function roleOf(el) {
    const explicit = (el.getAttribute("role") || "").split(" ")[0];
    if (explicit) return explicit;
    const tag = el.tagName.toLowerCase();
    switch (tag) {
      case "a": return el.hasAttribute("href") ? "link" : null;
      case "button": case "summary": return "button";
      case "select": return el.multiple ? "listbox" : "combobox";
      case "textarea": return "textbox";
      case "option": return "option";
      case "img": return el.getAttribute("alt") ? "img" : null;
      case "nav": return "navigation";
      case "main": return "main";
      case "header": return "banner";
      case "footer": return "contentinfo";
      case "form": return "form";
      case "dialog": return "dialog";
      case "aside": return "complementary";
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": return "heading";
      case "p": return "paragraph";
      case "li": return "listitem";
      case "td": case "th": return "cell";
      case "label": return "label";
      case "input": {
        const t = (el.getAttribute("type") || "text").toLowerCase();
        if (t === "hidden") return null;
        if (["button", "submit", "reset", "image"].includes(t)) return "button";
        if (t === "checkbox") return "checkbox";
        if (t === "radio") return "radio";
        if (t === "range") return "slider";
        if (t === "number") return "spinbutton";
        if (t === "search") return "searchbox";
        return "textbox";
      }
    }
    if (el.isContentEditable && el.getAttribute("contenteditable") !== null) return "textbox";
    if (el.hasAttribute("onclick") || (el.hasAttribute("tabindex") && el.tabIndex >= 0)) return "generic-clickable";
    return null;
  }

  function clean(s, max = 100) {
    s = String(s || "").replace(/\s+/g, " ").trim();
    return s.length > max ? s.slice(0, max - 1) + "…" : s;
  }

  function nameOf(el, max = 100) {
    const aria = el.getAttribute("aria-label");
    if (aria) return clean(aria, max);
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const t = by.split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean).map((n) => n.innerText || n.textContent).join(" ");
      if (t.trim()) return clean(t, max);
    }
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      if (el.labels && el.labels.length) return clean([...el.labels].map((l) => l.innerText).join(" "), max);
      const t = (el.getAttribute("type") || "").toLowerCase();
      if (["submit", "button", "reset"].includes(t) && el.value) return clean(el.value, max);
      return clean(el.getAttribute("placeholder") || el.getAttribute("title") || el.name || "", max);
    }
    if (tag === "IMG") return clean(el.getAttribute("alt") || el.getAttribute("title") || "", max);
    const txt = el.innerText || el.textContent || "";
    if (txt.trim()) return clean(txt, max);
    const img = el.querySelector && el.querySelector("img[alt]");
    if (img) return clean(img.getAttribute("alt"), max);
    return clean(el.getAttribute("title") || "", max);
  }

  function isVisible(el) {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.opacity !== "0";
  }

  function refFor(el) {
    let r = state.elRef.get(el);
    if (!r) {
      r = `ref_${state.next++}`;
      state.elRef.set(el, r);
      state.refs.set(r, new WeakRef(el));
    }
    return r;
  }

  function describe(el, role) {
    role = role || roleOf(el) || el.tagName.toLowerCase();
    let line = `${role} "${nameOf(el)}" [${refFor(el)}]`;
    if (role === "link") {
      const href = el.getAttribute("href") || "";
      if (href && !href.startsWith("javascript:")) line += ` → ${clean(href, 120)}`;
    }
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") {
      if (isSensitive(el)) line += " (protected field: Claude never reads or types into it)";
      else {
        const t = (el.getAttribute("type") || "").toLowerCase();
        if (t === "checkbox" || t === "radio") line += el.checked ? " (checked)" : " (unchecked)";
        else if (el.tagName === "SELECT") line += ` value="${clean(el.selectedOptions[0] ? el.selectedOptions[0].text : "", 60)}"`;
        else if (!["submit", "button", "reset", "image"].includes(t) && el.value) line += ` value="${clean(el.value, 80)}"`;
      }
    }
    if (el.disabled) line += " (disabled)";
    if (role === "heading") line = `heading level ${el.tagName.slice(1) || "?"} "${nameOf(el, 150)}"`;
    return line;
  }

  function readPage(filter = "interactive", maxChars = 20000) {
    const out = [];
    let len = 0;
    let truncated = false;
    const all = filter === "all";
    const walk = (node, depth) => {
      if (truncated) return;
      for (const el of node.children || []) {
        if (el === state.indicator || el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "NOSCRIPT" || el.tagName === "TEMPLATE") continue;
        if (el.getAttribute("aria-hidden") === "true") continue;
        const role = roleOf(el);
        let include = false;
        let line = null;
        if (role && (INTERACTIVE_ROLES.has(role) || role === "generic-clickable") && isVisible(el)) {
          include = true;
          line = describe(el, role === "generic-clickable" ? "clickable" : role);
        } else if (role === "heading" && isVisible(el)) {
          include = true;
          line = describe(el, role);
        } else if (all && role && LANDMARKS.has(role)) {
          include = true;
          line = `${role}${el.getAttribute("aria-label") ? ` "${clean(el.getAttribute("aria-label"))}"` : ""}`;
        } else if (all && (role === "paragraph" || role === "listitem" || role === "cell" || role === "img") && isVisible(el)) {
          const t = role === "img" ? nameOf(el) : clean(el.innerText, 200);
          if (t) {
            include = true;
            line = `${role} "${t}"`;
          }
        }
        if (include && line) {
          const s = `${"  ".repeat(depth)}- ${line}`;
          len += s.length + 1;
          if (len > maxChars) {
            truncated = true;
            return;
          }
          out.push(s);
        }
        // No bajamos dentro de controles (su texto ya está en el nombre)
        const leaf = include && role && INTERACTIVE_ROLES.has(role) && role !== "listbox";
        if (!leaf) {
          walk(el, include ? depth + 1 : depth);
          if (el.shadowRoot) walk(el.shadowRoot, include ? depth + 1 : depth);
        }
      }
    };
    walk(document.body || document.documentElement, 0);
    return { tree: out.join("\n"), truncated, refsNote: "Use the ref_N ids with click/type. They expire when the page changes." };
  }

  function findElements(query) {
    const q = String(query || "").toLowerCase().trim();
    if (!q) return { error: "The search query is empty" };
    const results = [];
    const els = document.querySelectorAll("a,button,input,select,textarea,summary,[role],[onclick],[tabindex],h1,h2,h3,h4,h5,h6,label,[contenteditable]");
    for (const el of els) {
      if (results.length >= 25) break;
      if (!isVisible(el)) continue;
      const role = roleOf(el) || el.tagName.toLowerCase();
      const hay = `${role} ${nameOf(el, 300)} ${el.getAttribute("href") || ""} ${el.getAttribute("placeholder") || ""} ${el.id || ""}`.toLowerCase();
      if (hay.includes(q)) results.push(`- ${describe(el, role)}`);
    }
    return { matches: results.join("\n") || "(no matches)", count: results.length };
  }

  // ------------------------------------------------------------ acciones

  function resolve(msg) {
    if (msg.ref) {
      const w = state.refs.get(msg.ref);
      const el = w && w.deref();
      if (!el || !el.isConnected) throw new Error(`${msg.ref} is no longer on the page. Call read_page or find again.`);
      return el;
    }
    if (msg.selector) {
      let el;
      try {
        el = document.querySelector(msg.selector);
      } catch {
        throw new Error(`Invalid CSS selector: ${msg.selector}`);
      }
      if (!el) throw new Error(`No element matches ${msg.selector}`);
      return el;
    }
    if (typeof msg.x === "number" && typeof msg.y === "number") {
      const el = document.elementFromPoint(msg.x, msg.y);
      if (!el || el === state.indicator) throw new Error(`No element at (${msg.x}, ${msg.y})`);
      return el;
    }
    return null;
  }

  function guard(el) {
    if (sensitiveNear(el)) throw new Error("This is a password or other sensitive field. Claude never touches it: ask the user to fill it in.");
  }

  function fireMouse(el, type, x, y) {
    const Ctor = type.startsWith("pointer") ? PointerEvent : MouseEvent;
    el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window }));
  }

  function click(msg) {
    const el = resolve(msg);
    if (!el) throw new Error("Pass ref, selector or x,y coordinates");
    guard(el);
    if (msg.x == null) el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const r = el.getBoundingClientRect();
    const x = msg.x != null ? msg.x : r.left + r.width / 2;
    const y = msg.y != null ? msg.y : r.top + r.height / 2;
    const target = describe(el);
    for (const t of ["pointerover", "mouseover", "pointerdown", "mousedown"]) fireMouse(el, t, x, y);
    if (typeof el.focus === "function") el.focus({ preventScroll: true });
    for (const t of ["pointerup", "mouseup"]) fireMouse(el, t, x, y);
    if (typeof el.click === "function") el.click();
    else fireMouse(el, "click", x, y);
    return { target };
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    setter.call(el, value);
  }

  function typeText(msg) {
    const el = resolve(msg) || document.activeElement;
    if (!el || el === document.body) throw new Error("No field has focus. Pass ref or selector.");
    guard(el);
    const target = describe(el);
    if (el.disabled || el.readOnly) throw new Error("The field is disabled or read-only");
    const text = String(msg.text ?? "");
    if (el.tagName === "SELECT") {
      const opt = [...el.options].find((o) => o.value === text || o.text.trim() === text.trim());
      if (!opt) throw new Error(`There is no option "${text}"`);
      el.value = opt.value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { target };
    }
    const isField = el.tagName === "INPUT" || el.tagName === "TEXTAREA";
    if (!isField && !el.isContentEditable) throw new Error("The element is not a text field");
    el.focus();
    if (isField) {
      if (msg.clear) {
        el.select();
        if (!document.execCommand("delete")) {
          setNativeValue(el, "");
          el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
        }
      } else {
        const end = el.value.length;
        try { el.setSelectionRange(end, end); } catch { /* tipos sin selección */ }
      }
      const before = el.value;
      const ok = text === "" || document.execCommand("insertText", false, text);
      if (!ok || (text && el.value === before)) {
        setNativeValue(el, (msg.clear ? "" : before) + text);
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      }
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      if (msg.clear) {
        document.execCommand("selectAll");
        document.execCommand("delete");
      }
      document.execCommand("insertText", false, text);
    }
    if (msg.submit) submitFrom(el);
    return { target };
  }

  function keyEvent(el, type, key) {
    const codes = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, " ": 32 };
    const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
    return el.dispatchEvent(new KeyboardEvent(type, { key, code, keyCode: codes[key] || 0, which: codes[key] || 0, bubbles: true, cancelable: true, composed: true }));
  }

  function submitFrom(el) {
    const notCancelled = keyEvent(el, "keydown", "Enter");
    keyEvent(el, "keypress", "Enter");
    keyEvent(el, "keyup", "Enter");
    if (notCancelled && el.form) {
      if (typeof el.form.requestSubmit === "function") el.form.requestSubmit();
      else el.form.submit();
    }
  }

  function pressKey(msg) {
    const el = resolve(msg) || document.activeElement || document.body;
    guard(el);
    const key = String(msg.key || "");
    if (!key) throw new Error("Missing key");
    if (key === "Enter" && (el.tagName === "INPUT")) {
      submitFrom(el);
      return { key, note: "Enter sent (and the form submitted, if there was one)" };
    }
    if (key === "Tab") {
      const focusables = [...document.querySelectorAll("a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter((e) => !e.disabled && isVisible(e));
      const i = focusables.indexOf(el);
      const next = focusables[(i + 1) % focusables.length];
      keyEvent(el, "keydown", "Tab");
      if (next) next.focus();
      return { key, focused: next ? describe(next) : null };
    }
    keyEvent(el, "keydown", key);
    keyEvent(el, "keypress", key);
    keyEvent(el, "keyup", key);
    if (key === "Enter" && typeof el.click === "function" && ["BUTTON", "A", "SUMMARY"].includes(el.tagName)) el.click();
    return { key, note: "Synthetic key event: the browser does not run its own shortcuts for it." };
  }

  function scroll(msg) {
    if (msg.ref) {
      const el = resolve(msg);
      el.scrollIntoView({ block: "center", behavior: "instant" });
    } else {
      const amount = Number(msg.amount) || 0.8;
      const dx = msg.direction === "left" ? -1 : msg.direction === "right" ? 1 : 0;
      const dy = msg.direction === "up" ? -1 : msg.direction === "down" || !msg.direction ? 1 : 0;
      window.scrollBy({ left: dx * innerWidth * amount, top: dy * innerHeight * amount, behavior: "instant" });
    }
    return viewport();
  }

  function viewport() {
    return {
      scrollX: Math.round(scrollX), scrollY: Math.round(scrollY),
      width: innerWidth, height: innerHeight,
      pageHeight: document.documentElement.scrollHeight,
      devicePixelRatio: devicePixelRatio,
    };
  }

  function getText(maxChars = 30000) {
    const text = (document.body ? document.body.innerText : document.documentElement.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
    const truncated = text.length > maxChars;
    return { text: truncated ? text.slice(0, maxChars) : text, truncated, length: text.length };
  }

  browser.runtime.onMessage.addListener((msg) => {
    try {
      switch (msg && msg.cmd) {
        case "indicator": showIndicator(!!msg.on); return Promise.resolve({ ok: true });
        case "get_text": return Promise.resolve(getText(msg.maxChars || 30000));
        case "read_page": return Promise.resolve(readPage(msg.filter, msg.maxChars || 20000));
        case "find": return Promise.resolve(findElements(msg.query));
        case "click": return Promise.resolve(click(msg));
        case "type": return Promise.resolve(typeText(msg));
        case "press_key": return Promise.resolve(pressKey(msg));
        case "scroll": return Promise.resolve(scroll(msg));
        case "viewport": return Promise.resolve(viewport());
        default: return undefined;
      }
    } catch (e) {
      return Promise.resolve({ error: e.message || String(e) });
    }
  });
})();
