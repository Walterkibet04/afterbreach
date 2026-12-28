import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseFeed, scoreItem, matchIncident, buildCandidates } from "../scripts/ingest.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const incidents = JSON.parse(readFileSync(join(root, "data/incidents.json"), "utf8"));
const xml = readFileSync(join(root, "test/fixtures/feed.xml"), "utf8");

test("parseFeed reads RSS items with CDATA and entities", () => {
  const items = parseFeed(xml);
  assert.equal(items.length, 5);
  assert.equal(items[0].title, "Eurostar confirms supplier breach exposed passenger data");
  assert.match(items[0].summary, /^Eurostar said names/);
  assert.ok(!/<b>/.test(items[0].summary), "tags stripped");
  assert.match(items[2].title, /members’ ID numbers/);
});

test("scoring separates breaches from webinars and CVEs", () => {
  const items = parseFeed(xml);
  const s = items.map((i) => scoreItem(i).score);
  assert.ok(s[0] >= 3, "Eurostar item scores");
  assert.ok(s[2] >= 3, "Sacco item scores");
  assert.ok(s[1] < 3, "webinar does not");
  assert.ok(s[3] < 3, "CVE does not");
});

test("items about a tracked victim are linked to the incident", () => {
  const items = parseFeed(xml);
  assert.equal(matchIncident(items[0], incidents), "2026-12-eurostar-supplier-app");
  assert.equal(matchIncident(items[2], incidents), null);
});

test("buildCandidates drops old items and known ids", () => {
  // Pin 'now' by checking the old item is excluded by age; the fixture dates are fixed, so only the 2025 item is >10 days old relative to Dec 2026... unless the clock has moved on.
  const items = parseFeed(xml).map((i) => ({ ...i, published: i.link.endsWith("/old") ? i.published : new Date().toUTCString() }));
  const c = buildCandidates(items, "Fixture", 1, incidents, new Set());
  const links = c.map((x) => x.link);
  assert.ok(links.includes("https://example.com/eurostar-breach"));
  assert.ok(links.includes("https://example.com/sacco"));
  assert.ok(!links.includes("https://example.com/old"), "too old");
  assert.ok(!links.includes("https://example.com/webinar"));
  const again = buildCandidates(items, "Fixture", 1, incidents, new Set(c.map((x) => x.id)));
  assert.equal(again.length, 0, "already in inbox");
});
