# Cyber War Arena

Three AI nations wage a simulated cyber war in your browser. They learn, adapt, ally and betray, and every move teaches a real MITRE ATT&CK technique.

> Work in progress. Everything is simulated. No real systems are attacked.

The original single-file version lives in [`prototype/`](prototype/) (v0 prototype).

## Optional: local AI narrator (Ollama)

This is a stretch feature for people running the game **on their own computer**. It is off by default, and the Settings switch only appears when the page is served from `localhost` or `127.0.0.1`, so it never runs for visitors of the public site.

What it does: a small local model writes each nation's one-sentence doctrine speech at the start of a match (shown in the command channel) and a two-sentence recap after a match (spoken by Rex). Everything else stays template-based. The model only writes text. It never changes game decisions, and the same seed still plays the same war with it on or off.

Setup (free, nothing leaves your computer):

1. Install [Ollama](https://ollama.com) and start it.
2. Download the model once: `ollama pull llama3.2:3b`
3. Run the game: `npm run dev`, open it, then Settings → **Local AI narrator (Ollama)**.

Notes:

- The game checks that Ollama answers on `http://localhost:11434` and that the model is installed, and tells you what is missing. When you switch it on, the model is quietly loaded in the background (the first load can take a few seconds).
- Each request times out after 4 seconds. If Ollama is slow, stopped or unreachable, the built-in text stays on screen and nothing breaks. Text that arrives after the next match has started is dropped.
- Output is cleaned before it is shown: tags, markdown and control characters are removed, speeches are capped at 200 characters and recaps at 320.
- **`OLLAMA_ORIGINS`:** Ollama's browser security allows pages from `localhost` and `127.0.0.1` by default, so `npm run dev` and `npm run preview` work without any setting. If you serve the game from a different address, allow it when starting Ollama, for example `OLLAMA_ORIGINS="http://my-machine:8080" ollama serve`. (On the Mac app, set it with `launchctl setenv OLLAMA_ORIGINS "http://my-machine:8080"` and restart Ollama.)
