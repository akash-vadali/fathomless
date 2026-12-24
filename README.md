# Fathomless

An endless trivia dive for the browser. You get a category and 25 seconds. Name one thing that fits: the rarer it is, the deeper you sink. Play a quick dive of 7 prompts, or an endless one.

## Run it

It is a static site with no build step and nothing to install beyond Python 3.8 or later.

```bash
python3 play.py
```

This opens the game at `http://localhost:8765/`. If Ollama or LM Studio is running with a Qwen model, Qwen also judges answers that are not on the list. Without a model the game works the same, using only the listed answers.

To see which model it found:

```bash
python3 tools/qwen.py
```

Set `QWEN_MODEL` to an exact model name to choose a different one.

## Qwen on the public site

GitHub Pages only serves files, so no model runs there. Instead, players can press **Turn Qwen on**, which downloads a small Qwen once and runs it inside their own browser with [web-llm](https://github.com/mlc-ai/web-llm):

- Phones and lighter computers get Qwen3.5 2B (1.1 GB). It misses about a third of real answers.
- Computers with a good graphics card get Qwen3.5 4B (2.4 GB), which is much better.

It needs a browser with WebGPU; elsewhere the button does not appear. Answers it accepts score as Rare, and it can never award the gem. Test results: [tests/browser_judge.md](tests/browser_judge.md).

## Your own Qwen, on your phone

```bash
python3 play.py --phone
```

This prints an address to open on a phone on the same Wi-Fi. The phone plays, and the Qwen on your computer judges. Anyone on that Wi-Fi can use it while it runs.

## Scoring

| Tier | Points | Depth |
|---|---|---|
| Plankton | 10 | 100 m |
| Too Clever | 15 | 150 m |
| Schooler | 30 | 300 m |
| Rare | 60 | 600 m |
| Deep Cut | 85 | 850 m |
| One in a Krillion | 100 | 1,000 m |

Each category has exactly one One in a Krillion answer. Qwen can never award it.

## Add a category

1. Add a block to a text file in `content/`:

   ```
   == planet | Science
   prompt: Name a planet
   rule: Planets of our solar system.
   plankton: Earth; Mars; Jupiter; Saturn; Venus
   clever: Planet Hollywood
   schooler: Neptune
   rare: Uranus
   deep: Ceres = dwarf planet ceres, 1 ceres
   gem: Mercury
   rejects: Moon; Sun
   ```

   Separate answers with `;`. Put other names after `=`, separated by commas. `rejects` lists tempting wrong answers. Small typos are forgiven automatically.

2. Import and check it:

   ```bash
   python3 tools/import_text.py content/yourfile.txt
   ```

   ```bash
   python3 tools/validate.py
   ```

The validator fails on duplicates, missing tiers, anything but one gem, malformed answers, and any accepted answer that is also in `rejects`. It cannot know facts, so check those yourself.

## Generate categories with your own Qwen

`content/categories.txt` lists 490 categories, one per line. With Ollama or LM Studio's local server running, try two first:

```bash
python3 tools/generate.py --limit 2
```

Then do them all, uploading to GitHub after every 5 so the live site grows as it goes:

```bash
python3 tools/generate.py --push
```

It aims for 100 answers per category, ranked by rarity, and stops early where that many do not exist (there are only 50 US states). It prints the time left. Use `--target 300` for longer lists. Stop it whenever you like and run it again: it carries on from the step where it stopped.

Until a category has been generated, the game uses a hand-written stand-in from `data/standins/` if there is one.

To add a category this way, add a line to the file and run it again.

Local models make things up, so each list is checked a second time by the model without seeing its first opinion, and only answers it confirms are kept. The most obscure answers must also have a page on English Wikipedia: the script looks those names up there, and leaves them out if it cannot reach it. That still lets mistakes through. To pick random answers to check by hand:

```bash
python3 tools/sample.py 100
```

## Tests

```bash
python3 tests/judge_test.py
```

```bash
python3 tests/generate_test.py
```

```bash
node tests/parity.mjs
```

```bash
node tests/deck.mjs
```

```bash
node tests/browser_judge.mjs
```

`tests/play.js` plays the game in a real browser and needs Playwright.

## Credits

The rarity-dive idea and pacing are inspired by [Krillion](https://krillion.io/). This project is not connected to it: the code, pixel art, sounds and questions here are its own. The scenery in `art/` is rendered by `tools/art.py`. The fonts are VT323 and Pixelify Sans, under the SIL Open Font License (see `fonts/`).
