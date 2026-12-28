// Notice check: is the message someone received about a breach likely to be the
// real thing? Heuristics only. It compares the domains in the message with the
// organisation's real domains and looks for the moves scammers make. It never
// says "safe"; the best it says is "nothing wrong found".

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
  [/\b(pin|one[- ]time (code|password)|otp|passcode|password|cvv|cvc|security code)\b.{0,60}\b(confirm|verify|provide|enter|send|reply|share|read)/i, "Asks for a PIN, password, one-time code or card security code. No genuine notice does that."],
  [/\b(confirm|verify|validate|update|re-?enter)\b.{0,40}\b(bank|card|account|payment|billing)\b.{0,30}\b(details|information|number)/i, "Asks you to confirm or re-enter bank, card or account details."],
  [/\b(within|in the next|before)\b.{0,12}\b(\d+|twenty[- ]four|24|48|72)\s*(hours|hrs|h)\b/i, "Puts a deadline of a few hours on you. Pressure is the tell."],
  [/\b(account|service|access|card)\b.{0,30}\b(will be|is being|has been)\b.{0,15}\b(suspended|closed|locked|blocked|terminated|deactivated|restricted)/i, "Threatens suspension or closure to make you act fast."],
  [/\bsafe account\b|\bmove (your )?(money|funds)\b|\btransfer (your )?(money|funds|balance)\b/i, "Talks about moving money to a 'safe account'. Banks never do this."],
  [/\b(gift ?cards?|crypto(currency)?|bitcoin|usdt|western union|moneygram)\b/i, "Mentions gift cards or crypto as a way to pay or 'secure' money."],
  [/\b(do not|don't|never)\b.{0,20}\b(tell|inform|contact|call)\b.{0,20}\b(anyone|your bank|the bank|police|family)/i, "Tells you not to speak to your bank, the police or family. Isolation is a scam move."],
  [/\.(zip|exe|scr|js|hta|iso|img|docm|xlsm)\b/i, "Carries or links to an executable or archive attachment."],
  [/\b(remote (access|support)|anydesk|teamviewer|install (the|this|our) (app|software|tool))\b/i, "Asks you to install remote-access software or an app from a link."],
  [/\b(compensation|refund|reimbursement|claim)\b.{0,60}\b(click|link|form|enter|provide|details)/i, "Offers compensation or a refund through a link or form. Breach notices don't pay out this way."],
  [/\bcall (this|the following|our) (number|line|hotline)\b.{0,40}\d/i, "Gives you a new phone number to call. Use the one on the organisation's website instead."]
];

const AMBER_PATTERNS = [
  [/\b(urgent(ly)?|immediate(ly)?|act now|final (notice|warning)|last chance)\b/i, "Urgency language."],
  [/\b(dear (customer|user|member|client|valued customer))\b/i, "Generic greeting instead of your name, when the organisation knows your name."],
  [/\b(click here|tap here|log ?in here|sign in here)\b/i, "Pushes you to log in from a link in the message."],
  [/\b(unusual|suspicious) (activity|sign-?in|login)\b/i, "'Unusual activity' framing, common in phishing."],
  [/\bwhatsapp\b|\btelegram\b/i, "Moves the conversation to WhatsApp or Telegram."]
];

const GREEN_PATTERNS = [
  [/\b(will|would) never (ask|request)\b.{0,40}\b(pin|password|code|card)/i, "States that it will never ask for your PIN, password or card details."],
  [/\b(no action is (needed|required)|you do not need to (do|take) anything|you don't need to (do|take) anything)\b/i, "Says no action is required of you."],
  [/\b(information commissioner|ico\b|data protection (commissioner|authority)|cnil|federal trade commission|\bftc\b|odpc|privacy commissioner|attorney general)\b/i, "Names the data protection regulator it reported to."],
  [/\b(log ?in|sign in) (directly )?(through|via|using) (the|our) (app|website)\b/i, "Tells you to log in through the app or website rather than a link."],
  [/\b(we have reported|we notified|we have notified|has been reported to)\b.{0,40}\b(police|regulator|authorit)/i, "Says it reported the incident to the authorities."]
];

/**
 * @param {string} text      the message the person received
 * @param {object} incident  the incident row it claims to be about (may be null)
 */
export function verifyNotice(text, incident) {
  const reasons = [];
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
      reasons.push({ level: "green", text: `${host} is one of ${incident.victim.name}'s real domains.` });
      continue;
    }
    if (SHORTENERS.has(reg)) {
      domains.shorteners.push(host);
      reasons.push({ level: "amber", text: `${host} is a link shortener, so you can't see where it goes. Genuine notices rarely use them.` });
      continue;
    }
    const brandInside = brandTokens.find((t) => reg.includes(t));
    const closeTo = officialReg.find((o) => levenshtein(reg, o) > 0 && levenshtein(reg, o) <= 2);
    if (brandInside || closeTo) {
      domains.lookalike.push(host);
      reasons.push({ level: "red", text: `${host} looks like ${incident.victim.name}'s domain but is not. Look-alike domains are the standard phishing trick.` });
      continue;
    }
    domains.unknown.push(host);
    reasons.push({ level: "amber", text: `${host} is not on the organisation's list of official domains. Check it against the company's website before trusting it.` });
  }

  if (found.length === 0) {
    reasons.push({ level: "amber", text: "No web address or email domain found in the text, so the sender can't be checked. If it's an SMS or a call, that is itself a reason to go to the official website." });
  }

  for (const [re, why] of RED_PATTERNS) if (re.test(text)) reasons.push({ level: "red", text: why });
  for (const [re, why] of AMBER_PATTERNS) if (re.test(text)) reasons.push({ level: "amber", text: why });
  for (const [re, why] of GREEN_PATTERNS) if (re.test(text)) reasons.push({ level: "green", text: why });

  const reds = reasons.filter((r) => r.level === "red").length;
  const ambers = reasons.filter((r) => r.level === "amber").length;
  const greens = reasons.filter((r) => r.level === "green").length;
  const score = greens - 3 * reds - ambers;

  let verdict, headline;
  if (reds > 0 || score <= -3) {
    verdict = "likely_scam";
    headline = "This has the marks of a scam. Do not click, reply or call the number in it.";
  } else if (domains.matched.length > 0 && ambers <= 1) {
    verdict = "nothing_wrong_found";
    headline = "Nothing wrong found. It uses the organisation's real domain and makes no suspicious requests. Still go to the official website rather than clicking, out of habit.";
  } else {
    verdict = "unclear";
    headline = "Can't tell from the text alone. Treat it as unverified: go to the organisation's official website or app directly and look for the notice there.";
  }

  return { verdict, headline, score, reasons, domains, caveat: "This is a text check, not proof. Scammers can copy a real notice word for word; the only reliable test is reaching the organisation through its own website or app." };
}
