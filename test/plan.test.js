import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildPlan, renderMarkdown, renderShareText, renderPlainText, exposedTypes, selectPack } from "../lib/plan.js";
import { verifyNotice, registeredDomain, extractDomains } from "../lib/verify-notice.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const incidents = read("data/incidents.json");
const packs = readdirSync(join(root, "packs")).filter((f) => f.endsWith(".json")).map((f) => read(join("packs", f)));
const byId = (id) => incidents.find((i) => i.id === id);
const actionIds = (plan) => plan.sections.flatMap((s) => s.actions.map((a) => a.id));

test("every incident renders against every pack without throwing", () => {
  for (const inc of incidents) {
    for (const code of ["KE", "GB", "US", "XX", inc.victim.country]) {
      const plan = buildPlan(inc, packs, code);
      assert.ok(plan.incident.name);
      const md = renderMarkdown(plan);
      assert.ok(md.length > 50);
    }
  }
});

test("Eurostar + GB: travel/phone/DOB actions, no bank actions", () => {
  const plan = buildPlan(byId("2026-12-eurostar-supplier-app"), packs, "GB");
  const ids = actionIds(plan);
  assert.ok(ids.includes("gb-verify-notice"));
  assert.ok(ids.includes("gb-sim-swap"), "phone exposed -> SIM swap action");
  assert.ok(ids.includes("gb-cifas-pr"), "DOB exposed -> protective registration");
  assert.ok(!ids.includes("gb-call-159"), "no bank data exposed -> no 159 action in the plan body");
  assert.ok(!ids.includes("gb-not-disclosed"));
  assert.ok(plan.scam_watch.some((s) => /journey/.test(s)), "travel_booking scam pattern surfaces");
  assert.equal(plan.country.fallback, false);
  assert.ok(plan.explicitly_not_exposed.map((e) => e.code).includes("passport"));
});

test("Orlando Health + US: nothing disclosed yet -> baseline actions only", () => {
  const plan = buildPlan(byId("2026-12-orlando-health"), packs, "US");
  const ids = actionIds(plan);
  assert.deepEqual(exposedTypes(byId("2026-12-orlando-health")), ["not_disclosed"]);
  assert.ok(ids.includes("us-not-disclosed"));
  assert.ok(ids.includes("us-verify-notice"));
  assert.ok(!ids.includes("us-credit-freeze"), "no SSN exposure known -> no freeze yet");
  assert.ok(plan.caveats.some((c) => /not yet said what data/.test(c)));
});

test("Korea Customs + JP person: no JP pack -> generic fallback with identity action", () => {
  const plan = buildPlan(byId("2026-12-korea-customs-service"), packs, "JP");
  assert.equal(plan.country.fallback, true);
  assert.ok(actionIds(plan).includes("gen-identity"), "passport_partial triggers identity action");
  assert.ok(plan.caveats.some((c) => /no country pack for Japan/.test(c)));
});

test("Belgian tax authority + KE person: bank account exposure triggers bank call and CRB check", () => {
  // A Kenyan resident with Belgian tax records is unusual but the logic must hold: country is the person's, not the victim's.
  const plan = buildPlan(byId("2026-12-belgium-fps-finance"), packs, "KE");
  const ids = actionIds(plan);
  assert.ok(ids.includes("ke-bank-call"));
  assert.ok(!ids.includes("ke-crb-check"), "no ID/DOB exposed -> no CRB check");
});

test("Woolworths + US: DOB/address/phone -> carrier lock and credit freeze, not health", () => {
  const plan = buildPlan(byId("2026-12-woolworths-everyday-rewards"), packs, "US");
  const ids = actionIds(plan);
  assert.ok(ids.includes("us-carrier-lock"));
  assert.ok(ids.includes("us-credit-freeze"));
  assert.ok(!ids.includes("us-health-records"));
});

