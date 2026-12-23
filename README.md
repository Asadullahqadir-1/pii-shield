# PII Shield

Hides personal details before text reaches an AI model, then puts them back in the answer.

Runs on your own computer with a free local model. No API key, no paid service.

## Set up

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

1. Patterns find emails, phone numbers, bank cards, IBANs, Pakistani CNICs and IP addresses.
2. Card numbers and IBANs must also pass their official checksum, which avoids false alarms.
3. Each detail becomes a label such as `[EMAIL_1]`, and the model sees only the labels.
4. The real details are put back into the reply on your computer.

## Limits

- **It does not find names or street addresses.** Do not treat the result as anonymous.
- Unusual formats can slip through, so read the masked text before sharing it anywhere.
- The automated tests (`pytest`) use a stand-in for the model. Answer quality with a real model
  has not been measured.
