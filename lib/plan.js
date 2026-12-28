// Plan generator: incident + country pack -> what one affected person should do.
// Plain ES module with no Node or browser dependencies so the same code runs in
// the CLI, the tests and inline on the generated pages.

import { strings, fill, normalizeLang } from "./i18n.js";

const EN_STRINGS = strings("en");
export const WHEN_ORDER = ["today", "this_week", "ongoing"];
// English defaults, kept as named exports for the build script, the CLI and the tests.
export const WHEN_LABEL = EN_STRINGS.WHEN_LABEL;
export const STATUS_LABEL = EN_STRINGS.STATUS_LABEL;
export const STATUS_EXPLAIN = EN_STRINGS.STATUS_EXPLAIN;
export const DATA_TYPE_LABEL = EN_STRINGS.DATA_TYPE_LABEL;
export const NOT_EXPOSED_LABEL = EN_STRINGS.NOT_EXPOSED_LABEL;
export const CHANNEL_WORDING = EN_STRINGS.CHANNEL_WORDING;
export const EXPOSURE_BASIS_WORDING = EN_STRINGS.EXPOSURE_BASIS_WORDING;
export const SECTOR_LABEL = EN_STRINGS.SECTOR_LABEL;

export function joinList(items, lang) {
  if (!items.length) return "";
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(", ") + ` ${strings(lang).and} ` + items[items.length - 1];
}

/** "Yes, by email and with notices on its website, from 21 Dec 2026." */
export function noticeSentence(customer_notice, lang) {
  const S = strings(lang);
  const n = customer_notice ?? {};
  const how = (n.channels ?? []).map((c) => S.CHANNEL_WORDING[c] ?? c);
  switch (n.issued) {
    case "yes": return fill(S.notice.yes, { how: how.length ? fill(S.notice.how, { list: joinList(how, lang) }) : "", when: n.date ? fill(S.notice.when, { date: formatDate(n.date, lang) }) : "" });
    case "planned": return S.notice.planned;
    case "no": return S.notice.no;
    case "not_applicable": return S.notice.not_applicable;
    default: return S.notice.unknown;
  }
}

export function formatDate(d, lang) {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  return `${Number(day)} ${strings(lang).months[Number(m) - 1]} ${y}`;
}

export const countryName = (code, lang) => strings(lang).COUNTRY_NAME[code] ?? code;

/** Which data types should drive the plan for this incident. */
export function exposedTypes(incident) {
  const types = incident.exposure?.data_types ?? [];
  if (types.length === 0) return ["not_disclosed"];
  return types;
}

/**
 * Pick the pack for a country, preferring a translation in `lang` when one exists,
 * then the English pack, then GENERIC. `translated` says whether the steps are in `lang`.
 */
export function selectPack(packs, countryCode, lang) {
  const code = (countryCode || "").toUpperCase();
  const want = normalizeLang(lang);
  const langOf = (p) => p.lang || "en";
  const choose = (list) => list.find((p) => langOf(p) === want) || list.find((p) => langOf(p) === "en") || list[0];
  let list = packs.filter((p) => p.country === code);
  if (!list.length) list = packs.filter((p) => (p.aliases ?? []).some((a) => a.toUpperCase() === code));
  if (list.length) { const pack = choose(list); return { pack, fallback: false, translated: langOf(pack) === want }; }
  const generic = choose(packs.filter((p) => p.country === "GENERIC"));
  return { pack: generic, fallback: true, translated: langOf(generic) === want };
}

function actionApplies(action, exposed, incident) {
  if (action.sectors && !action.sectors.includes(incident.victim.sector)) return [];
  if (action.triggers.includes("*")) return ["*"];
  const hits = action.triggers.filter((t) => exposed.includes(t));
  return hits;
}

/**
 * Build the plan.
 * @param {object} incident  one row from data/incidents.json
 * @param {object[]} packs   all country packs
 * @param {string} countryCode ISO code of the person's country
 */
