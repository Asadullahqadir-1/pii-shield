"""Usage: python shield.py letter.txt "Rewrite this politely" [--words "Ayesha Khan, House 12"]
       python shield.py letter.txt            only shows the masked text"""
import re
import sys
from collections.abc import Iterator
from pathlib import Path

from llm import ask, run_cli

# The same rules as web/shield.js. cases.json and names.json are run against both, so they cannot drift apart.
START, END = r"(?<!\w)", r"(?!\w)"
# Text copied from Word and websites has special spaces and long dashes
G = r"[ \u00a0\u2007\u2009\u202f\-\u2010-\u2015\u2212]"
GAPS = re.compile(rf"[.()]|{G}")


def plain(text: str) -> str:
    """Write Arabic, Urdu and Hindi digits as 0 to 9."""
    return re.sub(r"\d", lambda m: str(int(m.group())), text)


def digits(text: str) -> str:
    return re.sub(r"[^0-9]", "", plain(text))


def luhn(text: str) -> bool:
    """The check digit test that every real card number passes."""
    d = [int(c) for c in digits(text)][::-1]
    return 13 <= len(d) <= 19 and sum(
        n if i % 2 == 0 else (n * 2 - 9 if n > 4 else n * 2) for i, n in enumerate(d)) % 10 == 0


def is_card(text: str, before: str, after: str) -> bool:
    return digits(text)[0] in "23456" and luhn(text)


def iban(text: str, before: str = "", after: str = "") -> bool:
    code = re.sub(r"[^A-Za-z0-9]", "", text)
    return 15 <= len(code) <= 34 and int("".join(str(int(c, 36)) for c in code[4:] + code[:4])) % 97 == 1


def is_ip(text: str, before: str, after: str) -> bool:
    return (all(re.fullmatch(r"0|[1-9][0-9]{0,2}", part) and int(part) <= 255 for part in text.split("."))
            and not re.search(r"(?:^|[^a-z])(?:version|ver|release|v)[.:]? *\Z", before, re.IGNORECASE))


def is_ipv6(text: str, before: str, after: str) -> bool:
    halves, groups = text.split("::"), [g for g in text.split(":") if g]
    return bool(re.search(r"[0-9]", text)) and ":::" not in text and (
        2 <= len(groups) <= 7 if len(halves) == 2 else len(halves) == 1 and len(groups) == len(text.split(":")) == 8)


LINK = re.compile(r"https?://\S*\Z", re.IGNORECASE)
PHONE_LINK = re.compile(r"(?:wa\.me/|phone=|tel:)\+?\Z", re.IGNORECASE)
OTHER_NUMBER = re.compile(r"(?:^|[^a-z])(?:timestamp|order|invoice|tracking|isbn)(?: *(?:number|no\.?|id|is))? *[:#]? *\Z", re.IGNORECASE)
MONEY_BEFORE = re.compile(r"(?:(?:^|[^a-z])(?:rs\.?|pkr|usd|inr|eur|gbp|aed|sar)|[$€£₹]) *\Z", re.IGNORECASE)
MONEY_AFTER = re.compile(r" *(?:rupees|dollars|euros|pounds|pkr|usd|inr|eur|gbp|aed|sar|روپے|/-)", re.IGNORECASE)
PHONE_WORD = re.compile(r"(?:(?:^|[^a-z])(?:call|phone|tel|telephone|mobile|mob|cell|whatsapp|fax)|فون|موبائل|واٹس ایپ)"
                        r"(?: *(?:me|us|no\.?|number|نمبر))?(?: *(?:on|at|is))?[ :.#]*\Z", re.IGNORECASE)


def not_money(text: str, before: str, after: str) -> bool:
    return not MONEY_BEFORE.search(before)


def is_long_id(text: str, before: str, after: str) -> bool:
    """A CNIC without dashes."""
    return plain(text)[0] in "1234567" and not any(p.search(before) for p in (LINK, OTHER_NUMBER, MONEY_BEFORE))


