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


def test_likely_names_and_addresses_are_suggested():
    for case in json.loads((Path(__file__).parent / "suggestions.json").read_text(encoding="utf-8")):
        assert (shield.suggest_names(case["text"]), shield.suggest_addresses(case["text"])) == (case["names"], case["addresses"])


@pytest.mark.parametrize("label", ["[EMAIL_1]", "[email_1]", "[EMAIL 1]", "[ EMAIL_1 ]", r"\[EMAIL\_1\]", "EMAIL_1"])
def test_labels_that_the_model_changed_are_still_replaced(label):
    assert restore(f"To {label}.", {"[EMAIL_1]": "a@b.com"}) == "To a@b.com."


def test_names_can_be_hidden_from_the_command_line(tmp_path, monkeypatch, capsys):
    path = tmp_path / "letter.txt"
    path.write_text("My name is Ali Raza. Mail ali@example.com. Regards,\nAli Raza", encoding="utf-8")
    monkeypatch.setattr("sys.argv", ["shield.py", str(path)])
    shield.main()
    assert '--words "Ali Raza"' in capsys.readouterr().err
    monkeypatch.setattr("sys.argv", ["shield.py", str(path), "--words", "Ali Raza"])
    shield.main()
    assert capsys.readouterr() == ("My name is [NAME_1]. Mail [EMAIL_1]. Regards,\n[NAME_1]\n", "")


def test_keys_of_well_known_services_are_hidden():
    # Put together here, because GitHub blocks files with anything that looks like a real key
    letters = "abcdefghijklmnopqrstuvwxyz0123456789"
    for key in ("sk-" + letters, "sk_" + "live_" + letters, "ghp_" + letters, "AKIA" + "ABCDEFGHIJKLMNOP",
                ".".join(["eyJ" + letters, letters, letters]), "-----BEGIN PRIVATE" + " KEY-----\nabc\n-----END PRIVATE KEY-----"):
        assert mask(f"Use {key} here")[0] == "Use [SECRET_1] here"


def test_chosen_phrases_are_hidden_also_with_an_email_address_inside():
    text = "House 12, Street 5 (near ali@example.com). Alison"
    masked, table = mask(text, phrases=[("ADDRESS", "House 12, Street 5"), ("DETAIL", "(near ali@example.com)"), ("DETAIL", "Al")])
    assert masked == "[ADDRESS_1] [DETAIL_1]. Alison" and restore(masked, table) == text


def test_an_address_can_be_hidden_from_the_command_line(tmp_path, monkeypatch, capsys):
    path = tmp_path / "letter.txt"
    path.write_text("Send it to House 12,\nStreet 5, Lahore today", encoding="utf-8")
    monkeypatch.setattr("sys.argv", ["shield.py", str(path)])
    shield.main()
    assert '--hide "House 12, Street 5, Lahore"' in capsys.readouterr().err
    monkeypatch.setattr("sys.argv", ["shield.py", str(path), "--words", "Ali", "--hide", "House 12, Street 5, Lahore"])
    shield.main()
    assert capsys.readouterr() == ("Send it to [DETAIL_1] today\n", "")


@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig", "utf-16"])
def test_files_from_notepad(tmp_path, encoding):
    (tmp_path / "a.txt").write_text("\u0641\u0648\u0646 0300 1234567", encoding=encoding)
    assert shield.read(tmp_path / "a.txt") == "\u0641\u0648\u0646 0300 1234567"


def test_details_come_back_into_a_reply_from_another_ai(tmp_path, monkeypatch, capsys):
    def run(*args):
        monkeypatch.setattr("sys.argv", ["shield.py", *map(str, args)])
        shield.main()
        return capsys.readouterr().out
    letter, table, reply = (tmp_path / n for n in ("letter.txt", "letter.private.json", "reply.txt"))
    letter.write_text("Write to ali@example.com", encoding="utf-8")
    assert run(letter, "--keep", table) == "Write to [EMAIL_1]\n"
    reply.write_text("Dear [email 1]", encoding="utf-8")
    assert run(reply, "--restore", table) == "Dear ali@example.com\n"
    with pytest.raises(FileExistsError):
        run(letter, "--keep", table)
    with pytest.raises(ValueError, match="--keep"):
        run(reply, "--restore", letter)
