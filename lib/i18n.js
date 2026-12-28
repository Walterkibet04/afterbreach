// Languages for everything the generator and the pages say themselves.
// The incident record stays in the language it was written in (English);
// country packs can carry a translation as packs/<CC>.<lang>.json.
// English is the base; another language overrides the keys it has and
// falls back to English for the rest, so a half-finished translation
// never leaves a hole on the page.

export const LANGS = { en: "English", sw: "Kiswahili" };

const EN = {
  code: "en",
  and: "and",
  months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],

  WHEN_LABEL: { today: "Today", this_week: "This week", ongoing: "For the next 90 days" },

  STATUS_LABEL: {
    confirmed: "Confirmed",
    reported: "Reported, not yet confirmed by the organisation",
    claimed: "Claim only. Not verified",
    disputed: "Disputed by the organisation"
  },
  STATUS_EXPLAIN: {
    confirmed: "The organisation itself, a regulator, a court filing or a government advisory confirms this incident.",
    reported: "Reputable outlets report it, citing officials, but the organisation has not confirmed it in a statement or filing of its own yet.",
    claimed: "This comes from a criminal group or social media posts only. It may be false, exaggerated or recycled from an older incident.",
    disputed: "The organisation says this did not happen as described."
  },
  adhoc_status_label: "Built from your answers",
  adhoc_status_explain: "You told us what leaked; nothing here has been checked against a record.",

  DATA_TYPE_LABEL: {
    name: "Name",
    email: "Email address",
    phone: "Phone number",
    postal_address: "Home or postal address",
    date_of_birth: "Date of birth",
    national_id: "National ID or Social Security number",
    passport: "Passport number",
    passport_partial: "Part of a passport number",
    drivers_license: "Driving licence details",
    tax_id: "Tax number",
    bank_account: "Bank account details (account number, sort code, IBAN)",
    payment_card_partial: "Part of a payment card number",
    payment_card_full: "Full payment card number",
    password_hashed: "Password (scrambled/hashed)",
    password_plaintext: "Password (readable)",
    security_qna: "Security questions and answers",
    account_number: "Customer account number",
    loyalty_number: "Loyalty card number",
    customer_number: "Customer number",
    health_records: "Health or medical records",
    insurance_details: "Insurance details",
    employment_details: "Employment details",
    travel_booking: "Travel booking details",
    financial_transactions: "Transaction or statement data",
    kyc_documents: "Identity documents uploaded for verification (KYC)",
    email_contents: "Contents of emails",
    internal_credentials: "Staff logins",
    gift_voucher: "Gift voucher details",
    purchase_history: "Purchase history",
    ip_or_device: "IP address or device details",
    other: "Other data (see notes)",
    not_disclosed: "Not disclosed yet",
    none_confirmed: "No personal data confirmed exposed"
  },
  NOT_EXPOSED_LABEL: {
    password_plaintext: "Passwords",
    password_hashed: "Passwords",
    payment_card_full: "Payment card numbers",
    payment_card_partial: "Payment card numbers",
    passport: "Passport numbers",
    bank_account: "Bank account details",
    national_id: "Identity numbers / documents",
    postal_address: "Home addresses",
    purchase_history: "Purchase or transaction history"
  },
  CHANNEL_WORDING: {
    email: "by email",
    sms: "by text message",
    letter: "by post",
    app: "through its app",
    website: "with notices on its website",
    government_mailbox: "through the government's digital mailbox",
    press: "through press statements"
  },
  EXPOSURE_BASIS_WORDING: {
    victim_statement: "the organisation's own statement",
    victim_statement_via_press: "the organisation's statement, as quoted by the press",
    regulator: "the regulator",
    media_citing_victim: "press reports quoting the organisation",
    threat_actor_claim: "a criminal group's claim, which is unverified",
    not_disclosed: "nothing yet; the organisation has not said what was involved"
  },
  SECTOR_LABEL: {
    finance: "Bank / financial services", crypto: "Crypto exchange", telecom: "Telecom", healthcare: "Healthcare",
    government: "Government", education: "University / school", retail: "Retailer", transport: "Transport",
    insurance: "Insurer", postal: "Postal service", technology: "Technology company", energy: "Energy", media: "Media", other: "Organisation"
  },
  COUNTRY_NAME: {
    US: "United States", GB: "United Kingdom", KE: "Kenya", KR: "South Korea", FR: "France", BE: "Belgium", PT: "Portugal",
    NL: "Netherlands", LU: "Luxembourg", AU: "Australia", NZ: "New Zealand", CA: "Canada", ES: "Spain", DE: "Germany", CY: "Cyprus",
    JP: "Japan", IE: "Ireland", IN: "India", NG: "Nigeria", ZA: "South Africa", SG: "Singapore", CH: "Switzerland", IT: "Italy",
    BD: "Bangladesh", FI: "Finland", DK: "Denmark", ZZ: "International"
  },
  AI_LABEL: { confirmed: "confirmed", suspected: "suspected", not_stated: "not stated", denied: "denied" },

  notice: {
    yes: "Yes{how}{when}.",
    how: ", {list}",
    when: ", from {date}",
    planned: "Planned; the organisation says it will notify everyone affected.",
    no: "None issued.",
    not_applicable: "Not applicable; no customer data is reported to be involved.",
    unknown: "Not known yet."
  },
  affected: { approx: "about {n} people", up_to: "up to {n}", records: "{n} records (number of people not confirmed)", exact: "{n} people" },

  caveats: {
    not_named: "The organisations hit in this incident have not been named, so there is nothing specific for a customer to do. Treat it as context: the same tooling is being used against named victims on this site.",
    adhoc: "This plan is built from what you ticked, not from a verified record. Check the organisation's own notice for the exact list of what was exposed and adjust.",
    claimed: "This incident is NOT verified. It comes from a criminal group or social-media posts only. Do the free, reversible steps (check your notice, watch your accounts); do not pay for anything or replace documents on the strength of it.",
    reported: "Reputable outlets report this incident, but the organisation has not confirmed it in a statement of its own yet. Details, especially what was exposed, may change.",
    threat_actor_claim: "The list of exposed data below comes from the attackers' own claim and from what journalists say they saw in leaked samples, not from the organisation. Treat it as the worst case to prepare for: do the free, reversible steps now, and hold off on paid or irreversible ones until the organisation or the regulator says what was taken.",
    fallback: "There is no country pack for {country} yet, so these steps are generic. They are still the right steps; they just can't name your local fraud line, regulator or credit bureau.",
    none_confirmed: "The organisation says no personal data was confirmed exposed. The remaining risk is scams that use the headline. The steps below are the light version.",
    funds_not_affected: "The organisation says customer funds were not affected.",
    not_disclosed: "The organisation has not yet said what data was involved. Check back; this plan will change when it does.",
    steps_untranslated: "The country pack for {country} has not been translated yet, so the steps themselves are in English."
  },

  verify: {
    genuine_from: "A genuine message from {name} comes from an address ending in {addresses}, and its links go to {domains}. Look at the actual address, not the name shown; look-alikes change one letter or add a word.",
    contacting: "{name} has said it is contacting people {channels}. A notice that arrives another way deserves extra suspicion.",
    tip_asks: "A genuine notice tells you what happened. It does not ask for a PIN, password, one-time code or full card number, and it does not need you to log in from a link in the message.",
    tip_phone: "If it gives a phone number, don't use it. Find the number on the organisation's website or your card and call that.",
    tip_details: "Scammers quote real details from the breach to sound convincing. Knowing your name or booking reference proves nothing.",
    // notice checker
    paste_first: "Paste the message first.",
    headline_scam: "This has the marks of a scam. Do not click, reply or call the number in it.",
    headline_ok: "Nothing wrong found. It uses the organisation's real domain and makes no suspicious requests. Still go to the official website rather than clicking, out of habit.",
    headline_unclear: "Can't tell from the text alone. Treat it as unverified: go to the organisation's official website or app directly and look for the notice there.",
    caveat: "This is a text check, not proof. Scammers can copy a real notice word for word; the only reliable test is reaching the organisation through its own website or app.",
    domain_real: "{host} is one of {name}'s real domains.",
    domain_shortener: "{host} is a link shortener, so you can't see where it goes. Genuine notices rarely use them.",
    domain_lookalike: "{host} looks like {name}'s domain but is not. Look-alike domains are the standard phishing trick.",
    domain_unknown: "{host} is not on the organisation's list of official domains. Check it against the company's website before trusting it.",
    no_domain: "No web address or email domain found in the text, so the sender can't be checked. If it's an SMS or a call, that is itself a reason to go to the official website.",
    red_secret: "Asks for a PIN, password, one-time code or card security code. No genuine notice does that.",
    red_confirm_details: "Asks you to confirm or re-enter bank, card or account details.",
    red_deadline: "Puts a deadline of a few hours on you. Pressure is the tell.",
    red_suspension: "Threatens suspension or closure to make you act fast.",
    red_safe_account: "Talks about moving money to a 'safe account'. Banks never do this.",
    red_giftcard_crypto: "Mentions gift cards or crypto as a way to pay or 'secure' money.",
    red_isolation: "Tells you not to speak to your bank, the police or family. Isolation is a scam move.",
    red_attachment: "Carries or links to an executable or archive attachment.",
    red_remote_access: "Asks you to install remote-access software or an app from a link.",
    red_compensation: "Offers compensation or a refund through a link or form. Breach notices don't pay out this way.",
    red_call_number: "Gives you a new phone number to call. Use the one on the organisation's website instead.",
    amber_urgency: "Urgency language.",
    amber_generic: "Generic greeting instead of your name, when the organisation knows your name.",
    amber_login_link: "Pushes you to log in from a link in the message.",
    amber_unusual: "'Unusual activity' framing, common in phishing.",
    amber_messenger: "Moves the conversation to WhatsApp or Telegram.",
    green_never_ask: "States that it will never ask for your PIN, password or card details.",
    green_no_action: "Says no action is required of you.",
    green_regulator: "Names the data protection regulator it reported to.",
    green_login_app: "Tells you to log in through the app or website rather than a link.",
    green_reported: "Says it reported the incident to the authorities."
  },

  text: {
    what_to_do: "{name}: what to do",
    first_reported: "first reported",
    what_exposed: "What was exposed",
    not_exposed: "Said NOT to be exposed",
    customer_notices: "Customer notices",
    basis: "Where the exposure list comes from",
    note: "Note",
    what_to_say: "What to say",
    scams: "What the scams will look like",
    report_to: "Where to report ({country})",
    verified: "Country channels last verified {date}.",
    footer: "General guidance, not legal advice. If money has already moved, call your bank first.",
    sources: "Sources",
    because: "Because this leaked: ",
    share_q: "Affected by the {name} breach? What to do first ({country}):",
    share_exposed: "Exposed: {list}.",
    share_link: "Full plan, free, no sign-up: {url}"
  },

  ui: {
    start_here: "Start here",
    copy_plan: "Copy the whole plan as text",
    send_plan: "Send this plan",
    sent: "Sent",
    copied_message: "Copied: message and link",
    use_whatsapp: "Use the WhatsApp link",
    whatsapp: "WhatsApp",
    copy: "Copy",
    copied: "Copied",
    copy_fail: "Select and copy by hand",
    tick_note: "Everything below is the full plan. Tick steps off as you go; this page remembers them on this device. Send this plan shares the first steps and a link to this page, with the country already chosen.",
    language: "Language"
  },

  page: {
    nav_incidents: "Incidents",
    nav_any: "Any other breach",
    nav_about: "About and corrections",
    footer: "General guidance, not legal advice. If money has already moved, call your bank first. Country channels are re-checked quarterly; the date on each page says when.",
    footer_feed: "RSS feed of incidents",
    footer_data: "Open dataset (JSON)",
    footer_any: "Build a plan for any breach",
    footer_about: "About, corrections and privacy",
    title_q: "Affected by the {name} breach? Here's your plan",
    updated: "updated",
    what_happened: "What happened",
    how_many: "How many people",
    services: "Services affected",
    ai: "AI involvement",
    tool_named: "Tool named",
    another_country: "Another country",
    confirmed_by: "Confirmed by the organisation",
    customer_notices: "Customer notices",
    told_people: "What {name} has told people:",
    what_exposed: "What was exposed",
    not_exposed: "Said NOT to be exposed",
    basis: "Where this list comes from",
    where_live: "Where do you live?",
    where_live_p: "Where do you live? The steps, phone numbers and regulators change with the answer.",
    your_plan: "Your plan",
    check_h: "Got a message about this? Check it here",
    check_p: "Paste the email or text you received. We compare the links and addresses in it with {name}'s real domains and look for the moves scammers make. Nothing you paste leaves your browser.",
    check_placeholder: "Paste the message here, including the sender address and any links.",
    check_btn: "Check this message",
    sources: "Sources",
    official_channels: "Official channels for updates:",
    // any page
    any_eyebrow: "Any breach, listed here or not",
    any_h1: "Build your plan from what you know was exposed",
    any_lede: "Use the organisation's notice if you have one; it should say which kinds of data were involved. Tick those, choose your country, and you get the same plan and notice check as the listed incidents.",
    any_org_ph: "e.g. Acme Telecom",
    any_domain_ph: "e.g. acme.co.ke",
    any_domain_hint: "Used to check messages: a genuine notice comes from this domain. Separate several with commas.",
    any_legend: "What was exposed? Tick everything the notice mentions.",
    g_contact: "Contact details", g_identity: "Identity", g_money: "Money", g_logins: "Logins", g_other: "Other",
    any_untick: "Leave everything unticked if the organisation hasn't said yet; you'll get the \"nothing disclosed\" baseline.",
    any_plan_default: "Your plan",
    any_p: "Tick what the notice says was exposed, say where you live, and you get the same plan and the same notice check as the incidents in the record.",
    any_org: "Who was breached?",
    any_domain: "Their real website",
    any_sector: "What kind of organisation",
    any_what: "What does the notice say was exposed?",
    any_build: "Build my plan",
    any_plan_title: "Your plan for the {name} breach",
    any_check_h: "Got a message about it? Check it here",
    any_check_p: "Paste the email or text you received. We compare the links and addresses in it with the website you entered above and look for the moves scammers make. Nothing you paste leaves your browser."
  }
};