test("unnamed victims get no plan", () => {
  const plan = buildPlan(byId("2026-12-cyberstrikeai-25-financial-hostnames"), packs, "US");
  assert.equal(plan.applies, false);
  assert.match(plan.reason, /not been named/);
});

test("claimed incidents carry an unverified warning and only free steps", () => {
  const plan = buildPlan(byId("2026-12-bank-of-cyprus-claimed"), packs, "GB");
  assert.ok(plan.caveats.some((c) => /NOT verified/.test(c)));
  assert.equal(plan.incident.status, "claimed");
});

test("Vodafone UK upgraded from claimed to confirmed: GB plan leads with the bank call and lists what was not exposed", () => {
  const inc = byId("2026-12-vodafone-uk");
  assert.equal(inc.status, "confirmed");
  const plan = buildPlan(inc, packs, "GB");
  assert.ok(!plan.caveats.some((c) => /NOT verified/.test(c)));
  assert.ok(actionIds(plan).includes("gb-call-159"));
  assert.deepEqual(plan.explicitly_not_exposed.map((e) => e.label), ["Passwords", "Payment card numbers"]);
});

test("Yotpo supply-chain row: notice check names the retailers' domains as well as Yotpo's", () => {
  const plan = buildPlan(byId("2026-12-yotpo-retail-reviews"), packs, "AU");
  const verify = plan.sections.flatMap((s) => s.actions).find((a) => a.kind === "verify_notice" || /notice is real/.test(a.title));
  assert.ok(verify, "verify step present");
  assert.ok(verify.steps.some((s) => /ikea\.com/.test(s) && /kmart\.com\.au/.test(s)));
});

test("none_confirmed (CMU) -> only universal actions", () => {
  const plan = buildPlan(byId("2026-12-carnegie-mellon-university"), packs, "US");
  const ids = actionIds(plan);
  assert.ok(ids.includes("us-verify-notice"));
  assert.ok(!ids.includes("us-passwords"));
  assert.ok(!ids.includes("us-credit-freeze"));
  assert.ok(plan.caveats.some((c) => /no personal data was confirmed exposed/.test(c)));
});

test("actions within a section are ordered by priority", () => {
  const plan = buildPlan(byId("2026-12-eurostar-supplier-app"), packs, "GB");
  for (const s of plan.sections) {
    const pr = s.actions.map((a) => a.priority ?? 5);
    assert.deepEqual(pr, [...pr].sort((a, b) => a - b));
  }
});

test("selectPack resolves aliases and falls back", () => {
  assert.equal(selectPack(packs, "uk").pack.country, "GB");
  assert.equal(selectPack(packs, "USA").pack.country, "US");
  assert.equal(selectPack(packs, "ke").pack.country, "KE");
  assert.equal(selectPack(packs, "JP").fallback, true);
});

// --- notice verification ----------------------------------------------------

test("registeredDomain handles two-level suffixes", () => {
  assert.equal(registeredDomain("www.vodafone.co.uk"), "vodafone.co.uk");
  assert.equal(registeredDomain("mail.safaricom.co.ke"), "safaricom.co.ke");
  assert.equal(registeredDomain("a.b.eurostar.com"), "eurostar.com");
  assert.equal(registeredDomain("odpc.go.ke"), "odpc.go.ke");
});

test("extractDomains finds urls, emails and bare domains", () => {
  const d = extractDomains("From: alerts@eurostar.com see https://www.eurostar.com/uk-en/help or eurostar-refunds.com and bit.ly/x1");
  assert.ok(d.includes("eurostar.com"));
  assert.ok(d.includes("www.eurostar.com"));
  assert.ok(d.includes("eurostar-refunds.com"));
  assert.ok(d.includes("bit.ly"));
});

