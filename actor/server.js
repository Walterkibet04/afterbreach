// HTTP front for actor/run.js, used when the Actor runs with Apify's server
// interface (Standby): GET /plan?org=Vodafone&country=KE, POST /plan with a JSON
// body, GET /incidents. Plain node:http, no framework.
import http from "node:http";
import { runRequest, catalogue, InputError, config, SITE_URL } from "./run.js";

const MAX_BODY = 1_000_000;
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET, POST, OPTIONS" };

function usage() {
  return {
    ok: true,
    name: "AfterBreach",
    what: "Was your data in a breach? Is the notice you got real? What should you do, in your country? One request, one plan.",
    endpoints: {
      "GET /plan": "query: incident (id) or org (name) [+ domain, sector, types=a,b], country (ISO2 or GENERIC), lang (en|sw), notice (text) or noticeUrl, format (json|markdown|text|share)",
      "POST /plan": "the same fields as a JSON body; use this for long notice text",
      "GET /check": "same as /plan but a notice or noticeUrl is required; the verdict is in notice_check",
      "GET /incidents": "every incident on file: id, name, status, what was exposed, page link (lang=sw for Kiswahili labels)"
    },
    site: SITE_URL || null,
    source: config.repo_url || null
  };
}

/** Read a request body: JSON, a form, or plain text (treated as the notice). */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new InputError("Request body is over 1 MB.")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      const type = (req.headers["content-type"] ?? "").toLowerCase();
      try {
        if (type.includes("json") || /^[[{]/.test(raw)) return resolve(JSON.parse(raw));
        if (type.includes("x-www-form-urlencoded")) return resolve(Object.fromEntries(new URLSearchParams(raw)));
        return resolve({ notice: raw });
      } catch {
        reject(new InputError("Request body is not valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

/** Query-string and body field names the site uses, mapped onto the Actor's input names. */
function normaliseInput(q) {
  const out = { ...q };
  if (q.org && !q.organisation) out.organisation = q.org;
  if (q.types && !q.dataTypes) out.dataTypes = q.types;
  if (q.url && !q.noticeUrl) out.noticeUrl = q.url;
  if (typeof out.includeRenderings === "string") out.includeRenderings = out.includeRenderings !== "false";
  return out;
}

function send(res, status, body, type) {
  if (typeof body === "string") {
    res.writeHead(status, { ...JSON_HEADERS, "content-type": `${type ?? "text/plain"}; charset=utf-8` });
    res.end(body);
  } else {
    res.writeHead(status, JSON_HEADERS);
    res.end(JSON.stringify(body, null, 2));
  }
}

export async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (req.headers["x-apify-container-server-readiness-probe"]) return send(res, 200, "ok");
  if (req.method === "OPTIONS") { res.writeHead(204, JSON_HEADERS); return res.end(); }
  if (!["GET", "POST"].includes(req.method)) return send(res, 405, { ok: false, error: "Use GET or POST." });

  const path = url.pathname.replace(/\/+$/, "") || "/";
  const query = Object.fromEntries(url.searchParams);
  try {
    if (path === "/" && req.method === "GET" && !url.search) return send(res, 200, usage());
    if (path === "/incidents") {
      const items = catalogue(query.lang);
      return send(res, 200, { ok: true, count: items.length, lang: query.lang === "sw" ? "sw" : "en", incidents: items });
    }
    if (!["/", "/plan", "/check"].includes(path)) return send(res, 404, { ok: false, error: `No such endpoint: ${path}`, endpoints: usage().endpoints });

    const body = req.method === "POST" ? await readBody(req) : {};
    const input = normaliseInput({ ...query, ...body });
    if (path === "/check" && !input.notice && !input.noticeUrl) throw new InputError("/check needs a notice (text) or a noticeUrl.");
    const result = await runRequest(input);
    const format = String(input.format ?? "json").toLowerCase();
    if (format === "markdown" || format === "md") return send(res, 200, result.markdown ?? "", "text/markdown");
    if (format === "text") return send(res, 200, result.text ?? "", "text/plain");
    if (format === "share") return send(res, 200, result.share_text ?? "", "text/plain");
    return send(res, 200, result);
  } catch (e) {
    if (e instanceof InputError) return send(res, e.status ?? 400, { ok: false, error: e.message });
    console.error(e);
    return send(res, 500, { ok: false, error: "Something went wrong building the plan." });
  }
}

export function startServer(port, host) {
  const server = http.createServer((req, res) => { handle(req, res).catch((e) => { console.error(e); try { send(res, 500, { ok: false, error: "Server error." }); } catch { /* socket gone */ } }); });
  server.keepAliveTimeout = 65_000;
  return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
}
