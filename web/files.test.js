import assert from "node:assert/strict";
import test from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { readFile } from "./files.js";

const file = (...parts) => new Blob(parts);
const problem = code => ({ code });

/** A zip file with one packed file in it. */
function zip(name, content) {
  const data = Buffer.from(content), packed = deflateRawSync(data), title = Buffer.from(name);
  const facts = Buffer.alloc(26);
  facts.writeUInt16LE(20, 0);
  facts.writeUInt16LE(8, 4);
  facts.writeUInt32LE(crc32(data), 10);
  facts.writeUInt32LE(packed.length, 14);
  facts.writeUInt32LE(data.length, 18);
  facts.writeUInt16LE(title.length, 22);
  const local = Buffer.concat([Buffer.from("PK\x03\x04"), facts, title, packed]);
  const list = Buffer.concat([Buffer.from("PK\x01\x02\x14\x00"), facts, Buffer.alloc(14), title]);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(1, 4);
  end.writeUInt16LE(1, 6);
  end.writeUInt32LE(list.length, 8);
  end.writeUInt32LE(local.length, 12);
  return Buffer.concat([local, list, Buffer.from("PK\x05\x06"), end]);
}

test("text files are read, also the UTF-16 ones that Windows makes", async () => {
  assert.equal(await readFile(file("\ufeffCall me\r\nفون\r\n")), "Call me\nفون");
  assert.equal(await readFile(file(Buffer.from("\ufeffفون", "utf16le"))), "فون");
});

test("the paragraphs of a Word file are read, and text boxes only once", async () => {
  const xml = '<w:p><w:t>A &amp; &#1575;</w:t><w:tab/><w:t xml:space="preserve"> b</w:t></w:p><w:tbl/>'
    + "<w:p><w:t>box</w:t><mc:Fallback><w:t>box</w:t></mc:Fallback><w:br/></w:p><w:p><w:t>end</w:t></w:p>";
  assert.equal(await readFile(file(zip("word/document.xml", xml))), "A & ا\t b\nbox\n\nend");
});

test("every problem has its own explanation", async () => {
  await assert.rejects(readFile(file(" ")), problem("noText"));
  await assert.rejects(readFile(file(new Uint8Array([137, 80, 78, 71, 255]))), problem("notReadable"));
  await assert.rejects(readFile(file(zip("xl/workbook.xml", "x"))), problem("notReadable"));
  await assert.rejects(readFile(file(zip("word/document.xml", "x").subarray(0, 40))), problem("damaged"));
  await assert.rejects(readFile(file("a ".repeat(200_000))), problem("tooLarge"));
  await assert.rejects(readFile(file(zip("word/document.xml", Buffer.alloc(60_000_000)))), problem("tooLarge"));
});
