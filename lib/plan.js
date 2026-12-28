// Plan generator: incident + country pack -> what one affected person should do.
// Plain ES module with no Node or browser dependencies so the same code runs in
// the CLI, the tests and inline on the generated pages.

export const WHEN_ORDER = ["today", "this_week", "ongoing"];
export const WHEN_LABEL = { today: "Today", this_week: "This week", ongoing: "For the next 90 days" };

export const STATUS_LABEL = {
  confirmed: "Confirmed",
  reported: "Reported, not yet confirmed by the organisation",
  claimed: "Claim only. Not verified",
  disputed: "Disputed by the organisation"
};

export const STATUS_EXPLAIN = {
  confirmed: "The organisation itself, a regulator, a court filing or a government advisory confirms this incident.",
  reported: "Reputable outlets report it, citing officials, but the organisation has not confirmed it in a statement or filing of its own yet.",
  claimed: "This comes from a criminal group or social media posts only. It may be false, exaggerated or recycled from an older incident.",
  disputed: "The organisation says this did not happen as described."
};

export const DATA_TYPE_LABEL = {
  name: "Name",
  email: "Email address",
  phone: "Phone number",
  postal_address: "Home or postal address",
  date_of_birth: "Date of birth",
  national_id: "National ID or Social Security number",
  passport: "Passport number",
  passport_partial: "Part of a passport number",
  drivers_license: "Driving licence details",
  tax_id: "Tax number",
  bank_account: "Bank account details (account number, sort code, IBAN)",
  payment_card_partial: "Part of a payment card number",
  payment_card_full: "Full payment card number",
  password_hashed: "Password (scrambled/hashed)",
  password_plaintext: "Password (readable)",
  security_qna: "Security questions and answers",
  account_number: "Customer account number",
  loyalty_number: "Loyalty card number",
  customer_number: "Customer number",
  health_records: "Health or medical records",
  insurance_details: "Insurance details",
  employment_details: "Employment details",
  travel_booking: "Travel booking details",
  financial_transactions: "Transaction or statement data",
  kyc_documents: "Identity documents uploaded for verification (KYC)",
  email_contents: "Contents of emails",
  internal_credentials: "Staff logins",
  gift_voucher: "Gift voucher details",
  purchase_history: "Purchase history",
  ip_or_device: "IP address or device details",
  other: "Other data (see notes)",
  not_disclosed: "Not disclosed yet",
  none_confirmed: "No personal data confirmed exposed"
};

/** Friendlier labels when a type appears in the "said NOT to be exposed" list. */
export const NOT_EXPOSED_LABEL = {
  password_plaintext: "Passwords",
  password_hashed: "Passwords",
  payment_card_full: "Payment card numbers",
  payment_card_partial: "Payment card numbers",
  passport: "Passport numbers",
  bank_account: "Bank account details",
  national_id: "Identity numbers / documents",
  postal_address: "Home addresses",
  purchase_history: "Purchase or transaction history"
};

export const CHANNEL_WORDING = {
  email: "by email",
  sms: "by text message",
  letter: "by post",
  app: "through its app",
  website: "with notices on its website",
  government_mailbox: "through the government's digital mailbox",
  press: "through press statements"
};

export const EXPOSURE_BASIS_WORDING = {
  victim_statement: "the organisation's own statement",
  victim_statement_via_press: "the organisation's statement, as quoted by the press",
  regulator: "the regulator",
  media_citing_victim: "press reports quoting the organisation",
  threat_actor_claim: "a criminal group's claim, which is unverified",
  not_disclosed: "nothing yet; the organisation has not said what was involved"
};

