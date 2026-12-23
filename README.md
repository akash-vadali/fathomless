# Fathomless

An endless trivia dive for the browser. You get a category and 25 seconds. Name one thing that fits: the rarer it is, the deeper you sink.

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

## Tests

```bash
python3 tests/judge_test.py
```

```bash
node tests/parity.mjs
```

`tests/play.js` plays the game in a real browser and needs Playwright.

## Credits

The rarity-dive idea and pacing are inspired by [Krillion](https://krillion.io/). This project is not connected to it: the code, pixel art, sounds and questions here are its own. The fonts are Jersey 15 and Pixelify Sans, under the SIL Open Font License (see `fonts/`).
