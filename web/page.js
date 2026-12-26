import { mask, restore, split, suggestAddresses, suggestNames } from "./shield.js";
import { readFile } from "./files.js";
import { setLanguage, t } from "./i18n.js";

const $ = id => document.getElementById(id);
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
    n ? n === 1 ? t("oneHidden") : t("manyHidden", n) : t("noneHidden");

  $("foundSection").hidden = !everything.table.size;
  $("found").replaceChildren(...[...everything.table].map(([token, value]) => {
    const shown = keep.has(value);
    const row = el("li", "", shown ? "shown" : "");
    const button = el("button", t(shown ? "hideIt" : "leave"), "quiet");
    button.type = "button";
    button.setAttribute("aria-label", `${button.textContent}: ${value}`);
    button.onclick = () => {
      const own = picked.findIndex(([, chosen]) => sameWords(chosen, value));
      if (own >= 0) picked.splice(own, 1); else shown ? keep.delete(value) : keep.add(value);
      const at = [...$("found").children].indexOf(row);
      update();
      ($("found").children[at]?.querySelector("button") ?? $("input")).focus();
    };
    const shownValue = el("span", value);
    shownValue.dir = "auto";
    row.append(el("span", t(token.slice(1, token.lastIndexOf("_")))), shownValue, button);
    return row;
  }));
  suggest(everything.text);
  updateReply();
}

/** Offer likely names and addresses that are still visible. Nothing is hidden until the person presses a button. */
function suggest(text) {
  const names = suggestNames(text).slice(0, 12), addresses = suggestAddresses(text).slice(0, 6);
  const offer = (value, hide) => {
    const button = el("button", t("hide", value.split(/\s+/).join(" ")), "quiet");
    button.type = "button";
    button.onclick = () => {
      hide();
      update();
      ($("suggestions").querySelector("button") ?? $("words")).focus();
    };
    return button;
  };
  $("suggestions").hidden = !names.length && !addresses.length;
  $("suggestions").replaceChildren(el("span", t("suggest")),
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
  $("pickNote").textContent = words ? t("hidden", words.length > 60 ? words.slice(0, 60) + "…" : words)
    : t(words === null ? "hasLabel" : "selectFirst");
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
    missing.length ? t("missing", missing.join(", ")) : t("allBack");
}

async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = t("copied");
  } catch {
    button.textContent = t("copyByHand");
  }
  setTimeout(() => { button.textContent = t(button.dataset.t); }, 1800);
}

$("input").oninput = $("words").oninput = update;
$("reply").oninput = updateReply;
$("copy").onclick = () => copy($("copy"), current.text);
$("copyReply").onclick = () => copy($("copyReply"), restore($("reply").value, current.table));
async function openFile(file) {
  if (!file) return;
  $("pickNote").textContent = t("reading", file.name);
  try {
    const text = await readFile(file);
    reset(text);
    $("pickNote").textContent = t("opened", file.name);
  } catch (problem) {
    $("pickNote").textContent = t(problem.code ?? "notReadable");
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
$("sample").onclick = () => reset(t("sampleText"), t("sampleName"));
$("clear").onclick = () => { reset(); $("input").focus(); };

function show(language) {
  setLanguage(language);
  // The button is written in the language that it switches to
  const other = language === "ur" ? "en" : "ur";
  $("language").textContent = other === "ur" ? "اردو" : "English";
  $("language").lang = other;
  $("language").onclick = () => {
    try { localStorage.setItem("language", other); } catch { /* private windows may not allow it */ }
    $("pickNote").textContent = "";
    show(other);
  };
  update();
}

let language = navigator.language.startsWith("ur") ? "ur" : "en";
try { language = localStorage.getItem("language") ?? language; } catch { /* private windows may not allow it */ }
show(language);
$("sample").click(); // show how it works straight away
