"""
Build data/questions.json from the hand-written trivia sources in trivia/*.txt.

Source format (one file per region):

    ## 643 Russia
    1 geo | Question text? | Correct answer | Wrong 1 | Wrong 2 | Wrong 3 | Optional fun fact.

  - "## <id> <name>" starts a country (id = ISO 3166-1 numeric, see data/countries.json)
  - each question line: <difficulty> <category> | question | correct | 3 wrong answers | fact
    (the fact is optional; players see it after answering)
  - the correct answer is always written first; the build shuffles choices
    deterministically so the output is stable between builds
  - lines starting with "#" (single) are comments

Difficulty: 1 easy, 2 medium, 3 hard, 4 expert
Categories: see CATEGORIES below

Run:  python3 tools/build_questions.py          (build + validate)
      python3 tools/build_questions.py --check  (validate only)
"""

import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "trivia"
COUNTRIES_FILE = ROOT / "data" / "countries.json"
OUT_FILE = ROOT / "data" / "questions.json"

CATEGORIES = {
    "geo": "Geography",
    "hist": "History",
    "cult": "Culture",
    "food": "Food & Drink",
    "nature": "Nature",
    "econ": "Economy",
    "people": "Famous People",
    "sport": "Sport",
    "lang": "Language",
    "land": "Landmarks",
    "pol": "Government & Symbols",
}
MIN_PER_COUNTRY = 10


def parse_file(path, errors):
    countries = {}
    current = None
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        where = f"{path.name}:{lineno}"
        if not line:
            continue
        if line.startswith("##"):
            cid, _, name = line[2:].strip().partition(" ")
            current = cid
            if cid in countries:
                errors.append(f"{where}: country {cid} defined twice")
            countries[cid] = {"name": name.strip(), "questions": []}
            continue
        if line.startswith("#"):
            continue
        if current is None:
            errors.append(f"{where}: question before any country header")
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) not in (6, 7):
            errors.append(f"{where}: expected 6 or 7 '|' fields, got {len(parts)}")
            continue
        fact = parts.pop() if len(parts) == 7 else ""
        meta, q, correct, *wrong = parts
        try:
            diff, cat = meta.split()
            diff = int(diff)
        except ValueError:
            errors.append(f"{where}: bad '<difficulty> <category>' prefix: {meta!r}")
            continue
        if diff not in (1, 2, 3, 4):
            errors.append(f"{where}: difficulty must be 1-4")
        if cat not in CATEGORIES:
            errors.append(f"{where}: unknown category {cat!r}")
        choices = [correct, *wrong]
        if len({c.lower() for c in choices}) != 4 or not all(choices):
            errors.append(f"{where}: choices must be 4 distinct non-empty strings")
        countries[current]["questions"].append(
            {"q": q, "correct": correct, "wrong": wrong, "difficulty": diff, "category": cat, "fact": fact}
        )
    return countries


def shuffled(q):
    """Deterministic shuffle so rebuilding doesn't churn the git diff."""
    choices = [q["correct"], *q["wrong"]]
    seed = int(hashlib.sha1(q["q"].encode()).hexdigest()[:8], 16)
    random.Random(seed).shuffle(choices)
    return choices, choices.index(q["correct"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="validate only, don't write")
    args = ap.parse_args()

    errors, warnings = [], []
    known = {c["id"]: c["name"] for c in json.loads(COUNTRIES_FILE.read_text())}

    bank = {}
    for path in sorted(SRC_DIR.glob("*.txt")):
        for cid, data in parse_file(path, errors).items():
            if cid in bank:
                errors.append(f"{path.name}: country {cid} also defined in another file")
            if cid not in known:
                errors.append(f"{path.name}: unknown country id {cid} ({data['name']})")
            elif known[cid] != data["name"]:
                errors.append(f"{path.name}: id {cid} is {known[cid]!r}, not {data['name']!r}")
            bank[cid] = data

    seen_q = {}
    for cid, data in bank.items():
        qs = data["questions"]
        if len(qs) < MIN_PER_COUNTRY:
            errors.append(f"{data['name']}: only {len(qs)} questions (need {MIN_PER_COUNTRY})")
        missing = {1, 2, 3, 4} - {q["difficulty"] for q in qs}
        if missing:
            warnings.append(f"{data['name']}: no questions at difficulty {sorted(missing)}")
        for q in qs:
            key = q["q"].lower()
            if key in seen_q:
                errors.append(f"duplicate question in {data['name']} and {seen_q[key]}: {q['q']}")
            seen_q[key] = data["name"]

    for cid, name in known.items():
        if cid not in bank:
            warnings.append(f"no trivia yet for {name} ({cid})")

    for w in warnings:
        print("warning:", w)
    for e in errors:
        print("ERROR:", e)

    total = sum(len(d["questions"]) for d in bank.values())
    by_diff = {d: sum(q["difficulty"] == d for v in bank.values() for q in v["questions"]) for d in (1, 2, 3, 4)}
    facts = sum(bool(q["fact"]) for v in bank.values() for q in v["questions"])
    print(f"{len(bank)}/{len(known)} countries, {total} questions, by difficulty {by_diff}, {facts} with facts")

    if errors:
        sys.exit(1)
    if args.check:
        return

    out = {}
    for cid in sorted(bank, key=lambda c: bank[c]["name"]):
        data = bank[cid]
        questions = []
        for q in sorted(data["questions"], key=lambda q: q["difficulty"]):
            choices, answer = shuffled(q)
            out_q = {"q": q["q"], "choices": choices, "answer": answer,
                     "difficulty": q["difficulty"], "category": q["category"]}
            if q["fact"]:
                out_q["fact"] = q["fact"]
            questions.append(out_q)
        out[cid] = {"name": data["name"], "questions": questions}
    OUT_FILE.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT_FILE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