export function joinList(items) {
  if (!items.length) return "";
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

/** "Yes, by email and with notices on its website, from 21 Dec 2026." */
export function noticeSentence(customer_notice) {
  const n = customer_notice ?? {};
  const how = (n.channels ?? []).map((c) => CHANNEL_WORDING[c] ?? c);
  const when = n.date ? `, from ${formatDate(n.date)}` : "";
  switch (n.issued) {
    case "yes": return `Yes${how.length ? ", " + joinList(how) : ""}${when}.`;
    case "planned": return "Planned; the organisation says it will notify everyone affected.";
    case "no": return "None issued.";
    case "not_applicable": return "Not applicable; no customer data is reported to be involved.";
    default: return "Not known yet.";
  }
}

export function formatDate(d) {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(day)} ${months[Number(m) - 1]} ${y}`;
}

export const SECTOR_LABEL = {
  finance: "Bank / financial services", crypto: "Crypto exchange", telecom: "Telecom", healthcare: "Healthcare",
  government: "Government", education: "University / school", retail: "Retailer", transport: "Transport",
  insurance: "Insurer", postal: "Postal service", technology: "Technology company", energy: "Energy", media: "Media", other: "Organisation"
};

const COUNTRY_NAME = {
  US: "United States", GB: "United Kingdom", KE: "Kenya", KR: "South Korea", FR: "France", BE: "Belgium", PT: "Portugal",
  NL: "Netherlands", LU: "Luxembourg", AU: "Australia", NZ: "New Zealand", CA: "Canada", ES: "Spain", DE: "Germany", CY: "Cyprus",
  JP: "Japan", IE: "Ireland", IN: "India", NG: "Nigeria", ZA: "South Africa", SG: "Singapore", CH: "Switzerland", IT: "Italy",
  ZZ: "International"
};
export const countryName = (code) => COUNTRY_NAME[code] ?? code;

/** Which data types should drive the plan for this incident. */
export function exposedTypes(incident) {
  const types = incident.exposure?.data_types ?? [];
  if (types.length === 0) return ["not_disclosed"];
  return types;
}

/** Pick the pack for a country, falling back to GENERIC. */
export function selectPack(packs, countryCode) {
  const code = (countryCode || "").toUpperCase();
  const direct = packs.find((p) => p.country === code);
  if (direct) return { pack: direct, fallback: false };
  const byAlias = packs.find((p) => (p.aliases ?? []).some((a) => a.toUpperCase() === code));
  if (byAlias) return { pack: byAlias, fallback: false };
  const generic = packs.find((p) => p.country === "GENERIC");
  return { pack: generic, fallback: true };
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
export function buildPlan(incident, packs, countryCode) {
  const { pack, fallback } = selectPack(packs, countryCode);
  const exposed = exposedTypes(incident);
  const caveats = [];

  const base = {
    incident: summarizeIncident(incident),
    country: { code: pack.country, name: pack.name, fallback, last_verified: pack.last_verified },
    exposed: exposed.map((t) => ({ code: t, label: DATA_TYPE_LABEL[t] ?? t })),
    explicitly_not_exposed: (incident.exposure.explicitly_not_exposed ?? []).map((t) => ({ code: t, label: NOT_EXPOSED_LABEL[t] ?? DATA_TYPE_LABEL[t] ?? t })),
    verify: verificationGuide(incident),
    caveats,
    sections: [],
    scam_watch: [],
    report_to: pack.report_to ?? []
  };

  if (!incident.victim.named) {
    return { ...base, applies: false, reason: "The organisations hit in this incident have not been named, so there is nothing specific for a customer to do. Treat it as context: the same tooling is being used against named victims on this site." };
  }

  if (incident.adhoc) {
    caveats.push("This plan is built from what you ticked, not from a verified record. Check the organisation's own notice for the exact list of what was exposed and adjust.");
  } else if (incident.status === "claimed") {
    caveats.push("This incident is NOT verified. It comes from a criminal group or social-media posts only. Do the free, reversible steps (check your notice, watch your accounts); do not pay for anything or replace documents on the strength of it.");
  } else if (incident.status === "reported" && !incident.adhoc) {
    caveats.push("Reputable outlets report this incident, but the organisation has not confirmed it in a statement of its own yet. Details, especially what was exposed, may change.");
  }
  if (!incident.adhoc && incident.exposure?.basis === "threat_actor_claim" && exposed.some((t) => t !== "not_disclosed")) {
    caveats.push("The list of exposed data below comes from the attackers' own claim and from what journalists say they saw in leaked samples, not from the organisation. Treat it as the worst case to prepare for: do the free, reversible steps now, and hold off on paid or irreversible ones until the organisation or the regulator says what was taken.");
  }
  if (fallback) {
    caveats.push(`There is no country pack for ${countryName(countryCode)} yet, so these steps are generic. They are still the right steps; they just can't name your local fraud line, regulator or credit bureau.`);
  }
  if (exposed.includes("none_confirmed")) {
    caveats.push("The organisation says no personal data was confirmed exposed. The remaining risk is scams that use the headline. The steps below are the light version.");
  }
  if (incident.impact?.customer_funds_affected === "no" && ["crypto", "finance"].includes(incident.victim.sector)) {
    caveats.push("The organisation says customer funds were not affected.");
  }
  if (exposed.includes("not_disclosed")) {
    caveats.push("The organisation has not yet said what data was involved. Check back; this plan will change when it does.");
  }

  // Collect actions.
  const matched = [];
  for (const action of pack.actions) {
    const hits = actionApplies(action, exposed, incident);
    if (hits.length === 0) continue;
    // In the 'none_confirmed' case only universal actions apply.
    if (exposed.includes("none_confirmed") && !hits.includes("*")) continue;
    const entry = { ...action, matched_on: hits.filter((h) => h !== "*").map((t) => DATA_TYPE_LABEL[t] ?? t) };
    if (action.kind === "verify_notice") entry.steps = [...incidentVerifySteps(incident), ...action.steps];
    matched.push(entry);
  }

  for (const when of WHEN_ORDER) {
    const actions = matched
      .filter((a) => a.when === when)
      .sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || a.title.localeCompare(b.title));
    if (actions.length) base.sections.push({ when, label: WHEN_LABEL[when], actions });
  }

  // Scam watch: universal + per exposed type, deduped, in order.
  const seen = new Set();
  const addWatch = (arr) => (arr ?? []).forEach((s) => { if (!seen.has(s)) { seen.add(s); base.scam_watch.push(s); } });
  addWatch(pack.scam_watch["*"]);
  for (const t of exposed) addWatch(pack.scam_watch[t]);

  return { ...base, applies: true };
}

