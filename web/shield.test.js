import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mask, restore } from "./shield.js";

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
