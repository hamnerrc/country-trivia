# TERRA

Geography trivia, heading toward a real-time multiplayer game. Plain JS modules, no build step. Run with `python3 -m http.server`.

- The design: `docs/GAME_DESIGN.md` and `docs/GAMEMODES.md`. The developer's answers in `docs/QUESTIONS_FOR_YOU.md` are decisions; ask before going against one.
- `js/engine.js` rules · `js/modes.js` gamemodes · `js/net.js` multiplayer · `js/map.js` map · `js/app.js` page.
- `npm test` before and after changes to the engine or modes.
- Trivia is written in `trivia/*.txt` (`2 hist | Question? | Correct | Wrong 1 | Wrong 2 | Wrong 3`). Then run `python3 tools/build_questions.py`, which validates it and writes `data/questions.json`.
- Never open `data/questions.json`, `data/world.json` or `js/vendor/` (blocked in `.claude/settings.json`). They are generated or third-party.