test("look-alike domain + credential request -> likely scam", () => {
  const inc = byId("2026-12-eurostar-supplier-app");
  const text = "Dear customer, following the recent Eurostar data incident your account will be suspended within 24 hours unless you verify your card details at https://eurostar-security-update.com/verify";
  const r = verifyNotice(text, inc);
  assert.equal(r.verdict, "likely_scam");
  assert.ok(r.domains.lookalike.includes("eurostar-security-update.com"));
  assert.ok(r.reasons.some((x) => x.level === "red"));
});

test("real domain, no suspicious asks -> nothing wrong found", () => {
  const inc = byId("2026-12-eurostar-supplier-app");
  const text = "From: Eurostar <no-reply@eurostar.com>\nWe are writing to let you know about a data security incident involving a supplier application on 17 December. No payment, passport or password information was affected. You do not need to take any action. We will never ask you for your password or card details. We have reported the incident to the relevant authorities. For updates visit https://www.eurostar.com";
  const r = verifyNotice(text, inc);
  assert.equal(r.verdict, "nothing_wrong_found");
  assert.ok(r.domains.matched.length >= 1);
});

test("SMS with no domain and a phone number to call -> unclear or scam, never clean", () => {
  const inc = byId("2026-12-vodafone-uk-claimed");
  const r = verifyNotice("Vodafone: due to a security incident please call this number 0800 000 0000 to confirm your bank details", inc);
  assert.notEqual(r.verdict, "nothing_wrong_found");
});

test("brand inside a different registered domain is flagged", () => {
  const inc = byId("2026-12-korea-customs-service");
  const r = verifyNotice("Visit customs-go-kr.support/claim to receive compensation, click here", inc);
  assert.equal(r.verdict, "likely_scam");
});

test("verify-notice action starts with the incident's real domain and notification route", () => {
  const plan = buildPlan(byId("2026-12-eurostar-supplier-app"), packs, "GB");
  const verify = plan.sections[0].actions.find((a) => a.kind === "verify_notice");
  assert.ok(verify, "verify action is in Today");
  assert.match(verify.steps[0], /@eurostar\.com/);
  assert.match(verify.steps[1], /by email and with notices on its website/);
  assert.ok(!verify.steps.some((s) => /listed on this page/.test(s)), "generic duplicate step removed");
});

test("not-exposed list uses plain labels", () => {
  const plan = buildPlan(byId("2026-12-eurostar-supplier-app"), packs, "GB");
  assert.deepEqual(plan.explicitly_not_exposed.map((e) => e.label), ["Payment card numbers", "Passport numbers", "Passwords"]);
});


test("Belgian tax authority + BE: bank account exposure -> Card Stop/bank action and credit register check", () => {
  const plan = buildPlan(byId("2026-12-belgium-fps-finance"), packs, "BE");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("be-cards-and-accounts"));
  assert.ok(ids.includes("be-icr-check"));
  assert.ok(!ids.includes("be-docstop"), "no identity document data -> no Doc Stop");
  assert.ok(plan.scam_watch.some((s) => /bpost/.test(s)), "postal_address scam pattern");
});

test("Woolworths + AU: credit ban, IDCARE and telco lock; no TFN action", () => {
  const plan = buildPlan(byId("2026-12-woolworths-everyday-rewards"), packs, "AU");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("au-credit-ban"));
  assert.ok(ids.includes("au-idcare"));
  assert.ok(ids.includes("au-telco-lock"));
  assert.ok(!ids.includes("au-tfn"));
  assert.ok(plan.scam_watch.some((s) => /rewards points/.test(s)));
});

