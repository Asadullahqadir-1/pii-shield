import { NAMES } from "./names.js";

// The same rules as shield.py. cases.json and suggestions.json are run against both, so they cannot drift apart.

const W = "[\\p{L}\\p{N}_]"; // JavaScript's \w and \b only understand English letters
const START = `(?<!${W})`, END = `(?!${W})`;
// Text copied from Word and websites has special spaces and long dashes
const G = "[ \\u00a0\\u2007\\u2009\\u202f\\-\\u2010-\\u2015\\u2212]";
const GAPS = new RegExp(`[.()]|${G}`, "u");

/** Writes Arabic, Urdu and Hindi digits as 0 to 9. */
function plain(text) {
  return text.replace(/\p{Nd}/gu, c => {
    const code = c.codePointAt(0);
    const zero = [0x30, 0x660, 0x6f0, 0x966].find(z => code >= z && code < z + 10);
    return zero === undefined ? "?" : code - zero;
  });
}

const digits = text => plain(text).replace(/[^0-9]/g, "");

export function luhn(text) {
  const d = [...digits(text)].map(Number).reverse();
  return d.length >= 13 && d.length <= 19 &&
    d.reduce((sum, n, i) => sum + (i % 2 === 0 ? n : n > 4 ? n * 2 - 9 : n * 2), 0) % 10 === 0;
}

const isCard = text => /^[2-6]/.test(digits(text)) && luhn(text);

export function iban(text) {
  const code = text.replace(/[^A-Za-z0-9]/g, "");
  if (code.length < 15 || code.length > 34) return false;
  const number = [...code.slice(4) + code.slice(0, 4)].map(c => parseInt(c, 36)).join("");
  return [...number].reduce((rest, c) => (rest * 10 + Number(c)) % 97, 0) === 1;
}

function isIp(text, before) {
  return text.split(".").every(part => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255) &&
    !/(?:^|[^a-z])(?:version|ver|release|v)[.:]? *$/i.test(before);
}

function isIpv6(text) {
  const halves = text.split("::"), groups = text.split(":").filter(Boolean);
  return /[0-9]/.test(text) && !text.includes(":::") && (halves.length === 2 ? groups.length >= 2 && groups.length <= 7
    : halves.length === 1 && groups.length === 8 && text.split(":").length === 8);
}