export function buildPlan(incident, packs, countryCode, lang = "en") {
  lang = normalizeLang(lang);
  const S = strings(lang);
  const { pack, fallback, translated } = selectPack(packs, countryCode, lang);
  const exposed = exposedTypes(incident);
  const caveats = [];

  const base = {
    lang,
    incident: summarizeIncident(incident, lang),
    country: { code: pack.country, name: countryName(pack.country, lang) === pack.country ? pack.name : countryName(pack.country, lang), fallback, last_verified: pack.last_verified, translated },
    exposed: exposed.map((t) => ({ code: t, label: S.DATA_TYPE_LABEL[t] ?? t })),
    explicitly_not_exposed: (incident.exposure.explicitly_not_exposed ?? []).map((t) => ({ code: t, label: S.NOT_EXPOSED_LABEL[t] ?? S.DATA_TYPE_LABEL[t] ?? t })),
    verify: verificationGuide(incident, lang),
    caveats,
    sections: [],
    scam_watch: [],
    report_to: pack.report_to ?? []
  };

  if (!incident.victim.named) {
    return { ...base, applies: false, reason: S.caveats.not_named };
  }

  if (incident.adhoc) {
    caveats.push(S.caveats.adhoc);
  } else if (incident.status === "claimed") {
    caveats.push(S.caveats.claimed);
  } else if (incident.status === "reported" && !incident.adhoc) {
    caveats.push(S.caveats.reported);
  }
  if (!incident.adhoc && incident.exposure?.basis === "threat_actor_claim" && exposed.some((t) => t !== "not_disclosed")) {
    caveats.push(S.caveats.threat_actor_claim);
  }
  if (fallback) {
    caveats.push(fill(S.caveats.fallback, { country: countryName(countryCode, lang) }));
  }
  if (!translated) {
    caveats.push(fill(S.caveats.steps_untranslated, { country: base.country.name }));
  }
  if (exposed.includes("none_confirmed")) {
    caveats.push(S.caveats.none_confirmed);
  }
  if (incident.impact?.customer_funds_affected === "no" && ["crypto", "finance"].includes(incident.victim.sector)) {
    caveats.push(S.caveats.funds_not_affected);
  }
  if (exposed.includes("not_disclosed")) {
    caveats.push(S.caveats.not_disclosed);
  }

  // Collect actions.
  const matched = [];
  for (const action of pack.actions) {
    const hits = actionApplies(action, exposed, incident);
    if (hits.length === 0) continue;
    // In the 'none_confirmed' case only universal actions apply.
    if (exposed.includes("none_confirmed") && !hits.includes("*")) continue;
    const entry = { ...action, matched_on: hits.filter((h) => h !== "*").map((t) => S.DATA_TYPE_LABEL[t] ?? t) };
    if (action.kind === "verify_notice") entry.steps = [...incidentVerifySteps(incident, lang), ...action.steps];
    matched.push(entry);
  }

  for (const when of WHEN_ORDER) {
    const actions = matched
      .filter((a) => a.when === when)
      .sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || a.title.localeCompare(b.title));
    if (actions.length) base.sections.push({ when, label: S.WHEN_LABEL[when], actions });
  }

  // Scam watch: universal + per exposed type, deduped, in order.
  const seen = new Set();
  const addWatch = (arr) => (arr ?? []).forEach((s) => { if (!seen.has(s)) { seen.add(s); base.scam_watch.push(s); } });
  addWatch(pack.scam_watch["*"]);
  for (const t of exposed) addWatch(pack.scam_watch[t]);

  return { ...base, applies: true };
}

/** "about 25,000 people" in the language, or null when the number is unknown. */
export function peopleAffectedText(impact, lang = "en") {
  if (!impact || typeof impact.people_affected !== "number" || !(impact.people_affected > 0)) return null;
  const S = strings(lang);
  const n = impact.people_affected.toLocaleString("en");
  const q = impact.people_affected_qualifier;
  return fill(q === "approx" ? S.affected.approx : q === "up_to" ? S.affected.up_to : q === "records_not_people" ? S.affected.records : S.affected.exact, { n });
}

export function summarizeIncident(incident, lang = "en") {
  const S = strings(lang);
  const tr = (incident.i18n && incident.i18n[lang]) || {};
  const v = incident.victim;
  const impact = incident.impact ?? {};
  const affected = peopleAffectedText(impact, lang);
  return {
    id: incident.id,
    name: v.name,
    sector: S.SECTOR_LABEL[v.sector] ?? v.sector,
    country: countryName(v.country, lang),
    countries_affected: incident.countries_affected.map((c) => countryName(c, lang)),
    status: incident.status,
    status_label: incident.adhoc ? S.adhoc_status_label : S.STATUS_LABEL[incident.status],
    status_explain: incident.adhoc ? S.adhoc_status_explain : S.STATUS_EXPLAIN[incident.status],
    first_public: incident.timeline.first_public,
    victim_confirmed: incident.timeline.victim_confirmed ?? null,
    last_updated: incident.timeline.last_updated,
    attack_type: incident.attack.type,
    vector: tr.vector ?? incident.attack.vector ?? null,
    ai_involvement: incident.attack.ai_involvement,
    ai_label: S.AI_LABEL[incident.attack.ai_involvement] ?? incident.attack.ai_involvement,
    tool: incident.attack.tool && incident.attack.tool !== "unknown" ? incident.attack.tool : null,
    people_affected: affected,
    services_disrupted: tr.services_disrupted ?? impact.services_disrupted ?? [],
    exposure_basis: incident.exposure.basis,
    exposure_basis_wording: S.EXPOSURE_BASIS_WORDING[incident.exposure.basis] ?? incident.exposure.basis,
    exposure_notes: tr.exposure_notes ?? incident.exposure.notes ?? null,
    what_victim_told_customers: tr.what_victim_told_customers ?? incident.customer_notice?.what_victim_told_customers ?? null,
    customer_notice: incident.customer_notice,
    notice_sentence: noticeSentence(incident.customer_notice, lang),
    sources: (incident.sources ?? []).map((s) => ({ type: s.type, publisher: s.publisher, title: s.title ?? s.publisher, url: s.url, date: s.date })),
    adhoc: Boolean(incident.adhoc)
  };
}

