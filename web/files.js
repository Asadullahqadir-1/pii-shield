// Reads the text of a file inside the browser. Nothing is uploaded.

const MAX_FILE = 25_000_000, MAX_XML = 50_000_000, MAX_TEXT = 300_000;

/** `code` says what went wrong, so that the page can explain it in the person's language. */
export class FileProblem extends Error {
  constructor(code) { super(code); this.code = code; }
}

export async function readFile(file) {
  if (file.size > MAX_FILE) throw new FileProblem("tooLarge");
  const data = new Uint8Array(await file.arrayBuffer());
  const starts = (...bytes) => bytes.every((byte, i) => data[i] === byte);
  let text;
  if (starts(0x25, 0x50, 0x44, 0x46)) text = await readPdf(data); // %PDF
  else if (starts(0x50, 0x4b)) text = await readDocx(data); // PK, a zip file
  else text = readPlain(data);
  text = text.replace(/\r\n?/g, "\n").trim();
  if (!text) throw new FileProblem("noText");
  if (text.length > MAX_TEXT) throw new FileProblem("tooLarge");
  return text;
}

function readPlain(data) {
  const wide = data[0] === 0xff && data[1] === 0xfe ? "utf-16le" : data[0] === 0xfe && data[1] === 0xff ? "utf-16be" : "utf-8";
  let text;
  try {
    text = new TextDecoder(wide, { fatal: true }).decode(data);
  } catch {
    throw new FileProblem("notReadable"); // a picture, an old .doc file, or text in an old encoding
  }
  if (text.includes("\0")) throw new FileProblem("notReadable");
  return text;
}

/** Finds one file in a zip file and unpacks it. */
export async function unzip(data, name) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // The list of files is at the end, and is followed by a comment of at most 65,535 bytes
  let end = data.length - 22;
  while (end >= 0 && end > data.length - 65_558 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) throw new FileProblem("damaged");
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new FileProblem("damaged");
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), length = view.getUint16(at + 28, true);
    if (new TextDecoder().decode(data.subarray(at + 46, at + 46 + length)) === name) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = data.subarray(start, start + size);
      if (method === 0) return packed;
      if (method !== 8) throw new FileProblem("damaged");
      return inflate(packed);
    }
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}

async function inflate(packed) {
  const parts = [];
  let total = 0;
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  for (let part; !(part = await reader.read()).done;) {
    total += part.value.length;
    if (total > MAX_XML) { // a small file can be made to unpack to a huge one
      reader.cancel();
      throw new FileProblem("tooLarge");
    }
    parts.push(part.value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = xml => xml.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (all, hex, decimal, name) => {
  const code = hex ? parseInt(hex, 16) : Number(decimal);
  return name ? ENTITIES[name.toLowerCase()] : code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

async function readDocx(data) {
  let packed;
  try {
    packed = await unzip(data, "word/document.xml");
  } catch (problem) {
    throw problem instanceof FileProblem ? problem : new FileProblem("damaged");
  }
  if (!packed) throw new FileProblem("notReadable"); // another kind of zip file, such as .xlsx
  // Text boxes are stored twice: once for new programs, and once in "Fallback" for old ones
  const xml = new TextDecoder().decode(packed).replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "");
  let text = "";
  for (const m of xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr|noBreakHyphen)(?: [^>]*)?\/>|<\/w:(p)>/g))
    text += m[1] !== undefined ? plain(m[1]) : m[3] ? "\n" : { tab: "\t", noBreakHyphen: "-" }[m[2]] ?? "\n";
  return text;
}

async function readPdf(data) {
  const pdfjs = await import("./vendor/pdf.js"); // large, so it is loaded only when somebody opens a PDF
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.js", import.meta.url).href;
  const loading = pdfjs.getDocument({ data, useSystemFonts: true, useWorkerFetch: false, isImageDecoderSupported: false });
  try {
    const pdf = await loading.promise;
    const pages = [];
    for (let number = 1, length = 0; number <= pdf.numPages && length <= MAX_TEXT; number++) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      pages.push(items.map(item => (item.str ?? "") + (item.hasEOL ? "\n" : "")).join("").trim());
      length += pages.at(-1).length;
    }
    return pages.join("\n\n");
  } catch (problem) {
    throw new FileProblem(problem?.name === "PasswordException" ? "locked" : "damaged");
  } finally {
    loading.destroy();
  }
}
