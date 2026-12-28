# Breach Response

When a company is breached, tell the people affected whether the notice they got is real and exactly what to do, based on what was exposed and where they live.

What ships:

1. **Incident record** (`data/incidents.json`): one row per incident with a strict status (confirmed / reported / claimed / disputed), what was exposed, who said so, and sources.
2. **Country packs** (`packs/*.json`): the concrete actions, phone numbers, USSD codes, regulators and scam patterns for one country, keyed by data type. Kenya, United Kingdom, United States, Canada, Australia, India, Singapore, Bangladesh, France, Germany, Netherlands, Belgium, South Korea and a generic fallback.
3. **Plan generator + notice checker** (`lib/`): incident × country → a plan for today / this week / the next 90 days; a checker that compares the links and sender in a message with the organisation's real domains.
4. **The site** (`scripts/build-site.js` → `site/dist/`): a searchable index, one page per incident, `any.html` (a plan for a breach that is not in the record yet, from what the person ticks), and `about.html` (ratings, corrections, privacy). Plus `incidents.json` (open dataset), `feed.xml`, `sitemap.xml`. Every plan is a link: `incidents/<id>.html?country=KE` opens the page on that country, and `any.html?org=Acme&domain=acme.co.ke&sector=finance&types=national_id,phone&country=KE` prefills the form and builds the plan, which is what the Send this plan button shares.
5. **Feed poller and review tool** (`scripts/ingest.js`, `scripts/review.js`): the poller reads the sources in `data/sources.json`, scores items, and appends candidates to `data/inbox.json`. The review tool turns a candidate into a validated row. Nothing reaches the record without a person accepting it.
6. **Deploy**: `.github/workflows/pages.yml` builds and deploys to GitHub Pages on push; `ingest.yml` polls feeds every six hours and commits the inbox.
7. **Apify Actor** (`actor/`, `.actor/`): the same plan and notice check as an API. One run = one plan, or a live HTTP server (`GET /plan?org=Vodafone&country=KE`) when the server interface is on. See [Apify Actor](#apify-actor).

## Run it

```bash
npm install            # ajv (validation) and apify (the Actor); the site, CLI and poller use nothing else
npm run check          # validate data + packs, run tests, build site/dist
npm run ingest:dry     # poll the feeds, print candidates, write nothing
node bin/plan.js --list
node bin/plan.js --incident 2026-12-eurostar-supplier-app --country KE
node bin/plan.js --incident 2026-12-eurostar-supplier-app --verify notice.txt
```

`site/dist/` is static and self-contained. Open it from disk or host it anywhere. Set `SITE_URL` when building for real so the feed and sitemap carry absolute links (the Pages workflow does this).

## Deploy to GitHub Pages

1. Push this repo to GitHub, default branch `main`. The repository must be public unless the account has GitHub Pro: Pages on a free personal account only works for public repositories.
2. Repository settings → Pages → Source: **GitHub Actions**.
3. Push again, or run the "Build and deploy site" workflow by hand. The site appears at `https://<you>.github.io/<repo>/`.
4. Put the repo URL and a contact address in `site/config.json` (`repo_url`, `contact_email`) so the About page's correction link and contact work. `site_name` is the name shown in the header.

The poller workflow needs nothing extra; it commits `data/inbox.json` with the default token.

## Apify Actor

`actor/run.js` takes one request and returns one result, using the same `lib/`, incident record and packs as the site, so the API can't drift from the pages. `actor/main.js` wraps it for Apify; `actor/server.js` serves it over HTTP. `.actor/` holds the Actor definition, the input form (generated from the data by `npm run actor:schema`; `npm run validate` fails when it is stale), the Dockerfile and an OpenAPI description of the endpoints.

Input (any of the first two is enough):

| Field | Meaning |
| --- | --- |
| `incident` | An id from the record, e.g. `2026-12-vodafone-uk` |
| `organisation` | Or a name: matched against names and aliases on file; a name not on file gets a plan built from `domain`, `sector` and `dataTypes` |
| `country` | Where the reader lives: a pack code (`KE`, `GB`, `US`, `CA`, `AU`, `IN`, `SG`, `BD`, `FR`, `DE`, `NL`, `BE`, `KR`), `GENERIC`, or `AUTO` (the organisation's own country) |
| `lang` | `en` or `sw` |
| `notice`, `noticeUrl` | The message the reader received, as text or as an address to fetch; checked against the organisation's real domains and for the marks of a scam |
| `includeRenderings` | Add `markdown`, `text` and `share_text` to the result (default on) |
| `listIncidents` | Output the catalogue instead: every incident with id, status, what was exposed and page link |

Output: one dataset item (also stored as `OUTPUT`) with `incident` (status, exposure and its basis, sources, page link), `country` (pack used, fallback flag, verification date), `caveats`, `notice_check` (`likely_scam`, `unclear` or `nothing_wrong_found`, with reasons), `verify`, `plan` (sections for today, this week and the next 90 days, each action with its channel, script and sources; `scam_watch`; `report_to`) and the text renderings. An organisation we only have an unverified claim about gets an ad hoc plan plus `claim_on_file` and a caveat; a claim is never the basis of a plan.

With the server interface on (`usesStandbyMode` in `.actor/actor.json`), the same Actor answers HTTP requests: `GET /plan?org=Vodafone&country=KE&notice=...`, `POST /plan` with the fields as JSON, `GET /check` (a notice is required), `GET /incidents`, and `format=markdown|text|share` for a text body instead of JSON. The notice text is analysed in the request and not stored.

Run it locally:

```bash
mkdir -p storage/key_value_stores/default
echo '{"organisation":"Vodafone","country":"KE"}' > storage/key_value_stores/default/INPUT.json
npm start                       # result in storage/datasets/default/ and storage/key_value_stores/default/OUTPUT
npm run actor:serve             # HTTP on :4321, e.g. curl "localhost:4321/plan?org=eCitizen&country=KE&lang=sw&format=share"
```

Deploy: in Apify Console create an Actor from this Git repository (branch `main`, root folder), or run `apify push` from a clone with the Apify CLI. The build validates the schemas; the Store listing uses this README.

## The daily loop (20 minutes)

```bash
npm run review                         # candidates awaiting review, best first; UPDATE marks items about incidents you already track
npm run review -- draft <inboxId>      # writes data/drafts/<row-id>.json pre-filled from the candidate
#   fill in victim name/sector/country/official_domains, the primary source if there is one, what was exposed
npm run review -- accept <row-id>      # validates the draft, appends it to the record, marks the candidate promoted
npm run review -- dismiss <id> <id>    # noise
npm run review -- update <inboxId>     # a new article about a row you have: tells you which row to edit
npm run check                          # validate, test, build
git push                               # the site, feed and dataset rebuild on GitHub Pages
```

`accept` refuses a row that still has placeholders, a named victim without official domains, or `confirmed` without a primary source. Set `status` by what you found, not by how sure you feel.

## The rules that make this worth trusting

**Status** is the product. `confirmed` only with a victim statement, regulator filing, court filing or government advisory in `sources`; the validator enforces it. `reported` means reputable media citing officials. `claimed` means a criminal group or social media only; these rows get no plan page and are listed on the index as unverified. `disputed` means the organisation denies it.

**Exposure** (`exposure.data_types`) is only filled when the victim or a regulator said it, or media quoted them saying it (`basis`). If nobody has said, it stays empty with `basis: not_disclosed` and the plan uses the "nothing disclosed yet" baseline instead of guessing.

**Tool and AI attribution** need a `*_basis`. "ARTEX" appears only when a named source attributed it.

**Country packs** carry `last_verified`. Every phone number, USSD code and URL was checked on that date against the operator, regulator or official page. Re-check quarterly; fraud lines move (Action Fraud became Report Fraud in December 2025).

**Tone.** A calm friend who knows what they're doing. No fear, no upsell, free steps first.

## Add a country

Copy `packs/GENERIC.json` to `packs/<ISO2>.json`, replace the generic actions with the country's real channels, set `last_verified`, add the country to `COUNTRY_TABS` in `scripts/build-site.js`. Highest-value next packs given the current rows: Belgium (six incidents in December), Australia (Woolworths, 14M records), South Korea (customs, 860k), France, Canada.

## Layout

```
schema/      JSON Schemas for incidents and country packs
data/        incidents.json (the record), leads.json (seen, not verified), sources.json (feeds), inbox.json (poller output)
packs/       one JSON per country (13 countries), GENERIC, and KE.sw.json (Kiswahili)
lib/         i18n.js (strings), plan.js (generator), verify-notice.js (notice checker), page-html.js (shared templates); plain ES modules, run in Node and the browser
site/        config.json (name, repo, contact), style.css, app.js (client renderer), dist/ (built output)
bin/         CLI
actor/       Apify Actor: run.js (one request in, one result out), server.js (HTTP), main.js (entry)
.actor/      Actor definition, input schema (generated), dataset view, Dockerfile, OpenAPI
scripts/     validate.js, build-site.js, actor-schema.js, ingest.js, review.js
test/        node:test suite with a feed fixture
.github/     Pages deploy and feed poller workflows
```

## Languages

The whole site comes in English and Kiswahili: the index, the About page, every incident page and the any-breach page. The toggle is in the header, `?lang=sw` opens a page in Kiswahili, and the choice is remembered on the device. Each page is built in English and re-rendered in the browser from the same templates (`lib/page-html.js`), so there is one HTML file per page, not one per language, and the index search matches labels in either language. Everything the site says itself (labels, caveats, headings, the notice checker's verdicts, the share message) lives in `lib/i18n.js`; English is the base and another language overrides what it has. A country pack is translated by adding `packs/<CC>.<lang>.json` with the same action ids, triggers and order as the English pack (`npm run validate` enforces this, so ticked steps survive a language switch); Kenya is done (`packs/KE.sw.json`). A country without a translated pack shows the steps in English under a Kiswahili page and says so. An incident row can carry an `i18n` block with translated free text (`vector`, `exposure_notes`, `what_victim_told_customers`, `services_disrupted`); the eCitizen row has one. To add a language: a table in `lib/i18n.js`, an entry in `LANGS`, then packs and rows as above.

## Licence

Code: MIT (see `LICENSE`). Data, meaning the incident record in `data/` and the country packs in `packs/`: CC BY 4.0. Reuse either with attribution; corrections are welcome as issues or pull requests, with a source for each change.
