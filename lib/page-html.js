// HTML for the top of an incident page, as a string, so the build script can
// render it in English and the page can re-render it in another language
// without a second template. Pure function: no DOM, no Node.
import { strings, fill } from "./i18n.js";
import { summarizeIncident, exposedTypes, formatDate } from "./plan.js";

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