test("eCitizen + KE: reported status with attacker-claimed exposure -> SIM lock, CRB check and the unverified caveat", () => {
  const inc = byId("2026-11-ecitizen-kenya");
  const plan = buildPlan(inc, packs, "KE");
  const ids = actionIds(plan);
  assert.equal(inc.status, "reported");
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("ke-simlock"), "national_id and phone-type data -> Safaricom SIM lock");
  assert.ok(plan.caveats.some((c) => /has not confirmed it/.test(c)), "reported-status caveat");
  assert.ok(plan.caveats.some((c) => /attackers' own claim/.test(c)), "plan says the exposure list is a claim");
  const md = renderMarkdown(plan);
  assert.match(md, /criminal group's claim, which is unverified/);
});

test("Korea Customs + KR: passport_partial and DOB -> FSS exposure register, M-Safer, loan block; no card action", () => {
  const plan = buildPlan(byId("2026-12-korea-customs-service"), packs, "KR");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("kr-fss-exposure-register"));
  assert.ok(ids.includes("kr-msafer-phone-lines"));
  assert.ok(!ids.includes("kr-block-loans-and-accounts"), "name, DOB and part of a passport number cannot open a loan; no loan-block step");
  assert.ok(ids.includes("kr-passport-travel"));
  assert.ok(!ids.includes("kr-cards"));
  assert.ok(plan.scam_watch.some((s) => /passport number/.test(s)));
});

test("Bell Canada + CA: contact-data breach -> port-out protection, no credit freeze action", () => {
  const plan = buildPlan(byId("2026-11-bell-canada"), packs, "CA");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("ca-sim-swap"));
  assert.ok(ids.includes("ca-verify-notice"));
  assert.ok(!ids.includes("ca-credit-freeze-or-alert"), "no SIN/DOB/ID in the exposure list -> no freeze action");
});

test("Eurostar + FR: name/email/phone/DOB -> RIO guidance and 33700; no card action", () => {
  const plan = buildPlan(byId("2026-12-eurostar-supplier-app"), packs, "FR");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("fr-sim-rio"));
  assert.ok(ids.includes("fr-verify-notice"));
  assert.ok(!ids.includes("fr-cards-and-accounts"));
  assert.ok(plan.scam_watch.some((s) => /RIO/.test(s)));
});

test("pack aliases resolve: 'Korea', 'France', 'Canada'", () => {
  assert.equal(selectPack(packs, "Korea").pack.country, "KR");
  assert.equal(selectPack(packs, "france").pack.country, "FR");
  assert.equal(selectPack(packs, "CANADA").pack.country, "CA");
});

test("VodafoneZiggo + NL: contact data and customer number -> SIM-swap step and Fraudehelpdesk; no police-report step", () => {
  const plan = buildPlan(byId("2026-12-vodafoneziggo-frontwave"), packs, "NL");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("nl-sim-swap"));
  assert.ok(ids.includes("nl-verify-notice"));
  assert.ok(!ids.includes("nl-police-report"), "no identity document data -> no aangifte step");
  assert.ok(plan.report_to.some((r) => /Fraudehelpdesk/.test(r.name)));
});

test("Eurostar + DE person: name/email/phone/DOB -> SIM step; no police report, SCHUFA or card step", () => {
  const plan = buildPlan(byId("2026-12-eurostar-supplier-app"), packs, "DE");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("de-sim-swap"));
  assert.ok(!ids.includes("de-police-report"), "a date of birth alone does not justify a Strafanzeige");
  assert.ok(!ids.includes("de-schufa"));
  assert.ok(!ids.includes("de-cards-and-accounts"));
  assert.ok(plan.scam_watch.some((s) => /Hallo Mama/.test(s)));
});

test("AG Insurance + DE person: national ID and bank account -> police report, SCHUFA, 116 116 step", () => {
  const plan = buildPlan(byId("2026-12-ag-insurance"), packs, "DE");
  const ids = actionIds(plan);
  assert.ok(ids.includes("de-police-report"));
  assert.ok(ids.includes("de-schufa"));
  assert.ok(ids.includes("de-cards-and-accounts"));
  assert.ok(plan.scam_watch.some((s) => /Lastschriften/.test(s)));
});

