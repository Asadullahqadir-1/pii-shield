# PII Shield

Hides personal details before text reaches an AI model, then puts them back in the answer.

**Try it: https://pii-shield-omega.vercel.app**

![The web page, with details in a letter covered by black labels](docs/screenshot.png)

There are two versions:

- **Web page** (`web/`): paste a text or open a Word, PDF or text file, copy the safe text, then paste
  the AI's reply to put the details back. It needs no AI model and no server. A Content Security
  Policy stops the page from sending anything, so your text stays in the browser.
- **Command line** (`shield.py`): does the whole round trip with a free model on your own computer.

The web page is in English and Urdu.

To run the web page yourself: `python -m http.server -d web`, then open http://localhost:8000.

## Set up the command line version

Install [Ollama](https://ollama.com) and Python 3.11 or newer, then:

```
ollama create local-ai -f Modelfile
pip install -r requirements.txt
```

## Use it

```
python shield.py letter.txt
python shield.py letter.txt "Rewrite this politely"
python shield.py letter.txt --words "Ayesha Khan, Bilal"      # hides these names too
python shield.py letter.txt --hide "House 12, Street 5"       # hides exactly this text
```

To use an AI on a website, hide the details first and put them back afterwards:

```
python shield.py letter.txt --keep letter.private.json
python shield.py reply.txt --restore letter.private.json
```

Copy the masked text into the website, and save its reply as `reply.txt`. The `.private.json` file holds
your real details, so never share it. Git ignores files with that ending.

## How it works

1. Patterns find emails, phone numbers, bank cards, bank accounts, IBANs, Pakistani CNICs, passport
   numbers, tax numbers, birth dates, number plates, passwords, API keys and IP addresses, also with the special spaces and long dashes that Word uses.
2. Card numbers and IBANs must also pass their official checksum, which avoids false alarms.
3. Each detail becomes a label such as `[EMAIL_1]`, and the model sees only the labels.
4. Likely names and street addresses are suggested, and you decide whether to hide them. Names come
   from a built-in list and from words such as "My name is" or "Regards".
5. The real details are put back into the reply on your computer, even if the AI changed a label
   a little, such as `[email_1]`.

## Limits

- **It suggests only some names and addresses.** On the web page, select anything else and press **Hide
  selected words**. Do not treat the result as anonymous.
- A plain number of 9 to 15 digits is hidden as a phone number unless the words around it say that it
  is money, an order or something similar. Hiding too much is safer than hiding too little.
- Without the word "passport" nearby, a passport number is found only as two capital letters and seven
  digits, such as `AB1234567`. Account numbers, tax numbers,
  number plates and birth dates need a word such as "account" or "born" in front.
- On the web page, press **Leave visible** to keep something that was hidden by mistake.
- From a Word or PDF file only the text is read, without headers and footers, and a scan has no text to
  read. PDF files are read by [PDF.js](https://mozilla.github.io/pdf.js/), which is included here.
- Unusual formats can slip through, so read the masked text before sharing it anywhere.
- The Python and browser versions share one set of test cases (`cases.json` and `suggestions.json`): run `pytest` and
  `node --test`.
- The automated tests use a stand-in for the model. Answer quality with a real model
  has not been measured.
