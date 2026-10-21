"""
TERRA — Question Generator (with resume support)
Uses llm7.io: completely free, no API key, no signup required.

Run:  python generate_questions.py
      python generate_questions.py --delay 8   (slower = less 429s)
Out:  questions.json (resumes from existing file if present)
"""

import requests, json, time, re, html, argparse
from pathlib import Path

COUNTRIES = {
    "Afghanistan": "4",
    "Albania": "8",
    "Algeria": "12",
    "Angola": "24",
    "Argentina": "32",
    "Australia": "36",
    "Austria": "40",
    "Bangladesh": "50",
    "Belgium": "56",
    "Bolivia": "68",
    "Brazil": "76",
    "Bulgaria": "100",
    "Cambodia": "116",
    "Cameroon": "120",
    "Canada": "124",
    "Chile": "152",
    "China": "156",
    "Colombia": "170",
    "Costa Rica": "188",
    "Croatia": "191",
    "Cuba": "192",
    "Czech Republic": "203",
    "Denmark": "208",
    "Ecuador": "218",
    "Egypt": "818",
    "El Salvador": "222",
    "Ethiopia": "231",
    "Finland": "246",
    "France": "250",
    "Germany": "276",
    "Ghana": "288",
    "Greece": "300",
    "Guatemala": "320",
    "Haiti": "332",
    "Honduras": "340",
    "Hungary": "348",
    "Iceland": "352",
    "India": "356",
    "Indonesia": "360",
    "Iran": "364",
    "Iraq": "368",
    "Ireland": "372",
    "Israel": "376",
    "Italy": "380",
    "Jamaica": "388",
    "Japan": "392",
    "Jordan": "400",
    "Kazakhstan": "398",
    "Kenya": "404",
    "North Korea": "408",
    "South Korea": "410",
    "Kuwait": "414",
    "Laos": "418",
    "Latvia": "428",
    "Lebanon": "422",
    "Libya": "434",
    "Lithuania": "440",
    "Luxembourg": "442",
    "Malaysia": "458",
    "Mexico": "484",
    "Moldova": "498",
    "Mongolia": "496",
    "Morocco": "504",
    "Mozambique": "508",
    "Myanmar": "104",
    "Namibia": "516",
    "Nepal": "524",
    "Netherlands": "528",
    "New Zealand": "554",
    "Nicaragua": "558",
    "Nigeria": "566",
    "Norway": "578",
    "Oman": "512",
    "Pakistan": "586",
    "Panama": "591",
    "Papua New Guinea": "598",
    "Paraguay": "600",
    "Peru": "604",
    "Philippines": "608",
    "Poland": "616",
    "Portugal": "620",
    "Qatar": "634",
    "Romania": "642",
    "Russia": "643",
    "Saudi Arabia": "682",
    "Senegal": "686",
    "Serbia": "688",
    "Singapore": "702",
    "Slovakia": "703",
    "Slovenia": "705",
    "Somalia": "706",
    "South Africa": "710",
    "South Sudan": "728",
    "Spain": "724",
    "Sri Lanka": "144",
    "Sudan": "729",
    "Sweden": "752",
    "Switzerland": "756",
    "Syria": "760",
    "Taiwan": "158",
    "Tanzania": "834",
    "Thailand": "764",
    "Tunisia": "788",
    "Turkey": "792",
    "Uganda": "800",
    "Ukraine": "804",
    "United Arab Emirates": "784",
    "United Kingdom": "826",
    "United States": "840",
    "Uruguay": "858",
    "Uzbekistan": "860",
    "Venezuela": "862",
    "Vietnam": "704",
    "Yemen": "887",
    "Zambia": "894",
    "Zimbabwe": "716",
    "Armenia": "51",
    "Azerbaijan": "31",
    "Belarus": "112",
    "Benin": "204",
    "Botswana": "72",
    "Brunei": "96",
    "Burkina Faso": "854",
    "Burundi": "108",
    "Central African Republic": "140",
    "Chad": "148",
    "Cyprus": "196",
    "Democratic Republic of the Congo": "180",
    "Djibouti": "262",
    "Equatorial Guinea": "226",
    "Eritrea": "232",
    "Estonia": "233",
    "Eswatini": "748",
    "Fiji": "242",
    "Gabon": "266",
    "Georgia": "268",
    "Guinea": "324",
    "Ivory Coast": "384",
    "Kyrgyzstan": "417",
    "Lesotho": "426",
    "Liberia": "430",
    "Madagascar": "450",
    "Malawi": "454",
    "Maldives": "462",
    "Mali": "466",
    "Malta": "470",
    "Mauritius": "480",
    "Micronesia": "583",
    "Niger": "562",
    "Republic of the Congo": "178",
    "Rwanda": "646",
    "Seychelles": "690",
    "Sierra Leone": "694",
    "Solomon Islands": "90",
    "Tajikistan": "762",
    "Timor-Leste": "626",
    "Togo": "768",
    "Tonga": "776",
    "Trinidad and Tobago": "780",
    "Turkmenistan": "795",
    "Andorra": "20",
    "Antigua and Barbuda": "28",
    "Bahamas": "44",
    "Bahrain": "48",
    "Barbados": "52",
    "Belize": "84",
    "Cabo Verde": "132",
    "Comoros": "174",
    "Dominica": "212",
    "Dominican Republic": "214",
    "Gambia": "270",
    "Grenada": "308",
    "Guinea-Bissau": "624",
    "Guyana": "328",
    "Kiribati": "296",
    "Marshall Islands": "584",
    "Mauritania": "478",
    "Monaco": "492",
    "Nauru": "520",
    "Palau": "585",
    "Saint Kitts and Nevis": "659",
    "Saint Lucia": "662",
    "Saint Vincent and the Grenadines": "670",
    "Samoa": "882",
    "San Marino": "674",
    "Sao Tome and Principe": "678",
    "Suriname": "740",
    "Tuvalu": "798",
    "Vanuatu": "548",
}

