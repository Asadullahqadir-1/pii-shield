import { mask, restore, split, suggestAddresses, suggestNames } from "./shield.js";
import { readFile } from "./files.js";

const $ = id => document.getElementById(id);
const KINDS = { EMAIL: "Email", PHONE: "Phone", CARD: "Bank card", IBAN: "IBAN", CNIC: "CNIC", ACCOUNT: "Account", PASSPORT: "Passport", IP: "IP address", NAME: "Your word",
  DOB: "Birth date", TAX: "Tax number", PLATE: "Number plate", SECRET: "Password or key", ADDRESS: "Address", DETAIL: "Your choice" };
// Everything here is made up. The card and IBAN are published test numbers.
const SAMPLE = `Dear support,

My name is Ayesha Khan and I was charged twice for order 88213 on 2026-11-04.

Please call me on 0300 1234567 or write to ayesha.khan@example.com. I paid with card 4111 1111 1111 1111 and my CNIC is 35202-1234567-1.

The refund can go to GB82 WEST 1234 5698 7654 32.

Thank you,
Ayesha Khan`;

const keep = new Set(); // found details that the person wants to leave visible
let picked = []; // [kind, text] of addresses and selected words that the person chose to hide
let current = { text: "", table: new Map() };

function el(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text; // never innerHTML: pasted text must not run as code
  if (className) node.className = className;
  return node;
}

/** Turn each label we made into a node, and leave the rest as text. */
function draw(target, text, table, make) {
  target.replaceChildren(...split(text, table).map(p => p.label ? make(p.label) : document.createTextNode(p)));
}

const sameWords = (a, b) => a.toLowerCase().split(/\s+/).join(" ") === b.toLowerCase().split(/\s+/).join(" ");

function update() {
  const text = $("input").value;
  const words = $("words").value.split(/[,،\n]/);
  const everything = mask(text, { words, phrases: picked });
  current = mask(text, { words, phrases: picked, keep });

  draw($("paper"), current.text, current.table, token => el("mark", token.slice(1, -1).replace("_", " ")));
  $("copy").disabled = !text.trim();
  const n = current.table.size;
  $("summary").textContent = !text.trim() ? "" :
    n ? `${n} ${n === 1 ? "detail" : "details"} hidden. Read it through once before you share it.`
      : "Nothing was hidden. Check for names or addresses yourself.";

  $("foundSection").hidden = !everything.table.size;
  $("found").replaceChildren(...[...everything.table].map(([token, value]) => {
    const shown = keep.has(value);
    const row = el("li", "", shown ? "shown" : "");
    const button = el("button", shown ? "Hide it" : "Leave visible", "quiet");
    button.type = "button";
    button.setAttribute("aria-label", `${shown ? "Hide" : "Leave visible:"} ${value}`);
    button.onclick = () => {
      const own = picked.findIndex(([, chosen]) => sameWords(chosen, value));
      if (own >= 0) picked.splice(own, 1); else shown ? keep.delete(value) : keep.add(value);
      const at = [...$("found").children].indexOf(row);
      update();
      ($("found").children[at]?.querySelector("button") ?? $("input")).focus();
    };
    row.append(el("span", KINDS[token.slice(1, token.lastIndexOf("_"))]), el("span", value), button);
    return row;
  }));
  suggest(everything.text);
  updateReply();
}

/** Offer likely names and addresses that are still visible. Nothing is hidden until the person presses a button. */
function suggest(text) {
  const names = suggestNames(text).slice(0, 12), addresses = suggestAddresses(text).slice(0, 6);
  const offer = (value, hide) => {
    const button = el("button", `Hide ${value.split(/\s+/).join(" ")}`, "quiet");
    button.type = "button";
    button.onclick = () => {
      hide();
      update();
      ($("suggestions").querySelector("button") ?? $("words")).focus();
    };
    return button;
  };
  $("suggestions").hidden = !names.length && !addresses.length;
  $("suggestions").replaceChildren(el("span", "Still visible. Is this personal?"),
    ...names.map(name => offer(name, () => {
      $("words").value = [$("words").value.trim().replace(/[,،]+$/, ""), name].filter(Boolean).join(", ");
    })),
    ...addresses.map(address => offer(address, () => picked.push(["ADDRESS", address]))));
}