export function incidentVerifySteps(incident, lang = "en") {
  const S = strings(lang);
  const v = incident.victim;
  const steps = [];
  if (v.official_domains.length) {
    steps.push(fill(S.verify.genuine_from, { name: v.name, addresses: joinList(v.official_domains.map((d) => "@" + d), lang), domains: joinList(v.official_domains, lang) }));
  }
  const channels = (incident.customer_notice?.channels ?? []).map((c) => S.CHANNEL_WORDING[c] ?? c);
  if (channels.length) {
    steps.push(fill(S.verify.contacting, { name: v.name, channels: joinList(channels, lang) }));
  }
  return steps;
}

export function verificationGuide(incident, lang = "en") {
  const S = strings(lang);
  const v = incident.victim;
  const tips = [...incidentVerifySteps(incident, lang), S.verify.tip_asks, S.verify.tip_phone, S.verify.tip_details];
  return { official_domains: v.official_domains, official_channels: v.official_channels ?? [], tips };
}

/** Markdown rendering, for the CLI and for pasting into a message. */
export function renderMarkdown(plan) {
  const S = strings(plan.lang);
  const T = S.text;
  const i = plan.incident;
  const out = [];
  out.push(`# ${fill(T.what_to_do, { name: i.name })}`);
  out.push(`${i.sector} · ${i.country} · ${i.status_label} · ${T.first_reported} ${i.first_public}`);
  out.push("");
  if (!plan.applies) { out.push(plan.reason); return out.join("\n"); }
  for (const c of plan.caveats) out.push(`> ${c}`);
  if (plan.caveats.length) out.push("");
  out.push(`**${T.what_exposed}:** ${plan.exposed.map((e) => e.label).join(", ")}`);
  if (plan.explicitly_not_exposed.length) out.push(`**${T.not_exposed}:** ${plan.explicitly_not_exposed.map((e) => e.label).join(", ")}`);
  if (i.exposure_notes) out.push(`\n${i.exposure_notes}`);
  out.push(`**${T.customer_notices}:** ${i.notice_sentence}`);
  out.push(`**${T.basis}:** ${i.exposure_basis_wording}.`);
  out.push("");
  for (const s of plan.sections) {
    out.push(`## ${s.label}`);
    for (const a of s.actions) {
      out.push(`### ${a.title}`);
      out.push(a.why);
      for (const st of a.steps) out.push(`- ${st}`);
      if (a.channel) out.push(`_${[a.channel.name, a.channel.phone && `phone ${a.channel.phone}`, a.channel.ussd && `dial ${a.channel.ussd}`, a.channel.sms && `SMS ${a.channel.sms}`, a.channel.email, a.channel.url, a.channel.cost].filter(Boolean).join(" · ")}_`);
      if (a.script) out.push(`> ${T.what_to_say}: ${a.script}`);
      if (a.caveat) out.push(`_${a.caveat}_`);
      out.push("");
    }
  }
  if (plan.scam_watch.length) {
    out.push(`## ${T.scams}`);
    for (const s of plan.scam_watch) out.push(`- ${s}`);
    out.push("");
  }
  if (plan.report_to.length) {
    out.push(`## ${fill(T.report_to, { country: plan.country.name })}`);
    for (const r of plan.report_to) out.push(`- **${r.name}**: ${r.use_for}${r.phone ? ` · ${r.phone}` : ""}${r.sms ? ` · SMS ${r.sms}` : ""}${r.url ? ` · ${r.url}` : ""}${r.email ? ` · ${r.email}` : ""}`);
    out.push("");
  }
  out.push(`## ${T.sources}`);
  for (const s of i.sources) out.push(`- ${s.publisher}, ${s.date}: ${s.title} (${s.url})`);
  out.push("");
  out.push(`_${fill(T.verified, { date: formatDate(plan.country.last_verified, plan.lang) })} ${T.footer}_`);
  return out.join("\n");
}