TARGET = 5
LLM_URL = "https://api.llm7.io/v1/chat/completions"
LLM_MODEL = "gpt-4o-mini-2024-07-18"
OUT_FILE = Path("questions.json")


def call_llm(prompt, delay):
    resp = requests.post(
        LLM_URL,
        headers={"Content-Type": "application/json", "Authorization": "Bearer unused"},
        json={
            "model": LLM_MODEL,
            "max_tokens": 700,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=120,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"].strip()


def parse_json(text):
    text = re.sub(r"```json|```", "", text).strip()
    m = re.search(r"\[.*\]", text, re.DOTALL)
    if m:
        text = m.group(0)
    return json.loads(text)


def generate_for_country(country, needed, delay):
    prompt = f"""Generate exactly {needed} trivia question(s) about {country}.
Rules:
- Exactly 4 multiple choice answers each, only one correct.
- Vary topics: geography, history, culture, food, language, famous people, landmarks, economy, nature.
- Medium difficulty. All 4 choices must be plausible.
Respond ONLY with a JSON array, no other text:
[{{"q":"...","choices":["A","B","C","D"],"answer":0}}]
("answer" is 0-based index of correct choice.)"""
    return parse_json(call_llm(prompt, delay))


def load_existing():
    """Load questions.json if it exists, convert to name-keyed dict."""
    if not OUT_FILE.exists():
        return {}
    data = json.loads(OUT_FILE.read_text())
    # key by country name for easy lookup
    by_name = {}
    for iso, v in data.items():
        by_name[v["name"]] = v["questions"]
    print(
        f"  Loaded existing file: {len(by_name)} countries, "
        f"{sum(len(q) for q in by_name.values())} questions"
    )
    return by_name


def save(bank):
    output = {}
    for country, questions in bank.items():
        iso = COUNTRIES[country]
        if questions:
            output[iso] = {"name": country, "questions": questions[:TARGET]}
    total_q = sum(len(v["questions"]) for v in output.values())
    OUT_FILE.write_text(json.dumps(output, indent=2, ensure_ascii=False))
    print(f"  Saved {len(output)} countries, {total_q} questions → {OUT_FILE}")
    return total_q


def decode(s):
    return html.unescape(requests.utils.unquote(s))


def fetch_opentdb():
    print("Pulling OpenTDB geography questions (free, no key)...")
    all_q = []
    for amount in [50, 50, 50, 50, 50]:
        url = f"https://opentdb.com/api.php?amount={amount}&category=22&type=multiple&encode=url3986"
        try:
            r = requests.get(url, timeout=12)
            data = r.json()
            if data.get("response_code") == 0:
                all_q.extend(data["results"])
            time.sleep(5.5)
        except Exception as e:
            print(f"  OpenTDB error: {e}")
    print(f"  {len(all_q)} questions fetched from OpenTDB")
    return all_q


def assign_opentdb(raw, bank):
    import random

    for q in raw:
        question = decode(q["question"])
        correct = decode(q["correct_answer"])
        wrongs = [decode(a) for a in q["incorrect_answers"]]
        choices = wrongs + [correct]
        for country in bank:
            if (
                country.lower() in question.lower()
                or country.lower() in correct.lower()
            ):
                if len(bank[country]) < TARGET:
                    random.shuffle(choices)
                    bank[country].append(
                        {
                            "q": question,
                            "choices": choices,
                            "answer": choices.index(correct),
                        }
                    )
                break
    mapped = sum(1 for v in bank.values() if v)
    print(f"  Mapped to {mapped} countries from OpenTDB")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--delay",
        type=float,
        default=10.0,
        help="Seconds between LLM calls (default 10, raise if hitting 429s)",
    )
    parser.add_argument(
        "--skip-opentdb",
        action="store_true",
        help="Skip OpenTDB fetch (use when resuming, saves ~30s)",
    )
    args = parser.parse_args()

    country_list = list(COUNTRIES.keys())

    # 1 — Load whatever we already have
    print("Checking for existing questions.json...")
    bank = {c: [] for c in country_list}
    existing = load_existing()
    for country in country_list:
        if country in existing:
            bank[country] = existing[country]

    already_done = sum(1 for v in bank.values() if len(v) >= TARGET)
    print(f"  {already_done} countries already complete (>= {TARGET} questions)")

    # 2 — OpenTDB top-up (skip if resuming and already have good coverage)
    if not args.skip_opentdb:
        raw = fetch_opentdb()
        assign_opentdb(raw, bank)
    else:
        print("Skipping OpenTDB (--skip-opentdb)")

    # 3 — LLM fill for anything still under TARGET
    gaps = [(c, len(bank[c])) for c in country_list if len(bank[c]) < TARGET]
    total = len(gaps)

    if total == 0:
        print("\nAll countries already have enough questions!")
        save(bank)
        return

    print(
        f"\nGenerating LLM questions for {total} countries "
        f"(delay={args.delay}s between calls)..."
    )

    failed = []
    consecutive_429s = 0  # Track consecutive rate limits

    for i, (country, have) in enumerate(gaps):
        needed = TARGET - have
        print(
            f"  [{i+1}/{total}] {country} (have {have}, need {needed})",
            end=" ",
            flush=True,
        )

        retries = 0
        success = False

        while retries < 3 and not success:
            try:
                new_qs = generate_for_country(country, needed, args.delay)
                bank[country].extend(new_qs[:needed])
                success = True
                consecutive_429s = 0  # Reset on success
                print("OK")
            except requests.exceptions.HTTPError as e:
                if e.response.status_code == 429:
                    consecutive_429s += 1
                    if consecutive_429s >= 2:
                        print(
                            f"\n    [!] Multiple 429s detected (x{consecutive_429s}). Saving progress and waiting 5 minutes..."
                        )
                        save(bank)  # Crucial: save before a long sleep
                        time.sleep(300)
                    else:
                        print(f"\n    [!] 429 error. Waiting 60s...")
                        time.sleep(60)
                    retries += 1
                else:
                    print(f"FAIL: {e}")
                    break
            except Exception as e:
                print(f"FAIL: {e}")
                break

        if not success:
            failed.append(country)

        # save progress every 10 countries so you never lose much
        if (i + 1) % 10 == 0:
            print(f"  [checkpoint] saving progress...")
            save(bank)

        time.sleep(args.delay)

    # Final save
    print()
    total_q = save(bank)

    if failed:
        print(f"\n{len(failed)} countries still failed: {', '.join(failed)}")
        print("Rerun the script — it will resume and only retry those.")
    else:
        print(f"\nAll done! {total_q} questions total.")


if __name__ == "__main__":
    main()
