// The Apify Actor's work, with no Apify dependency so it can be tested on its own:
// one request (an incident or an organisation, a country, maybe a notice) in,
// one result out. actor/main.js wraps this for the platform; actor/server.js
// serves it over HTTP. Everything comes from the same lib/ as the site and the CLI.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildPlan, renderMarkdown, renderPlainText, renderShareText, makeAdHocIncident, exposedTypes, summarizeIncident, countryName, DATA_TYPE_LABEL } from "../lib/plan.js";
import { verifyNotice } from "../lib/verify-notice.js";
import { LANGS, normalizeLang, strings, fill } from "../lib/i18n.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

export const incidents = read("data/incidents.json");
export const packs = readdirSync(join(root, "packs")).filter((f) => f.endsWith(".json")).map((f) => read(join("packs", f)));
export const config = read("site/config.json");
export const SITE_URL = (process.env.SITE_URL || config.site_url || "").replace(/\/$/, "");

const SECTORS = ["finance", "crypto", "telecom", "healthcare", "government", "education", "retail", "transport", "insurance", "postal", "technology", "energy", "media", "other"];
const publishable = (i) => i.victim.named && i.status !== "claimed" && i.status !== "disputed";
const pageUrl = (inc) => (inc.adhoc || !SITE_URL ? null : `${SITE_URL}/incidents/${inc.id}.html`);
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The site page that shows this same plan: the incident page on that country, or the any-breach page prefilled. */
export function shareLink(incident, country, lang) {
  if (!SITE_URL) return null;
  const q = new URLSearchParams();
  if (incident.adhoc) {
    q.set("org", incident.victim.name);
    if (incident.victim.official_domains[0]) q.set("domain", incident.victim.official_domains[0]);
    q.set("sector", incident.victim.sector);
    if (incident.exposure.data_types.length) q.set("types", incident.exposure.data_types.join(","));
  }
  q.set("country", country);
  if (lang !== "en") q.set("lang", lang);
  return `${SITE_URL}/${incident.adhoc ? "any.html" : `incidents/${incident.id}.html`}?${q}`;
}

export class InputError extends Error {
  constructor(message) { super(message); this.name = "InputError"; this.status = 400; }
}

/** A list of what the Actor can give a plan for, one entry per published incident. */
export function catalogue(lang = "en") {
  lang = normalizeLang(lang);
  const S = strings(lang);
  return incidents
    .slice()
    .sort((a, b) => b.timeline.first_public.localeCompare(a.timeline.first_public))
    .map((inc) => {
      const s = summarizeIncident(inc, lang);
      return {
        id: inc.id,
        name: inc.victim.name,
        aliases: inc.victim.aliases ?? [],
        status: inc.status,
        status_label: s.status_label,
        has_plan: publishable(inc),
        sector: s.sector,
        country: inc.victim.country,
        country_name: s.country,
        countries_affected: inc.countries_affected,
        first_public: inc.timeline.first_public,
        last_updated: inc.timeline.last_updated,
        people_affected: s.people_affected,
        exposed: exposedTypes(inc).map((t) => ({ code: t, label: S.DATA_TYPE_LABEL[t] ?? t })),
        exposure_basis: inc.exposure.basis,
        official_domains: inc.victim.official_domains,
        page_url: publishable(inc) ? pageUrl(inc) : null
      };
    });
}

const tokens = (s) => norm(s).split(" ").filter((t) => t.length >= 2);
const subset = (a, b) => a.every((t) => b.includes(t));

/**
 * The incidents a name or alias points at, best match first. Exact name beats a
 * query contained in the name ("vodafone" in "Vodafone UK"), which beats a name
 * contained in the query ("Vodafone UK" in "vodafone uk data breach").
 */
