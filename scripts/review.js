#!/usr/bin/env node
// Inbox review. The loop is: list -> draft -> fill in the draft -> accept (validates, appends to the record).
//
//   node scripts/review.js                       list candidates awaiting review, best first
//   node scripts/review.js draft <inboxId>       write data/drafts/<row-id>.json pre-filled from the candidate
//   node scripts/review.js accept <row-id>       validate the draft, append it to data/incidents.json, mark the candidate promoted
//   node scripts/review.js dismiss <inboxId>...  mark candidates dismissed
//   node scripts/review.js update <inboxId>      mark a candidate as an update to the incident it was matched to (and print the row to edit)
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const P = {
  inbox: join(root, "data", "inbox.json"),
  incidents: join(root, "data", "incidents.json"),
  schema: join(root, "schema", "incident.schema.json"),
  drafts: join(root, "data", "drafts")
};
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
const today = new Date().toISOString().slice(0, 10);

const [cmd = "list", ...rest] = process.argv.slice(2);
const inbox = existsSync(P.inbox) ? readJson(P.inbox) : { items: [] };
const incidents = readJson(P.incidents);

function slug(s) { return s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40); }
function guessVictim(title) {
  // "Eurostar confirms supplier breach ..." -> "Eurostar". Takes the leading capitalised words before a verb-ish token.
  const m = title.match(/^([A-Z][\w&'’.-]*(?:\s+(?:of|de|du|and|&|[A-Z][\w&'’.-]*)){0,4})/);
  return m ? m[1].replace(/\s+(confirms|says|hit|hacked|discloses|suffers|breach|data).*$/i, "").trim() : "";
}
function monthOf(dateStr) { const t = Date.parse(dateStr); return Number.isNaN(t) ? today.slice(0, 7) : new Date(t).toISOString().slice(0, 7); }
function saveInbox() { inbox.updated = new Date().toISOString(); writeJson(P.inbox, inbox); }
function find(id) { const it = inbox.items.find((i) => i.id === id || i.id.startsWith(id)); if (!it) { console.error(`No inbox item ${id}`); process.exit(2); } return it; }

if (cmd === "list") {
  const items = inbox.items.filter((i) => i.status === "new").sort((a, b) => b.score - a.score);
  if (!items.length) { console.log("Inbox is empty. Run `npm run ingest` to poll the feeds."); process.exit(0); }
  for (const i of items) {
    console.log(`${i.id}  [${String(i.score).padStart(2)}] ${i.title}`);
    console.log(`              ${i.source} · ${i.published ?? "no date"}${i.related_incident ? ` · UPDATE for ${i.related_incident}` : ""}`);
    console.log(`              ${i.link}`);
  }
  console.log(`\n${items.length} awaiting review. Next: node scripts/review.js draft <id> | dismiss <id>... | update <id>`);
}

else if (cmd === "draft") {
  const it = find(rest[0]);
  const victim = guessVictim(it.title) || "FILL IN";
  const id = `${monthOf(it.published)}-${slug(victim)}`;
  mkdirSync(P.drafts, { recursive: true });
  const draftPath = join(P.drafts, `${id}.json`);
  const row = {
    id,
    victim: { name: victim, named: true, sector: "other", country: "ZZ", website: "", official_domains: [], official_channels: [] },
    countries_affected: ["ZZ"],
    timeline: { first_public: (it.published && !Number.isNaN(Date.parse(it.published))) ? new Date(it.published).toISOString().slice(0, 10) : today, last_updated: today },
    status: "reported",
    status_basis: ["reputable_media"],
    attack: { type: "unknown", ai_involvement: "not_stated" },
    impact: { people_affected: null, people_affected_qualifier: "unknown" },
    exposure: { data_types: [], basis: "not_disclosed", notes: "" },
    customer_notice: { issued: "unknown" },
    sources: [{ type: "reputable_media", publisher: it.source, title: it.title, url: it.link, date: today, supports: ["status"] }],
    notes: `Drafted from inbox ${it.id}. Summary at the time: ${it.summary}`,
    review: { needs_human_review: true, drafted_at: today }
  };
  writeJson(draftPath, row);
  it.status = "drafting"; it.draft = id; saveInbox();
  console.log(`Draft written: data/drafts/${id}.json\n`);
  console.log("Fill in, in this order:");
  console.log("  1. victim.name, sector, country, official_domains (the notice check depends on these)");
  console.log("  2. a primary source if one exists (victim statement, regulator, government) -> then status: confirmed");
  console.log("  3. exposure.data_types and basis; explicitly_not_exposed if the organisation said so");
  console.log("  4. impact.people_affected with its qualifier; customer_notice");
  console.log(`Then: node scripts/review.js accept ${id}`);
}

else if (cmd === "accept") {
  const id = rest[0];
  const draftPath = join(P.drafts, `${id}.json`);
  if (!existsSync(draftPath)) { console.error(`No draft at data/drafts/${id}.json`); process.exit(2); }
  const row = readJson(draftPath);
  const ajv = new Ajv2020({ allErrors: true, strict: true }); addFormats(ajv);
  const validate = ajv.compile(readJson(P.schema));
  const problems = [];
  if (!validate(row)) for (const e of validate.errors) problems.push(`${e.instancePath || "/"} ${e.message}`);
  if (incidents.some((i) => i.id === row.id)) problems.push(`id ${row.id} already exists in incidents.json`);
  if (row.victim.named && row.victim.official_domains.length === 0) problems.push("named victim needs at least one official domain");
  if (row.victim.country === "ZZ" && row.victim.named) problems.push("set victim.country (ISO2) for a named victim");
  if (row.victim.name === "FILL IN") problems.push("victim.name still says FILL IN");
  const PRIMARY = new Set(["victim_statement", "victim_statement_via_press", "regulator_filing", "court_filing", "government_advisory"]);
  if (row.status === "confirmed" && !row.sources.some((s) => PRIMARY.has(s.type))) problems.push("status confirmed needs a primary source");
  if (problems.length) { console.error("Not accepted:"); for (const p of problems) console.error(" - " + p); process.exit(1); }
  incidents.push(row);
  writeJson(P.incidents, incidents);
  unlinkSync(draftPath);
  for (const it of inbox.items) if (it.draft === id) { it.status = "promoted"; it.promoted_to = id; }
  saveInbox();
  console.log(`Accepted ${row.id} (${row.status}). Now run: npm run check`);
}

else if (cmd === "dismiss") {
  for (const id of rest) { const it = find(id); it.status = "dismissed"; }
  saveInbox();
  console.log(`Dismissed ${rest.length}.`);
}

else if (cmd === "update") {
  const it = find(rest[0]);
  if (!it.related_incident) { console.error("This item was not matched to an incident. Use draft instead, or set related_incident by hand."); process.exit(2); }
  it.status = "update"; saveInbox();
  const idx = incidents.findIndex((i) => i.id === it.related_incident);
  console.log(`Marked as an update to ${it.related_incident} (row ${idx} in data/incidents.json).`);
  console.log(`Add a source entry with this link, change what the article changes, bump timeline.last_updated to ${today}, then npm run check.`);
  console.log(`  ${it.link}`);
}

else {
  console.error(`Unknown command ${cmd}. Use: list | draft <id> | accept <row-id> | dismiss <id>... | update <id>`);
  process.exit(2);
}
