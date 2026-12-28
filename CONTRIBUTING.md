# Contributing

Issues and pull requests are welcome, in English or Italian. For something big, open an issue first.

- **Run the tests**: `node --test`. They use made-up data only.
- **No dependencies**: no packages, fonts or downloaded files. Drawings are made of rectangles in the code.
- **Read-only and local**: nothing may write to T3 Code or listen outside `127.0.0.1`. New data goes through the rules in [docs/data.md](docs/data.md).
- **Both languages**: every text on screen lives in `lang/en.mjs` and `lang/it.mjs`, with the same keys. A test checks it.
- **Names in English, comments in Italian**, short. If you do not write Italian, English comments are fine.
- **Quiet on screen**: no flashing, no overlaps, no text that changes quickly. If something is not known, say so.
- **No personal data** in code, tests, images or commits. Screenshots only from the demo.

How the code is laid out: [docs/code.md](docs/code.md). By contributing you agree that your work is released under the [MIT license](LICENSE).
