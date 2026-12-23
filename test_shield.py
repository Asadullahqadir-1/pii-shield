import json
from pathlib import Path

import pytest

import shield
from shield import ask_privately, mask, restore

TEXT = ("Mail ali@example.com or call 0300 1234567 or +92 300 1234567. Card 4111 1111 1111 1111, "
        "CNIC 35202-1234567-1, IBAN GB82 WEST 1234 5698 7654 32, server 192.168.1.20.")


def test_everything_is_hidden_and_comes_back():
    masked, table = mask(TEXT)
    for secret in ("ali@", "1234567", "4111", "35202", "WEST", "192.168"):
        assert secret not in masked
    assert {t.strip("[]").split("_")[0] for t in table} == {"EMAIL", "PHONE", "CARD", "CNIC", "IBAN", "IP"}
    assert restore(masked, table) == TEXT


@pytest.mark.parametrize("text", ["Order 4111 1111 1111 1112 shipped", "On 2026-12-23 we met", "Version 999.1.1.1", "It cost 25000 rupees"])
def test_ordinary_numbers_stay(text):
    assert "[CARD" not in mask(text)[0] and "[IP" not in mask(text)[0]
    if "4111" not in text:
        assert mask(text)[0] == text


def test_same_detail_gets_same_label_and_real_labels_do_not_clash():
    masked, _ = mask("a@b.com wrote to a@b.com about [EMAIL_1]")
    assert masked == "[EMAIL_2] wrote to [EMAIL_2] about [EMAIL_1]"


def test_model_never_sees_the_detail(monkeypatch):
    seen = []
    monkeypatch.setattr(shield, "ask", lambda system, text: seen.append(text) or f"Dear {text}")
    assert ask_privately("Rewrite", "a@b.com") == "Dear a@b.com"
    assert seen == ["[EMAIL_1]"]


CASES = json.loads((Path(__file__).parent / "cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=range(len(CASES)))
def test_shared_cases_also_used_by_the_web_page(case):
    masked, table = mask(case["text"])
    assert masked == case["masked"] and restore(masked, table) == case["text"]
