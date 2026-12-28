// Apify Actor entry point. Two ways in:
//   input run:  the Actor reads INPUT, writes one result to the dataset and to OUTPUT, exits
//   server run: the platform started it with the server interface; it answers HTTP requests
//               (GET /plan, POST /plan, GET /check, GET /incidents) until stopped
// The work itself is in actor/run.js and lib/, the same code behind the site and the CLI.
import { Actor } from "apify";
import { runRequest, catalogue, InputError } from "./run.js";
import { startServer } from "./server.js";

await Actor.init();

// SDK 4 exposes configuration values as properties; SDK 3 had config.get(). Env vars are the ground truth either way.
const conf = Actor.configuration ?? Actor.config ?? {};
const setting = (key, env) => process.env[env] ?? (typeof conf.get === "function" ? conf.get(key) : conf[key]);

if (setting("metaOrigin", "APIFY_META_ORIGIN") === "STANDBY") {
  const port = Number(setting("containerPort", "ACTOR_WEB_SERVER_PORT") || 4321);
  await startServer(port);
  console.log(`AfterBreach is serving on port ${port}: GET /plan, POST /plan, GET /check, GET /incidents`);
} else {
  const input = (await Actor.getInput()) ?? {};
  try {
    if (input.listIncidents) {
      const items = catalogue(input.lang);
      await Actor.pushData(items);
      await Actor.setValue("OUTPUT", { ok: true, count: items.length, incidents: items });
      await Actor.exit(`${items.length} incidents listed.`);
    } else {
      const result = await runRequest(input);
      await Actor.pushData(result);
      await Actor.setValue("OUTPUT", result);
      const where = result.country.name + (result.country.fallback ? " (generic plan)" : "");
      const check = result.notice_check ? `; notice: ${result.notice_check.verdict.replace(/_/g, " ")}` : "";
      await Actor.exit(`Plan for ${result.incident.name}, ${where}${check}.`);
    }
  } catch (e) {
    if (e instanceof InputError) {
      await Actor.setValue("OUTPUT", { ok: false, error: e.message });
      await Actor.fail(e.message);
    } else {
      throw e;
    }
  }
}
