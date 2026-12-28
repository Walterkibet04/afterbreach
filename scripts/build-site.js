#!/usr/bin/env node
// Builds the static site into site/dist:
//   index.html                 searchable list of incidents; claims listed without a plan
//   any.html                   build a plan for a breach that is not in the record yet
//   incidents/<id>.html        one page per publishable incident (plan rendered client-side)
//   incidents.json             the public dataset (publishable rows, review field dropped)
//   feed.xml, sitemap.xml, robots.txt
// Everything is inlined (data + lib + css) so each page is one file that works from disk or any host.
// Set SITE_URL (e.g. https://user.github.io/breach-response) for absolute links in the feed and sitemap.
import { readFileSync, readdirSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { summarizeIncident, DATA_TYPE_LABEL, NOT_EXPOSED_LABEL, STATUS_LABEL, EXPOSURE_BASIS_WORDING, SECTOR_LABEL, noticeSentence, formatDate, exposedTypes, countryName } from "../lib/plan.js";
import { incidentHeadHtml, incidentTitle, slimRow, indexRowHtml, claimRowHtml, packListText } from "../lib/page-html.js";
import { strings, LANGS, fill } from "../lib/i18n.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const incidents = JSON.parse(read("data/incidents.json"));
const packs = readdirSync(join(root, "packs")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(read(join("packs", f))));
const dist = join(root, "site", "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "incidents"), { recursive: true });

const config = JSON.parse(read("site/config.json"));
const SITE_URL = (process.env.SITE_URL || config.site_url || "https://breach-response.example").replace(/\/$/, "");
const REPO_URL = (process.env.REPO_URL || config.repo_url || "").replace(/\/$/, "");
const CONTACT = config.contact_email || "";
const siteName = config.site_name || "Breach Response";
const css = read("site/style.css");
// Lib + app code for the browser: strip `export ` and the imports between these files so everything shares one module scope.
const clientCode = ["lib/i18n.js", "lib/plan.js", "lib/verify-notice.js", "lib/page-html.js", "site/app.js"]
  .map((f) => read(f).replace(/^export /gm, "").replace(/^import [^;]*;\s*$/gm, ""))
  .join("\n\n");
const P = strings("en").page;

const js = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const publishable = (i) => i.victim.named && i.status !== "claimed" && i.status !== "disputed";
const COUNTRY_TABS = [["KE", "Kenya"], ["GB", "United Kingdom"], ["US", "United States"], ["CA", "Canada"], ["AU", "Australia"], ["IN", "India"], ["SG", "Singapore"], ["BD", "Bangladesh"], ["FR", "France"], ["DE", "Germany"], ["NL", "Netherlands"], ["BE", "Belgium"], ["KR", "South Korea"], ["GENERIC", "Another country"]];

// Optional host hooks: extra <head> tags or scripts for a particular hosting environment.
// scripts/host-hooks.js is not part of the repository; when it is absent the build runs without it.
let hostHooks = { head: () => "", body: () => "" };
try {
  hostHooks = (await import("./host-hooks.js")).default;
} catch {
  // no hooks: plain static pages
}

function langToggle() {
  return `<div class="lang-toggle" role="group" aria-label="Language">${Object.entries(LANGS).map(([code, label]) => `<button type="button" data-lang="${code}" aria-pressed="${code === "en"}">${esc(label)}</button>`).join("")}</div>`;
}

function layout({ title, body, search, description, path, depth = 0, hot = false, script = "", languages = false }) {
  const home = depth ? "../" : "./";
  const canonical = `${SITE_URL}/${path}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${hostHooks.head({ search })}
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" type="application/rss+xml" title="${esc(siteName)} incidents" href="${home}feed.xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(siteName)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary">
<style>${css}</style>
</head>
<body>
<header class="site">
  <a class="brand" href="${home}index.html">${siteName}</a>
  <nav><a href="${home}index.html#incidents" data-i18n="nav_incidents">${esc(P.nav_incidents)}</a><a href="${home}any.html" data-i18n="nav_any">${esc(P.nav_any)}</a><a href="${home}about.html" data-i18n="nav_about">${esc(P.nav_about)}</a>${languages ? langToggle() : ""}</nav>
</header>
<main>
${body}
</main>
<footer class="site">
  <p data-i18n="footer">${esc(P.footer)}</p>
  <p><a href="${home}feed.xml" data-i18n="footer_feed">${esc(P.footer_feed)}</a> · <a href="${home}incidents.json" data-i18n="footer_data">${esc(P.footer_data)}</a> · <a href="${home}any.html" data-i18n="footer_any">${esc(P.footer_any)}</a> · <a href="${home}about.html" data-i18n="footer_about">${esc(P.footer_about)}</a></p>
</footer>
${script ? `<script type="module">\n${clientCode}\n\n${script}\n</script>` : ""}
${hot ? hostHooks.body() : ""}
</body>
</html>`;
}

const statusBadge = (status) => `<span class="badge badge-${status}">${esc(STATUS_LABEL[status])}</span>`;
function chips(types, muted = false) {
  const label = (t) => (muted ? NOT_EXPOSED_LABEL[t] ?? DATA_TYPE_LABEL[t] : DATA_TYPE_LABEL[t]) ?? t;
  return `<ul class="chips${muted ? " muted" : ""}">${types.map((t) => `<li>${esc(label(t))}</li>`).join("")}</ul>`;
}


/** Country tabs for wide screens plus a select for phones; app.js keeps the two in step. */
function countryPicker(selected) {
  return `<div class="seg" role="tablist" aria-label="${esc(P.country_select)}">
      ${COUNTRY_TABS.map(([c, n]) => `<button type="button" role="tab" data-country="${c}" aria-selected="${c === selected}">${esc(n)}</button>`).join("")}
    </div>
    <select class="country-select" aria-label="${esc(P.country_select)}">${COUNTRY_TABS.map(([c, n]) => `<option value="${c}" data-country="${c}"${c === selected ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
}

// ---------------------------------------------------------------- index page
function indexPage() {
  const live = incidents.filter(publishable).sort((a, b) => b.timeline.first_public.localeCompare(a.timeline.first_public)).map(slimRow);
  const claims = incidents.filter((i) => !publishable(i)).map(slimRow);
  const rows = live.map((r) => indexRowHtml(r, "en")).join("\n");
  const claimRows = claims.map((r) => claimRowHtml(r, "en")).join("\n");
  const t = (key, tag = "span", extra = "") => `<${tag} data-i18n="${key}"${extra}>${esc(P[key])}</${tag}>`;
  const body = `
<section class="hero">
  ${t("idx_eyebrow", "p", ' class="eyebrow"')}
  ${t("idx_h1", "h1")}
  ${t("idx_lede", "p", ' class="lede"')}
  <div class="search">
    <label for="q" class="visually-hidden" data-i18n="idx_search_label">${esc(P.idx_search_label)}</label>
    <input id="q" type="search" placeholder="${esc(P.idx_search_ph)}" data-i18n-placeholder="idx_search_ph" autocomplete="off">
  </div>
  <p class="small">${t("idx_not_listed")} <a href="any.html" data-i18n="idx_build_any">${esc(P.idx_build_any)}</a> ${t("idx_from_what")}</p>
</section>
<section id="incidents">
  <h2>${t("idx_h2_incidents")} <span class="count meta"></span></h2>
  <ul class="rows" id="rows">${rows}</ul>
  <p id="no-results" class="small" hidden>${t("idx_no_results")} <a href="any.html" data-i18n="idx_build_any_lc">${esc(P.idx_build_any_lc)}</a>.</p>
</section>
<section id="claims">
  ${t("idx_h2_claims", "h2")}
  ${t("idx_claims_p", "p")}
  <ul class="rows" id="claim-rows">${claimRows}</ul>
</section>
<section id="how" class="how">
  ${t("idx_h2_how", "h2")}
  <dl>
    <dt data-badge="confirmed">${statusBadge("confirmed")}</dt>${t("rate_confirmed", "dd")}
    <dt data-badge="reported">${statusBadge("reported")}</dt>${t("rate_reported", "dd")}
    <dt data-badge="claimed">${statusBadge("claimed")}</dt>${t("rate_claimed", "dd")}
    <dt data-badge="disputed">${statusBadge("disputed")}</dt>${t("rate_disputed", "dd")}
  </dl>
  ${t("idx_how_p", "p")}
</section>`;
  const script = `
const ROWS = ${js(live)};
const CLAIMS = ${js(claims)};
const q = document.getElementById("q"), none = document.getElementById("no-results"), count = document.querySelector("#incidents .count");
const urlQ = urlParams();
let lang = normalizeLang(urlQ.lang || storage(true, "breach-response:lang") || "en");
let rows = [];
function filter() {
  const terms = q.value.toLowerCase().split(/\\s+/).filter(Boolean);
  let shown = 0;
  for (const r of rows) { const ok = terms.every((t) => r.dataset.hay.includes(t)); r.hidden = !ok; if (ok) shown++; }
  none.hidden = shown > 0;
  count.textContent = terms.length ? fill(strings(lang).page.idx_count_of, { shown, total: rows.length }) : "(" + rows.length + ")";
}
function renderRows() {
  document.getElementById("rows").innerHTML = ROWS.map((r) => indexRowHtml(r, lang)).join("");
  document.getElementById("claim-rows").innerHTML = CLAIMS.map((r) => claimRowHtml(r, lang)).join("");
  for (const dt of document.querySelectorAll("[data-badge]")) dt.innerHTML = statusBadgeHtml(dt.dataset.badge, lang);
  rows = [...document.querySelectorAll("#rows .row")];
}
setupLanguage(lang, (code, first) => {
  lang = code;
  if (!first) storage(false, "breach-response:lang", code);
  setUrlParams({ lang: lang === "en" ? "" : lang });
  applyPageStrings(lang, {});
  renderRows();
  filter();
});
q.addEventListener("input", filter);`;
  return layout({
    title: `${siteName}: what to do after a data breach`,
    path: "index.html",
    body,
    script,
    languages: true,
    description: "Plain-language steps for people affected by a data breach, by what was exposed and where you live. Every incident carries its sources and a confirmed, reported or claimed status.",
    search: "A breach response guide for the public. It lists recent data breaches and cyberattacks with a confirmed, reported or claimed rating, a search box, and links to a page per incident. Each page builds a step-by-step plan from what was exposed and the reader's country, and checks whether a notice they received is genuine. Looks like a calm editorial reference site, similar to a consumer advice page."
  });
}

// ------------------------------------------------------------- incident page
function incidentPage(inc) {
  const s = summarizeIncident(inc);
  const defaultCountry = packs.some((p) => p.country === inc.victim.country) ? inc.victim.country : "GENERIC";
  const title = incidentTitle(inc, "en");

  const body = `
<article class="incident">
  <div id="incident-head">${incidentHeadHtml(inc, "en")}</div>

  <section class="plan-controls">
    <h2 data-i18n="your_plan">${esc(P.your_plan)}</h2>
    <p data-i18n="where_live_p">${esc(P.where_live_p)}</p>
    ${countryPicker(defaultCountry)}
  </section>
  <section id="plan" class="plan" aria-live="polite"></section>

  <section class="check" id="check">
    <h2 data-i18n="check_h">${esc(P.check_h)}</h2>
    <p data-i18n="check_p" data-name="${esc(inc.victim.name)}">${esc(P.check_p.replace("{name}", inc.victim.name))}</p>
    <textarea id="notice" rows="7" data-i18n-placeholder="check_placeholder" placeholder="${esc(P.check_placeholder)}"></textarea>
    <div class="check-actions"><button id="check-btn" type="button" class="primary" data-i18n="check_btn">${esc(P.check_btn)}</button></div>
    <div id="verdict" class="verdict" hidden></div>
  </section>

  <section class="sources">
    <h2 data-i18n="sources">${esc(P.sources)}</h2>
    <ol>${s.sources.map((src) => `<li><a href="${esc(src.url)}" rel="noopener" target="_blank">${esc(src.title)}</a> <span class="meta">${esc(src.publisher)}, ${formatDate(src.date)} · ${esc(src.type.replace(/_/g, " "))}</span></li>`).join("")}</ol>
    ${inc.victim.official_channels?.length ? `<p class="small"><span data-i18n="official_channels">${esc(P.official_channels)}</span> ${inc.victim.official_channels.map(esc).join("; ")}.</p>` : ""}
  </section>
</article>`;
  const script = `
const incident = ${JSON.stringify(inc)};
const packs = ${JSON.stringify(packs)};
const KEY = "breach-response:" + incident.id;
const q = urlParams();
const fromUrl = (q.country || "").toUpperCase();
const saved = storage(true, "breach-response:country");
let lang = normalizeLang(q.lang || storage(true, "breach-response:lang") || "en");
let country = fromUrl || saved || ${JSON.stringify(defaultCountry)};
function render() {
  setUrlParams({ country, lang: lang === "en" ? "" : lang });
  renderPlanInto(document.getElementById("plan"), buildPlan(incident, packs, country, lang), KEY);
}
setupLanguage(lang, (code, first) => {
  lang = code;
  if (!first) storage(false, "breach-response:lang", code);
  document.getElementById("incident-head").innerHTML = incidentHeadHtml(incident, lang);
  applyPageStrings(lang, { name: incident.victim.name });
  if (!first) render();
});
setupTabs(document.querySelector(".seg"), country, (code) => {
  country = code;
  storage(false, "breach-response:country", code);
  render();
});
setupNoticeCheck(() => incident, () => lang);`;
  return layout({
    title: `${title} | ${siteName}`,
    path: `incidents/${inc.id}.html`,
    body,
    script,
    depth: 1,
    hot: true,
    languages: true,
    description: `What to do if your data was in the ${inc.victim.name} breach: what was exposed, steps for today, this week and the next 90 days by country, where to report, and a check of whether a notice you received is genuine.`,
    search: `What to do if your data was in the ${inc.victim.name} breach (${s.sector}, ${s.country}, first reported ${s.first_public}). Shows what was exposed, a plan of steps for today, this week and the next 90 days by country (Kenya, United Kingdom, United States, Canada, Australia, India, Singapore, Bangladesh, France, Germany, Netherlands, Belgium, South Korea or elsewhere), a scam-watch list, where to report, and a tool to check whether a notice you received is genuine. Sources listed. A consumer breach response checklist.`
  });
}

// ---------------------------------------------------------------- any-breach page
function anyPage() {
  const groups = [
    ["g_contact", ["name", "email", "phone", "postal_address", "date_of_birth"]],
    ["g_identity", ["national_id", "passport", "passport_partial", "drivers_license", "tax_id", "kyc_documents"]],
    ["g_money", ["bank_account", "payment_card_partial", "payment_card_full", "financial_transactions"]],
    ["g_logins", ["password_hashed", "password_plaintext", "security_qna", "account_number", "customer_number", "loyalty_number"]],
    ["g_other", ["health_records", "insurance_details", "employment_details", "travel_booking", "purchase_history", "gift_voucher", "email_contents"]]
  ];
  const sectors = Object.entries(SECTOR_LABEL);
  const body = `
<article class="incident">
  <p class="eyebrow" data-i18n="any_eyebrow">${esc(P.any_eyebrow)}</p>
  <h1 data-i18n="any_h1">${esc(P.any_h1)}</h1>
  <p class="lede" data-i18n="any_lede">${esc(P.any_lede)}</p>

  <form id="any-form" class="any-form">
    <div class="field">
      <label for="org" data-i18n="any_org">${esc(P.any_org)}</label>
      <input id="org" type="text" data-i18n-placeholder="any_org_ph" placeholder="${esc(P.any_org_ph)}" autocomplete="off">
    </div>
    <div class="field">
      <label for="domain" data-i18n="any_domain">${esc(P.any_domain)}</label>
      <input id="domain" type="text" data-i18n-placeholder="any_domain_ph" placeholder="${esc(P.any_domain_ph)}" autocomplete="off">
      <p class="small" data-i18n="any_domain_hint">${esc(P.any_domain_hint)}</p>
    </div>
    <div class="field">
      <label for="sector" data-i18n="any_sector">${esc(P.any_sector)}</label>
      <select id="sector">${sectors.map(([k, v]) => `<option value="${k}"${k === "other" ? " selected" : ""}>${esc(v)}</option>`).join("")}</select>
    </div>
    <fieldset class="field">
      <legend data-i18n="any_legend">${esc(P.any_legend)}</legend>
      ${groups.map(([g, types]) => `<div class="tick-group"><p class="tick-label" data-i18n="${g}">${esc(P[g])}</p><div class="ticks">${types.map((t) => `<label><input type="checkbox" name="dt" value="${t}" id="dt-${t}"> <span data-dt="${t}">${esc(DATA_TYPE_LABEL[t])}</span></label>`).join("")}</div></div>`).join("")}
      <p class="small" data-i18n="any_untick">${esc(P.any_untick)}</p>
    </fieldset>
    <div class="field">
      <p class="tick-label" data-i18n="where_live">${esc(P.where_live)}</p>
      ${countryPicker(COUNTRY_TABS[0][0])}
    </div>
    <div class="check-actions"><button type="submit" class="primary" data-i18n="any_build">${esc(P.any_build)}</button></div>
  </form>

  <section id="plan-head" hidden>
    <h2 id="plan-title">${esc(P.any_plan_default)}</h2>
    <p class="status-line"><span class="badge badge-reported" data-i18n-top="adhoc_status_label">${esc(strings("en").adhoc_status_label)}</span></p>
  </section>
  <section id="plan" class="plan" aria-live="polite"></section>

  <section class="check" id="check">
    <h2 data-i18n="any_check_h">${esc(P.any_check_h)}</h2>
    <p data-i18n="any_check_p">${esc(P.any_check_p)}</p>
    <textarea id="notice" rows="7" data-i18n-placeholder="check_placeholder" placeholder="${esc(P.check_placeholder)}"></textarea>
    <div class="check-actions"><button id="check-btn" type="button" class="primary" data-i18n="check_btn">${esc(P.check_btn)}</button></div>
    <div id="verdict" class="verdict" hidden></div>
  </section>
</article>`;
  const script = `
const packs = ${JSON.stringify(packs)};
const form = document.getElementById("any-form");
const q = urlParams();
const qCountry = (q.country || "").toUpperCase();
let country = qCountry || storage(true, "breach-response:country") || "KE";
let lang = normalizeLang(q.lang || storage(true, "breach-response:lang") || "en");
let built = false;
// A shared link prefills the form: ?org=&domain=&sector=&types=a,b,c&country=XX&lang=sw
if (q.org) document.getElementById("org").value = q.org;
if (q.domain) document.getElementById("domain").value = q.domain;
if (q.sector && [...document.getElementById("sector").options].some((o) => o.value === q.sector)) document.getElementById("sector").value = q.sector;
const qTypes = (q.types || "").split(",").filter(Boolean);
for (const t of qTypes) { const box = document.getElementById("dt-" + t); if (box) box.checked = true; }
function currentIncident() {
  return makeAdHocIncident({
    name: document.getElementById("org").value,
    domains: document.getElementById("domain").value.split(/[,\\s]+/).filter(Boolean),
    sector: document.getElementById("sector").value,
    country: country === "GENERIC" ? "ZZ" : country,
    dataTypes: [...form.querySelectorAll("input[name=dt]:checked")].map((c) => c.value)
  });
}
function build() {
  const inc = currentIncident();
  built = true;
  setUrlParams({
    org: document.getElementById("org").value.trim(),
    domain: document.getElementById("domain").value.trim(),
    sector: document.getElementById("sector").value,
    types: [...form.querySelectorAll("input[name=dt]:checked")].map((c) => c.value).join(","),
    country,
    lang: lang === "en" ? "" : lang
  });
  document.getElementById("plan-head").hidden = false;
  document.getElementById("plan-title").textContent = fill(strings(lang).page.any_plan_title, { name: inc.victim.name });
  renderPlanInto(document.getElementById("plan"), buildPlan(inc, packs, country, lang), "breach-response:any:" + inc.victim.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  document.getElementById("plan-head").scrollIntoView({ behavior: "smooth", block: "start" });
}
setupLanguage(lang, (code, first) => {
  lang = code;
  if (!first) storage(false, "breach-response:lang", code);
  applyPageStrings(lang, {});
  const S = strings(lang);
  for (const el of form.querySelectorAll("[data-dt]")) el.textContent = S.DATA_TYPE_LABEL[el.dataset.dt] ?? el.dataset.dt;
  for (const o of document.getElementById("sector").options) o.textContent = S.SECTOR_LABEL[o.value] ?? o.value;
  if (built && !first) build();
});
setupTabs(form.querySelector(".seg"), country, (code) => { country = code; storage(false, "breach-response:country", code); if (built) build(); });
form.addEventListener("submit", (e) => { e.preventDefault(); build(); });
if (q.org || qTypes.length) build();
setupNoticeCheck(() => currentIncident(), () => lang);`;
  return layout({
    title: `Build your plan for any data breach | ${siteName}`,
    path: "any.html",
    body,
    script,
    hot: true,
    languages: true,
    description: "Not in the list? Tick what the breach notice says was exposed, choose your country, and get the same step-by-step plan and notice check.",
    search: "A form to build a personal breach response plan for any data breach: enter the organisation and its real website, tick the kinds of data that were exposed (contact details, identity documents, bank or card details, passwords, health or travel data), choose a country, and get steps for today, this week and the next 90 days plus a check of whether a message you received is genuine."
  });
}

// ---------------------------------------------------------------- about page
function aboutPage() {
  const t = (key, tag = "span", extra = "") => `<${tag} data-i18n="${key}"${extra}>${esc(P[key])}</${tag}>`;
  const correction = REPO_URL
    ? `<a href="${esc(REPO_URL)}/issues/new?title=Correction:%20" rel="noopener" target="_blank" data-i18n="about_corr_link">${esc(P.about_corr_link)}</a>`
    : t("about_corr_fallback");
  const contact = CONTACT ? ` ${t("about_corr_email")} <a href="mailto:${esc(CONTACT)}">${esc(CONTACT)}</a>` : "";
  const countryPacks = packs.filter((p) => p.country !== "GENERIC" && (p.lang ?? "en") === "en");
  const packList = countryPacks.map((p) => ({ country: p.country, name: p.name, last_verified: p.last_verified }));
  const body = `
<article class="incident about">
  ${t("about_eyebrow", "p", ' class="eyebrow"')}
  ${t("about_h1", "h1")}
  ${t("about_lede", "p", ' class="lede"')}

  ${t("about_h2_rated", "h2")}
  <dl class="how-list">
    <dt data-badge="confirmed">${statusBadge("confirmed")}</dt>${t("about_rate_confirmed", "dd")}
    <dt data-badge="reported">${statusBadge("reported")}</dt>${t("about_rate_reported", "dd")}
    <dt data-badge="claimed">${statusBadge("claimed")}</dt>${t("about_rate_claimed", "dd")}
    <dt data-badge="disputed">${statusBadge("disputed")}</dt>${t("about_rate_disputed", "dd")}
  </dl>
  ${t("about_exposed_p", "p")}

  ${t("about_h2_advice", "h2")}
  <p>${t("about_advice_a")} <span id="pack-list">${esc(packListText(packList, "en"))}</span>. ${t("about_advice_b")}</p>
  ${t("about_advice_c", "p")}

  ${t("about_h2_corrections", "h2")}
  <p>${t("about_corr_a")} ${correction}${contact}${t("about_corr_b")}</p>

  ${t("about_h2_privacy", "h2")}
  ${t("about_privacy_p", "p")}

  ${t("about_h2_reuse", "h2")}
  <p>${t("about_reuse_a")} <a href="incidents.json" data-i18n="about_reuse_dataset">${esc(P.about_reuse_dataset)}</a> (${esc(config.data_license)}) ${t("about_reuse_b")} <a href="feed.xml" data-i18n="about_reuse_feed">${esc(P.about_reuse_feed)}</a>${t("about_reuse_c")}${REPO_URL ? ` <span data-i18n="about_code">${esc(fill(P.about_code, { licence: config.code_license }))}</span> <a href="${esc(REPO_URL)}" rel="noopener" target="_blank">${esc(REPO_URL.replace(/^https?:\/\//, ""))}</a>.` : ""}</p>
</article>`;
  const script = `
const PACKS = ${js(packList)};
const urlQ = urlParams();
let lang = normalizeLang(urlQ.lang || storage(true, "breach-response:lang") || "en");
setupLanguage(lang, (code, first) => {
  lang = code;
  if (!first) storage(false, "breach-response:lang", code);
  setUrlParams({ lang: lang === "en" ? "" : lang });
  applyPageStrings(lang, { licence: ${JSON.stringify(config.code_license)} });
  document.getElementById("pack-list").textContent = packListText(PACKS, lang);
  for (const dt of document.querySelectorAll("[data-badge]")) dt.innerHTML = statusBadgeHtml(dt.dataset.badge, lang);
});`;
  return layout({
    title: `About, corrections and privacy | ${siteName}`,
    path: "about.html",
    body,
    script,
    languages: true,
    description: "How incidents are rated, where the advice comes from, how to request a correction, and what the site does with your data (nothing).",
    search: "About page for a breach response site: explains the confirmed, reported, claimed and disputed ratings, how the per-country advice is verified, how an organisation or reader requests a correction, the privacy practice (no accounts, no tracking, notice check runs in the browser), and reuse of the open dataset and RSS feed."
  });
}

// ---------------------------------------------------------------- dataset + feeds
function dataset() {
  return incidents.filter(publishable).map(({ review, ...row }) => row);
}
function feed() {
  const items = incidents.filter(publishable).sort((a, b) => b.timeline.last_updated.localeCompare(a.timeline.last_updated)).map((i) => {
    const s = summarizeIncident(i);
    const ex = exposedTypes(i).map((t) => DATA_TYPE_LABEL[t] ?? t).join(", ");
    const link = `${SITE_URL}/incidents/${i.id}.html`;
    return `<item><title>${esc(i.victim.name)}: ${esc(STATUS_LABEL[i.status])}</title><link>${esc(link)}</link><guid isPermaLink="true">${esc(link)}</guid><pubDate>${new Date(i.timeline.last_updated + "T12:00:00Z").toUTCString()}</pubDate><category>${esc(s.sector)}</category><category>${esc(s.country)}</category><description>${esc(`${s.sector}, ${s.country}. Exposed: ${ex}. ${i.exposure.notes ?? ""}`)}</description></item>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(siteName)}: incidents</title><link>${esc(SITE_URL)}/</link><description>Data breaches with a plan for the people affected. Confirmed, reported or claimed; sources on every page.</description><language>en</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
</channel></rss>`;
}
function sitemap() {
  const urls = ["index.html", "any.html", "about.html", ...incidents.filter(publishable).map((i) => `incidents/${i.id}.html`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(`${SITE_URL}/${u}`)}</loc></url>`).join("\n")}\n</urlset>`;
}

// ---------------------------------------------------------------------- write
writeFileSync(join(dist, "index.html"), indexPage());
writeFileSync(join(dist, "any.html"), anyPage());
writeFileSync(join(dist, "about.html"), aboutPage());
let n = 0;
for (const inc of incidents.filter(publishable)) { writeFileSync(join(dist, "incidents", `${inc.id}.html`), incidentPage(inc)); n++; }
writeFileSync(join(dist, "incidents.json"), JSON.stringify(dataset(), null, 1));
writeFileSync(join(dist, "feed.xml"), feed());
writeFileSync(join(dist, "sitemap.xml"), sitemap());
writeFileSync(join(dist, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
writeFileSync(join(dist, ".nojekyll"), "");
console.log(`built site/dist: index, any, about, ${n} incident pages, incidents.json, feed.xml, sitemap.xml (${incidents.length - n} rows held back: claims or unnamed victims)`);
