# PII Shield

Hides personal details before text reaches an AI model, then puts them back in the answer.

**Try it: https://pii-shield-omega.vercel.app**

![The web page, with details in a letter covered by black labels](docs/screenshot.png)

There are two versions:

- **Web page** (`web/`): hide details, copy the safe text, then paste the AI's reply to put them
  back. It needs no AI model and no server. A Content Security Policy stops the page from making
  network requests, so pasted text stays in the browser.
- **Command line** (`shield.py`): does the whole round trip with a free model on your own computer.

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
```

## How it works

1. Patterns find emails, phone numbers, bank cards, IBANs, Pakistani CNICs, passport numbers and
   IP addresses.
2. Card numbers and IBANs must also pass their official checksum, which avoids false alarms.
3. Each detail becomes a label such as `[EMAIL_1]`, and the model sees only the labels.
4. The real details are put back into the reply on your computer.

## Limits

- **It does not find names or street addresses.** Do not treat the result as anonymous.
- Passport numbers are found only as two capital letters and seven digits, such as `AB1234567`.
  Other codes in that shape are hidden too. On the web page, press **Leave visible** to keep one.
- Unusual formats can slip through, so read the masked text before sharing it anywhere.
- The Python and browser versions share one set of test cases (`cases.json`): run `pytest` and
  `node --test`.
- The automated tests use a stand-in for the model. Answer quality with a real model
  has not been measured.