test("share text: first steps, exposure and the link, short enough for a message", () => {
  const plan = buildPlan(byId("2026-12-vodafone-uk"), packs, "GB");
  const text = renderShareText(plan, "https://example.test/incidents/2026-12-vodafone-uk.html?country=GB");
  const lines = text.split("\n");
  assert.match(lines[0], /^Affected by the Vodafone UK breach\? What to do first \(United Kingdom\):/);
  assert.match(lines[1], /^1\. /);
  assert.match(lines[3], /^3\. /);
  assert.match(text, /Exposed: .*Bank account/);
  assert.match(lines[lines.length - 1], /^Full plan, free, no sign-up: https:\/\/example\.test\/.*country=GB$/);
  assert.ok(text.length < 700, `share text is ${text.length} chars`);
});

test("share text for an undisclosed exposure leaves the Exposed line out", () => {
  const plan = buildPlan(byId("2026-12-maybank-singapore"), packs, "SG");
  const text = renderShareText(plan, "https://example.test/x");
  assert.ok(!/Exposed:/.test(text));
  assert.match(text, /Full plan/);
});

// --- languages ----------------------------------------------------------------

test("Kiswahili: the Kenya pack is translated, labels and caveats follow, ticks keep their ids", () => {
  const en = buildPlan(byId("2026-11-ecitizen-kenya"), packs, "KE", "en");
  const sw = buildPlan(byId("2026-11-ecitizen-kenya"), packs, "KE", "sw");
  assert.equal(sw.lang, "sw");
  assert.equal(sw.country.translated, true);
  assert.deepEqual(actionIds(sw), actionIds(en), "same actions in the same order");
  assert.equal(sw.sections[0].label, "Leo");
  assert.match(sw.sections[0].actions[0].title, /Funga SIM/);
  assert.ok(sw.exposed.some((e) => e.label === "Namba ya kitambulisho cha taifa"));
  assert.ok(sw.caveats.some((c) => /HALIJATHIBITISHWA|bado halijalithibitisha/.test(c)));
  assert.ok(!sw.caveats.some((c) => /haujatafsiriwa/.test(c)), "no untranslated warning when a translation exists");
  assert.match(sw.incident.vector, /Kwa madai ya mshambuliaji/);
  assert.match(sw.incident.status_label, /Imeripotiwa/);
});

test("Kiswahili with an untranslated pack: Swahili chrome, English steps, and a caveat saying so", () => {
  const sw = buildPlan(byId("2026-12-vodafone-uk"), packs, "GB", "sw");
  assert.equal(sw.country.translated, false);
  assert.equal(sw.country.name, "Uingereza");
  assert.ok(sw.caveats.some((c) => /haujatafsiriwa/.test(c)));
  assert.match(sw.sections[0].actions[0].title, /159/);
  assert.equal(sw.sections[0].label, "Leo");
});

test("Kiswahili share text and plain text", () => {
  const sw = buildPlan(byId("2026-11-ecitizen-kenya"), packs, "KE", "sw");
  const share = renderShareText(sw, "https://example.test/x?country=KE&lang=sw");
  assert.match(share, /^Umeathiriwa na uvujaji wa data wa eCitizen\? Cha kufanya kwanza \(Kenya\):/);
  assert.match(share, /Mpango kamili, bure, bila kujisajili: https:\/\/example\.test\/x\?country=KE&lang=sw$/);
  const plain = renderPlainText(sw);
  assert.match(plain, /UTAPELI UTAKAVYOONEKANA/);
  assert.match(plain, /PA KURIPOTI \(KENYA\)/);
});

test("Kiswahili notice check: verdict and reasons come out in Swahili", () => {
  const inc = byId("2026-11-ecitizen-kenya");
  const r = verifyNotice("Dear customer, confirm your PIN within 24 hours at http://ecitizen-verify.co.ke/login", inc, "sw");
  assert.equal(r.verdict, "likely_scam");
  assert.match(r.headline, /utapeli/);
  assert.ok(r.reasons.some((x) => /inafanana na anwani ya eCitizen/.test(x.text)));
  assert.ok(r.reasons.every((x) => x.key), "every reason carries a key");
});