export function matchByName(name) {
  const q = tokens(name);
  if (!q.length) return [];
  const scored = [];
  for (const inc of incidents) {
    if (!inc.victim.named) continue;
    let best = 0;
    for (const n of [inc.victim.name, ...(inc.victim.aliases ?? [])]) {
      const t = tokens(n);
      if (!t.length) continue;
      const score = t.join(" ") === q.join(" ") ? 3 : subset(q, t) ? 2 : subset(t, q) ? 1 : 0;
      if (score > best) best = score;
    }
    if (best) scored.push({ inc, score: best });
  }
  return scored.sort((a, b) => b.score - a.score || b.inc.timeline.first_public.localeCompare(a.inc.timeline.first_public));
}

/** The one incident a name points at, or null; throws when the name fits several equally well. */
export function findByName(name) {
  const hits = matchByName(name);
  if (!hits.length) return null;
  const top = hits.filter((h) => h.score === hits[0].score);
  if (top.length > 1 && hits[0].score < 3) {
    throw new InputError(`"${name}" fits more than one incident: ${top.map((h) => `${h.inc.id} (${h.inc.victim.name})`).join(", ")}. Pass the incident id instead.`);
  }
  return top[0].inc;
}

function cleanTypes(list) {
  const arr = Array.isArray(list) ? list : String(list ?? "").split(",");
  const out = [];
  for (const raw of arr) {
    const t = String(raw).trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!t) continue;
    if (!DATA_TYPE_LABEL[t] || t === "not_disclosed" || t === "none_confirmed") throw new InputError(`Unknown data type "${raw}". Allowed: ${Object.keys(DATA_TYPE_LABEL).filter((k) => !["not_disclosed", "none_confirmed"].includes(k)).join(", ")}`);
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** Turn the request into an incident: a row from the record, or an ad hoc one from what was given. */
export function resolveIncident(input) {
  const id = String(input.incident ?? "").trim();
  if (id) {
    const inc = incidents.find((i) => i.id === id);
    if (!inc) throw new InputError(`No incident with id "${id}". Set listIncidents to true (or GET /incidents) for the ids.`);
    return { incident: inc, matched_by: "id", claim_on_file: null };
  }
  const org = String(input.organisation ?? input.org ?? "").trim();
  if (!org) throw new InputError("Give an incident id or an organisation name (or set listIncidents to true).");
  const hit = findByName(org);
  if (hit && publishable(hit)) return { incident: hit, matched_by: "name", claim_on_file: null };

  const sector = String(input.sector ?? "other").trim().toLowerCase();
  if (!SECTORS.includes(sector)) throw new InputError(`Unknown sector "${input.sector}". Allowed: ${SECTORS.join(", ")}`);
  const domains = String(input.domain ?? input.domains ?? "").split(/[\s,]+/).filter(Boolean);
  const types = cleanTypes(input.dataTypes ?? input.types);
  const country = String(input.country ?? "").trim().toUpperCase();
  const adhoc = makeAdHocIncident({ name: org, domains, dataTypes: types, sector, country: /^[A-Z]{2}$/.test(country) ? country : "ZZ" });
  const claim = hit ? { id: hit.id, status: hit.status, notes: hit.exposure.notes ?? null } : null;
  return { incident: adhoc, matched_by: "adhoc", claim_on_file: claim };
}

/** Visible text and link targets of an HTML page, enough for the notice checker. */
export function htmlToText(html) {
  const links = [...String(html).matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  const text = String(html)
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  return { text, links };
}

/** Fetch a notice from a URL. The address itself is part of what gets checked. */
export async function fetchNotice(url, { timeoutMs = 15000, maxBytes = 1_000_000 } = {}) {
  let u;
  try { u = new URL(String(url).trim()); } catch { throw new InputError(`noticeUrl is not a valid URL: ${url}`); }
  if (!/^https?:$/.test(u.protocol)) throw new InputError("noticeUrl must start with http:// or https://");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(u, { signal: ctrl.signal, redirect: "follow", headers: { "user-agent": `AfterBreach notice check (+${SITE_URL || "https://github.com"})`, accept: "text/html,text/plain;q=0.9,*/*;q=0.5" } });
    const body = (await res.text()).slice(0, maxBytes);
    const type = res.headers.get("content-type") ?? "";
    const { text, links } = /html/i.test(type) || /<html|<body|<a\s/i.test(body) ? htmlToText(body) : { text: body, links: [] };
    return { url: u.href, final_url: res.url || u.href, status: res.status, text: [u.href, res.url, text, ...links].filter(Boolean).join("\n") };
  } catch (e) {
    if (e instanceof InputError) throw e;
    throw new InputError(`Could not fetch noticeUrl (${e.name === "AbortError" ? "timed out" : e.message}).`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One request in, one result out.
 * @param {object} input  incident | organisation (+ domain, sector, dataTypes), country, lang, notice, noticeUrl, includeRenderings
 */
export async function runRequest(input = {}) {
  const lang = normalizeLang(String(input.lang ?? "en").toLowerCase());
  const S = strings(lang);
  const { incident, matched_by, claim_on_file } = resolveIncident(input);

  let country = String(input.country ?? "").trim().toUpperCase();
  if (!country || country === "AUTO") country = incident.adhoc ? "GENERIC" : incident.victim.country;
  const plan = buildPlan(incident, packs, country, lang);
  if (claim_on_file) plan.caveats.push(fill(S.caveats.claim_on_file, { name: incident.victim.name }));
  const url = shareLink(incident, country, lang);

  let notice = null;
  const noticeText = String(input.notice ?? "").trim();
  if (noticeText || input.noticeUrl) {
    let text = noticeText;
    let fetched = null;
    if (input.noticeUrl) {
      fetched = await fetchNotice(input.noticeUrl);
      text = [text, fetched.text].filter(Boolean).join("\n");
    }
    const r = verifyNotice(text, incident, lang);
    notice = {
      verdict: r.verdict,
      headline: r.headline,
      reasons: r.reasons.map((x) => ({ level: x.level, text: x.text })),
      domains: r.domains,
      caveat: r.caveat,
      fetched: fetched ? { url: fetched.url, final_url: fetched.final_url, status: fetched.status } : null
    };
  }

  const renderings = input.includeRenderings === false ? {} : {
    markdown: renderMarkdown(plan),
    text: renderPlainText(plan),
    share_text: renderShareText(plan, url)
  };

  return {
    ok: true,
    generated_at: new Date().toISOString(),
    lang,
    language: LANGS[lang],
    query: { incident: incident.adhoc ? null : incident.id, organisation: incident.victim.name, country, matched_by, notice_checked: Boolean(notice) },
    incident: {
      id: incident.adhoc ? null : incident.id,
      name: incident.victim.name,
      aliases: incident.victim.aliases ?? [],
      status: incident.status,
      status_label: plan.incident.status_label,
      status_explain: plan.incident.status_explain,
      adhoc: Boolean(incident.adhoc),
      sector: plan.incident.sector,
      country: incident.victim.country,
      country_name: countryName(incident.victim.country, lang),
      countries_affected: incident.countries_affected,
      first_public: plan.incident.first_public,
      last_updated: plan.incident.last_updated,
      vector: plan.incident.vector,
      tool: plan.incident.tool,
      people_affected: plan.incident.people_affected,
      what_victim_told_customers: plan.incident.what_victim_told_customers,
      official_domains: incident.victim.official_domains,
      exposed: plan.exposed,
      explicitly_not_exposed: plan.explicitly_not_exposed,
      exposure_basis: plan.incident.exposure_basis_wording,
      exposure_notes: plan.incident.exposure_notes,
      sources: plan.incident.sources,
      page_url: url
    },
    claim_on_file,
    country: plan.country,
    caveats: plan.caveats,
    notice_check: notice,
    verify: plan.verify,
    plan: {
      applies: plan.applies,
      reason: plan.reason ?? null,
      sections: plan.sections,
      scam_watch: plan.scam_watch,
      report_to: plan.report_to
    },
    ...renderings,
    about: {
      what_the_status_means: S.STATUS_EXPLAIN,
      data: `${SITE_URL ? `${SITE_URL}/incidents.json` : "data/incidents.json"} (${config.data_license}); country channels last verified ${plan.country.last_verified}`,
      source: config.repo_url || null
    }
  };
}
