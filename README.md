# Lion and Mouse Prompter

A teleprompter for practising and memorising the recitation "The Lion and the Mouse".
Live at https://lion-mouse-prompter.firofame.workers.dev

- Auto-scrolling prompter with speed, text size, acting tips and memory modes (All words, Half, First letters, Hidden).
- **Listen to me**: Gemini Live (`gemini-3.5-transcribe-live`) transcribes the reciter's voice, the page matches it against the script, follows along, marks missed words, gives hints and keeps a live score with streaks.
- Built to work on an old iPad (iOS 15).

## Layout

- `public/index.html` – the whole page (HTML, CSS, JS).
- `src/index.ts` – Cloudflare Worker: `POST /token` returns a single-use Gemini ephemeral token, so the API key never reaches the browser.
- `cloudflare.config.ts` – Worker config; needs the `GEMINI_KEY` secret.

## Deploy

```sh
npm install
cf workers secrets update GEMINI_KEY --worker lion-mouse-prompter --type secret_text --text "<key>"
cf deploy
```