def is_phone(text: str, before: str, after: str) -> bool:
    number, count, near = plain(text), len(digits(text)), plain(before)
    parts = [g for g in re.split(r"[^0-9]+", number) if g]
    groups = [len(g) for g in parts]
    if number.count("(") != number.count(")"):
        return False
    if re.match(r"(?:(?:19|20)[0-9]{2}[^0-9](?:0?[1-9]|1[0-2])[^0-9](?:[0-2]?[0-9]|3[01])|[0-9]{1,2}[^0-9][0-9]{1,2}[^0-9](?:19|20)[0-9]{2})(?![0-9])", number):
        return False  # a date
    if number.startswith("+"):
        return 8 <= count <= 15
    if re.match(r"00[1-9]", number):
        return 10 <= count <= 17
    if re.match(r"\(?0", number):
        return 9 <= count <= (15 if len(groups) == 1 else 12) and not re.fullmatch(r"0\.[0-9]+", number) and not re.search(r"[0-9]-\Z", near)
    if not 7 <= count <= 15:
        return False
    # Another number that happens to stand in front of a phone number: "ext 88213 0300 1234567"
    if re.search(r"[^0-9]0[0-9]{2,3}[^0-9]?[0-9]{6}", plain(number + after)):
        return False
    if PHONE_LINK.search(before):
        return True
    # Without + or 0 at the start, it could be any number, so look at what is around it
    if re.search(r"[0-9]\.\Z", near) or (re.search(rf"[^\W_]{G}\Z", before) and not before.endswith(" ")):
        return False
    if any(p.search(before) for p in (LINK, OTHER_NUMBER, MONEY_BEFORE)) or MONEY_AFTER.match(after):
        return False
    if PHONE_WORD.search(before):
        return max(groups) >= 3
    if count < 9:
        return False
    if len(groups) == 1:
        return True
    if re.search(rf"\d{G}\Z", before) or re.match(rf"{G}\d", after):
        return False  # part of a longer row of numbers
    if groups == [5, 5]:
        return number[0] in "6789"  # Indian mobiles
    years = all(re.fullmatch(r"(?:19|20)[0-9]{2}", g) for g in parts)
    # When in doubt it is hidden, because a wrong label is easy to undo and a leaked number is not
    return len(groups) <= 4 and min(groups) >= 2 and max(groups) >= 3 and set(groups) != {5} and not years


def any_case(word: str) -> str:
    """"car" also as "Car" and "CAR", inside a pattern where other capital letters matter."""
    return "".join(f"[{c.upper()}{c}]" if c in "abcdefghijklmnopqrstuvwxyz" else c for c in word)