const isWord = c => /[\p{L}\p{N}_]/u.test(c ?? "");

/** The selected part of a text, made longer so that it never ends in the middle of a word. */
function wholeWords(text, start, end) {
  while (start < end && !text[start].trim()) start++;
  while (end > start && !text[end - 1].trim()) end--;
  if (start === end) return "";
  while (start > 0 && isWord(text[start]) && isWord(text[start - 1])) start--;
  while (end < text.length && isWord(text[end - 1]) && isWord(text[end])) end++;
  return text.slice(start, end);
}

/** Words selected in the safe copy, or else in the message. Null if the selection covers a label. */
function selectedWords() {
  const selection = getSelection();
  if (!selection.isCollapsed && $("paper").contains(selection.anchorNode) && $("paper").contains(selection.focusNode)) {
    const range = selection.getRangeAt(0), node = range.startContainer;
    return node === range.endContainer && node.nodeType === Node.TEXT_NODE && node.parentNode === $("paper")
      ? wholeWords(node.data, range.startOffset, range.endOffset) : null;
  }
  return wholeWords($("input").value, $("input").selectionStart, $("input").selectionEnd);
}

function hideSelected() {
  const words = selectedWords();
  if (words) {
    picked.push(["DETAIL", words]);
    keep.delete(words);
    getSelection().removeAllRanges();
    $("input").setSelectionRange($("input").selectionEnd, $("input").selectionEnd);
    update();
  }
  $("pickNote").textContent = words ? `Hidden: ${words.length > 60 ? words.slice(0, 60) + "…" : words}`
    : words === null ? "That part has a hidden detail in it. Select only visible words." : "Select some words first, in your message or in the safe copy.";
}

function reset(text = "", words = "") {
  keep.clear();
  picked = [];
  $("input").value = text;
  $("words").value = words;
  $("reply").value = $("pickNote").textContent = "";
  update();
}

function updateReply() {
  const reply = $("reply").value;
  draw($("restored"), reply, current.table, token => el("b", current.table.get(token)));
  $("copyReply").disabled = !reply.trim();
  const present = new Set(split(reply, current.table).map(p => p.label));
  const missing = [...current.table.keys()].filter(token => !present.has(token));
  $("replyNote").textContent = !reply.trim() || !current.table.size ? "" :
    missing.length ? `Not in the reply: ${missing.join(", ")}. That may be fine.` : "Every detail is back in place.";
}

async function copy(button, text) {
  const label = button.dataset.label ??= button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Select and copy by hand";
  }
  setTimeout(() => { button.textContent = label; }, 1800);
}

$("input").oninput = $("words").oninput = update;
$("reply").oninput = updateReply;
$("copy").onclick = () => copy($("copy"), current.text);
$("copyReply").onclick = () => copy($("copyReply"), restore($("reply").value, current.table));
const PROBLEMS = {
  tooLarge: "That file is too large. Copy the part you need and paste it instead.",
  noText: "No text was found. If it is a scan or a photo, the page cannot read it.",
  notReadable: "That file cannot be read. Use a Word (.docx), PDF or text file.",
  damaged: "That file is damaged, or it is not a real Word or PDF file.",
  locked: "That PDF needs a password. Open it, copy the text and paste it here.",
};

async function openFile(file) {
  if (!file) return;
  $("pickNote").textContent = `Reading ${file.name}…`;
  try {
    const text = await readFile(file);
    reset(text);
    $("pickNote").textContent = `Opened ${file.name}. Only its text is used, without pictures.`;
  } catch (problem) {
    $("pickNote").textContent = PROBLEMS[problem.code] ?? PROBLEMS.notReadable;
  }
}

$("open").onclick = () => $("file").click();
$("file").onchange = () => { openFile($("file").files[0]); $("file").value = ""; };
document.ondragover = event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); };
document.ondrop = event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault(); // otherwise the browser leaves the page to show the file
  openFile(event.dataTransfer.files[0]);
};
$("pick").onmousedown = event => event.preventDefault(); // keeps the selection
$("pick").onclick = hideSelected;
$("sample").onclick = () => reset(SAMPLE, "Ayesha Khan");
$("clear").onclick = () => { reset(); $("input").focus(); };
$("sample").click(); // show how it works straight away
