// HTML for the top of an incident page, as a string, so the build script can
// render it in English and the page can re-render it in another language
// without a second template. Pure function: no DOM, no Node.
import { strings, fill } from "./i18n.js";
import { summarizeIncident, exposedTypes, formatDate, countryName, peopleAffectedText } from "./plan.js";
import { LANGS } from "./i18n.js";

export const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function statusBadgeHtml(status, lang) {
  return `<span class="badge badge-${escHtml(status)}">${escHtml(strings(lang).STATUS_LABEL[status] ?? status)}</span>`;
}

export function chipsHtml(types, lang, muted = false) {
  const S = strings(lang);
  const label = (t) => (muted ? S.NOT_EXPOSED_LABEL[t] ?? S.DATA_TYPE_LABEL[t] : S.DATA_TYPE_LABEL[t]) ?? t;
  return `<ul class="chips${muted ? " muted" : ""}">${types.map((t) => `<li>${escHtml(label(t))}</li>`).join("")}</ul>`;
}

/** The incident's own facts: eyebrow, title, status, fact list and what was exposed. */
export function incidentHeadHtml(inc, lang = "en") {
  const S = strings(lang);
  const P = S.page;
  const s = summarizeIncident(inc, lang);
  const ex = exposedTypes(inc);
  const notExposed = inc.exposure.explicitly_not_exposed ?? [];
  const facts = [
    s.vector ? [P.what_happened, s.vector] : null,
    s.people_affected ? [P.how_many, s.people_affected] : null,
    s.services_disrupted.length ? [P.services, s.services_disrupted.join("; ")] : null,
    s.tool ? [P.tool_named, `${s.tool} (${(inc.attack.tool_basis ?? "").replace(/_/g, " ")})`] : (s.ai_involvement !== "not_stated" ? [P.ai, s.ai_label] : null),
    s.victim_confirmed ? [P.confirmed_by, formatDate(s.victim_confirmed, lang)] : null,
    inc.customer_notice?.issued && inc.customer_notice.issued !== "unknown" ? [P.customer_notices, s.notice_sentence] : null
  ].filter(Boolean);
  return `
  <p class="eyebrow">${escHtml(s.sector)} · ${escHtml(s.country)} · ${escHtml(S.text.first_reported)} ${formatDate(s.first_public, lang)} · ${escHtml(P.updated)} ${formatDate(s.last_updated, lang)}</p>
  <h1>${escHtml(fill(P.title_q, { name: inc.victim.name }))}</h1>
  <p class="status-line">${statusBadgeHtml(inc.status, lang)} <span>${escHtml(s.status_explain)}</span></p>

  <section class="facts">
    <dl>${facts.map(([k, v]) => `<div><dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd></div>`).join("")}</dl>
    ${s.what_victim_told_customers ? `<p class="told"><strong>${escHtml(fill(P.told_people, { name: inc.victim.name }))}</strong> ${escHtml(s.what_victim_told_customers)}</p>` : ""}
  </section>

  <section class="exposed">
    <h2>${escHtml(P.what_exposed)}</h2>
    ${chipsHtml(ex, lang)}
    ${notExposed.length ? `<p class="small">${escHtml(P.not_exposed)}:</p>${chipsHtml(notExposed, lang, true)}` : ""}
    ${s.exposure_notes ? `<p>${escHtml(s.exposure_notes)}</p>` : ""}
    <p class="small">${escHtml(P.basis)}: ${escHtml(s.exposure_basis_wording)}.</p>
  </section>`;
}

/** Title for the incident page's <title> and share text. */
export function incidentTitle(inc, lang = "en") {
  return fill(strings(lang).page.title_q, { name: inc.victim.name });
}

// ---- index page rows -------------------------------------------------------
// The index embeds a slim copy of each row so the list can be re-rendered in
// another language in the browser without fetching the dataset.

/** The fields an index row needs, plus a search haystack in every language. */
export function slimRow(inc) {
  const types = exposedTypes(inc);
  const hay = new Set([inc.victim.name, ...(inc.victim.aliases ?? [])]);
  for (const lang of Object.keys(LANGS)) {
    const S = strings(lang);
    hay.add(S.SECTOR_LABEL[inc.victim.sector] ?? inc.victim.sector);
    hay.add(countryName(inc.victim.country, lang));
    for (const c of inc.countries_affected) hay.add(countryName(c, lang));
    for (const t of types) hay.add(S.DATA_TYPE_LABEL[t] ?? t);
  }
  const notes_i18n = {};
  for (const [lang, tr] of Object.entries(inc.i18n ?? {})) if (tr.exposure_notes) notes_i18n[lang] = tr.exposure_notes;
  return {
    id: inc.id,
    name: inc.victim.name,
    status: inc.status,
    sector: inc.victim.sector,
    country: inc.victim.country,
    first_public: inc.timeline.first_public,
    impact: { people_affected: inc.impact?.people_affected, people_affected_qualifier: inc.impact?.people_affected_qualifier },
    tool: inc.attack.tool && inc.attack.tool !== "unknown" ? inc.attack.tool : null,
    types,
    notes: inc.exposure.notes ?? "",
    notes_i18n,
    hay: [...hay].join(" ").toLowerCase()
  };
}

/** One incident in the index list, linking to its page. */
export function indexRowHtml(row, lang = "en") {
  const S = strings(lang);
  const affected = peopleAffectedText(row.impact, lang);
  const meta = [
    `${escHtml(S.SECTOR_LABEL[row.sector] ?? row.sector)} · ${escHtml(countryName(row.country, lang))} · ${escHtml(S.text.first_reported)} ${formatDate(row.first_public, lang)}`,
    affected ? escHtml(affected) : null,
    row.tool ? `${escHtml(S.page.idx_tool)} ${escHtml(row.tool)}` : null
  ].filter(Boolean).join(" · ");
  return `<li class="row" data-hay="${escHtml(row.hay)}">
      <a class="row-link" href="incidents/${escHtml(row.id)}.html">
        <div class="row-head"><h3>${escHtml(row.name)}</h3>${statusBadgeHtml(row.status, lang)}</div>
        <p class="meta">${meta}</p>
        ${chipsHtml(row.types, lang)}
      </a></li>`;
}

/** A claim we track but have not verified: name, badge and the note, no link. */
export function claimRowHtml(row, lang = "en") {
  const note = (row.notes_i18n && row.notes_i18n[lang]) || row.notes || "";
  return `<li class="row quiet">
      <div class="row-head"><h3>${escHtml(row.name)}</h3>${statusBadgeHtml(row.status, lang)}</div>
      <p class="meta">${escHtml(note)}</p>
    </li>`;
}

/** The about page's list of country packs, grouped by verification date, newest first. */
export function packListText(packs, lang = "en") {
  const S = strings(lang);
  const name = (p) => (countryName(p.country, lang) === p.country ? p.name : countryName(p.country, lang));
  const byDate = new Map();
  for (const p of packs) byDate.set(p.last_verified, [...(byDate.get(p.last_verified) ?? []), name(p)]);
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, names]) => fill(S.page.about_pack_group, { names: names.sort((a, b) => a.localeCompare(b, lang)).join(", "), date: formatDate(date, lang) }))
    .join("; ");
}
