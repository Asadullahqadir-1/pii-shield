import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { TEXTS } from "./i18n.js";
import { mask } from "./shield.js";

test("every text exists in English and Urdu, with the same blanks", () => {
  for (const [key, texts] of Object.entries(TEXTS)) {
    assert.ok(texts.length === 2 && texts.every(Boolean), key);
    assert.equal(texts[0].includes("{0}"), texts[1].includes("{0}"), key);
  }
});

test("the page uses only texts that exist", () => {
  const files = ["index.html", "page.js"].map(name => readFileSync(new URL(name, import.meta.url), "utf8")).join("\n");
  const used = [...files.matchAll(/data-(?:t|hint|empty-key)="(\w+)"|\bt\("(\w+)"/g)].map(m => m[1] ?? m[2]);
  assert.ok(used.length > 25);
  for (const key of used) assert.ok(TEXTS[key], key);
});

test("both samples show the same six details", () => {
  const kinds = TEXTS.sampleText.map((text, i) => [...mask(text, { words: [TEXTS.sampleName[i]] }).table.keys()].sort());
  assert.deepEqual(kinds[0], ["[CARD_1]", "[CNIC_1]", "[EMAIL_1]", "[IBAN_1]", "[NAME_1]", "[PHONE_1]"]);
  assert.deepEqual(kinds[1], kinds[0]);
});
