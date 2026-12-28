import { test } from "node:test";
import assert from "node:assert/strict";
import { runRequest, catalogue, findByName, resolveIncident, htmlToText, InputError } from "../actor/run.js";
import { startServer } from "../actor/server.js";

test("organisation names resolve to incidents; unknown names become ad hoc; vague names are refused", () => {
  assert.equal(findByName("Vodafone").id, "2026-12-vodafone-uk");
  assert.equal(findByName("vodafone uk data breach").id, "2026-12-vodafone-uk");
  assert.equal(findByName("Korea Customs").id, "2026-12-korea-customs-service");
  assert.equal(findByName("IKEA").id, "2026-12-yotpo-retail-reviews", "retailer alias on the Yotpo row");
  assert.equal(findByName("Acme Sacco"), null);
  assert.throws(() => findByName("bank"), InputError, "fits several incidents");
  assert.equal(resolveIncident({ organisation: "Acme Sacco", sector: "finance" }).matched_by, "adhoc");
  assert.throws(() => resolveIncident({}), InputError);
  assert.throws(() => resolveIncident({ incident: "nope" }), InputError);
  assert.throws(() => resolveIncident({ organisation: "X", dataTypes: ["foo"] }), InputError);
  assert.throws(() => resolveIncident({ organisation: "X", sector: "banking" }), InputError);
});

test("a known incident, a country and a scam notice: plan plus verdict in one result", async () => {
  const r = await runRequest({ organisation: "Vodafone", country: "KE", notice: "Dear customer, your account was affected. Confirm your details at http://vodafone-uk-secure.com/verify within 24 hours or your account will be suspended." });
  assert.equal(r.ok, true);
  assert.equal(r.incident.id, "2026-12-vodafone-uk");
  assert.equal(r.query.matched_by, "name");
  assert.equal(r.country.code, "KE");
  assert.equal(r.country.fallback, false);
  assert.equal(r.notice_check.verdict, "likely_scam");
  assert.ok(r.notice_check.reasons.length >= 2);
  assert.ok(r.plan.sections.length >= 2 && r.plan.sections[0].actions.length > 0);
  assert.ok(r.plan.report_to.length > 0);
  assert.match(r.markdown, /Vodafone UK/);
  assert.match(r.share_text, /incidents\/2026-12-vodafone-uk\.html\?country=KE/);
  assert.equal(r.incident.page_url, "https://walterkibet04.github.io/afterbreach/incidents/2026-12-vodafone-uk.html?country=KE");
  assert.ok(r.incident.sources.length > 0 && r.incident.exposed.length > 0);
});

test("AUTO country uses the organisation's own country; GENERIC and unknown codes fall back", async () => {
  const auto = await runRequest({ incident: "2026-12-maybank-singapore", includeRenderings: false });
  assert.equal(auto.country.code, "SG");
  const zz = await runRequest({ incident: "2026-12-maybank-singapore", country: "ZZ", includeRenderings: false });
  assert.equal(zz.country.code, "GENERIC");
  assert.equal(zz.country.fallback, true);
  assert.equal(zz.markdown, undefined, "renderings left out on request");
});

test("an organisation not on file gets an ad hoc plan, a prefilled share link and, when we track a claim, a caveat saying so", async () => {
  const a = await runRequest({ organisation: "Acme Sacco", domain: "https://www.acmesacco.co.ke/", sector: "finance", dataTypes: "national_id, phone", country: "KE", lang: "sw" });
  assert.equal(a.query.matched_by, "adhoc");
  assert.equal(a.incident.id, null);
  assert.equal(a.lang, "sw");
  assert.match(a.caveats[0], /ulichoingiza/);
  assert.equal(a.incident.page_url, "https://walterkibet04.github.io/afterbreach/any.html?org=Acme+Sacco&domain=acmesacco.co.ke&sector=finance&types=national_id%2Cphone&country=KE&lang=sw");
  assert.ok(a.plan.sections.some((s) => s.actions.some((x) => /SIM/.test(x.title))));
  const c = await runRequest({ organisation: "Bank of Cyprus", country: "GB", includeRenderings: false });
  assert.equal(c.query.matched_by, "adhoc", "a claimed row does not become the plan's basis");
  assert.equal(c.claim_on_file.id, "2026-12-bank-of-cyprus-claimed");
  assert.ok(c.caveats.some((x) => /unverified claim about Bank of Cyprus/.test(x)));
});

test("catalogue lists every incident with status, exposure and a page link only when there is a page", () => {
  const en = catalogue("en");
  assert.ok(en.length >= 25);
  const vodafone = en.find((i) => i.id === "2026-12-vodafone-uk");
  assert.equal(vodafone.has_plan, true);
  assert.match(vodafone.page_url, /incidents\/2026-12-vodafone-uk\.html$/);
  const claim = en.find((i) => i.status === "claimed");
  assert.equal(claim.has_plan, false);
  assert.equal(claim.page_url, null);
  assert.equal(catalogue("sw").find((i) => i.id === "2026-12-vodafone-uk").status_label, "Imethibitishwa");
});

test("htmlToText keeps the words and the link targets, drops scripts", () => {
  const { text, links } = htmlToText('<html><head><style>p{}</style><script>var x=1;</script></head><body><p>Dear customer,</p><p>Log in <a href="http://vodafone-uk-secure.com/x">here</a> now.</p></body></html>');
  assert.equal(text, "Dear customer,\nLog in here now.");
  assert.deepEqual(links, ["http://vodafone-uk-secure.com/x"]);
});

test("HTTP: GET /plan, POST /plan, /check, /incidents, formats, errors and the readiness probe", async () => {
  const server = await startServer(0, "127.0.0.1");
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (p, headers) => fetch(base + p, { headers });
  try {
    let res = await get("/", { "x-apify-container-server-readiness-probe": "1" });
    assert.equal(res.status, 200);
    res = await get("/");
    assert.equal((await res.json()).endpoints["GET /plan"].length > 0, true);
    res = await get("/plan?org=Vodafone&country=KE&notice=" + encodeURIComponent("Confirm your details at http://vodafone-uk-secure.com or lose access"));
    let body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.incident.id, "2026-12-vodafone-uk");
    assert.equal(body.notice_check.verdict, "likely_scam");
    res = await fetch(base + "/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ organisation: "eCitizen", country: "KE", lang: "sw", format: "share" }) });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/plain/);
    assert.match(await res.text(), /eCitizen/);
    res = await get("/plan?incident=2026-12-vodafone-uk&format=markdown");
    assert.match(res.headers.get("content-type"), /text\/markdown/);
    assert.match(await res.text(), /^# /m);
    res = await get("/check?org=Vodafone");
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /notice/);
    res = await get("/incidents?lang=sw");
    body = await res.json();
    assert.ok(body.count >= 25 && body.incidents[0].status_label);
    res = await get("/plan?incident=nope");
    assert.equal(res.status, 400);
    res = await get("/nothing");
    assert.equal(res.status, 404);
    res = await fetch(base + "/plan", { method: "DELETE" });
    assert.equal(res.status, 405);
  } finally {
    server.close();
  }
});
