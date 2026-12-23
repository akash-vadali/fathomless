# How good is the in-browser judge?

Measured with llama.cpp on Q4_K_M builds of the same models, using the exact prompt and reply format in `js/judge.js`.
Answers came from categories that were not used while writing the prompt. Real answers were picked at random from the
lists, leaving out the obvious ones; near misses came from each category's `rejects`.

| Model | Offered to | Real answers accepted | Near misses let through |
|---|---|---|---|
| Qwen3.5 2B | phones and lighter computers | 32 of 48 | 9 of 48 |
| Qwen3.5 4B | computers with a good graphics card | 7 of 9 | 0 of 8 |

In the game the known near misses are refused before a model is asked, so what matters most there is the first column.
The 4B figures are from a short run; with an earlier prompt it accepted 25 of 27 and let through 0 of 30.
These are small samples, and browsers run a slightly different compression of the models, so expect mistakes.
The 0.8B was also tried, with a simpler prompt, and refused every answer.