export function summarizeIncident(incident) {
  const v = incident.victim;
  const impact = incident.impact ?? {};
  let affected = null;
  if (typeof impact.people_affected === "number" && impact.people_affected > 0) {
    const n = impact.people_affected.toLocaleString("en");
    const q = impact.people_affected_qualifier;
    affected = q === "approx" ? `about ${n} people` : q === "up_to" ? `up to ${n}` : q === "records_not_people" ? `${n} records (number of people not confirmed)` : `${n} people`;
  }
  return {
    id: incident.id,
    name: v.name,
    sector: SECTOR_LABEL[v.sector] ?? v.sector,
    country: countryName(v.country),
    countries_affected: incident.countries_affected.map(countryName),
    status: incident.status,
    status_label: incident.adhoc ? "Built from your answers" : STATUS_LABEL[incident.status],
    status_explain: incident.adhoc ? "You told us what leaked; nothing here has been checked against a record." : STATUS_EXPLAIN[incident.status],
    first_public: incident.timeline.first_public,
    victim_confirmed: incident.timeline.victim_confirmed ?? null,
    last_updated: incident.timeline.last_updated,
    attack_type: incident.attack.type,
    vector: incident.attack.vector ?? null,
    ai_involvement: incident.attack.ai_involvement,
    tool: incident.attack.tool && incident.attack.tool !== "unknown" ? incident.attack.tool : null,
    people_affected: affected,
    services_disrupted: impact.services_disrupted ?? [],
    exposure_basis: incident.exposure.basis,
    exposure_notes: incident.exposure.notes ?? null,
    customer_notice: incident.customer_notice,
    sources: (incident.sources ?? []).map((s) => ({ type: s.type, publisher: s.publisher, title: s.title ?? s.publisher, url: s.url, date: s.date })),
    adhoc: Boolean(incident.adhoc)
  };
}

export function incidentVerifySteps(incident) {
  const v = incident.victim;
  const steps = [];
  if (v.official_domains.length) {
    steps.push(`A genuine message from ${v.name} comes from an address ending in ${joinList(v.official_domains.map((d) => "@" + d))}, and its links go to ${joinList(v.official_domains)}. Look at the actual address, not the name shown; look-alikes change one letter or add a word.`);
  }
  const channels = (incident.customer_notice?.channels ?? []).map((c) => CHANNEL_WORDING[c] ?? c);
  if (channels.length) {
    steps.push(`${v.name} has said it is contacting people ${joinList(channels)}. A notice that arrives another way deserves extra suspicion.`);
  }
  return steps;
}

export function verificationGuide(incident) {
  const v = incident.victim;
  const tips = [
    ...incidentVerifySteps(incident),
    "A genuine notice tells you what happened. It does not ask for a PIN, password, one-time code or full card number, and it does not need you to log in from a link in the message.",
    "If it gives a phone number, don't use it. Find the number on the organisation's website or your card and call that.",
    "Scammers quote real details from the breach to sound convincing. Knowing your name or booking reference proves nothing."
  ];
  return { official_domains: v.official_domains, official_channels: v.official_channels ?? [], tips };
}

