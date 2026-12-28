#!/usr/bin/env node
// Validates data/incidents.json and packs/*.json against the schemas, then runs
// the cross-checks a schema can't express: unique ids, related ids that exist,
// confirmed rows that actually carry a primary-source entry, every action id
// unique within a pack, and every trigger a real data type.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

const incidentSchema = read("schema/incident.schema.json");
const packSchema = read("schema/country-pack.schema.json");
const incidents = read("data/incidents.json");
const packFiles = readdirSync(join(root, "packs")).filter((f) => f.endsWith(".json"));

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const validateIncident = ajv.compile(incidentSchema);
const validatePack = ajv.compile(packSchema);

const problems = [];
const fail = (msg) => problems.push(msg);

// --- incidents -------------------------------------------------------------
const PRIMARY = new Set(["victim_statement", "victim_statement_via_press", "regulator_filing", "court_filing", "government_advisory"]);
const ids = new Set();
for (const inc of incidents) {
  if (!validateIncident(inc)) {
    for (const e of validateIncident.errors) fail(`${inc.id ?? "(no id)"}: ${e.instancePath || "/"} ${e.message}`);
  }
  if (ids.has(inc.id)) fail(`${inc.id}: duplicate id`);
  ids.add(inc.id);

  if (inc.status === "confirmed") {
    const hasPrimary = inc.sources.some((s) => PRIMARY.has(s.type));
    if (!hasPrimary) fail(`${inc.id}: status is confirmed but no primary source (victim statement, regulator, court, government advisory) is on file`);
    if (!inc.status_basis.some((b) => PRIMARY.has(b))) fail(`${inc.id}: confirmed but status_basis has no primary type`);
  }
  if (inc.status === "claimed") {
    const onlyWeak = inc.sources.every((s) => ["threat_actor_claim", "social_media"].includes(s.type) || (s.supports ?? []).every((f) => f.startsWith("exposure.notes")));
    if (!onlyWeak) fail(`${inc.id}: status is claimed but a stronger source supports a core field; upgrade the status or fix the source`);
  }
  if (inc.attack.tool && inc.attack.tool !== "unknown" && !inc.attack.tool_basis) fail(`${inc.id}: tool named without tool_basis`);
  if (inc.attack.ai_involvement === "confirmed" && !inc.attack.ai_basis) fail(`${inc.id}: ai_involvement confirmed without ai_basis`);
  if (inc.exposure.data_types.length > 0 && inc.exposure.basis === "not_disclosed") fail(`${inc.id}: data_types listed but basis says not_disclosed`);
  if (inc.exposure.data_types.length === 0 && !["not_disclosed", "threat_actor_claim"].includes(inc.exposure.basis)) fail(`${inc.id}: empty data_types needs basis not_disclosed`);
  if (inc.victim.named && inc.victim.official_domains.length === 0) fail(`${inc.id}: named victim with no official_domains (notice verification needs at least one)`);
  const t = inc.timeline;
  if (t.victim_confirmed && t.first_public && t.victim_confirmed < t.first_public && inc.status === "confirmed") {
    // allowed: victim confirmed before press. Nothing to do.
  }
  if (t.last_updated < t.first_public) fail(`${inc.id}: last_updated before first_public`);
}
for (const inc of incidents) for (const r of inc.related ?? []) if (!ids.has(r)) fail(`${inc.id}: related id ${r} does not exist`);

// --- packs -----------------------------------------------------------------
const dataTypes = new Set(incidentSchema.$defs.data_type.enum);
for (const f of packFiles) {
  const pack = read(join("packs", f));
  if (!validatePack(pack)) for (const e of validatePack.errors) fail(`${f}: ${e.instancePath || "/"} ${e.message}`);
  const seen = new Set();
  for (const a of pack.actions) {
    if (seen.has(a.id)) fail(`${f}: duplicate action id ${a.id}`);
    seen.add(a.id);
    for (const tr of a.triggers) if (tr !== "*" && !dataTypes.has(tr)) fail(`${f}: action ${a.id} trigger '${tr}' is not a data type`);
  }
  for (const k of Object.keys(pack.scam_watch)) if (k !== "*" && !dataTypes.has(k)) fail(`${f}: scam_watch key '${k}' is not a data type`);
  const expected = pack.lang ? `${pack.country}.${pack.lang}.json` : `${pack.country}.json`;
  if (f !== expected) fail(`${f}: file name should be ${expected}`);
}
// A translated pack must mirror its English pack: same action ids (ticks and tests key on them), same triggers, same when.
const packsByFile = Object.fromEntries(packFiles.map((f) => [f, read(join("packs", f))]));
for (const [f, pack] of Object.entries(packsByFile)) {
  if (!pack.lang) continue;
  const base = packsByFile[`${pack.country}.json`];
  if (!base) { fail(`${f}: no English pack ${pack.country}.json to translate from`); continue; }
  const baseIds = base.actions.map((a) => a.id).join(",");
  const ids = pack.actions.map((a) => a.id).join(",");
  if (baseIds !== ids) fail(`${f}: action ids differ from ${pack.country}.json`);
  for (const a of pack.actions) {
    const b = base.actions.find((x) => x.id === a.id);
    if (!b) continue;
    if (JSON.stringify(b.triggers) !== JSON.stringify(a.triggers)) fail(`${f}: ${a.id} triggers differ from the English pack`);
    if (b.when !== a.when || (b.priority ?? 5) !== (a.priority ?? 5)) fail(`${f}: ${a.id} when/priority differ from the English pack`);
    if ((b.kind ?? null) !== (a.kind ?? null)) fail(`${f}: ${a.id} kind differs from the English pack`);
    if (b.steps.length !== a.steps.length) fail(`${f}: ${a.id} has ${a.steps.length} steps, English has ${b.steps.length}`);
  }
  if (pack.last_verified !== base.last_verified) fail(`${f}: last_verified should match ${pack.country}.json (${base.last_verified})`);
}

// --- Actor input schema must match the data (regenerate with: npm run actor:schema)
{
  const { buildInputSchema } = await import("./actor-schema.js");
  const onDisk = readFileSync(join(root, ".actor/input_schema.json"), "utf8");
  if (onDisk.trim() !== JSON.stringify(buildInputSchema(), null, 2)) fail(".actor/input_schema.json is out of date with the packs, data types or languages: run npm run actor:schema");
}

// --- report ----------------------------------------------------------------
const byStatus = incidents.reduce((m, i) => ((m[i.status] = (m[i.status] ?? 0) + 1), m), {});
console.log(`incidents: ${incidents.length} (${Object.entries(byStatus).map(([k, v]) => `${k} ${v}`).join(", ")})`);
console.log(`packs: ${packFiles.join(", ")}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(" - " + p);
  process.exit(1);
}
console.log("ok: all rows and packs valid");