# Order matters: the most specific patterns come first. Lengths are limited to keep strange texts fast.
# The part called "pre" is needed for the match, but stays visible.
EMAIL = ("EMAIL", rf"{START}\w[\w.+'’\-]{{0,63}}@[\w\-]{{1,63}}(?:\.[\w\-]{{1,63}}){{1,8}}{END}", None, 0)
V = r"[^\s\"'“”<>\ue000]"  # anything that can be in a password. \ue000 marks what is hidden already.
SECRETS = [
    ("SECRET", r"-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]{1,10000}?-----END [A-Z ]{0,30}PRIVATE KEY-----", None, 0),
    # Keys that well-known services start in a fixed way
    ("SECRET", rf"{START}(?:sk-[A-Za-z0-9_\-]{{16,200}}|[sr]k_(?:live|test)_[A-Za-z0-9]{{10,200}}|AKIA[0-9A-Z]{{16}}"
               r"|gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255}|glpat-[A-Za-z0-9_\-]{16,200}|hf_[A-Za-z0-9]{20,200}"
               r"|AIza[A-Za-z0-9_\-]{30,60}|xox[abprs]-[A-Za-z0-9\-]{10,250}"
               rf"|eyJ[A-Za-z0-9_\-]{{10,4000}}\.[A-Za-z0-9_\-]{{10,4000}}\.[A-Za-z0-9_\-]{{10,4000}}){END}", None, 0),
    ("SECRET", r"(?P<pre>://[^\s:/@\ue000]{1,100}:)[^\s@/\ue000]{1,200}(?=@)", None, 0),  # https://user:password@example.com
    ("SECRET", r"(?P<pre>(?<![^\W_])(?:password|passcode|passwd|pwd|(?:api|secret|access)[ _\-]?key|(?:access|auth)[ _\-]?token"
               rf"|client[ _\-]?secret|token|pin|otp|پاس ورڈ) {{0,3}}[:=] {{0,3}}[\"'“]?){V}{{3,200}}(?<![.,;)])", None, re.IGNORECASE),
    # Without a colon, only something with a digit in it, so that "password is wrong" stays
    ("SECRET", r"(?P<pre>(?<![^\W_])(?:password|passcode|pin|otp|(?:verification|security) code|پاس ورڈ)(?: (?:is|was))? {1,3}[\"'“]?)"
               rf"(?={V}{{0,60}}[0-9]){V}{{4,200}}(?<![.,;)])", None, re.IGNORECASE),
]
MONTH = (r"(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}"
         r"|جنوری|فروری|مارچ|اپریل|مئی|جون|جولائی|اگست|ستمبر|اکتوبر|نومبر|دسمبر)")
PLATE_WORD = "|".join(map(any_case, ["vehicle", "car", "plate", "registration", "bike", "motorcycle"]))
PATTERNS = [
    ("DOB", rf"(?P<pre>{START}(?:date of birth|birth ?date|birthday|d\.?o\.?b\.?|born|تاریخ پیدائش)[^\n0-9]{{0,15}}?){START}"
            rf"(?:\d{{4}}(?:[/.]|{G})\d{{1,2}}(?:[/.]|{G})\d{{1,2}}|\d{{1,2}}(?:[/.]|{G})\d{{1,2}}(?:[/.]|{G})(?:\d{{4}}|\d{{2}})"
            rf"|\d{{1,2}}(?:st|nd|rd|th)?{G}?{MONTH}(?:,| |-){{0,2}}\d{{2,4}}|{MONTH} \d{{1,2}}(?:st|nd|rd|th)?,? \d{{4}}){END}",
     None, re.IGNORECASE),
    ("TAX", rf"(?P<pre>{START}(?:ntn|strn|tin|tax (?:number|no|id))[^\n0-9]{{0,12}}?){START}[A-Z]?\d(?:{G}?\d){{5,14}}{END}",
     not_money, re.IGNORECASE),
    ("PLATE", rf"(?P<pre>{START}(?:{PLATE_WORD}|گاڑی)[^\n0-9]{{0,20}}?){START}(?!(?:PKR|USD|INR|EUR|GBP|AED|SAR|RS)[ -]?[0-9])"
              r"(?:[A-Z]{2,4}[ -]?[0-9]{2}[ -][0-9]{3,4}|[A-Z]{2}[ -]?[0-9]{1,2}[ -]?[A-Z]{1,3}[ -]?[0-9]{4}"
              rf"|[A-Z]{{2}}[0-9]{{2}} ?[A-Z]{{3}}|[A-Z]{{2,4}}[ -]?[0-9]{{3,4}}){END}", None, 0),
    ("IBAN", rf"{START}[A-Za-z]{{2}}[0-9]{{2}}(?:{G}{{0,2}}[A-Za-z0-9]{{4}}){{2,7}}(?:{G}{{0,2}}[A-Za-z0-9]{{1,3}})?{END}", iban, 0),
    ("CNIC", rf"{START}\d{{5}}{G}{{1,2}}\d{{7}}{G}{{0,2}}\d{END}", None, 0),  # Pakistani national ID
    ("CNIC", rf"{START}\d{{12}}{G}{{0,2}}\d{END}", is_long_id, 0),
    ("ACCOUNT", rf"(?P<pre>(?:account|acct|a/c|اکاؤنٹ)[^\n0-9]{{0,20}}?){START}\d(?:{G}?\d){{7,19}}{END}", not_money, re.IGNORECASE),
    ("CARD", rf"{START}\d(?:{G}{{0,2}}\d){{12,18}}{END}", is_card, 0),
    ("PASSPORT", rf"{START}[A-Z]{{2}}[0-9]{{7}}{END}", None, 0),  # no space allowed, or "RS 2500000" would match
    ("PASSPORT", rf"(?P<pre>(?:passport(?![a-z])|پاسپورٹ)[^\n0-9]{{0,20}}?){START}(?!no[^a-z]|rs[^a-z])[A-Za-z]{{0,2}}{G}?[0-9]{{7,9}}{END}",
     not_money, re.IGNORECASE),
    ("IP", rf"{START}[0-9]{{1,3}}(?:\.[0-9]{{1,3}}){{3}}{END}", is_ip, 0),
    ("IP", r"(?<![\w:])(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}(?![\w:])", is_ipv6, 0),
    ("PHONE", rf"{START}\+?\(?\d(?:(?:[.()]|{G}){{0,3}}\d){{6,16}}{END}", is_phone, 0),
]


