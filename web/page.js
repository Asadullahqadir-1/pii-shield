import { mask, restore } from "./shield.js";

const $ = id => document.getElementById(id);
const KINDS = { EMAIL: "Email", PHONE: "Phone", CARD: "Bank card", IBAN: "IBAN", CNIC: "CNIC", PASSPORT: "Passport", IP: "IP address", NAME: "Your word" };
// Everything here is made up. The card and IBAN are published test numbers.
const SAMPLE = `Dear support,

My name is Ayesha Khan and I was charged twice for order 88213 on 2026-11-04.

Please call me on 0300 1234567 or write to ayesha.khan@example.com. I paid with card 4111 1111 1111 1111 and my CNIC is 35202-1234567-1.

The refund can go to GB82 WEST 1234 5698 7654 32.

Thank you,
Ayesha Khan`;

const keep = new Set();
let current = { text: "", table: new Map() };

function el(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text; // never innerHTML: pasted text must not run as code
  if (className) node.className = className;
  return node;
}

/** Split text around the labels we made, and turn each one into a node. */
function draw(target, text, table, make) {
  const parts = text.split(/(\[[A-Z]+_\d+\])/);
  target.replaceChildren(...parts.filter(Boolean).map(p => table.has(p) ? make(p) : document.createTextNode(p)));
}

function update() {
  const text = $("input").value;
  const words = $("words").value.split(/[,،\n]/);
  const everything = mask(text, { words });
  current = mask(text, { words, keep });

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
      shown ? keep.delete(value) : keep.add(value);
      const at = [...$("found").children].indexOf(row);
      update();
      $("found").children[at]?.querySelector("button").focus();
    };
    row.append(el("span", KINDS[token.slice(1, token.lastIndexOf("_"))]), el("span", value), button);
    return row;
  }));
  updateReply();
}

function updateReply() {
  const reply = $("reply").value;
  draw($("restored"), reply, current.table, token => el("b", current.table.get(token)));
  $("copyReply").disabled = !reply.trim();
  const missing = [...current.table.keys()].filter(token => !reply.includes(token));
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
$("sample").onclick = () => { keep.clear(); $("input").value = SAMPLE; $("words").value = "Ayesha Khan"; $("reply").value = ""; update(); };
$("clear").onclick = () => { keep.clear(); $("input").value = $("words").value = $("reply").value = ""; update(); $("input").focus(); };
$("sample").click(); // show how it works straight away
