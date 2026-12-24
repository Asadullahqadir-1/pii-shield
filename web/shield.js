// The same rules as shield.py. cases.json is run against both, so they cannot drift apart.

const W = "[\\p{L}\\p{N}_]"; // JavaScript's \w and \b only understand English letters
const START = `(?<!${W})`, END = `(?!${W})`;

function digits(text) {
  // Also reads Arabic, Urdu and Hindi digits
  return [...text].filter(c => /\p{Nd}/u.test(c)).map(c => {
    const code = c.codePointAt(0);
    const zero = [0x30, 0x660, 0x6f0, 0x966].find(z => code >= z && code < z + 10);
    return zero === undefined ? NaN : code - zero;
  });
}

export function luhn(text) {
  const d = digits(text).reverse();
  return d.length >= 13 && d.length <= 19 &&
    d.reduce((sum, n, i) => sum + (i % 2 === 0 ? n : n > 4 ? n * 2 - 9 : n * 2), 0) % 10 === 0;
}

export function iban(text) {
  const code = text.replaceAll(" ", "");
  const number = [...code.slice(4) + code.slice(0, 4)].map(c => parseInt(c, 36)).join("");
  return [...number].reduce((rest, c) => (rest * 10 + Number(c)) % 97, 0) === 1;
}

const isIp = text => text.split(".").every(part => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);

function isPhone(text) {
  const count = digits(text).length;
  return count >= 9 && count <= 15 && !/^\d{4}-\d{2}-\d{2}/.test(text);
}

// Order matters: the most specific patterns come first.
const PATTERNS = [
  ["EMAIL", `${START}[\\p{L}\\p{N}_][\\p{L}\\p{N}_.+-]*@[\\p{L}\\p{N}_-]+(?:\\.[\\p{L}\\p{N}_-]+)+${END}`],
  ["IBAN", `${START}[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?${END}`, iban],
  ["CARD", `${START}\\p{Nd}(?:[ -]?\\p{Nd}){12,18}${END}`, luhn],
  ["CNIC", `${START}\\p{Nd}{5}-\\p{Nd}{7}-\\p{Nd}${END}`],
  ["PASSPORT", `${START}[A-Z]{2}[0-9]{7}${END}`], // no space allowed, or "RS 2500000" would match
  ["IP", `${START}\\d{1,3}(?:\\.\\d{1,3}){3}${END}`, isIp],
  ["PHONE", `(?<![\\p{L}\\p{N}_-])(?:\\+|00)?\\(?\\p{Nd}{2,4}\\)?(?:[ -]?\\p{Nd}{2,4}){2,4}(?![\\p{L}\\p{N}_-])`, isPhone],
];

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Returns { text, table }. `words` are extra words to hide; `keep` holds values to leave visible. */
export function mask(text, { words = [], keep = new Set() } = {}) {
  const table = new Map();
  const list = words.map(w => w.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  const rules = list.length
    ? [["NAME", `${START}(?:${list.map(escape).join("|")})${END}`, null, "giu"], ...PATTERNS] : PATTERNS;
  for (const [kind, pattern, valid, flags = "gu"] of rules) {
    const before = text;
    text = before.replace(new RegExp(pattern, flags), value => {
      if (keep.has(value) || (valid && !valid(value))) return value;
      for (const [token, known] of table) if (known === value) return token;
      let n = 1;
      while (table.has(`[${kind}_${n}]`) || before.includes(`[${kind}_${n}]`)) n++;
      table.set(`[${kind}_${n}]`, value);
      return `[${kind}_${n}]`;
    });
  }
  return { text, table };
}

export const restore = (text, table) => text.replace(/\[[A-Z]+_\d+\]/g, token => table.get(token) ?? token);
