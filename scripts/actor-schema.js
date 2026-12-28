#!/usr/bin/env node
// Writes .actor/input_schema.json from the library's own lists (data types,
// sectors, country packs, languages) so the Actor's form can't drift from the
// data. Run it after adding a pack or a data type; `npm run validate` fails
// when the file is stale.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { DATA_TYPE_LABEL, SECTOR_LABEL, countryName } from "../lib/plan.js";
import { LANGS } from "../lib/i18n.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packs = readdirSync(join(root, "packs")).filter((f) => /^[A-Z]{2}\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(root, "packs", f), "utf8")));
const schema = JSON.parse(readFileSync(join(root, "schema/incident.schema.json"), "utf8"));

const dataTypes = schema.$defs.data_type.enum.filter((t) => !["not_disclosed", "none_confirmed"].includes(t));
const sectors = schema.$defs.sector.enum;
const countries = packs.map((p) => p.country).sort((a, b) => countryName(a, "en").localeCompare(countryName(b, "en")));

export function buildInputSchema() {
  return {
    title: "AfterBreach: breach notice check and response plan",
    description: "Name the breach (an incident id from the record, or the organisation), say where the reader lives, and optionally paste the notice they received. The result is a plan for today, this week and the next 90 days with that country's real phone numbers and regulators, plus a verdict on the notice.",
    type: "object",
    schemaVersion: 1,
    properties: {
      incident: {
        title: "Incident id",
        type: "string",
        description: "An id from the incident record, for example 2026-12-vodafone-uk. Leave empty to match by organisation name instead. Tick 'List incidents' to get the ids.",
        editor: "textfield",
        nullable: true
      },
      organisation: {
        title: "Organisation",
        type: "string",
        description: "The organisation that was breached, for example 'Vodafone' or 'eCitizen'. Matched against the record first; if it is not on file, a plan is built from the fields below.",
        editor: "textfield",
        nullable: true
      },
      country: {
        title: "Where the reader lives",
        type: "string",
        description: "The steps, phone numbers and regulators change with this. 'Same as the organisation' uses the breached organisation's country, or a generic plan for one not on file.",
        editor: "select",
        default: "AUTO",
        enum: ["AUTO", ...countries, "GENERIC"],
        enumTitles: ["Same as the organisation", ...countries.map((c) => countryName(c, "en")), "Another country (generic plan)"]
      },
      lang: {
        title: "Language",
        type: "string",
        description: "Language of the plan, labels and verdict.",
        editor: "select",
        default: "en",
        enum: Object.keys(LANGS),
        enumTitles: Object.values(LANGS)
      },
      notice: {
        title: "Notice text",
        type: "string",
        description: "Paste the email, SMS or letter the reader received. It is compared with the organisation's real domains and checked for the marks of a scam. Nothing is stored.",
        editor: "textarea",
        nullable: true
      },
      noticeUrl: {
        title: "Notice URL",
        type: "string",
        description: "Or the address of a page or message to fetch and check. The address itself is part of the check.",
        editor: "textfield",
        nullable: true
      },
      domain: {
        title: "Organisation's real domain",
        type: "string",
        description: "Only for an organisation not on file: its real website, for example acmesacco.co.ke. Used to judge the links and sender in the notice.",
        editor: "textfield",
        nullable: true
      },
      sector: {
        title: "Kind of organisation",
        type: "string",
        description: "Only for an organisation not on file.",
        editor: "select",
        default: "other",
        enum: sectors,
        enumTitles: sectors.map((s) => SECTOR_LABEL[s] ?? s)
      },
      dataTypes: {
        title: "What was exposed",
        type: "array",
        description: "Only for an organisation not on file: the kinds of data the notice says were involved. Leave empty if it does not say.",
        editor: "select",
        items: { type: "string", enum: dataTypes, enumTitles: dataTypes.map((t) => DATA_TYPE_LABEL[t]) },
        nullable: true
      },
      includeRenderings: {
        title: "Include text renderings",
        type: "boolean",
        description: "Add the plan as Markdown, plain text and a short shareable message to the JSON result.",
        default: true
      },
      listIncidents: {
        title: "List incidents instead",
        type: "boolean",
        description: "Ignore the fields above and output every incident on file with its id, status, what was exposed and page link.",
        default: false
      }
    }
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(root, ".actor/input_schema.json");
  writeFileSync(out, JSON.stringify(buildInputSchema(), null, 2) + "\n");
  console.log(`wrote ${out}: ${countries.length} countries, ${dataTypes.length} data types, ${sectors.length} sectors`);
}
