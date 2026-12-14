# Lion and Mouse Forest

A recitation game for learning "The Lion and the Mouse" by heart.
Live at https://lion-mouse-prompter.firofame.workers.dev

- **Forest path**: the speech is split into 5 levels (Opening, The Sleeping Lion, The Net, The Rescue, The Moral), then **The Big Stage** (the whole speech).
- **4 steps per level**: Read it (×1), Half hidden (×1.5), First letters (×2), From memory (×3). 1★ opens the next step, 2★ opens the next level, 2★ on every level opens the Big Stage.
- **Listening**: Gemini Live (`gemini-3.5-transcribe-live`) transcribes her voice; the words are matched to the script, scored live with streak multipliers (×2 at 10, ×3 at 25, ×4 at 50) and stars (60/80/95% correct).
- **Lion and mouse** cheer streaks, nudge with a hint after a pause, and celebrate finished levels.
- **Treasure Basket**: 12 stickers to collect.
- **Practice**: the auto-scrolling teleprompter, no microphone needed.
- Progress is saved on the device (`localStorage`, key `lm-game1`; old prompter scores carry over). Built for an iPad Air 2 on iOS 15.

## Layout

- `app/story.ts`: the speech text, split into levels. Edit the words here.
- `app/game/`: pure logic with tests: `text.ts` (tokens), `match.ts` (word matching), `score.ts`, `mask.ts` (difficulty steps), `progress.ts` (unlocks, stickers, saving), `audio.ts` (mic audio to 16 kHz PCM, Gemini Live messages, error wording).
- `app/ui/`: screens (`map`, `play`, `practice`, `basket`, `result`), `characters.ts`, `fx.ts`, `listen.ts` (mic + Gemini Live; times out, and stops cleanly if the mic or connection drops or the app goes to the background), `wake.ts` (keeps the screen on where supported).
- `index.html`, `app/main.ts`, `app/style.css`: the page shell, built by Vite for Safari 15.
- `src/index.ts` + `src/token.ts`: Cloudflare Worker. `POST /token` returns a single-use Gemini ephemeral token, so the API key never reaches the browser. The Worker holds no key: it asks Gemini through the `GEMINI` service binding to the private `gemini-gateway` Worker, which keeps the shared keys.
- `test/`: tests for matching, scoring, progress, audio helpers and the token endpoint (`npm test`).

## Deploy

```sh
npm install
npm test
cf deploy
```

Testing without a mic: on the play screen, `__lm.fake()` starts a run and `__lm.heard("good morning", true)` feeds it a transcript.