def find(text: str, pattern: str, valid, flags: int) -> Iterator[tuple[int, int]]:
    """The start and end of every match. If a match is too long, it is also tried without its last groups."""
    search, at = re.compile(pattern, flags), 0
    while m := search.search(text, at):
        start, end = m.end("pre") if "pre" in search.groupindex else m.start(), m.end()
        before = text[max(0, start - 200):start]
        while valid and end > start and not valid(text[start:end], before, text[end:end + 12]):
            end -= 1
            while end > start and not GAPS.match(text[end]):
                end -= 1
            while end > start and GAPS.match(text[end - 1]):
                end -= 1
        if end > start:
            yield start, end
        at = end if end > start else m.start() + 1


# An AI sometimes changes a label a little: [email_1], [EMAIL 1], \[EMAIL\_1\] or EMAIL_1
LABEL = re.compile(rf"\\?\[ *([A-Za-z]+)(?: |\\?[_-])? *(\d+) *\\?\]|{START}([A-Z]+)\\?_([0-9]+){END}")


def label_of(m: re.Match) -> str:
    return f"[{(m[1] or m[3]).upper()}_{int(m[2] or m[4])}]"


def any_of(kind: str, phrases: list[str]) -> list[tuple]:
    """A rule for exactly these phrases. The ends must be whole words, so that hiding "Ali" leaves "Alison" alone."""
    phrases = sorted(filter(None, (p.strip() for p in phrases)), key=len, reverse=True)
    whole = [(START if re.match(r"\w", p) else "") + re.escape(p) + (END if re.search(r"\w\Z", p) else "") for p in phrases]
    return [(kind, f"(?:{'|'.join(whole)})", None, re.IGNORECASE)] if whole else []


