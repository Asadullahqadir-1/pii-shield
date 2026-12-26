import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mask, restore, suggestAddresses, suggestNames } from "./shield.js";

const cases = JSON.parse(readFileSync(new URL("../cases.json", import.meta.url), "utf8"));

for (const { text, masked } of cases) {
  test(`masks and restores: ${text.slice(0, 40) || "(empty)"}`, () => {
    const result = mask(text);
    assert.equal(result.text, masked);
    assert.equal(restore(result.text, result.table), text);
  });
}

test("extra words are hidden as whole words, whatever their case", () => {
  const { text, table } = mask("Ali met ALI Khan. Alison left (C++).", { words: ["ali", " Ali Khan ", "C++", ""] });
  assert.equal(text, "[NAME_1] met [NAME_2]. Alison left ([NAME_3]).");
  assert.equal(restore(text, table), "Ali met ALI Khan. Alison left (C++).");
});

test("a value the user wants to keep stays visible", () => {
  assert.equal(mask("a@b.com c@d.com", { keep: new Set(["a@b.com"]) }).text, "a@b.com [EMAIL_1]");
});

const suggestions = JSON.parse(readFileSync(new URL("../suggestions.json", import.meta.url), "utf8"));
test("likely names and addresses are suggested", () => {
  for (const { text, names, addresses } of suggestions) assert.deepEqual([suggestNames(text), suggestAddresses(text)], [names, addresses], text);
});

test("labels that the AI changed a little are still replaced", () => {
  const { table } = mask("a@b.com");
  for (const label of ["[EMAIL_1]", "**[EMAIL_1]**", "[email_1]", "[EMAIL 1]", "[EMAIL-1]", "[ EMAIL_1 ]", "\\[EMAIL\\_1\\]", "EMAIL_1"])
    assert.equal(restore(`To ${label}.`, table), label.startsWith("**") ? "To **a@b.com**." : "To a@b.com.");
  assert.equal(restore("[EMAIL_12] MY_EMAIL_1 [email]", table), "[EMAIL_12] MY_EMAIL_1 [email]");
});

test("a name inside an email address does not break the address", () => {
  assert.equal(mask("ali@example.com is Ali", { words: ["ali"] }).text, "[EMAIL_1] is [NAME_1]");
});

test("a card that stays visible is not hidden again as something else", () => {
  assert.equal(mask("0300 1234567", { keep: new Set(["0300 1234567"]) }).text, "0300 1234567");
});

test("long and strange texts stay fast", () => {
  const started = Date.now();
  for (const text of ["a.", "1234 ", "a:", "PK36 ", "(0300) ", "passport ", "[EMAIL "]) mask(text.repeat(10_000));
  assert.ok(Date.now() - started < 10_000);
});

test("keys of well-known services are hidden", () => {
  // Put together here, because GitHub blocks files with anything that looks like a real key
  const letters = "abcdefghijklmnopqrstuvwxyz0123456789";
  const keys = ["sk-" + letters, "sk_" + "live_" + letters, "ghp_" + letters, "AKIA" + "ABCDEFGHIJKLMNOP",
    ["eyJ" + letters, letters, letters].join("."), "-----BEGIN PRIVATE" + " KEY-----\nabc\n-----END PRIVATE KEY-----"];
  for (const key of keys) assert.equal(mask(`Use ${key} here`).text, "Use [SECRET_1] here");
});

test("chosen phrases are hidden, also with an email address inside", () => {
  const phrases = [["ADDRESS", "House 12, Street 5"], ["DETAIL", "(near ali@example.com)"], ["DETAIL", "Al"]];
  const { text, table } = mask("House 12, Street 5 (near ali@example.com). Alison", { phrases });
  assert.equal(text, "[ADDRESS_1] [DETAIL_1]. Alison");
  assert.equal(restore(text, table), "House 12, Street 5 (near ali@example.com). Alison");
});
