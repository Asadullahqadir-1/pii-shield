"""Usage: python shield.py letter.txt "Rewrite this politely"
       python shield.py letter.txt            only shows the masked text"""
import ipaddress
import re
import sys
from pathlib import Path

from llm import ask, run_cli


def luhn(number: str) -> bool:
    """The check digit test that every real card number passes."""
    digits = [int(c) for c in number if c.isdigit()][::-1]
    return 13 <= len(digits) <= 19 and sum(
        d if i % 2 == 0 else (d * 2 - 9 if d > 4 else d * 2) for i, d in enumerate(digits)) % 10 == 0


def iban(text: str) -> bool:
    code = text.replace(" ", "")
    return int("".join(str(int(c, 36)) for c in code[4:] + code[:4])) % 97 == 1


def is_ip(text: str) -> bool:
    try:
        ipaddress.ip_address(text)
        return True
    except ValueError:
        return False


# Order matters: the most specific patterns come first.
PATTERNS = [
    ("EMAIL", r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b", None),
    ("IBAN", r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b", iban),
    ("CARD", r"\b\d(?:[ -]?\d){12,18}\b", luhn),
    ("CNIC", r"\b\d{5}-\d{7}-\d\b", None),  # Pakistani national ID
    ("PASSPORT", r"\b[A-Z]{2}[0-9]{7}\b", None),  # no space allowed, or "RS 2500000" would match
    ("IP", r"\b\d{1,3}(?:\.\d{1,3}){3}\b", is_ip),
    ("PHONE", r"(?<![\w-])(?:\+|00)?\(?\d{2,4}\)?(?:[ -]?\d{2,4}){2,4}(?![\w-])",
     lambda t: 9 <= sum(c.isdigit() for c in t) <= 15 and not re.fullmatch(r"\d{4}-\d{2}-\d{2}.*", t)),
]


def mask(text: str) -> tuple[str, dict[str, str]]:
    """Return the masked text and a table for putting the details back."""
    table: dict[str, str] = {}
    for kind, pattern, valid in PATTERNS:
        def replace(m):
            value = m.group()
            if valid and not valid(value):
                return value
            for token, known in table.items():
                if known == value:
                    return token  # the same person keeps the same label
            n = 1
            while (token := f"[{kind}_{n}]") in table or token in text:
                n += 1
            table[token] = value
            return token
        text = re.sub(pattern, replace, text)
    return text, table


def restore(text: str, table: dict[str, str]) -> str:
    return re.sub(r"\[[A-Z]+_\d+\]", lambda m: table.get(m.group(), m.group()), text)


def ask_privately(instruction: str, text: str) -> str:
    masked, table = mask(text)
    reply = ask(f"{instruction}\nKeep labels such as [EMAIL_1] exactly as they are.", masked)
    return restore(reply, table)


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    text = Path(sys.argv[1]).read_text(encoding="utf-8")
    print(ask_privately(sys.argv[2], text) if len(sys.argv) == 3 else mask(text)[0])


if __name__ == "__main__":
    run_cli(main)
