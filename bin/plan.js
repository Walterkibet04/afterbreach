#!/usr/bin/env node
// CLI:
//   node bin/plan.js --list
//   node bin/plan.js --incident 2026-12-eurostar-supplier-app --country GB [--lang sw] [--json]
//   node bin/plan.js --verify notice.txt --incident 2026-12-eurostar-supplier-app
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildPlan, renderMarkdown, STATUS_LABEL } from "../lib/plan.js";
import { verifyNotice } from "../lib/verify-notice.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const incidents = read("data/incidents.json");
const packs = readdirSync(join(root, "packs")).filter((f) => f.endsWith(".json")).map((f) => read(join("packs", f)));

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const has = (name) => args.includes(name);

if (has("--list") || args.length === 0) {
  for (const i of incidents) {
    console.log(`${i.id.padEnd(46)} ${i.status.padEnd(10)} ${i.victim.country.padEnd(3)} ${i.victim.name}`);
  }
  if (args.length === 0) console.log("\nUsage: --incident <id> --country <ISO2> [--lang sw] [--json] | --verify <file> --incident <id> [--lang sw] | --list");
  process.exit(0);
}

const id = flag("--incident");
const incident = incidents.find((i) => i.id === id);
if (!incident) { console.error(`No incident with id ${id}. Try --list.`); process.exit(2); }

if (has("--verify")) {
  const src = flag("--verify");
  const text = existsSync(src) ? readFileSync(src, "utf8") : src;
  const result = verifyNotice(text, incident, flag("--lang") ?? "en");
  if (has("--json")) { console.log(JSON.stringify(result, null, 2)); process.exit(0); }
  console.log(`${result.verdict.toUpperCase()}: ${result.headline}\n`);
  for (const r of result.reasons) console.log(`  [${r.level}] ${r.text}`);
  console.log(`\n${result.caveat}`);
  process.exit(0);
}

const country = flag("--country") ?? incident.victim.country;
const plan = buildPlan(incident, packs, country, flag("--lang") ?? "en");
if (has("--json")) console.log(JSON.stringify(plan, null, 2));
else console.log(renderMarkdown(plan));