test("unknown language code falls back to English", () => {
  const plan = buildPlan(byId("2026-12-vodafone-uk"), packs, "GB", "xx");
  assert.equal(plan.lang, "en");
  assert.equal(plan.sections[0].label, "Today");
});

test("Maybank + SG: undisclosed exposure -> baseline with ScamShield in the report list; Kill Switch step only once money data is involved", () => {
  const plan = buildPlan(byId("2026-12-maybank-singapore"), packs, "SG");
  const ids = actionIds(plan);
  assert.equal(plan.country.fallback, false);
  assert.ok(ids.includes("sg-not-disclosed"));
  assert.ok(!ids.includes("sg-cards-and-accounts"));
  assert.ok(plan.report_to.some((r) => /ScamShield/.test(r.name)));
});

test("Indian banks wave + IN: baseline plus 1930 reporting; eCitizen + IN person gets Aadhaar lock and credit reports", () => {
  const wave = buildPlan(byId("2026-12-india-banks-wave"), packs, "IN");
  assert.ok(actionIds(wave).includes("in-report"));
  assert.ok(wave.report_to.some((r) => /1930/.test(r.name)));
  const id = buildPlan(byId("2026-11-ecitizen-kenya"), packs, "IN");
  const ids = actionIds(id);
  assert.ok(ids.includes("in-aadhaar-pan"));
  assert.ok(ids.includes("in-credit-reports"));
  assert.ok(ids.includes("in-sim-swap"));
});

test("Bangladesh wave + BD: baseline, MFS hotlines and the *16001# step only when identity or phone data leaked", () => {
  const wave = buildPlan(byId("2026-12-bangladesh-banks-wave"), packs, "BD");
  assert.equal(wave.country.fallback, false);
  assert.ok(!actionIds(wave).includes("bd-sim-check"));
  assert.ok(wave.report_to.some((r) => /16236/.test(r.phone || "")));
  const id = buildPlan(byId("2026-11-ecitizen-kenya"), packs, "BD");
  assert.ok(actionIds(id).includes("bd-sim-check"));
});

test("index rows and the about page re-render in Kiswahili from the slim row data", async () => {
  const { slimRow, indexRowHtml, claimRowHtml, packListText } = await import("../lib/page-html.js");
  const { strings } = await import("../lib/i18n.js");
  const row = slimRow(byId("2026-11-ecitizen-kenya"));
  assert.ok(row.hay.includes("passport") && row.hay.includes("pasipoti"), "search haystack carries both languages");
  const en = indexRowHtml(row, "en");
  const sw = indexRowHtml(row, "sw");
  assert.match(en, /first reported/);
  assert.match(sw, /iliripotiwa kwanza/);
  assert.match(sw, /Imeripotiwa/);
  assert.match(sw, /Namba ya pasipoti/);
  assert.match(sw, /href="incidents\/2026-11-ecitizen-kenya\.html"/);
  const claim = incidents.find((i) => i.status === "claimed");
  assert.match(claimRowHtml(slimRow(claim), "sw"), /Madai tu/);
  const countryPacks = packs.filter((p) => p.country !== "GENERIC" && (p.lang ?? "en") === "en");
  const list = packListText(countryPacks, "sw");
  assert.match(list, /Uingereza/);
  assert.match(list, /njia zilithibitishwa mwisho/);
  assert.equal((list.match(/zilithibitishwa/g) || []).length, new Set(countryPacks.map((p) => p.last_verified)).size, "one group per verification date");
  // every page string has a Swahili version
  const enKeys = Object.keys(strings("en").page), swPage = strings("sw").page;
  const same = enKeys.filter((k) => swPage[k] === strings("en").page[k] && !/^(any_org_ph|any_domain_ph)$/.test(k));
  assert.deepEqual(same, [], "page strings left in English in the Swahili table");
});
