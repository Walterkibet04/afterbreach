// Notice check: is the message someone received about a breach likely to be the
// real thing? Heuristics only. It compares the domains in the message with the
// organisation's real domains and looks for the moves scammers make. It never
// says "safe"; the best it says is "nothing wrong found".
import { strings, fill } from "./i18n.js";

const SHORTENERS = new Set(["bit.ly", "t.co", "tinyurl.com", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rb.gy", "t.ly", "shorturl.at", "tiny.cc"]);

// Second-level public suffixes we care about; anything else is treated as TLD + 1.
const TWO_LEVEL = new Set(["co.uk", "org.uk", "gov.uk", "ac.uk", "me.uk", "ltd.uk", "co.ke", "go.ke", "or.ke", "ac.ke", "ne.ke", "com.au", "net.au", "org.au", "gov.au", "edu.au", "co.nz", "govt.nz", "org.nz", "co.za", "gov.za", "org.za", "com.br", "co.jp", "co.kr", "go.kr", "or.kr", "com.sg", "gov.sg", "co.in", "gov.in", "com.cy", "gov.cy", "org.cy", "com.ng", "gov.ng"]);

export function registeredDomain(host) {
  const parts = host.toLowerCase().replace(/\.$/, "").split(".");
  if (parts.length <= 2) return parts.join(".");
  const lastTwo = parts.slice(-2).join(".");
  if (TWO_LEVEL.has(lastTwo)) return parts.slice(-3).join(".");
  return lastTwo;
}

export function extractDomains(text) {
  const found = new Set();
  const urlRe = /https?:\/\/([a-z0-9.-]+\.[a-z]{2,})(?=[\/:?#\s"'<>)\]]|$)/gi;
  const emailRe = /[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/gi;
  const bareRe = /(?:^|[\s(<"'])((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|io|co|me|app|uk|ke|us|au|nz|fr|be|nl|pt|de|es|kr|ca|cy|lu|ch|xyz|top|online|site|club|link|live|click|support|help|secure|login|verify|dev|page|tech|store|shop|pro|cloud|email|ai|tv|to|at))(?=[\/\s.,;:!?)>"']|$)/gi;
  let m;
  while ((m = urlRe.exec(text))) found.add(m[1].toLowerCase());
  while ((m = emailRe.exec(text))) found.add(m[1].toLowerCase());
  while ((m = bareRe.exec(text))) found.add(m[1].toLowerCase().replace(/^www\./, ""));
  // Shorteners use TLDs the bare-domain pattern deliberately leaves out (.ly, .gl, .gd, .cc), so match them by name.
  for (const s of SHORTENERS) {
    const re = new RegExp("(?:^|[\\s(<\"'])" + s.replace(/\./g, "\\.") + "(?=[\\/\\s.,;:!?)>\"']|$)", "i");
    if (re.test(text)) found.add(s);
  }
  return [...found];
}

export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

const RED_PATTERNS = [
  [/\b(pin|one[- ]time (code|password)|otp|passcode|password|cvv|cvc|security code)\b.{0,60}\b(confirm|verify|provide|enter|send|reply|share|read)/i, "red_secret"],
  [/\b(confirm|verify|validate|update|re-?enter)\b.{0,40}\b(bank|card|account|payment|billing)\b.{0,30}\b(details|information|number)/i, "red_confirm_details"],
  [/\b(within|in the next|before)\b.{0,12}\b(\d+|twenty[- ]four|24|48|72)\s*(hours|hrs|h)\b/i, "red_deadline"],
  [/\b(account|service|access|card)\b.{0,30}\b(will be|is being|has been)\b.{0,15}\b(suspended|closed|locked|blocked|terminated|deactivated|restricted)/i, "red_suspension"],
  [/\bsafe account\b|\bmove (your )?(money|funds)\b|\btransfer (your )?(money|funds|balance)\b/i, "red_safe_account"],
  [/\b(gift ?cards?|crypto(currency)?|bitcoin|usdt|western union|moneygram)\b/i, "red_giftcard_crypto"],
  [/\b(do not|don't|never)\b.{0,20}\b(tell|inform|contact|call)\b.{0,20}\b(anyone|your bank|the bank|police|family)/i, "red_isolation"],
  [/\.(zip|exe|scr|js|hta|iso|img|docm|xlsm)\b/i, "red_attachment"],
  [/\b(remote (access|support)|anydesk|teamviewer|install (the|this|our) (app|software|tool))\b/i, "red_remote_access"],
  [/\b(compensation|refund|reimbursement|claim)\b.{0,60}\b(click|link|form|enter|provide|details)/i, "red_compensation"],
  [/\bcall (this|the following|our) (number|line|hotline)\b.{0,40}\d/i, "red_call_number"],
];

const AMBER_PATTERNS = [
  [/\b(urgent(ly)?|immediate(ly)?|act now|final (notice|warning)|last chance)\b/i, "amber_urgency"],
  [/\b(dear (customer|user|member|client|valued customer))\b/i, "amber_generic"],
  [/\b(click here|tap here|log ?in here|sign in here)\b/i, "amber_login_link"],
  [/\b(unusual|suspicious) (activity|sign-?in|login)\b/i, "amber_unusual"],
  [/\bwhatsapp\b|\btelegram\b/i, "amber_messenger"],
];

const GREEN_PATTERNS = [
  [/\b(will|would) never (ask|request)\b.{0,40}\b(pin|password|code|card)/i, "green_never_ask"],
  [/\b(no action is (needed|required)|you do not need to (do|take) anything|you don't need to (do|take) anything)\b/i, "green_no_action"],
  [/\b(information commissioner|ico\b|data protection (commissioner|authority)|cnil|federal trade commission|\bftc\b|odpc|privacy commissioner|attorney general)\b/i, "green_regulator"],
  [/\b(log ?in|sign in) (directly )?(through|via|using) (the|our) (app|website)\b/i, "green_login_app"],
  [/\b(we have reported|we notified|we have notified|has been reported to)\b.{0,40}\b(police|regulator|authorit)/i, "green_reported"],
];

/**
 * @param {string} text      the message the person received
 * @param {object} incident  the incident row it claims to be about (may be null)
 */
export function verifyNotice(text, incident, lang = "en") {
  const V = strings(lang).verify;
  const name = incident?.victim?.name ?? "";
  const reasons = [];
  const say = (level, key, vars) => reasons.push({ level, key, text: fill(V[key], vars) });
  const official = (incident?.victim?.official_domains ?? []).map((d) => d.toLowerCase());
  const officialReg = official.map(registeredDomain);
  const brandTokens = officialReg
    .map((d) => d.split(".")[0])
    .filter((t) => t.length >= 4);

  const found = extractDomains(text);
  const domains = { found, official, matched: [], lookalike: [], unknown: [], shorteners: [] };

  for (const host of found) {
    const reg = registeredDomain(host);
    if (official.some((o) => host === o || host.endsWith("." + o) || reg === registeredDomain(o))) {
      domains.matched.push(host);
      say("green", "domain_real", { host, name });
      continue;
    }
    if (SHORTENERS.has(reg)) {
      domains.shorteners.push(host);
      say("amber", "domain_shortener", { host });
      continue;
    }
    const brandInside = brandTokens.find((t) => reg.includes(t));
    const closeTo = officialReg.find((o) => levenshtein(reg, o) > 0 && levenshtein(reg, o) <= 2);
    if (brandInside || closeTo) {
      domains.lookalike.push(host);
      say("red", "domain_lookalike", { host, name });
      continue;
    }
    domains.unknown.push(host);
    say("amber", "domain_unknown", { host });
  }

  if (found.length === 0) {
    say("amber", "no_domain");
  }

  for (const [re, key] of RED_PATTERNS) if (re.test(text)) say("red", key);
  for (const [re, key] of AMBER_PATTERNS) if (re.test(text)) say("amber", key);
  for (const [re, key] of GREEN_PATTERNS) if (re.test(text)) say("green", key);

  const reds = reasons.filter((r) => r.level === "red").length;
  const ambers = reasons.filter((r) => r.level === "amber").length;
  const greens = reasons.filter((r) => r.level === "green").length;
  const score = greens - 3 * reds - ambers;

  let verdict, headline;
  if (reds > 0 || score <= -3) {
    verdict = "likely_scam";
    headline = V.headline_scam;
  } else if (domains.matched.length > 0 && ambers <= 1) {
    verdict = "nothing_wrong_found";
    headline = V.headline_ok;
  } else {
    verdict = "unclear";
    headline = V.headline_unclear;
  }

  return { verdict, headline, score, reasons, domains, caveat: V.caveat };
}
