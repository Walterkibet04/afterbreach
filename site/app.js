// Client-side renderer shared by the incident pages and the any-breach page.
// Inlined by scripts/build-site.js after lib/plan.js and lib/verify-notice.js,
// so buildPlan, verifyNotice, topActions, renderPlainText and formatDate are in scope.

function storage(get, key, value) {
  try {
    if (get) return JSON.parse(localStorage.getItem(key) || "null");
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { return null; }
}

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

function stripUrl(u) { return u.replace(/^https?:\/\//, "").replace(/\/$/, ""); }

/** Read the page's query string as a plain object. */
function urlParams() {
  try { return Object.fromEntries(new URLSearchParams(location.search)); } catch (e) { return {}; }
}

/** Rewrite the query string in place (no reload) so the address bar is a shareable link to this exact plan. */
function setUrlParams(obj) {
  try {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
    const qs = q.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  } catch (e) { /* sandboxed or file: URLs */ }
}

/** The link to share: the page's current address, query string included. */
function shareUrl() {
  try { return location.href.replace(/#.*$/, ""); } catch (e) { return ""; }
}

/**
 * Language toggle in the header. onChange(code, first) runs once at start (first = true) and on every switch.
 * Also sets <html lang>.
 */
function setupLanguage(initial, onChange) {
  const buttons = [...document.querySelectorAll(".lang-toggle button[data-lang]")];
  let current = normalizeLang(initial);
  function select(code, first) {
    current = normalizeLang(code);
    document.documentElement.lang = current;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.lang === current));
    onChange(current, Boolean(first));
  }
  for (const b of buttons) b.addEventListener("click", () => { if (b.dataset.lang !== current) select(b.dataset.lang, false); });
  select(current, true);
  return { get current() { return current; }, select };
}

/** Swap every data-i18n element's text (and data-i18n-placeholder) to the language's page strings. */
function applyPageStrings(lang, vars) {
  const S = strings(lang);
  for (const el of document.querySelectorAll("[data-i18n]")) {
    const tpl = S.page[el.dataset.i18n];
    if (tpl) el.textContent = fill(tpl, { ...vars, name: el.dataset.name || (vars && vars.name) });
  }
  for (const el of document.querySelectorAll("[data-i18n-top]")) {
    const v = S[el.dataset.i18nTop];
    if (typeof v === "string") el.textContent = v;
  }
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
    const tpl = S.page[el.dataset.i18nPlaceholder];
    if (tpl) el.placeholder = tpl;
  }
  for (const t of document.querySelectorAll(".seg button[role=tab][data-country], select.country-select option[data-country]")) {
    const code = t.dataset.country;
    t.textContent = code === "GENERIC" ? S.page.another_country : (S.COUNTRY_NAME[code] ?? t.textContent);
  }
  for (const el of document.querySelectorAll(".seg[role=tablist], select.country-select")) el.setAttribute("aria-label", S.page.country_select);
}

/** Send button plus a WhatsApp link. The button uses the share sheet where there is one, otherwise copies the message. */
function shareControls(plan) {
  const U = strings(plan.lang).ui;
  const text = () => renderShareText(plan, shareUrl());
  const wa = h("a", { class: "copy", href: "https://wa.me/?text=" + encodeURIComponent(text()), rel: "noopener", target: "_blank" }, U.whatsapp);
  const btn = h("button", { class: "copy primary-ish", type: "button" }, U.send_plan);
  btn.addEventListener("click", async () => {
    const message = text();
    const reset = (ms) => setTimeout(() => (btn.textContent = U.send_plan), ms || 2000);
    try {
      if (navigator.share) { await navigator.share({ text: message }); btn.textContent = U.sent; reset(); return; }
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(message);
      btn.textContent = U.copied_message;
      reset(2500);
    } catch (e) {
      btn.textContent = U.use_whatsapp;
      reset(2500);
    }
  });
  return h("span", { class: "share" }, btn, " ", wa);
}

function channelLine(ch) {
  if (!ch) return null;
  const bits = [ch.name, ch.phone && "phone " + ch.phone, ch.ussd && "dial " + ch.ussd, ch.sms && "SMS " + ch.sms, ch.email, ch.cost].filter(Boolean);
  const line = h("p", { class: "channel" }, bits.join(" · "));
  if (ch.url) line.append(" · ", h("a", { href: ch.url, rel: "noopener", target: "_blank" }, stripUrl(ch.url)));
  return line;
}

function copyButton(getText, label, U) {
  U = U || strings("en").ui;
  label = label || U.copy;
  const btn = h("button", { class: "copy", type: "button" }, label);
  btn.addEventListener("click", () => {
    const text = getText();
    const done = () => { btn.textContent = U.copied; setTimeout(() => (btn.textContent = label), 1600); };
    const fail = () => { btn.textContent = U.copy_fail; setTimeout(() => (btn.textContent = label), 2500); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail);
      else fail();
    } catch (e) { fail(); }
  });
  return btn;
}

/**
 * Render a plan into `mount`.
 * @param {HTMLElement} mount
 * @param {object} plan        from buildPlan
 * @param {string} storageKey  per-page key for ticked steps
 */
function renderPlanInto(mount, plan, storageKey) {
  const S = strings(plan.lang);
  const U = S.ui;
  const done = storage(true, storageKey + ":done") || {};
  mount.replaceChildren();

  if (!plan.applies) { mount.append(h("p", { class: "caveat" }, plan.reason)); return; }

  for (const c of plan.caveats) mount.append(h("p", { class: "caveat" }, c));

  const top = topActions(plan, 3);
  if (top.length) {
    mount.append(h("section", { class: "start-here" },
      h("div", { class: "start-head" },
        h("h3", null, U.start_here),
        h("span", { class: "start-tools" }, shareControls(plan), copyButton(() => renderPlainText(plan), U.copy_plan, U))),
      h("ol", null, top.map((t) => h("li", null, h("a", { href: "#" + t.id }, t.title), h("span", { class: "meta" }, " · " + t.when)))),
      h("p", { class: "small" }, U.tick_note)
    ));
  }

  for (const s of plan.sections) {
    const sec = h("section", { class: "when" }, h("h3", { class: "when-label" }, s.label));
    for (const a of s.actions) {
      const key = a.id;
      const card = h("article", { class: "action" + (done[key] ? " done" : ""), id: a.id },
        h("label", { class: "action-head" },
          h("input", { type: "checkbox", checked: Boolean(done[key]), onchange: (e) => { done[key] = e.target.checked; storage(false, storageKey + ":done", done); card.classList.toggle("done", e.target.checked); } }),
          h("h4", null, a.title)),
        a.matched_on && a.matched_on.length ? h("p", { class: "because" }, S.text.because + a.matched_on.join(", ")) : null,
        h("p", { class: "why" }, a.why),
        h("ol", { class: "steps" }, a.steps.map((st) => h("li", null, st))),
        channelLine(a.channel),
        a.script ? h("div", { class: "script" }, h("p", { class: "script-label" }, S.text.what_to_say), h("p", null, a.script), copyButton(() => a.script, null, U)) : null,
        a.caveat ? h("p", { class: "small" }, a.caveat) : null
      );
      sec.append(card);
    }
    mount.append(sec);
  }

  if (plan.scam_watch.length) mount.append(h("section", { class: "scams" }, h("h3", null, S.text.scams), h("ul", null, plan.scam_watch.map((t) => h("li", null, t)))));

  if (plan.report_to.length) mount.append(h("section", { class: "report" }, h("h3", null, fill(S.text.report_to, { country: plan.country.name })),
    h("ul", null, plan.report_to.map((r) => h("li", null,
      h("strong", null, r.name), ": " + r.use_for + [r.phone && " · " + r.phone, r.sms && " · SMS " + r.sms, r.email && " · " + r.email, r.whatsapp && " · WhatsApp " + r.whatsapp].filter(Boolean).join(""),
      r.url ? [" · ", h("a", { href: r.url, rel: "noopener", target: "_blank" }, stripUrl(r.url))] : null,
      r.notes ? h("span", { class: "meta" }, " " + r.notes) : null)))));

  mount.append(h("p", { class: "small" }, fill(S.text.verified, { date: formatDate(plan.country.last_verified, plan.lang) })));
}

/** Segmented control with arrow-key support. onChange(code) is called on selection. */
function setupTabs(container, initial, onChange) {
  const tabs = [...container.querySelectorAll("button[role=tab]")];
  // the same choice as a <select> for narrow screens, where fourteen tabs would fill the viewport
  const picker = container.nextElementSibling && container.nextElementSibling.matches("select.country-select") ? container.nextElementSibling : null;
  let current = tabs.some((t) => t.dataset.country === initial) ? initial : tabs[0].dataset.country;
  function select(code, focus) {
    current = code;
    for (const t of tabs) {
      const on = t.dataset.country === code;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    }
    if (picker && picker.value !== code) picker.value = code;
    onChange(code);
  }
  if (picker) picker.addEventListener("change", () => select(picker.value, false));
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t.dataset.country, false));
    t.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        select(next.dataset.country, true);
      }
    });
  });
  select(current, false);
  return { get current() { return current; }, select };
}

function setupNoticeCheck(getIncident, getLang) {
  const btn = document.getElementById("check-btn");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const lang = getLang ? getLang() : "en";
    const text = document.getElementById("notice").value.trim();
    const box = document.getElementById("verdict");
    box.hidden = false;
    box.className = "verdict";
    if (!text) { box.textContent = strings(lang).verify.paste_first; return; }
    const incident = getIncident();
    const r = verifyNotice(text, incident, lang);
    box.classList.add("verdict-" + r.verdict);
    box.replaceChildren(
      h("p", { class: "verdict-head" }, r.headline),
      h("ul", null, r.reasons.map((x) => h("li", { class: "r-" + x.level }, x.text))),
      h("p", { class: "small" }, r.caveat)
    );
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}
