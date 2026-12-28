#!/usr/bin/env node
// Feed poller. Reads the RSS/Atom sources in data/sources.json, scores each item
// for "this is a breach someone's customers need to hear about", and appends new
// candidates to data/inbox.json for a person to review. It never writes to
// data/incidents.json: promotion to a row is a human decision with a source link.
//
//   node scripts/ingest.js                  fetch every source
//   node scripts/ingest.js --dry            fetch, print candidates, write nothing
//   node scripts/ingest.js --from-file f.xml --source "Fixture"   parse a saved feed (tests, offline)
//   node scripts/ingest.js --min-score 4    raise the bar
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const has = (n) => args.includes(n);

const INBOX = join(root, "data", "inbox.json");
const MIN_SCORE = Number(flag("--min-score") ?? 3);
const MAX_AGE_DAYS = Number(flag("--max-age-days") ?? 10);

// Terms and weights. Title hits count double. Tune here, not in code below.
const TERMS = [
  [/\bdata breach\b/i, 3], [/\bbreach(ed|es)?\b/i, 2], [/\bcyber-?attack(s|ed)?\b/i, 2], [/\bhack(ed|ers?)\b/i, 1], [/\bransomware\b/i, 2],
  [/\b(customer|patient|passenger|member|student|citizen|taxpayer|user)s?('|’)? (data|information|details|records)\b/i, 3],
  [/\b(personal|sensitive) (data|information)\b/i, 2], [/\b(exposed|leaked|stolen|exfiltrated|compromised|accessed)\b/i, 1],
  [/\bunauthori[sz]ed access\b/i, 2], [/\b(notif(y|ied|ication)|notice)\b.{0,40}\b(customers|patients|individuals|affected)\b/i, 3],
  [/\b(ARTEX|CyberStrikeAI|Cairn|PentAGI|HexStrike|agentic offensive)\b/, 3], [/\bAI[- ](assisted|driven|powered|enabled) (attack|hack|intrusion|cyberattack)/i, 3],
  [/\b(\d{1,3}(,\d{3})+|\d+(\.\d+)? ?(million|m)) (people|customers|records|individuals|accounts|users)\b/i, 3],
  [/\b(suspend(ed|s)?|offline|outage|disrupt(ed|ion))\b.{0,40}\b(bank|app|online banking|systems|services)\b/i, 2],
  [/\b(SIM swap|identity (theft|fraud)|phishing)\b/i, 1]
];
const NEGATIVE = [
  [/\b(patch(ed|es)?|vulnerabilit(y|ies)|CVE-\d{4}-\d+|zero-day|exploit kit|proof of concept)\b/i, -1],
  [/\b(webinar|whitepaper|sponsored|how to|guide to|best practices|top \d+)\b/i, -2],
  [/\b(market|forecast|funding|acquires|acquisition|appoints|hires|partnership)\b/i, -2]
];

function decode(s = "") {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") return String.fromCodePoint(parseInt(e[1] === "x" ? e.slice(2) : e.slice(1), e[1] === "x" ? 16 : 10));
      return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i")); return m ? m[1] : ""; };

/** Parse RSS 2.0 or Atom into plain items. Deliberately small; feeds are messy but these four fields are enough. */
export function parseFeed(xml) {
  const items = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  for (const b of blocks) {
    let link = decode(tag(b, "link"));
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ""; }
    const title = decode(tag(b, "title"));
    const published = decode(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
    const summary = decode(tag(b, "description") || tag(b, "summary") || tag(b, "content") || tag(b, "content:encoded")).slice(0, 600);
    if (title && link) items.push({ title, link, published, summary });
  }
  return items;
}

export function scoreItem(item, weight = 1) {
  const title = item.title, text = `${item.title} ${item.summary}`;
  let score = 0; const matched = [];
  for (const [re, w] of [...TERMS, ...NEGATIVE]) {
    if (re.test(title)) { score += w * 2; matched.push(re.source.slice(0, 30)); }
    else if (re.test(text)) { score += w; matched.push(re.source.slice(0, 30)); }
  }
  return { score: score + (weight - 1), matched };
}

/** Which existing incident, if any, this item is about (by victim name or alias in the title). */
export function matchIncident(item, incidents) {
  const t = item.title.toLowerCase();
  for (const inc of incidents) {
    const names = [inc.victim.name, ...(inc.victim.aliases ?? [])].map((n) => n.toLowerCase()).filter((n) => n.length >= 4);
    if (names.some((n) => t.includes(n))) return inc.id;
  }
  return null;
}

function ageDays(published) {
  const t = Date.parse(published);
  return Number.isNaN(t) ? 0 : (Date.now() - t) / 86400000;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { "user-agent": "breach-response-ingest/0.1 (+https://github.com)" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function buildCandidates(items, sourceName, weight, incidents, existingIds) {
  const out = [];
  for (const it of items) {
    if (ageDays(it.published) > MAX_AGE_DAYS) continue;
    const id = createHash("sha1").update(it.link).digest("hex").slice(0, 12);
    if (existingIds.has(id)) continue;
    const { score, matched } = scoreItem(it, weight);
    if (score < MIN_SCORE) continue;
    out.push({
      id, source: sourceName, title: it.title, link: it.link, published: it.published || null,
      summary: it.summary.slice(0, 300), score, matched_terms: [...new Set(matched)],
      related_incident: matchIncident(it, incidents), first_seen: new Date().toISOString().slice(0, 10), status: "new"
    });
  }
  return out;
}

async function main() {
  const incidents = JSON.parse(readFileSync(join(root, "data", "incidents.json"), "utf8"));
  const inbox = existsSync(INBOX) ? JSON.parse(readFileSync(INBOX, "utf8")) : { _about: "Candidate incidents from the feed poller. status: new | promoted | dismissed. Promote by writing a row in incidents.json with a primary source; never from here directly.", items: [] };
  const existingIds = new Set(inbox.items.map((i) => i.id));
  const found = [];

  if (has("--from-file")) {
    const xml = readFileSync(flag("--from-file"), "utf8");
    found.push(...buildCandidates(parseFeed(xml), flag("--source") ?? "file", 1, incidents, existingIds));
  } else {
    const { sources } = JSON.parse(readFileSync(join(root, "data", "sources.json"), "utf8"));
    for (const src of sources) {
      try {
        const xml = await fetchText(src.url);
        const items = parseFeed(xml);
        const c = buildCandidates(items, src.name, src.weight ?? 1, incidents, existingIds);
        console.log(`${src.name}: ${items.length} items, ${c.length} new candidates`);
        found.push(...c);
      } catch (e) {
        console.log(`${src.name}: failed (${e.message})`);
      }
    }
  }

  found.sort((a, b) => b.score - a.score);
  for (const c of found) console.log(`  [${String(c.score).padStart(2)}] ${c.title}${c.related_incident ? `  → update for ${c.related_incident}` : ""}\n       ${c.link}`);
  if (has("--dry")) return;
  inbox.items.push(...found);
  inbox.updated = new Date().toISOString();
  writeFileSync(INBOX, JSON.stringify(inbox, null, 1) + "\n");
  console.log(`inbox: +${found.length} (${inbox.items.filter((i) => i.status === "new").length} awaiting review)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