const LINK = /https?:\/\/[^\s]*$/i, PHONE_LINK = /(?:wa\.me\/|phone=|tel:)\+?$/i;
const OTHER_NUMBER = /(?:^|[^a-z])(?:timestamp|order|invoice|tracking|isbn)(?: *(?:number|no\.?|id|is))? *[:#]? *$/i;
const MONEY_BEFORE = /(?:(?:^|[^a-z])(?:rs\.?|pkr|usd|inr|eur|gbp|aed|sar)|[$€£₹]) *$/i;
const MONEY_AFTER = /^ *(?:rupees|dollars|euros|pounds|pkr|usd|inr|eur|gbp|aed|sar|روپے|\/-)/i;
const PHONE_WORD = /(?:(?:^|[^a-z])(?:call|phone|tel|telephone|mobile|mob|cell|whatsapp|fax)|فون|موبائل|واٹس ایپ)(?: *(?:me|us|no\.?|number|نمبر))?(?: *(?:on|at|is))?[ :.#]*$/i;

const notMoney = (text, before) => !MONEY_BEFORE.test(before);

const isLongId = (text, before) => // a CNIC without dashes
  /^[1-7]/.test(plain(text)) && !LINK.test(before) && !OTHER_NUMBER.test(before) && !MONEY_BEFORE.test(before);

function isPhone(text, before, after) {
  const number = plain(text), count = digits(text).length;
  const groups = number.split(/[^0-9]+/).filter(Boolean).map(g => g.length);
  if (number.includes("?") || number.split("(").length !== number.split(")").length) return false;
  if (/^(?:(?:19|20)[0-9]{2}[^0-9](?:0?[1-9]|1[0-2])[^0-9](?:[0-2]?[0-9]|3[01])|[0-9]{1,2}[^0-9][0-9]{1,2}[^0-9](?:19|20)[0-9]{2})(?![0-9])/.test(number)) return false; // a date
  if (number.startsWith("+")) return count >= 8 && count <= 15;
  if (/^00[1-9]/.test(number)) return count >= 10 && count <= 17;
  if (/^\(?0/.test(number)) return count >= 9 && count <= (groups.length === 1 ? 15 : 12) && !/^0\.\d+$/.test(number) && !/\d-$/.test(plain(before));
  if (count < 7 || count > 15) return false;
  // Another number that happens to stand in front of a phone number: "ext 88213 0300 1234567"
  if (/[^0-9]0\d{2,3}[^0-9]?\d{6}/u.test(plain(number + after))) return false;
  if (PHONE_LINK.test(before)) return true;
  // Without + or 0 at the start, it could be any number, so look at what is around it
  if (/\d\.$/.test(plain(before)) || new RegExp(`[\\p{L}\\p{N}]${G}$`, "u").test(before) && !/ $/.test(before)) return false;
  if (LINK.test(before) || OTHER_NUMBER.test(before) || MONEY_BEFORE.test(before) || MONEY_AFTER.test(after)) return false;
  if (PHONE_WORD.test(before)) return Math.max(...groups) >= 3;
  if (count < 9) return false;
  if (groups.length === 1) return true;
  // Part of a longer row of numbers
  if (new RegExp(`\\p{Nd}${G}$`, "u").test(before) || new RegExp(`^${G}\\p{Nd}`, "u").test(after)) return false;
  if (groups.length === 2 && groups[0] === 5 && groups[1] === 5) return /^[6-9]/.test(number); // Indian mobiles
  const years = number.split(/[^0-9]+/).every(g => /^(?:19|20)\d{2}$/.test(g));
  // When in doubt it is hidden, because a wrong label is easy to undo and a leaked number is not
  return groups.length <= 4 && Math.min(...groups) >= 2 && Math.max(...groups) >= 3 && groups.some(n => n !== 5) && !years;
}

/** "car" also as "Car" and "CAR", inside a pattern where other capital letters matter. */
function anyCase(word) {
  return [...word].map(c => /[a-z]/.test(c) ? `[${c.toUpperCase()}${c}]` : c).join("");
}

// Order matters: the most specific patterns come first. Lengths are limited to keep strange texts fast.
// The part called "pre" is needed for the match, but stays visible.
const EMAIL = ["EMAIL", `${START}[\\p{L}\\p{N}_][\\p{L}\\p{N}_.+'’\\-]{0,63}@[\\p{L}\\p{N}_\\-]{1,63}(?:\\.[\\p{L}\\p{N}_\\-]{1,63}){1,8}${END}`];
const V = "[^\\s\"'“”<>\\ue000]"; // anything that can be in a password. \ue000 marks what is hidden already.
const SECRETS = [
  ["SECRET", `-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\\s\\S]{1,10000}?-----END [A-Z ]{0,30}PRIVATE KEY-----`],
  // Keys that well-known services start in a fixed way
  ["SECRET", `${START}(?:sk-[A-Za-z0-9_\\-]{16,200}|[sr]k_(?:live|test)_[A-Za-z0-9]{10,200}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255}|glpat-[A-Za-z0-9_\\-]{16,200}|hf_[A-Za-z0-9]{20,200}|AIza[A-Za-z0-9_\\-]{30,60}|xox[abprs]-[A-Za-z0-9\\-]{10,250}|eyJ[A-Za-z0-9_\\-]{10,4000}\\.[A-Za-z0-9_\\-]{10,4000}\\.[A-Za-z0-9_\\-]{10,4000})${END}`],
  ["SECRET", `(?<pre>://[^\\s:/@\\ue000]{1,100}:)[^\\s@/\\ue000]{1,200}(?=@)`], // https://user:password@example.com
  ["SECRET", `(?<pre>(?<![\\p{L}\\p{N}])(?:password|passcode|passwd|pwd|(?:api|secret|access)[ _\\-]?key|(?:access|auth)[ _\\-]?token|client[ _\\-]?secret|token|pin|otp|پاس ورڈ) {0,3}[:=] {0,3}["'“]?)${V}{3,200}(?<![.,;)])`, null, "giu"],
  // Without a colon, only something with a digit in it, so that "password is wrong" stays
  ["SECRET", `(?<pre>(?<![\\p{L}\\p{N}])(?:password|passcode|pin|otp|(?:verification|security) code|پاس ورڈ)(?: (?:is|was))? {1,3}["'“]?)(?=${V}{0,60}[0-9])${V}{4,200}(?<![.,;)])`, null, "giu"],
];
const MONTH = "(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}|جنوری|فروری|مارچ|اپریل|مئی|جون|جولائی|اگست|ستمبر|اکتوبر|نومبر|دسمبر)";
const PLATE_WORD = ["vehicle", "car", "plate", "registration", "bike", "motorcycle"].map(anyCase).join("|");
const PATTERNS = [
  ["DOB", `(?<pre>${START}(?:date of birth|birth ?date|birthday|d\\.?o\\.?b\\.?|born|تاریخ پیدائش)[^\\n0-9]{0,15}?)${START}(?:\\p{Nd}{4}(?:[/.]|${G})\\p{Nd}{1,2}(?:[/.]|${G})\\p{Nd}{1,2}|\\p{Nd}{1,2}(?:[/.]|${G})\\p{Nd}{1,2}(?:[/.]|${G})(?:\\p{Nd}{4}|\\p{Nd}{2})|\\p{Nd}{1,2}(?:st|nd|rd|th)?${G}?${MONTH}(?:,| |-){0,2}\\p{Nd}{2,4}|${MONTH} \\p{Nd}{1,2}(?:st|nd|rd|th)?,? \\p{Nd}{4})${END}`, null, "giu"],
  ["TAX", `(?<pre>${START}(?:ntn|strn|tin|tax (?:number|no|id))[^\\n0-9]{0,12}?)${START}[A-Z]?\\p{Nd}(?:${G}?\\p{Nd}){5,14}${END}`, notMoney, "giu"],
  ["PLATE", `(?<pre>${START}(?:${PLATE_WORD}|گاڑی)[^\\n0-9]{0,20}?)${START}(?!(?:PKR|USD|INR|EUR|GBP|AED|SAR|RS)[ -]?[0-9])(?:[A-Z]{2,4}[ -]?[0-9]{2}[ -][0-9]{3,4}|[A-Z]{2}[ -]?[0-9]{1,2}[ -]?[A-Z]{1,3}[ -]?[0-9]{4}|[A-Z]{2}[0-9]{2} ?[A-Z]{3}|[A-Z]{2,4}[ -]?[0-9]{3,4})${END}`],
  ["IBAN", `${START}[A-Za-z]{2}[0-9]{2}(?:${G}{0,2}[A-Za-z0-9]{4}){2,7}(?:${G}{0,2}[A-Za-z0-9]{1,3})?${END}`, iban],
  ["CNIC", `${START}\\p{Nd}{5}${G}{1,2}\\p{Nd}{7}${G}{0,2}\\p{Nd}${END}`],
  ["CNIC", `${START}\\p{Nd}{12}${G}{0,2}\\p{Nd}${END}`, isLongId],
  ["ACCOUNT", `(?<pre>(?:account|acct|a\\/c|اکاؤنٹ)[^\\n0-9]{0,20}?)${START}\\p{Nd}(?:${G}?\\p{Nd}){7,19}${END}`, notMoney, "giu"],
  ["CARD", `${START}\\p{Nd}(?:${G}{0,2}\\p{Nd}){12,18}${END}`, isCard],
  ["PASSPORT", `${START}[A-Z]{2}[0-9]{7}${END}`], // no space allowed, or "RS 2500000" would match
  ["PASSPORT", `(?<pre>(?:passport(?![a-z])|پاسپورٹ)[^\\n0-9]{0,20}?)${START}(?!no[^a-z]|rs[^a-z])[A-Za-z]{0,2}${G}?[0-9]{7,9}${END}`, notMoney, "giu"],
  ["IP", `${START}[0-9]{1,3}(?:\\.[0-9]{1,3}){3}${END}`, isIp],
  ["IP", `(?<![\\p{L}\\p{N}_:])(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}(?![\\p{L}\\p{N}_:])`, isIpv6],
  ["PHONE", `${START}\\+?\\(?\\p{Nd}(?:(?:[.()]|${G}){0,3}\\p{Nd}){6,16}${END}`, isPhone],
];

/** Yields [start, end] of every match. If a match is too long, it is also tried without its last groups. */
function* find(text, pattern, valid, flags) {
  const search = new RegExp(pattern, flags);
  for (let m; (m = search.exec(text));) {
    const start = m.index + (m.groups?.pre?.length ?? 0);
    const before = text.slice(Math.max(0, start - 200), start);
    let end = m.index + m[0].length;
    while (valid && end > start && !valid(text.slice(start, end), before, [...text.slice(end, end + 24)].slice(0, 12).join(""))) {
      do end--; while (end > start && !GAPS.test(text[end]));
      while (end > start && GAPS.test(text[end - 1])) end--;
    }
    if (end > start) yield [start, end];
    search.lastIndex = end > start ? end : m.index + (text.codePointAt(m.index) > 0xffff ? 2 : 1);
  }
}

// An AI sometimes changes a label a little: [email_1], [EMAIL 1], \[EMAIL\_1\] or EMAIL_1
const LABEL = new RegExp(`\\\\?\\[ *([A-Za-z]+)(?: |\\\\?[_-])? *(\\p{Nd}+) *\\\\?\\]|${START}([A-Z]+)\\\\?_([0-9]+)${END}`, "gu");
const labelOf = m => `[${(m[1] ?? m[3]).toUpperCase()}_${Number(plain(m[2] ?? m[4]))}]`;

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The ends must be whole words, so that hiding "Ali" leaves "Alison" alone
const whole = phrase => (/^[\p{L}\p{N}_]/u.test(phrase) ? START : "") + phrase.split(/\s+/).map(escape).join("\\s+") + (/[\p{L}\p{N}_]$/u.test(phrase) ? END : "");
const anyOf = (kind, phrases) => phrases.length ? [[kind, `(?:${phrases.map(whole).join("|")})`, null, "giu"]] : [];

/** Returns { text, table }. `words` are names to hide, `phrases` are [kind, text] pairs to hide,
    and `keep` holds values to leave visible. */
export function mask(text, { words = [], phrases = [], keep = new Set() } = {}) {
  const longestFirst = list => list.map(w => w.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  const chosen = hasAt => [...new Set(phrases.map(([kind]) => kind))].flatMap(kind =>
    anyOf(kind, longestFirst(phrases.filter(p => p[0] === kind && p[1].includes("@") === hasAt).map(p => p[1]))));
  const rules = [...SECRETS, ...chosen(true), EMAIL, ...chosen(false), ...anyOf("NAME", longestFirst(words)), ...PATTERNS];
  const used = new Set([...text.matchAll(LABEL)].map(labelOf)); // labels that are already in the text
  const table = new Map(), labels = new Map(), next = {}, spans = [];
  let rest = text; // found details are blanked out here, so that no later rule finds them again
  for (const [kind, pattern, valid, flags = "gu"] of rules) {
    const found = [...find(rest, pattern, valid, flags)];
    let at = 0, left = "";
    for (const [start, end] of found) {
      left += rest.slice(at, start) + "\ue000".repeat(end - start);
      at = end;
      const value = text.slice(start, end);
      if (keep.has(value)) continue;
      if (!labels.has(value)) {
        let label;
        do label = `[${kind}_${next[kind] = (next[kind] ?? 0) + 1}]`; while (used.has(label));
        labels.set(value, label);
        table.set(label, value);
      }
      spans.push([start, end, labels.get(value)]);
    }
    rest = left + rest.slice(at);
  }
  let at = 0, result = "";
  for (const [start, end, label] of spans.sort((a, b) => a[0] - b[0])) {
    result += text.slice(at, start) + label;
    at = end;
  }
  return { text: result + text.slice(at), table };
}

/** Splits a text into plain strings and { label } objects for the labels in the table. */
export function split(text, table) {
  const parts = [];
  let at = 0;
  for (const m of text.matchAll(LABEL)) {
    const label = labelOf(m);
    if (!table.has(label)) continue;
    parts.push(text.slice(at, m.index), { label });
    at = m.index + m[0].length;
  }
  return [...parts, text.slice(at)].filter(part => part !== "");
}

export const restore = (text, table) => split(text, table).map(part => part.label ? table.get(part.label) : part).join("");

const NAME = /\p{Lu}(?:[\p{L}'’\-]+|\.)(?: (?:(?:bin|bint|ul|ur|al|de|van|von) )?\p{Lu}(?:[\p{L}'’\-]+|\.)){0,3}/uy;
const LEADS = [
  /(?<![\p{L}\p{N}_])(?:my name is|name *:|mr\.?|mrs\.?|ms\.?|miss|dr\.?|prof\.?|dear|[sdw]\/o)[ \t]+/giu,
  /(?<![\p{L}\p{N}_])(?:regards|sincerely|faithfully|truly|thanks|thank you|best wishes|cheers)[,.!]?[ \t]*\n\s*/giu,
];
const NOT_NAMES = new Set(("sir madam team support customer hiring manager friend friends all concern colleague colleagues student students "
  + "teacher doctor professor mr mrs ms miss dr prof hr human you the to it is not sent regards thanks").split(" "));

const KNOWN = new Set(NAMES.split(/\s+/).filter(Boolean));
const PARTICLES = new Set("bin bint ul ur al de van von".split(" "));
// Words that often have a capital letter next to a name, but are not part of it
const NOT_PART = new Set([...NOT_NAMES, ...("dear hi hello hey i he she we they my our your his her this that these those a an in on at by for from with and or "
  + "but if when where who what why how as so please call ask tell meet contact email mail text send give see let can will is are was were has have had do "
  + "did does yes no ok thank best kind today tomorrow yesterday monday tuesday wednesday thursday friday saturday sunday january february march april may "
  + "june july august september october november december cc bcc re fwd subject name phone cnic address").split(" ")]);
// "Iqbal Town" and "Ali Hospital" are places
const PLACES = new Set(("road street avenue lane town colony city district village bazaar bazar market mall plaza park garden gardens chowk hospital "
  + "clinic school college university academy institute library museum mosque masjid airport station stadium bank company ltd limited foundation trust "
  + "tower towers heights block sector phase house").split(" "));

/** Runs of words with capital letters that contain a common name. Common names are also found in small letters. */
function knownNames(text) {
  const runs = [];
  let end = -1;
  for (const m of text.matchAll(/(?<![\p{L}\p{N}_@.])\p{L}[\p{L}'’]*(?:-\p{L}[\p{L}'’]*)*(?![\p{N}_@])/gu)) {
    const low = m[0].toLowerCase().replace(/['’]s$/, "");
    const word = { at: m.index, text: m[0], low, known: KNOWN.has(low), joins: PARTICLES.has(low) };
    if (word.known || word.joins || /^\p{Lu}/u.test(m[0])) {
      if (runs.length && m.index === end + 1 && text[end] === " ") runs.at(-1).push(word); else runs.push([word]);
      end = m.index + m[0].length;
    }
  }
  const found = [];
  for (let run of runs) {
    if (!run.some(w => w.known) || run.some(w => PLACES.has(w.low))) continue;
    const extra = w => !w.known && (NOT_PART.has(w.low) || w.joins);
    while (run.length && extra(run[0])) run = run.slice(1);
    while (run.length && extra(run.at(-1))) run = run.slice(0, -1);
    // In a text written in capitals every word looks like a name, so take only the ones on the list
    const groups = run.length <= 4 && !run.some(w => NOT_PART.has(w.low) && !w.known) ? [run]
      : run.reduce((all, w) => { w.known ? all.at(-1).push(w) : all.push([]); return all; }, [[]]).filter(g => g.length);
    for (const g of groups.filter(g => g.length)) {
      const initial = text.slice(Math.max(0, g[0].at - 5), g[0].at).match(/(?<![\p{L}\p{N}_])\p{Lu}\. $/u)?.[0] ?? ""; // "M. Ahmed"
      found.push([g[0].at - initial.length, initial + g.map(w => w.text).join(" ").replace(/['’]s$/, "")]);
    }
  }
  return found;
}

/** Words that are probably names, judging by a list and by what comes before them. A person has to confirm each one. */
export function suggestNames(text) {
  const found = knownNames(text);
  for (const lead of LEADS) {
    for (const m of text.matchAll(lead)) {
      NAME.lastIndex = m.index + m[0].length;
      const name = NAME.exec(text)?.[0].replace(/['’\-]+$/, "");
      if (name && !NOT_NAMES.has(name.split(" ")[0].toLowerCase())) found.push([m.index, name]);
    }
  }
  for (const m of text.matchAll(/(?<![\p{L}\p{N}_])my name is (\p{Ll}[\p{L}'’\-]+)/gu)) {
    if (!NOT_NAMES.has(m[1])) found.push([m.index, m[1]]);
  }
  for (const m of text.matchAll(/میرا نام ([\p{L} ]{2,40}?) ہے/gu)) found.push([m.index, m[1]]);
  return [...new Set(found.sort((a, b) => a[0] - b[0]).map(([, name]) => name))];
}

const oneOf = words => `(?:${words.map(anyCase).join("|")})`;
const UPPER_WORD = "\\p{Lu}(?:\\.|[\\p{L}'’\\-]*)";
const NUMBER = `(?: ?(?:[Nn][Oo]\\.?|[Nn]umber|#))?[ :#.\\-]{0,3}`;
const HOME = `${START}(?:${oneOf(["house", "flat", "apartment", "apt", "plot", "villa"])}|[Pp]\\.? ?[Oo]\\.? ?[Bb]ox)\\.?${NUMBER}(?:[A-Za-z]-?)?[0-9]{1,5}(?:[\\-/]?[A-Za-z0-9]{1,4})?${END}`;
const PART = `${START}${oneOf(["street", "st", "gali", "lane", "block", "sector", "phase", "shop", "office", "suite", "floor", "room", "mohalla", "road"])}\\.?${NUMBER}(?:[0-9]{1,4}[A-Za-z]?|[A-Z](?:[\\-/]?[0-9]{1,3})?)(?:/[0-9]{1,3})?${END}`;
const ROAD = `${START}[0-9]{1,5}[A-Za-z]?,? (?:${UPPER_WORD} ){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Close|Square|Crescent|Terrace)${END}`;
const UK = "[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}";
const AREA = `(?!(?:Regards|Thank|Best|Dear|Sincerely|Yours|Kind|I|My|Please|The|We|It|Call|Phone|Email|Mobile)${END})${UPPER_WORD}(?: ${UPPER_WORD}){0,3}(?: ${UK}|[ \\-][0-9]{4,6})?${END}`;
const POSTCODE = `(?:[0-9]{5,6}|${UK}|[A-Z]-?[0-9]{1,2}(?:/[0-9]{1,2})?)${END}`; // also Islamabad sectors, such as F-10/3
const ADDRESS = new RegExp(`(?:${HOME}|${PART}|${ROAD})(?:,[ \\t]*\\n?[ \\t]*(?:${HOME}|${PART}|${ROAD}|${POSTCODE}|${AREA})|[ \\t]{1,2}(?:${HOME}|${PART}))*`, "gu");
const NUMBERED = new RegExp(`${HOME}|${PART}|${ROAD}`, "gu"), CERTAIN = new RegExp(`${HOME}|${ROAD}`, "u");
const URDU_ADDRESS = new RegExp(`${START}(?:مکان|فلیٹ|پلاٹ)(?: نمبر)? ?\\p{Nd}{1,5}${END}(?:[،,](?: ?(?!(?:میں|ہے|ہوں|ہیں|کے|پر|سے|اور|کا|کی|کو|نے|تک|رہتا|رہتی)${END})[\\p{L}\\p{N}]+){1,4}${END}){0,4}`, "gu");

/** Texts that are probably street addresses. A person has to confirm each one. */
export function suggestAddresses(text) {
  const found = [];
  for (const m of text.matchAll(ADDRESS)) {
    // "Room 12" alone can be anything, but "Block 7, Street 3" cannot. "the flat 5" has no capital letter.
    const parts = m[0].match(NUMBERED).length, commas = m[0].split(",").length - 1;
    if (parts > 1 || commas > 1 || (CERTAIN.test(m[0]) && (commas || !/^\p{Ll}/u.test(m[0])))) found.push([m.index, m[0].replace(/[ .\-]+$/, "")]);
  }
  for (const m of text.matchAll(URDU_ADDRESS)) found.push([m.index, m[0]]);
  return [...new Set(found.sort((a, b) => a[0] - b[0]).map(([, address]) => address))];
}