/** The first n actions of the plan in order, for a "start here" summary. */
export function topActions(plan, n = 3) {
  return plan.sections.flatMap((s) => s.actions.map((a) => ({ id: a.id, title: a.title, when: s.label }))).slice(0, n);
}

/** Build an incident-like record for a breach that is not in the data set, from what the person knows. */
export function makeAdHocIncident({ name, domains = [], dataTypes = [], sector = "other", country = "ZZ", notExposed = [] }) {
  const clean = (d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  const official = domains.map(clean).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d));
  const today = new Date().toISOString().slice(0, 10);
  const types = dataTypes.filter((t) => DATA_TYPE_LABEL[t]);
  return {
    id: "adhoc",
    victim: { name: name?.trim() || "the organisation", named: true, sector, country, official_domains: official, official_channels: [] },
    countries_affected: [country],
    timeline: { first_public: today, last_updated: today },
    status: "reported",
    status_basis: ["reputable_media"],
    attack: { type: "unknown", ai_involvement: "not_stated" },
    impact: {},
    exposure: { data_types: types, basis: types.length ? "victim_statement" : "not_disclosed", explicitly_not_exposed: notExposed },
    customer_notice: { issued: "unknown" },
    sources: [],
    review: { needs_human_review: false, drafted_at: today },
    adhoc: true
  };
}

/** A short message for WhatsApp or a share sheet: the first steps and a link to the full plan. */
export function renderShareText(plan, url, n = 3) {
  const T = strings(plan.lang).text;
  const i = plan.incident;
  const L = [];
  if (!plan.applies) {
    L.push(`${i.name}: ${plan.reason}`);
  } else {
    L.push(fill(T.share_q, { name: i.name, country: plan.country.name }));
    topActions(plan, n).forEach((t, k) => L.push(`${k + 1}. ${t.title}`));
    if (plan.exposed.length && !plan.exposed.some((e) => e.code === "not_disclosed")) L.push(fill(T.share_exposed, { list: plan.exposed.map((e) => e.label).join(", ") }));
  }
  if (url) L.push(fill(T.share_link, { url }));
  return L.join("\n");
}

/** Plain text for copying into a message. No markdown markers. */
export function renderPlainText(plan) {
  const T = strings(plan.lang).text;
  const i = plan.incident;
  const L = [];
  L.push(fill(T.what_to_do, { name: i.name }));
  L.push(`${i.sector} · ${i.country} · ${i.status_label}`);
  L.push("");
  if (!plan.applies) { L.push(plan.reason); return L.join("\n"); }
  for (const c of plan.caveats) L.push(`${T.note}: ${c}`);
  if (plan.caveats.length) L.push("");
  L.push(`${T.what_exposed}: ${plan.exposed.map((e) => e.label).join(", ")}`);
  if (plan.explicitly_not_exposed.length) L.push(`${T.not_exposed}: ${plan.explicitly_not_exposed.map((e) => e.label).join(", ")}`);
  L.push("");
  for (const s of plan.sections) {
    L.push(s.label.toUpperCase());
    for (const a of s.actions) {
      L.push(`• ${a.title}`);
      a.steps.forEach((st, k) => L.push(`   ${k + 1}. ${st}`));
      if (a.channel) L.push(`   ${[a.channel.name, a.channel.phone && "phone " + a.channel.phone, a.channel.ussd && "dial " + a.channel.ussd, a.channel.sms && "SMS " + a.channel.sms, a.channel.email, a.channel.url].filter(Boolean).join(" · ")}`);
      if (a.script) L.push(`   ${T.what_to_say}: ${a.script}`);
    }
    L.push("");
  }
  if (plan.scam_watch.length) { L.push(T.scams.toUpperCase()); plan.scam_watch.forEach((t) => L.push(`• ${t}`)); L.push(""); }
  if (plan.report_to.length) { L.push(fill(T.report_to, { country: plan.country.name }).toUpperCase()); plan.report_to.forEach((r) => L.push(`• ${r.name}: ${r.use_for}${r.phone ? " · " + r.phone : ""}${r.sms ? " · SMS " + r.sms : ""}${r.url ? " · " + r.url : ""}${r.email ? " · " + r.email : ""}`)); L.push(""); }
  L.push(`${fill(T.verified, { date: formatDate(plan.country.last_verified, plan.lang) })} ${T.footer}`);
  return L.join("\n");
}