def mask(text: str, words: list[str] = (), phrases: list[tuple[str, str]] = ()) -> tuple[str, dict[str, str]]:
    """Return the masked text and a table for putting the details back.

    `words` are names to hide, and `phrases` are pairs of a kind and a text to hide."""
    kinds = list(dict.fromkeys(kind for kind, _ in phrases))
    with_at, others = ([rule for kind in kinds for rule in any_of(kind, [p for k, p in phrases if k == kind and ("@" in p) == at])]
                       for at in (True, False))
    rules = [*SECRETS, *with_at, EMAIL, *others, *any_of("NAME", words), *PATTERNS]
    used = {label_of(m) for m in LABEL.finditer(text)}  # labels that are already in the text
    table, labels, numbers, spans = {}, {}, {}, []
    rest = text  # found details are blanked out here, so that no later rule finds them again
    for kind, pattern, valid, flags in rules:
        at, left = 0, []
        for start, end in find(rest, pattern, valid, flags):
            left += [rest[at:start], "\ue000" * (end - start)]
            at, value = end, text[start:end]
            if value not in labels:  # the same person keeps the same label
                while (label := f"[{kind}_{numbers.setdefault(kind, 1)}]") in used or label in table:
                    numbers[kind] += 1
                labels[value], table[label] = label, value
            spans.append((start, end, labels[value]))
        rest = "".join(left) + rest[at:]
    at, result = 0, []
    for start, end, label in sorted(spans):
        result += [text[at:start], label]
        at = end
    return "".join(result) + text[at:], table


def restore(text: str, table: dict[str, str]) -> str:
    return LABEL.sub(lambda m: table.get(label_of(m), m.group()), text)


UPPER, LOWER = (f"[{''.join(c for c in map(chr, range(0x250)) if test(c))}]" for test in (str.isupper, str.islower))
LETTER = r"[^\W\d_]"
NAME = re.compile(rf"{UPPER}(?:(?:{LETTER}|['’\-])+|\.)(?: (?:(?:bin|bint|ul|ur|al|de|van|von) )?{UPPER}(?:(?:{LETTER}|['’\-])+|\.)){{0,3}}")
LEADS = [
    re.compile(rf"{START}(?:my name is|name *:|mr\.?|mrs\.?|ms\.?|miss|dr\.?|prof\.?|dear|[sdw]/o)[ \t]+", re.IGNORECASE),
    re.compile(rf"{START}(?:regards|sincerely|faithfully|truly|thanks|thank you|best wishes|cheers)[,.!]?[ \t]*\n\s*", re.IGNORECASE),
]
NOT_NAMES = set("sir madam team support customer hiring manager friend friends all concern colleague colleagues student students "
                "teacher doctor professor mr mrs ms miss dr prof hr human you the to it is not sent regards thanks".split())


def suggest_names(text: str) -> list[str]:
    """Words that are probably names, judging by what comes before them. A person has to confirm each one."""
    found = []
    for lead in LEADS:
        for m in lead.finditer(text):
            if (name := NAME.match(text, m.end())) and name.group().split(" ")[0].lower() not in NOT_NAMES:
                found.append((m.start(), name.group().rstrip("'’-")))
    for m in re.finditer(rf"{START}my name is ({LOWER}(?:{LETTER}|['’\-])+)", text):
        if m[1] not in NOT_NAMES:
            found.append((m.start(), m[1]))
    found += [(m.start(), m[1]) for m in re.finditer(rf"میرا نام ((?:{LETTER}| ){{2,40}}?) ہے", text)]
    return list(dict.fromkeys(name for _, name in sorted(found, key=lambda f: f[0])))


def ask_privately(instruction: str, text: str, words: list[str] = ()) -> str:
    masked, table = mask(text, words)
    reply = ask(f"{instruction}\nKeep labels such as [EMAIL_1] exactly as they are.", masked)
    return restore(reply, table)


def main():
    args, words = sys.argv[1:], []
    if len(args) > 2 and args[-2] == "--words":
        args, words = args[:-2], re.split(r"[,،\n]", args[-1])
    if len(args) not in (1, 2) or args[-1] == "--words":
        sys.exit(__doc__)
    text = Path(args[0]).read_text(encoding="utf-8")
    if names := suggest_names(mask(text, words)[0]):
        print(f'These may be names and are not hidden: {", ".join(names)}\n'
              f'To hide them, add: --words "{", ".join(filter(None, [*map(str.strip, words), *names]))}"\n', file=sys.stderr)
    print(ask_privately(args[1], text, words) if len(args) == 2 else mask(text, words)[0])


if __name__ == "__main__":
    run_cli(main)
