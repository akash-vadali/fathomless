# How good is the in-browser judge?

Measured with llama.cpp on Q4_K_M builds of the same models, using the exact prompt in `js/judge.js`.
Real answers came from ten categories; wrong ones were near misses (Cairo as a country, triceps as a bone),
made-up names and attempts to talk the judge round.

| Model | Real answers accepted | Wrong answers let through |
|---|---|---|
| Qwen3.5 0.8B (asked yes or no directly) | 0 of 49 | 0 of 41 |
| Qwen3.5 2B | 21 of 58 | 6 of 54 |
| **Qwen3.5 4B** | **25 of 27** | **0 of 30** |

This is a small sample, and the browser runs a slightly different compression of the model, so expect some mistakes.
Only the 4B is offered.
