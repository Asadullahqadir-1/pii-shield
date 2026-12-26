// Every text on the page, in English and Urdu. {0} is filled in by t().
const TEXTS = {
  title: ["PII Shield: hide personal details before you ask an AI", "PII Shield: اے آئی سے پوچھنے سے پہلے ذاتی معلومات چھپائیں"],
  heading: ["Black out personal details before you ask an AI", "اے آئی سے پوچھنے سے پہلے اپنی ذاتی معلومات چھپائیں"],
  intro: ["Paste a message, share the safe copy, then put the real details back into the reply. This page is blocked from sending your text anywhere.",
    "اپنا پیغام پیسٹ کریں، محفوظ نقل شیئر کریں، پھر جواب میں اصل معلومات واپس لگائیں۔ یہ صفحہ آپ کا متن کہیں نہیں بھیج سکتا۔"],
  step1: ["1. Paste your message", "1۔ اپنا پیغام پیسٹ کریں"],
  sample: ["Use a sample", "نمونہ دیکھیں"],
  // Everything in the samples is made up. The card and IBAN are published test numbers.
  sampleText: [`Dear support,

My name is Ayesha Khan and I was charged twice for order 88213 on 2026-11-04.

Please call me on 0300 1234567 or write to ayesha.khan@example.com. I paid with card 4111 1111 1111 1111 and my CNIC is 35202-1234567-1.

The refund can go to GB82 WEST 1234 5698 7654 32.

Thank you,
Ayesha Khan`,
    `محترم جناب،

میرا نام عائشہ خان ہے اور آرڈر 88213 کے پیسے مجھ سے دو بار لیے گئے۔

مجھے 0300 1234567 پر فون کریں یا ayesha.khan@example.com پر لکھیں۔ میں نے کارڈ 4111 1111 1111 1111 سے ادائیگی کی، اور میرا شناختی کارڈ نمبر 35202-1234567-1 ہے۔

رقم GB82 WEST 1234 5698 7654 32 میں واپس بھیج دیں۔

شکریہ،
عائشہ خان`],
  sampleName: ["Ayesha Khan", "عائشہ خان"],
  clear: ["Clear", "صاف کریں"],
  inputHint: ["Paste a letter, email or chat here, or drop a Word, PDF or text file", "خط، ای میل یا چیٹ یہاں پیسٹ کریں، یا ورڈ، پی ڈی ایف یا ٹیکسٹ فائل یہاں چھوڑیں"],
  open: ["Open a file", "فائل کھولیں"],
  pick: ["Hide selected words", "منتخب الفاظ چھپائیں"],
  words: ["Names to hide, separated by commas", "چھپانے والے نام، درمیان میں کوما لگائیں"],
  wordsHint: ["Ayesha Khan, Bilal", "عائشہ خان، بلال"],
  wordsNote: ["Only some names and addresses are suggested. For anything else, select the words above and press Hide selected words.",
    "صرف کچھ نام اور پتے تجویز کیے جاتے ہیں۔ باقی کے لیے اوپر الفاظ منتخب کریں اور ”منتخب الفاظ چھپائیں“ دبائیں۔"],
  step2: ["2. Share this copy", "2۔ یہ نقل شیئر کریں"],
  copy: ["Copy safe text", "محفوظ متن کاپی کریں"],
  paperHint: ["Your safe copy appears here.", "آپ کی محفوظ نقل یہاں نظر آئے گی۔"],
  found: ["What was hidden", "کیا کچھ چھپایا گیا"],
  step3: ["3. Paste the AI's reply", "3۔ اے آئی کا جواب پیسٹ کریں"],
  replyHint: ["Paste the reply here, with labels such as [PHONE_1] still in it", "جواب یہاں پیسٹ کریں، جس میں [PHONE_1] جیسے لیبل موجود ہوں"],
  restoredHint: ["The reply with your real details appears here.", "آپ کی اصل معلومات کے ساتھ جواب یہاں نظر آئے گا۔"],
  copyReply: ["Copy finished text", "مکمل متن کاپی کریں"],
  finds: ["Finds emails, phone numbers, bank cards, bank accounts, IBANs, Pakistani CNICs, passport numbers, tax numbers, birth dates, number plates, passwords, API keys and IP addresses. It can miss unusual formats, so read the safe copy before you share it.",
    "یہ صفحہ ای میل، فون نمبر، بینک کارڈ، بینک اکاؤنٹ، IBAN، شناختی کارڈ، پاسپورٹ، ٹیکس نمبر، تاریخ پیدائش، گاڑی کا نمبر، پاس ورڈ، API key اور IP address ڈھونڈتا ہے۔ کچھ چیزیں رہ سکتی ہیں، اس لیے شیئر کرنے سے پہلے محفوظ نقل پڑھ لیں۔"],
  source: ["Source code on GitHub", "سورس کوڈ GitHub پر"],
  oneHidden: ["1 detail hidden. Read it through once before you share it.", "1 چیز چھپائی گئی۔ شیئر کرنے سے پہلے ایک بار پڑھ لیں۔"],
  manyHidden: ["{0} details hidden. Read it through once before you share it.", "{0} چیزیں چھپائی گئیں۔ شیئر کرنے سے پہلے ایک بار پڑھ لیں۔"],
  noneHidden: ["Nothing was hidden. Check for names or addresses yourself.", "کچھ نہیں چھپایا گیا۔ نام اور پتے خود دیکھ لیں۔"],
  hideIt: ["Hide it", "چھپائیں"],
  leave: ["Leave visible", "نظر آنے دیں"],
  suggest: ["Still visible. Is this personal?", "یہ ابھی نظر آ رہا ہے۔ کیا یہ ذاتی ہے؟"],
  hide: ["Hide {0}", "{0} چھپائیں"],
  hidden: ["Hidden: {0}", "چھپا دیا گیا: {0}"],
  hasLabel: ["That part has a hidden detail in it. Select only visible words.", "اس حصے میں پہلے سے چھپی ہوئی چیز ہے۔ صرف نظر آنے والے الفاظ منتخب کریں۔"],
  selectFirst: ["Select some words first, in your message or in the safe copy.", "پہلے اپنے پیغام یا محفوظ نقل میں کچھ الفاظ منتخب کریں۔"],
  missing: ["Not in the reply: {0}. That may be fine.", "جواب میں موجود نہیں: {0}۔ ہو سکتا ہے یہ ٹھیک ہو۔"],
  allBack: ["Every detail is back in place.", "تمام معلومات واپس لگ گئی ہیں۔"],
  copied: ["Copied", "کاپی ہو گیا"],
  copyByHand: ["Select and copy by hand", "خود منتخب کر کے کاپی کریں"],
  reading: ["Reading {0}…", "{0} پڑھی جا رہی ہے…"],
  opened: ["Opened {0}. Only its text is used, without pictures.", "{0} کھل گئی۔ صرف متن لیا گیا ہے، تصویریں نہیں۔"],
  tooLarge: ["That file is too large. Copy the part you need and paste it instead.", "یہ فائل بہت بڑی ہے۔ ضرورت کا حصہ کاپی کر کے یہاں پیسٹ کریں۔"],
  noText: ["No text was found. If it is a scan or a photo, the page cannot read it.", "کوئی متن نہیں ملا۔ یہ صفحہ اسکین یا تصویر نہیں پڑھ سکتا۔"],
  notReadable: ["That file cannot be read. Use a Word (.docx), PDF or text file.", "یہ فائل نہیں پڑھی جا سکتی۔ ورڈ (.docx)، پی ڈی ایف یا ٹیکسٹ فائل استعمال کریں۔"],
  damaged: ["That file is damaged, or it is not a real Word or PDF file.", "یہ فائل خراب ہے، یا اصل ورڈ یا پی ڈی ایف فائل نہیں ہے۔"],
  locked: ["That PDF needs a password. Open it, copy the text and paste it here.", "اس پی ڈی ایف پر پاس ورڈ لگا ہے۔ اسے کھولیں، متن کاپی کریں اور یہاں پیسٹ کریں۔"],
  EMAIL: ["Email", "ای میل"],
  PHONE: ["Phone", "فون"],
  CARD: ["Bank card", "بینک کارڈ"],
  ACCOUNT: ["Account", "بینک اکاؤنٹ"],
  IBAN: ["IBAN", "IBAN"],
  CNIC: ["CNIC", "شناختی کارڈ"],
  PASSPORT: ["Passport", "پاسپورٹ"],
  IP: ["IP address", "IP address"],
  NAME: ["Name", "نام"],
  DOB: ["Birth date", "تاریخ پیدائش"],
  TAX: ["Tax number", "ٹیکس نمبر"],
  PLATE: ["Number plate", "گاڑی کا نمبر"],
  SECRET: ["Password or key", "پاس ورڈ یا key"],
  ADDRESS: ["Address", "پتہ"],
  DETAIL: ["Your choice", "آپ کا انتخاب"],
};

export const LANGUAGES = ["en", "ur"];
let language = 0;

export const t = (key, value) => TEXTS[key][language].replace("{0}", () =>
  language ? `\u2068${value}\u2069` : value); // invisible marks that keep English text in Urdu sentences in order

export function setLanguage(code) {
  language = Math.max(0, LANGUAGES.indexOf(code));
  document.documentElement.lang = LANGUAGES[language];
  document.documentElement.dir = language ? "rtl" : "ltr";
  document.title = t("title");
  for (const node of document.querySelectorAll("[data-t]")) node.textContent = t(node.dataset.t);
  for (const node of document.querySelectorAll("[data-hint]")) node.placeholder = t(node.dataset.hint);
  for (const node of document.querySelectorAll("[data-empty-key]")) node.dataset.empty = t(node.dataset.emptyKey);
}

export { TEXTS };
