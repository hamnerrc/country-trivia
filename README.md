# TERRA — Global Trivia

A geography trivia game. The goal is a multiplayer game where players claim countries by
answering trivia questions, and score them according to the round's gamemode. See
`docs/GAME_DESIGN.md`.

## Layout
```
index.html                 the current single-player quiz page
css/style.css              styles
js/app.js                  quiz logic
data/countries.json        194 countries (ISO 3166-1 numeric id + name)
data/questions.json        GENERATED trivia bank; don't edit by hand
trivia/*.txt               hand-written trivia sources, one file per region
tools/build_questions.py   validates trivia/*.txt and builds data/questions.json
tools/cli_quiz.py          terminal version of the quiz
docs/                      design doc, gamemode proposals, open questions
```

## Run it
```
python3 -m http.server     # then open http://localhost:8000
```
The page loads JSON with `fetch`, so opening `index.html` directly from disk won't work.

## Editing trivia
Each line in `trivia/*.txt` looks like this:
```
2 hist | Question text? | Correct answer | Wrong 1 | Wrong 2 | Wrong 3
```
The first number is the difficulty: 1 easy, 2 medium, 3 hard, 4 expert. The word after it is
the category. Always put the correct answer first; the build shuffles the choices. Then run:
```
python3 tools/build_questions.py
```
The build checks that every country has at least 10 questions, that every question has 4
distinct choices, and that no question appears twice.