/** Markdown rendering, for the CLI and for pasting into a message. */
export function renderMarkdown(plan) {
  const i = plan.incident;
  const out = [];
  out.push(`# ${i.name}: what to do`);
  out.push(`${i.sector} · ${i.country} · ${i.status_label} · first reported ${i.first_public}`);
  out.push("");
  if (!plan.applies) { out.push(plan.reason); return out.join("\n"); }
  for (const c of plan.caveats) out.push(`> ${c}`);
  if (plan.caveats.length) out.push("");
  out.push(`**What was exposed:** ${plan.exposed.map((e) => e.label).join(", ")}`);
  if (plan.explicitly_not_exposed.length) out.push(`**Said NOT to be exposed:** ${plan.explicitly_not_exposed.map((e) => e.label).join(", ")}`);
  if (i.exposure_notes) out.push(`\n${i.exposure_notes}`);
  out.push(`**Customer notices:** ${noticeSentence(i.customer_notice)}`);
  out.push(`**Where the exposure list comes from:** ${EXPOSURE_BASIS_WORDING[i.exposure_basis] ?? i.exposure_basis}.`);
  out.push("");
  for (const s of plan.sections) {
    out.push(`## ${s.label}`);
    for (const a of s.actions) {
      out.push(`### ${a.title}`);
      out.push(a.why);
      for (const st of a.steps) out.push(`- ${st}`);
      if (a.channel) out.push(`_${[a.channel.name, a.channel.phone && `phone ${a.channel.phone}`, a.channel.ussd && `dial ${a.channel.ussd}`, a.channel.sms && `SMS ${a.channel.sms}`, a.channel.email, a.channel.url, a.channel.cost].filter(Boolean).join(" · ")}_`);
      if (a.script) out.push(`> What to say: ${a.script}`);
      if (a.caveat) out.push(`_${a.caveat}_`);
      out.push("");
    }
  }
  if (plan.scam_watch.length) {
    out.push(`## What the scams will look like`);
    for (const s of plan.scam_watch) out.push(`- ${s}`);
    out.push("");
  }
  if (plan.report_to.length) {
    out.push(`## Where to report (${plan.country.name})`);
    for (const r of plan.report_to) out.push(`- **${r.name}**: ${r.use_for}${r.phone ? ` · ${r.phone}` : ""}${r.sms ? ` · SMS ${r.sms}` : ""}${r.url ? ` · ${r.url}` : ""}${r.email ? ` · ${r.email}` : ""}`);
    out.push("");
  }
  out.push(`## Sources`);
  for (const s of i.sources) out.push(`- ${s.publisher}, ${s.date}: ${s.title} (${s.url})`);
  out.push("");
  out.push(`_Country channels last verified ${formatDate(plan.country.last_verified)}. This is general guidance, not legal advice. If something has already gone wrong, call your bank first._`);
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
  const i = plan.incident;
  const L = [];
  if (!plan.applies) {
    L.push(`${i.name}: ${plan.reason}`);
  } else {
    L.push(`Affected by the ${i.name} breach? What to do first (${plan.country.name}):`);
    topActions(plan, n).forEach((t, k) => L.push(`${k + 1}. ${t.title}`));
    if (plan.exposed.length && !plan.exposed.some((e) => e.code === "not_disclosed")) L.push(`Exposed: ${plan.exposed.map((e) => e.label).join(", ")}.`);
  }
  if (url) L.push(`Full plan, free, no sign-up: ${url}`);
  return L.join("\n");
}

/** Plain text for copying into a message. No markdown markers. */
export function renderPlainText(plan) {
  const i = plan.incident;
  const L = [];
  L.push(`${i.name}: what to do`);
  L.push(`${i.sector} · ${i.country} · ${i.status_label}`);
  L.push("");
  if (!plan.applies) { L.push(plan.reason); return L.join("\n"); }
  for (const c of plan.caveats) L.push(`Note: ${c}`);
  if (plan.caveats.length) L.push("");
  L.push(`What was exposed: ${plan.exposed.map((e) => e.label).join(", ")}`);
  if (plan.explicitly_not_exposed.length) L.push(`Said NOT to be exposed: ${plan.explicitly_not_exposed.map((e) => e.label).join(", ")}`);
  L.push("");
  for (const s of plan.sections) {
    L.push(s.label.toUpperCase());
    for (const a of s.actions) {
      L.push(`• ${a.title}`);
      a.steps.forEach((st, k) => L.push(`   ${k + 1}. ${st}`));
      if (a.channel) L.push(`   ${[a.channel.name, a.channel.phone && "phone " + a.channel.phone, a.channel.ussd && "dial " + a.channel.ussd, a.channel.sms && "SMS " + a.channel.sms, a.channel.email, a.channel.url].filter(Boolean).join(" · ")}`);
      if (a.script) L.push(`   What to say: ${a.script}`);
    }
    L.push("");
  }
  if (plan.scam_watch.length) { L.push("WHAT THE SCAMS WILL LOOK LIKE"); plan.scam_watch.forEach((t) => L.push(`• ${t}`)); L.push(""); }
  if (plan.report_to.length) { L.push(`WHERE TO REPORT (${plan.country.name})`); plan.report_to.forEach((r) => L.push(`• ${r.name}: ${r.use_for}${r.phone ? " · " + r.phone : ""}${r.sms ? " · SMS " + r.sms : ""}${r.url ? " · " + r.url : ""}${r.email ? " · " + r.email : ""}`)); L.push(""); }
  L.push(`Country channels last verified ${formatDate(plan.country.last_verified)}. General guidance, not legal advice. If money has already moved, call your bank first.`);
  return L.join("\n");
}