const SW = {
  code: "sw",
  and: "na",
  months: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"],

  WHEN_LABEL: { today: "Leo", this_week: "Wiki hii", ongoing: "Kwa siku 90 zijazo" },

  STATUS_LABEL: {
    confirmed: "Imethibitishwa",
    reported: "Imeripotiwa, bado haijathibitishwa na shirika",
    claimed: "Madai tu. Hayajathibitishwa",
    disputed: "Shirika linapinga"
  },
  STATUS_EXPLAIN: {
    confirmed: "Shirika lenyewe, msimamizi (regulator), hati ya mahakama au tangazo la serikali linathibitisha tukio hili.",
    reported: "Vyombo vya habari vinavyoaminika vinaliripoti vikinukuu maafisa, lakini shirika bado halijalithibitisha kwa taarifa yake lenyewe.",
    claimed: "Hili linatoka kwa kundi la wahalifu au mitandao ya kijamii pekee. Linaweza kuwa la uongo, limetiwa chumvi, au ni tukio la zamani lililorudiwa.",
    disputed: "Shirika linasema hili halikutokea kama inavyoelezwa."
  },
  adhoc_status_label: "Imejengwa kutokana na majibu yako",
  adhoc_status_explain: "Ulituambia kilichovuja; hakuna hapa kilichokaguliwa dhidi ya rekodi.",

  DATA_TYPE_LABEL: {
    name: "Jina",
    email: "Barua pepe",
    phone: "Namba ya simu",
    postal_address: "Anwani ya nyumbani au ya posta",
    date_of_birth: "Tarehe ya kuzaliwa",
    national_id: "Namba ya kitambulisho cha taifa",
    passport: "Namba ya pasipoti",
    passport_partial: "Sehemu ya namba ya pasipoti",
    drivers_license: "Maelezo ya leseni ya udereva",
    tax_id: "Namba ya mlipa kodi (KRA PIN)",
    bank_account: "Maelezo ya akaunti ya benki (namba ya akaunti, tawi)",
    payment_card_partial: "Sehemu ya namba ya kadi ya malipo",
    payment_card_full: "Namba kamili ya kadi ya malipo",
    password_hashed: "Nenosiri (lililofichwa/hashed)",
    password_plaintext: "Nenosiri (linalosomeka)",
    security_qna: "Maswali na majibu ya usalama",
    account_number: "Namba ya akaunti ya mteja",
    loyalty_number: "Namba ya kadi ya uaminifu (loyalty)",
    customer_number: "Namba ya mteja",
    health_records: "Rekodi za afya au matibabu",
    insurance_details: "Maelezo ya bima",
    employment_details: "Maelezo ya ajira",
    travel_booking: "Maelezo ya nafasi ya safari",
    financial_transactions: "Data ya miamala au taarifa za akaunti",
    kyc_documents: "Hati za utambulisho zilizopakiwa kwa uthibitisho (KYC)",
    email_contents: "Yaliyomo kwenye barua pepe",
    internal_credentials: "Vitambulisho vya kuingia vya wafanyakazi",
    gift_voucher: "Maelezo ya vocha za zawadi",
    purchase_history: "Historia ya manunuzi",
    ip_or_device: "Anwani ya IP au maelezo ya kifaa",
    other: "Data nyingine (angalia maelezo)",
    not_disclosed: "Bado haijatangazwa",
    none_confirmed: "Hakuna data binafsi iliyothibitishwa kuvuja"
  },
  NOT_EXPOSED_LABEL: {
    password_plaintext: "Manenosiri",
    password_hashed: "Manenosiri",
    payment_card_full: "Namba za kadi za malipo",
    payment_card_partial: "Namba za kadi za malipo",
    passport: "Namba za pasipoti",
    bank_account: "Maelezo ya akaunti ya benki",
    national_id: "Namba au hati za utambulisho",
    postal_address: "Anwani za nyumbani",
    purchase_history: "Historia ya manunuzi au miamala"
  },
  CHANNEL_WORDING: {
    email: "kwa barua pepe",
    sms: "kwa ujumbe wa simu (SMS)",
    letter: "kwa posta",
    app: "kupitia programu yake",
    website: "kwa ilani kwenye tovuti yake",
    government_mailbox: "kupitia sanduku la barua la kidijitali la serikali",
    press: "kupitia taarifa kwa vyombo vya habari"
  },
  EXPOSURE_BASIS_WORDING: {
    victim_statement: "taarifa ya shirika lenyewe",
    victim_statement_via_press: "taarifa ya shirika, kama ilivyonukuliwa na vyombo vya habari",
    regulator: "msimamizi (regulator)",
    media_citing_victim: "ripoti za vyombo vya habari zinazonukuu shirika",
    threat_actor_claim: "madai ya kundi la wahalifu, ambayo hayajathibitishwa",
    not_disclosed: "hakuna bado; shirika halijasema data gani ilihusika"
  },
  SECTOR_LABEL: {
    finance: "Benki / huduma za kifedha", crypto: "Soko la sarafu za kidijitali", telecom: "Mawasiliano ya simu", healthcare: "Huduma za afya",
    government: "Serikali", education: "Chuo kikuu / shule", retail: "Duka la rejareja", transport: "Usafiri",
    insurance: "Bima", postal: "Huduma za posta", technology: "Kampuni ya teknolojia", energy: "Nishati", media: "Vyombo vya habari", other: "Shirika"
  },
  COUNTRY_NAME: {
    US: "Marekani", GB: "Uingereza", KE: "Kenya", KR: "Korea Kusini", FR: "Ufaransa", BE: "Ubelgiji", PT: "Ureno",
    NL: "Uholanzi", LU: "Luxembourg", AU: "Australia", NZ: "New Zealand", CA: "Kanada", ES: "Uhispania", DE: "Ujerumani", CY: "Saiprasi",
    JP: "Japani", IE: "Ayalandi", IN: "India", NG: "Nigeria", ZA: "Afrika Kusini", SG: "Singapore", CH: "Uswisi", IT: "Italia",
    BD: "Bangladesh", FI: "Ufini", DK: "Denmark", ZZ: "Kimataifa"
  },
  AI_LABEL: { confirmed: "imethibitishwa", suspected: "inashukiwa", not_stated: "haijasemwa", denied: "imekanushwa" },

  notice: {
    yes: "Ndiyo{how}{when}.",
    how: ", {list}",
    when: ", kuanzia {date}",
    planned: "Imepangwa; shirika linasema litawajulisha wote walioathirika.",
    no: "Hakuna iliyotolewa.",
    not_applicable: "Haihusiki; hakuna data ya wateja inayoripotiwa kuhusika.",
    unknown: "Bado haijulikani."
  },
  affected: { approx: "takriban watu {n}", up_to: "hadi watu {n}", records: "rekodi {n} (idadi ya watu haijathibitishwa)", exact: "watu {n}" },

  caveats: {
    not_named: "Mashirika yaliyoathiriwa katika tukio hili hayajatajwa, kwa hivyo hakuna hatua mahususi kwa mteja. Lichukulie kama muktadha: zana zile zile zinatumika dhidi ya waathiriwa waliotajwa kwenye tovuti hii.",
    adhoc: "Mpango huu umejengwa kutokana na uliyoyatia alama, si kutoka rekodi iliyothibitishwa. Angalia taarifa ya shirika lenyewe kwa orodha kamili ya kilichovuja, kisha urekebishe.",
    claimed: "Tukio hili HALIJATHIBITISHWA. Linatoka kwa kundi la wahalifu au mitandao ya kijamii pekee. Fanya hatua zisizo na gharama na zinazoweza kurudishwa (angalia taarifa yako, fuatilia akaunti zako); usilipie chochote wala kubadilisha hati kwa sababu yake.",
    reported: "Vyombo vya habari vinavyoaminika vinaripoti tukio hili, lakini shirika bado halijalithibitisha kwa taarifa yake lenyewe. Maelezo, hasa kilichovuja, yanaweza kubadilika.",
    threat_actor_claim: "Orodha ya data iliyovuja hapa chini inatoka kwa madai ya washambuliaji wenyewe na kile waandishi wa habari wanasema waliona kwenye sampuli zilizovuja, si kutoka kwa shirika. Ichukulie kama hali mbaya zaidi ya kujiandaa nayo: fanya hatua zisizo na gharama sasa, na subiri kwa zile za kulipia au zisizoweza kurudishwa hadi shirika au msimamizi aseme kilichochukuliwa.",
    fallback: "Hakuna mwongozo wa nchi kwa {country} bado, kwa hivyo hatua hizi ni za jumla. Bado ni hatua sahihi; hazitaji tu namba ya simu ya kuripoti ulaghai, msimamizi au ofisi ya rekodi za mikopo ya kwenu.",
    none_confirmed: "Shirika linasema hakuna data binafsi iliyothibitishwa kuvuja. Hatari iliyobaki ni utapeli unaotumia habari hii. Hatua zilizo hapa chini ni toleo jepesi.",
    funds_not_affected: "Shirika linasema fedha za wateja hazikuathirika.",
    not_disclosed: "Shirika bado halijasema data gani ilihusika. Rudi tena baadaye; mpango huu utabadilika litakaposema.",
    steps_untranslated: "Mwongozo wa nchi kwa {country} bado haujatafsiriwa, kwa hivyo hatua zenyewe ziko kwa Kiingereza."
  },

  verify: {
    genuine_from: "Ujumbe halisi kutoka {name} unatoka kwa anwani inayoishia na {addresses}, na viungo vyake vinaelekea {domains}. Angalia anwani halisi, si jina linaloonyeshwa; anwani za kuiga hubadilisha herufi moja au kuongeza neno.",
    contacting: "{name} limesema linawasiliana na watu {channels}. Taarifa inayofika kwa njia nyingine inastahili shaka zaidi.",
    tip_asks: "Taarifa halisi inakuambia kilichotokea. Haiombi PIN, nenosiri, namba ya siri ya muda (OTP) au namba kamili ya kadi, na haikuhitaji uingie kupitia kiungo kilicho kwenye ujumbe.",
    tip_phone: "Ikitoa namba ya simu, usiitumie. Tafuta namba kwenye tovuti ya shirika au nyuma ya kadi yako na upige hiyo.",
    tip_details: "Matapeli hunukuu maelezo halisi kutoka kwenye uvujaji ili waaminike. Kujua jina lako au namba ya nafasi yako hakuthibitishi chochote.",
    paste_first: "Bandika ujumbe kwanza.",
    headline_scam: "Huu una alama za utapeli. Usibonyeze, usijibu wala usipige namba iliyomo.",
    headline_ok: "Hakuna kosa lililopatikana. Unatumia anwani halisi ya shirika na hauombi chochote cha kutiliwa shaka. Hata hivyo, nenda kwenye tovuti rasmi badala ya kubonyeza, iwe mazoea.",
    headline_unclear: "Haiwezekani kujua kutokana na maandishi pekee. Uchukulie kuwa haujathibitishwa: nenda moja kwa moja kwenye tovuti rasmi au programu ya shirika na utafute taarifa hiyo huko.",
    caveat: "Huu ni ukaguzi wa maandishi, si uthibitisho. Matapeli wanaweza kunakili taarifa halisi neno kwa neno; jaribio pekee la kuaminika ni kulifikia shirika kupitia tovuti au programu yake lenyewe.",
    domain_real: "{host} ni mojawapo ya anwani halisi za {name}.",
    domain_shortener: "{host} ni kifupisho cha kiungo, kwa hivyo huwezi kuona kinakoelekea. Taarifa halisi mara chache hutumia vifupisho.",
    domain_lookalike: "{host} inafanana na anwani ya {name} lakini si yake. Anwani za kuiga ndiyo mbinu ya kawaida ya utapeli wa phishing.",
    domain_unknown: "{host} haipo kwenye orodha ya anwani rasmi za shirika. Ilinganishe na tovuti ya kampuni kabla ya kuiamini.",
    no_domain: "Hakuna anwani ya tovuti au ya barua pepe iliyopatikana kwenye maandishi, kwa hivyo mtumaji hawezi kukaguliwa. Ikiwa ni SMS au simu, hiyo yenyewe ni sababu ya kwenda kwenye tovuti rasmi.",
    red_secret: "Unaomba PIN, nenosiri, namba ya siri ya muda (OTP) au namba ya usalama ya kadi. Hakuna taarifa halisi inayofanya hivyo.",
    red_confirm_details: "Unakuomba uthibitishe au uandike upya maelezo ya benki, kadi au akaunti.",
    red_deadline: "Unakuwekea muda wa saa chache tu. Shinikizo ndiyo alama.",
    red_suspension: "Unatishia kusimamisha au kufunga akaunti ili ufanye haraka.",
    red_safe_account: "Unazungumzia kuhamisha pesa kwenda 'akaunti salama'. Benki hazifanyi hivi kamwe.",
    red_giftcard_crypto: "Unataja kadi za zawadi au sarafu za kidijitali kama njia ya kulipa au 'kulinda' pesa.",
    red_isolation: "Unakuambia usizungumze na benki yako, polisi au familia. Kukutenga ni mbinu ya utapeli.",
    red_attachment: "Una au unaelekeza kwenye kiambatisho cha programu au faili lililobanwa.",
    red_remote_access: "Unakuomba usakinishe programu ya kudhibiti kifaa kwa mbali au programu kutoka kwenye kiungo.",
    red_compensation: "Unatoa fidia au marejesho kupitia kiungo au fomu. Taarifa za uvujaji hazilipi kwa njia hii.",
    red_call_number: "Unakupa namba mpya ya simu ya kupiga. Tumia ile iliyo kwenye tovuti ya shirika badala yake.",
    amber_urgency: "Lugha ya haraka-haraka.",
    amber_generic: "Salamu ya jumla badala ya jina lako, ilhali shirika linajua jina lako.",
    amber_login_link: "Unakusukuma uingie kupitia kiungo kilicho kwenye ujumbe.",
    amber_unusual: "Madai ya 'shughuli isiyo ya kawaida', ya kawaida katika phishing.",
    amber_messenger: "Unahamishia mazungumzo WhatsApp au Telegram.",
    green_never_ask: "Unasema shirika halitawahi kuomba PIN, nenosiri au maelezo ya kadi yako.",
    green_no_action: "Unasema huhitaji kufanya chochote.",
    green_regulator: "Unataja msimamizi wa ulinzi wa data ulioripotiwa kwake.",
    green_login_app: "Unakuambia uingie kupitia programu au tovuti badala ya kiungo.",
    green_reported: "Unasema tukio limeripotiwa kwa mamlaka."
  },

  text: {
    what_to_do: "{name}: cha kufanya",
    first_reported: "iliripotiwa kwanza",
    what_exposed: "Kilichovuja",
    not_exposed: "Imesemwa HAKIKUVUJA",
    customer_notices: "Taarifa kwa wateja",
    basis: "Orodha ya kilichovuja inatoka wapi",
    note: "Kumbuka",
    what_to_say: "Cha kusema",
    scams: "Utapeli utakavyoonekana",
    report_to: "Pa kuripoti ({country})",
    verified: "Njia za mawasiliano za nchi zilithibitishwa mwisho {date}.",
    footer: "Mwongozo wa jumla, si ushauri wa kisheria. Ikiwa pesa tayari zimehamishwa, piga simu benki yako kwanza.",
    sources: "Vyanzo",
    because: "Kwa sababu hiki kilivuja: ",
    share_q: "Umeathiriwa na uvujaji wa data wa {name}? Cha kufanya kwanza ({country}):",
    share_exposed: "Kilichovuja: {list}.",
    share_link: "Mpango kamili, bure, bila kujisajili: {url}"
  },

  ui: {
    start_here: "Anza hapa",
    copy_plan: "Nakili mpango mzima kama maandishi",
    send_plan: "Tuma mpango huu",
    sent: "Umetumwa",
    copied_message: "Imenakiliwa: ujumbe na kiungo",
    use_whatsapp: "Tumia kiungo cha WhatsApp",
    whatsapp: "WhatsApp",
    copy: "Nakili",
    copied: "Imenakiliwa",
    copy_fail: "Chagua na unakili kwa mkono",
    tick_note: "Yote yaliyo hapa chini ni mpango kamili. Weka alama hatua unapozimaliza; ukurasa huu unazikumbuka kwenye kifaa hiki. Tuma mpango huu hushiriki hatua za kwanza na kiungo cha ukurasa huu, nchi ikiwa tayari imechaguliwa.",
    language: "Lugha"
  },

  page: {
    nav_incidents: "Matukio",
    nav_any: "Uvujaji mwingine wowote",
    nav_about: "Kuhusu na masahihisho",
    footer: "Mwongozo wa jumla, si ushauri wa kisheria. Ikiwa pesa tayari zimehamishwa, piga simu benki yako kwanza. Njia za mawasiliano za nchi hukaguliwa kila robo mwaka; tarehe kwenye kila ukurasa inaonyesha lini.",
    footer_feed: "Mlisho wa RSS wa matukio",
    footer_data: "Data wazi (JSON)",
    footer_any: "Jenga mpango kwa uvujaji wowote",
    footer_about: "Kuhusu, masahihisho na faragha",
    title_q: "Umeathiriwa na uvujaji wa data wa {name}? Huu hapa mpango wako",
    updated: "imesasishwa",
    what_happened: "Kilichotokea",
    how_many: "Watu wangapi",
    services: "Huduma zilizoathirika",
    ai: "Ushiriki wa AI",
    tool_named: "Zana iliyotajwa",
    another_country: "Nchi nyingine",
    confirmed_by: "Imethibitishwa na shirika tarehe",
    customer_notices: "Taarifa kwa wateja",
    told_people: "Ambacho {name} limewaambia watu:",
    what_exposed: "Kilichovuja",
    not_exposed: "Imesemwa HAKIKUVUJA",
    basis: "Orodha hii inatoka wapi",
    where_live: "Unaishi wapi?",
    where_live_p: "Unaishi wapi? Hatua, namba za simu na wasimamizi hubadilika kulingana na jibu.",
    your_plan: "Mpango wako",
    check_h: "Umepata ujumbe kuhusu hili? Uangalie hapa",
    check_p: "Bandika barua pepe au ujumbe uliopokea. Tunalinganisha viungo na anwani zilizomo na anwani halisi za {name} na kutafuta mbinu za matapeli. Hakuna unachobandika kinachotoka kwenye kivinjari chako.",
    check_placeholder: "Bandika ujumbe hapa, pamoja na anwani ya mtumaji na viungo vyovyote.",
    check_btn: "Angalia ujumbe huu",
    sources: "Vyanzo",
    official_channels: "Njia rasmi za taarifa mpya:",
    any_eyebrow: "Uvujaji wowote, uwe umeorodheshwa hapa au la",
    any_h1: "Jenga mpango wako kutokana na unachojua kilivuja",
    any_lede: "Tumia taarifa ya shirika ikiwa unayo; inapaswa kusema ni aina gani za data zilihusika. Tia alama hizo, chagua nchi yako, na utapata mpango ule ule na ukaguzi ule ule wa ujumbe kama matukio yaliyoorodheshwa.",
    any_org_ph: "mfano: Acme Telecom",
    any_domain_ph: "mfano: acme.co.ke",
    any_domain_hint: "Hutumika kukagua jumbe: taarifa halisi hutoka kwenye anwani hii. Tenganisha kadhaa kwa koma.",
    any_legend: "Nini kilivuja? Tia alama kila kitu taarifa inachotaja.",
    g_contact: "Maelezo ya mawasiliano", g_identity: "Utambulisho", g_money: "Pesa", g_logins: "Kuingia (logins)", g_other: "Mengineyo",
    any_untick: "Acha bila alama yoyote ikiwa shirika bado halijasema; utapata mpango wa msingi wa \"hakuna kilichotangazwa\".",
    any_plan_default: "Mpango wako",
    any_p: "Tia alama kile taarifa inasema kilivuja, sema unakoishi, na utapata mpango ule ule na ukaguzi ule ule wa ujumbe kama matukio yaliyo kwenye rekodi.",
    any_org: "Nani alivujishwa?",
    any_domain: "Tovuti yao halisi",
    any_sector: "Ni shirika la aina gani",
    any_what: "Taarifa inasema nini kilivuja?",
    any_build: "Jenga mpango wangu",
    any_plan_title: "Mpango wako kwa uvujaji wa data wa {name}",
    any_check_h: "Umepata ujumbe kuuhusu? Uangalie hapa",
    any_check_p: "Bandika barua pepe au ujumbe uliopokea. Tunalinganisha viungo na anwani zilizomo na tovuti uliyoandika hapo juu na kutafuta mbinu za matapeli. Hakuna unachobandika kinachotoka kwenye kivinjari chako."
  }
};

const TABLES = { en: EN, sw: SW };

function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object" && !Array.isArray(base[k]) ? { ...base[k], ...v } : v;
  }
  return out;
}

const cache = {};
/** All strings for a language, English filling any gap. Unknown codes fall back to English. */
export function strings(lang) {
  const code = TABLES[lang] ? lang : "en";
  if (!cache[code]) cache[code] = code === "en" ? EN : merge(EN, TABLES[code]);
  return cache[code];
}

/** "{name} said {x}" style substitution. */
export function fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""));
}

export function normalizeLang(lang) {
  return TABLES[lang] ? lang : "en";
}
