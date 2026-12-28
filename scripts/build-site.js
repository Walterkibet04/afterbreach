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
import { incidentHeadHtml, incidentTitle } from "../lib/page-html.js";
import { strings, LANGS } from "../lib/i18n.js";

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

// ---------------------------------------------------------------- index page
function indexPage() {
  const live = incidents.filter(publishable).sort((a, b) => b.timeline.first_public.localeCompare(a.timeline.first_public));
  const claims = incidents.filter((i) => !publishable(i));
  const rows = live.map((i) => {
    const s = summarizeIncident(i);
    const ex = exposedTypes(i);
    const hay = [i.victim.name, ...(i.victim.aliases ?? []), s.sector, s.country, ...s.countries_affected, ...ex.map((t) => DATA_TYPE_LABEL[t] ?? t)].join(" ").toLowerCase();
    return `<li class="row" data-hay="${esc(hay)}">
      <a class="row-link" href="incidents/${i.id}.html">
        <div class="row-head"><h3>${esc(i.victim.name)}</h3>${statusBadge(i.status)}</div>
        <p class="meta">${esc(s.sector)} · ${esc(s.country)} · first reported ${formatDate(i.timeline.first_public)}${s.people_affected ? ` · ${esc(s.people_affected)}` : ""}${s.tool ? ` · tool: ${esc(s.tool)}` : ""}</p>
        ${chips(ex)}
      </a></li>`;
  }).join("\n");
  const claimRows = claims.map((i) => `<li class="row quiet">
      <div class="row-head"><h3>${esc(i.victim.name)}</h3>${statusBadge(i.status)}</div>
      <p class="meta">${esc(i.exposure.notes ?? "")}</p>
    </li>`).join("\n");
  const body = `
<section class="hero">
  <p class="eyebrow">For the people whose data it was</p>
  <h1>Your data was in a breach. Here is exactly what to do.</h1>
  <p class="lede">Find the incident, pick your country, and you get a plan built from what was actually exposed, with the real phone numbers, and a check of whether the notice you received is genuine. Every incident shows its sources and whether it is confirmed, reported or just a claim.</p>
  <div class="search">
    <label for="q" class="visually-hidden">Search incidents</label>
    <input id="q" type="search" placeholder="Search by company, country or what leaked (e.g. Eurostar, Kenya, passport)" autocomplete="off">
  </div>
  <p class="small">Not listed? <a href="any.html">Build a plan for any breach</a> from what you know was exposed.</p>
</section>
<section id="incidents">
  <h2>Incidents with a plan <span class="count meta"></span></h2>
  <ul class="rows" id="rows">${rows}</ul>
  <p id="no-results" class="small" hidden>Nothing matches. Try the company's name, or <a href="any.html">build a plan for any breach</a>.</p>
</section>
<section id="claims">
  <h2>Claims we're tracking but have not verified</h2>
  <p>These come from criminal groups or social-media posts only. No plan page until the organisation, a regulator or a court confirms them.</p>
  <ul class="rows">${claimRows}</ul>
</section>
<section id="how" class="how">
  <h2>How we rate incidents</h2>
  <dl>
    <dt>${statusBadge("confirmed")}</dt><dd>The organisation itself, a regulator, a court filing or a government advisory is on file.</dd>
    <dt>${statusBadge("reported")}</dt><dd>Reputable outlets citing named officials; no primary document yet.</dd>
    <dt>${statusBadge("claimed")}</dt><dd>Criminal-group claim or social media only. Shown so you know we have seen it, never treated as fact.</dd>
    <dt>${statusBadge("disputed")}</dt><dd>The organisation denies it.</dd>
  </dl>
  <p>What was exposed is only listed when the organisation or a regulator said it, or reputable media quoted them saying it. A tool name (ARTEX, CyberStrikeAI) appears only when a named source attributed it.</p>
</section>`;
  const script = `
const q = document.getElementById("q"), rows = [...document.querySelectorAll("#rows .row")], none = document.getElementById("no-results"), count = document.querySelector("#incidents .count");
function filter() {
  const terms = q.value.toLowerCase().split(/\\s+/).filter(Boolean);
  let shown = 0;
  for (const r of rows) { const ok = terms.every((t) => r.dataset.hay.includes(t)); r.hidden = !ok; if (ok) shown++; }
  none.hidden = shown > 0;
  count.textContent = terms.length ? "(" + shown + " of " + rows.length + ")" : "(" + rows.length + ")";
}
q.addEventListener("input", filter);
filter();`;
  return layout({
    title: `${siteName}: what to do after a data breach`,
    path: "index.html",
    body,
    script,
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
    <div class="seg" role="tablist" aria-label="Country">
      ${COUNTRY_TABS.map(([c, n]) => `<button type="button" role="tab" data-country="${c}" aria-selected="${c === defaultCountry}">${esc(n)}</button>`).join("")}
    </div>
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
      <div class="seg" role="tablist" aria-label="Country">
        ${COUNTRY_TABS.map(([c, n], k) => `<button type="button" role="tab" data-country="${c}" aria-selected="${k === 0}">${esc(n)}</button>`).join("")}
      </div>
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
  const correction = REPO_URL ? `<a href="${esc(REPO_URL)}/issues/new?title=Correction:%20" rel="noopener" target="_blank">open a correction request</a>` : "open a correction request in the project's issue tracker";
  const contact = CONTACT ? ` or email <a href="mailto:${esc(CONTACT)}">${esc(CONTACT)}</a>` : "";
  const packList = packs.filter((p) => p.country !== "GENERIC").map((p) => `${esc(p.name)} (channels last verified ${formatDate(p.last_verified)})`).join(", ");
  const body = `
<article class="incident about">
  <p class="eyebrow">About this site</p>
  <h1>What this is, how it's made, and how to get something corrected</h1>
  <p class="lede">When an organisation loses your data, you get a vague letter days later and then a wave of scams that use what leaked. This site turns a confirmed breach into a plan for the person on the receiving end: what was exposed, what to do today, this week and over the next 90 days in your country, and whether the message you received is genuine.</p>

  <h2>How incidents are rated</h2>
  <dl class="how-list">
    <dt>${statusBadge("confirmed")}</dt><dd>The organisation itself, a regulator, a court filing or a government advisory is on file and linked under Sources.</dd>
    <dt>${statusBadge("reported")}</dt><dd>Reputable outlets citing named officials; no primary document yet. Details may change.</dd>
    <dt>${statusBadge("claimed")}</dt><dd>A criminal group's claim or social-media posts only. Listed so you know we have seen it; never given a plan page and never treated as fact.</dd>
    <dt>${statusBadge("disputed")}</dt><dd>The organisation denies it.</dd>
  </dl>
  <p>"What was exposed" is filled in only when the organisation or a regulator said it, or reputable media quoted them saying it. If nobody has said, the page says so and gives the baseline plan rather than guessing. A tool name such as ARTEX or CyberStrikeAI appears only when a named source attributed it. Numbers of people affected carry the qualifier the source used: about, up to, or records rather than people.</p>

  <h2>Where the advice comes from</h2>
  <p>Each country pack is a list of concrete actions tied to kinds of data: a leaked phone number triggers the SIM-swap steps, a leaked identity number triggers the credit-file steps, and so on. Every phone number, short code and link in a pack was checked against the operator, regulator or official page on the date shown, and packs are re-checked quarterly. Current packs: ${packList}. Everyone else gets a generic plan that is correct but can't name local services.</p>
  <p>This is general guidance, not legal or financial advice. If money has already moved, call your bank before you do anything else.</p>

  <h2>Corrections</h2>
  <p>If you represent an organisation named here, or you were affected and know something on a page is wrong, ${correction}${contact}. Say which page and which line. Factual corrections with a source are made within a day and the page's "updated" date changes. We correct facts; we do not remove confirmed incidents on request. If an organisation publishes a fuller list of what was exposed, send it and the plan on that page updates for everyone.</p>

  <h2>Privacy</h2>
  <p>There are no accounts and no tracking scripts. The message you paste into the notice check is analysed in your browser and never sent anywhere. Ticked steps and your country choice are stored in your browser only, so the page remembers them on that device. The site serves static files; the host may keep standard access logs.</p>

  <h2>Reuse</h2>
  <p>The incident record is published as an <a href="incidents.json">open dataset</a> (${esc(config.data_license)}) with an <a href="feed.xml">RSS feed</a>. Journalists, researchers and organisations handling their own breach are welcome to use it with attribution.${REPO_URL ? ` The code is ${esc(config.code_license)} at <a href="${esc(REPO_URL)}" rel="noopener" target="_blank">${esc(REPO_URL.replace(/^https?:\/\//, ""))}</a>.` : ""}</p>
</article>`;
  return layout({
    title: `About, corrections and privacy | ${siteName}`,
    path: "about.html",
    body,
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
