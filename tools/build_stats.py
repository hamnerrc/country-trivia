"""
Build data/stats.json: one number per country for every gamemode that needs data.

Sources (all free and public; downloads are cached in tools/.cache/):
  World Bank API      area, population, land area, GDP, GDP per capita, forest %, tourist arrivals
  CIA World Factbook  coastline, highest point, oil reserves, and fallbacks for gaps
                      (github.com/factbook/factbook.json)
  Wikipedia           bird species (intro of each "List of birds of X" page), coffee production,
                      all-time Olympic medals, World Cup appearances, living languages
  Mammal Diversity DB mammal species per country (mammaldiversity.org, mdd.csv)
  Nobel Prize API     laureates by country of birth (current borders)
  hand-compiled       flag colours (tools/flag_colours.csv)

Run:  python3 tools/build_stats.py            (uses cache; add --refresh to re-download)
"""

import argparse
import csv
import io
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
COUNTRIES_FILE = ROOT / "data" / "countries.json"
OUT_FILE = ROOT / "data" / "stats.json"
FLAG_FILE = ROOT / "tools" / "flag_colours.csv"
OVERRIDE_FILE = ROOT / "tools" / "stat_overrides.csv"
UA = "TerraTriviaGame/1.0 (personal geography game; python urllib)"

REFRESH = False


def fetch(url, name):
    path = CACHE / name
    if path.exists() and not REFRESH:
        return path.read_bytes()
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            break
        except Exception as e:  # network hiccup: back off and retry
            if attempt == 3:
                raise
            print(f"  retry {name}: {e}")
            time.sleep(5 + attempt * 10)
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return data


def num(text):
    """First number in a string like '37,653 km' or '80 billion barrels'."""
    m = re.search(r"-?\d[\d,]*(?:\.\d+)?", text)
    if not m:
        return None
    v = float(m.group().replace(",", ""))
    rest = text[m.end():m.end() + 12].lower()
    for word, mult in (("trillion", 1e12), ("billion", 1e9), ("million", 1e6)):
        if rest.strip().startswith(word):
            v *= mult
    return v


# ---------------------------------------------------------------- World Bank

def world_bank(indicator, date=None):
    q = f"date={date}" if date else "mrnev=1"
    url = f"https://api.worldbank.org/v2/country/all/indicator/{indicator}?format=json&per_page=20000&{q}"
    rows = json.loads(fetch(url, f"wb_{indicator}_{date or 'latest'}.json"))[1]
    return {r["countryiso3code"]: r["value"] for r in rows if r["value"] is not None}


# ------------------------------------------------------------------ Factbook

FACTBOOK_NAMES = {  # our name -> factbook "conventional short form" (or file code)
    "Bahamas": "The Bahamas", "Central African Republic": "ct", "Czech Republic": "Czechia",
    "Democratic Republic of the Congo": "DRC", "Dominican Republic": "dr",
    "Gambia": "The Gambia", "Ivory Coast": "iv", "Micronesia": "fm", "Myanmar": "Burma",
    "Republic of the Congo": "Congo (Brazzaville)", "United Arab Emirates": "ae",
    "Vatican City": "vt", "Palestine": "we",
}


def factbook():
    data = fetch("https://github.com/factbook/factbook.json/archive/refs/heads/master.zip", "factbook.zip")
    zf = zipfile.ZipFile(io.BytesIO(data))
    by_name, by_code = {}, {}
    for n in zf.namelist():
        if not n.endswith(".json") or n.count("/") != 2 or "/meta/" in n:
            continue
        d = json.loads(zf.read(n))
        code = n.rsplit("/", 1)[1][:-5]
        by_code[code] = d
        try:
            by_name[d["Government"]["Country name"]["conventional short form"]["text"]] = d
        except (KeyError, TypeError):
            pass
    return by_name, by_code


def fb_get(d, *path):
    for p in path:
        if not isinstance(d, dict) or p not in d:
            return None
        d = d[p]
    return d.get("text") if isinstance(d, dict) else d


# ----------------------------------------------------------------- Wikipedia

def wiki_html(title):
    url = ("https://en.wikipedia.org/w/api.php?action=parse&prop=text&format=json&redirects=1&page="
           + urllib.parse.quote(title))
    return json.loads(fetch(url, f"wp_{title}.json"))["parse"]["text"]["*"]


def wiki_tables(title):
    import pandas as pd
    return pd.read_html(io.StringIO(wiki_html(title)))


def clean_name(s):
    s = re.sub(r"\[.*?\]|\(.*?\)|\*|†|‡", "", str(s))
    return re.sub(r"\s+", " ", s).strip()


ALIASES = {
    "united states": "United States", "usa": "United States", "great britain": "United Kingdom",
    "russia": "Russia", "south korea": "South Korea", "korea, south": "South Korea",
    "north korea": "North Korea", "czechia": "Czech Republic", "côte d'ivoire": "Ivory Coast",
    "cote d'ivoire": "Ivory Coast", "côte d’ivoire": "Ivory Coast", "dr congo": "Democratic Republic of the Congo",
    "congo, democratic republic of the": "Democratic Republic of the Congo",
    "democratic republic of congo": "Democratic Republic of the Congo",
    "congo": "Republic of the Congo", "republic of congo": "Republic of the Congo",
    "the bahamas": "Bahamas", "the gambia": "Gambia", "chinese taipei": "Taiwan",
    "republic of ireland": "Ireland", "east timor": "Timor-Leste", "timor leste": "Timor-Leste",
    "cape verde": "Cabo Verde", "swaziland": "Eswatini", "macedonia": "North Macedonia",
    "burma": "Myanmar", "turkiye": "Turkey", "türkiye": "Turkey", "holy see": "Vatican City",
    "vatican": "Vatican City", "são tomé and príncipe": "Sao Tome and Principe",
    "federated states of micronesia": "Micronesia", "laos": "Laos", "lao pdr": "Laos",
    "viet nam": "Vietnam", "iran": "Iran", "syria": "Syria", "brunei darussalam": "Brunei",
    "state of palestine": "Palestine", "palestinian territories": "Palestine",
    "united kingdom of great britain and northern ireland": "United Kingdom",
    "korea dpr": "North Korea", "korea republic": "South Korea", "ir iran": "Iran",
    "independent olympic athletes": None,
}

# Historic teams folded into today's country (the convention FIFA and most medal tables use).
HISTORIC = {
    "soviet union": "Russia", "unified team": "Russia", "roc": "Russia",
    "russian olympic committee": "Russia", "olympic athletes from russia": "Russia",
    "west germany": "Germany", "east germany": "Germany", "united team of germany": "Germany",
    "yugoslavia": "Serbia", "fr yugoslavia": "Serbia", "serbia and montenegro": "Serbia",
    "czechoslovakia": "Czech Republic", "bohemia": "Czech Republic", "zaire": "Democratic Republic of the Congo",
    "dutch east indies": "Indonesia", "australasia": "Australia", "united arab republic": "Egypt",
}


class Matcher:
    def __init__(self, countries):
        self.by_lower = {c["name"].lower(): c["name"] for c in countries}

    def __call__(self, raw, historic=False):
        n = clean_name(raw).lower()
        n = re.sub(r"^the ", "", n) if n not in self.by_lower else n
        if n in self.by_lower:
            return self.by_lower[n]
        if n in ALIASES:
            return ALIASES[n]
        if historic and n in HISTORIC:
            return HISTORIC[n]
        return None


# --------------------------------------------------------------------- build

def main():
    global REFRESH
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true", help="re-download every source")
    REFRESH = ap.parse_args().refresh

    countries = json.loads(COUNTRIES_FILE.read_text())
    names = [c["name"] for c in countries]
    match = Matcher(countries)
    stats = {c["name"]: {} for c in countries}
    sources = {}

    def put(key, name, value):
        if name and value is not None and name in stats:
            stats[name][key] = value

    # World Bank ---------------------------------------------------------
    print("World Bank...")
    wb = {
        "area": world_bank("AG.SRF.TOTL.K2"),
        "land": world_bank("AG.LND.TOTL.K2"),
        "population": world_bank("SP.POP.TOTL"),
        "gdp": world_bank("NY.GDP.MKTP.CD"),
        "gdp_pc": world_bank("NY.GDP.PCAP.CD"),
        "forest": world_bank("AG.LND.FRST.ZS"),
        "tourists": world_bank("ST.INT.ARVL", 2019),  # 2019 = last year before COVID
    }
    for iso3, v in world_bank("ST.INT.ARVL").items():  # latest year for places with no 2019 figure
        wb["tourists"].setdefault(iso3, v)
    for c in countries:
        for key, table in wb.items():
            put(key, c["name"], table.get(c["iso3"]))
    sources.update({k: "World Bank" for k in wb})
    sources["tourists"] = "World Bank (2019, the last pre-COVID year)"

    # Factbook -----------------------------------------------------------
    print("Factbook...")
    fb_name, fb_code = factbook()
    for c in countries:
        key = FACTBOOK_NAMES.get(c["name"], c["name"])
        d = fb_name.get(key) or fb_code.get(key)
        if d is None:
            print("  no factbook entry for", c["name"])
            continue
        name = c["name"]
        coast = fb_get(d, "Geography", "Coastline")
        if coast:
            put("coastline", name, 0 if "landlocked" in coast else num(coast))
        high = fb_get(d, "Geography", "Elevation", "highest point")
        if high:
            m = re.search(r"(-?\d[\d,]*(?:\.\d+)?) m\b", high)  # first height in metres ("K2" is not a height)
            if m:
                put("high_point", name, float(m.group(1).replace(",", "")))
        oil = fb_get(d, "Energy", "Petroleum", "crude oil estimated reserves")
        put("oil", name, 0 if oil is None else num(oil))
        # fallbacks for places the World Bank skips (Taiwan, Vatican, ...)
        if "area" not in stats[name]:
            put("area", name, num(fb_get(d, "Geography", "Area", "total ") or fb_get(d, "Geography", "Area", "total") or ""))
        if "land" not in stats[name]:
            put("land", name, num(fb_get(d, "Geography", "Area", "land") or ""))
        if "population" not in stats[name]:
            put("population", name, num(fb_get(d, "People and Society", "Population", "total") or fb_get(d, "People and Society", "Population") or ""))
        if "gdp" not in stats[name]:
            put("gdp", name, num(fb_get(d, "Economy", "GDP (official exchange rate)") or ""))
        if "forest" not in stats[name]:
            lu = fb_get(d, "Geography", "Land use", "forest")
            put("forest", name, num(lu) if lu else None)
    # Palestine: the factbook splits it into the West Bank and Gaza
    if "gz" in fb_code:
        g = fb_code["gz"]
        for key, path in (("coastline", ("Geography", "Coastline")),):
            v = num(fb_get(g, *path) or "")
            if v:
                stats["Palestine"]["coastline"] = (stats["Palestine"].get("coastline") or 0) + v
    sources.update(coastline="CIA World Factbook", high_point="CIA World Factbook",
                   oil="CIA World Factbook")
    for name in names:
        s = stats[name]
        if "gdp_pc" not in s and s.get("gdp") and s.get("population"):
            s["gdp_pc"] = s["gdp"] / s["population"]
        if s.get("population") and (s.get("land") or s.get("area")):
            s["density"] = s["population"] / (s.get("land") or s["area"])
    sources["density"] = "Population ÷ land area"

    # Mammals ------------------------------------------------------------
    print("Mammal Diversity Database...")
    raw = fetch("https://raw.githubusercontent.com/mammaldiversity/mammaldiversity.github.io/master/assets/data/mdd.csv", "mdd.csv")
    mam = {}
    for r in csv.DictReader(io.StringIO(raw.decode("utf-8"))):
        if r["extinct"] == "1" or r["domestic"] == "1":
            continue
        for place in r["countryDistribution"].split("|"):
            place = place.strip().rstrip("?").strip()
            n = match(place) or {"Ivory Coast": "Ivory Coast"}.get(place)
            if n:
                mam[n] = mam.get(n, 0) + 1
    for n in names:
        put("mammals", n, mam.get(n, 0))
    sources["mammals"] = "Mammal Diversity Database"

    # Birds --------------------------------------------------------------
    print("Wikipedia bird lists...")
    the = {"Bahamas", "Gambia", "Central African Republic", "Czech Republic", "Democratic Republic of the Congo",
           "Dominican Republic", "Republic of the Congo", "United Arab Emirates", "United Kingdom",
           "United States", "Netherlands", "Philippines", "Comoros", "Maldives", "Marshall Islands",
           "Seychelles", "Solomon Islands"}
    titles = {n: f"List of birds of {'the ' if n in the else ''}{n}" for n in names}
    texts = {}
    order = sorted(titles)
    for i in range(0, len(order), 20):  # the API serves 20 intros per request
        chunk = order[i:i + 20]
        url = ("https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1"
               "&exlimit=20&redirects=1&format=json&titles=" + urllib.parse.quote("|".join(titles[n] for n in chunk)))
        q = json.loads(fetch(url, f"birds_{i:03d}.json"))["query"]
        alias = {r["from"]: r["to"] for r in q.get("normalized", []) + q.get("redirects", [])}
        by_title = {p["title"]: p.get("extract", "") for p in q["pages"].values()}
        for n in chunk:
            t = titles[n]
            while t in alias:
                t = alias[t]
            texts[n] = by_title.get(t, "")
        time.sleep(0.5)
    for n in names:
        text = texts.get(n, "")
        m = (re.search(r"(?:total of|includes?|included|has|have|contains?|comprises?|lists?|of)\s+(\d[\d,]*)\s+(?:confirmed |recorded |accepted |native |bird )?species", text)
             or re.search(r"(\d[\d,]*)\s+(?:confirmed |recorded |accepted |native |bird )?species", text))
        if m:
            put("birds", n, int(m.group(1).replace(",", "")))
    sources["birds"] = "Wikipedia 'List of birds of …' pages (mostly Clements/Avibase counts)"

    # Coffee -------------------------------------------------------------
    print("Wikipedia tables...")
    tab = wiki_tables("List_of_countries_by_coffee_production")[0]
    for _, r in tab.iterrows():
        put("coffee", match(r.iloc[0]), float(r.iloc[1]))
    for n in names:
        stats[n].setdefault("coffee", 0)
    sources["coffee"] = "Wikipedia (FAO production data, tonnes)"

    # Olympic medals (summer + winter, all time) -------------------------
    medals = {}
    tabs = wiki_tables("All-time_Olympic_Games_medal_table")
    tab = next(t for t in tabs if t.shape[1] == 16 and t.shape[0] > 100)
    for _, r in tab.iterrows():
        n = match(r.iloc[0], historic=True)
        total = r.iloc[15]
        try:
            total = float(str(total).replace(",", ""))
        except ValueError:
            continue
        if n:
            medals[n] = medals.get(n, 0) + total
    for n in names:
        put("medals", n, medals.get(n, 0))
    sources["medals"] = "Wikipedia all-time Olympic medal table (summer + winter; Soviet Union → Russia, East/West Germany → Germany, Yugoslavia → Serbia, Czechoslovakia → Czech Republic)"

    # World Cup appearances ----------------------------------------------
    wc = {}
    tab = wiki_tables("National_team_appearances_in_the_FIFA_World_Cup")[0]
    for _, r in tab.iterrows():
        n = match(r.iloc[0], historic=True)
        if n:
            wc[n] = max(wc.get(n, 0), int(r.iloc[1]))
    # the home nations play separately; England's record stands in for the UK
    for home in ("England", "Scotland", "Wales", "Northern Ireland"):
        for _, r in tab.iterrows():
            if clean_name(r.iloc[0]) == home and home == "England":
                wc["United Kingdom"] = int(r.iloc[1])
    for n in names:
        put("world_cup", n, wc.get(n, 0))
    sources["world_cup"] = "Wikipedia (FIFA men's World Cup appearances incl. 2026; England counts for the UK)"

    # Languages ----------------------------------------------------------
    tab = wiki_tables("List_of_countries_by_number_of_languages")[0]
    for _, r in tab.iterrows():
        try:
            put("languages", match(r.iloc[0]), float(r.iloc[1]))
        except (ValueError, TypeError):
            pass
    sources["languages"] = "Wikipedia (Ethnologue established living languages)"

    # Nobel laureates by birth country -----------------------------------
    print("Nobel API...")
    laureates = json.loads(fetch("https://api.nobelprize.org/2.1/laureates?limit=2000&format=json", "nobel.json"))["laureates"]
    nob = {}
    for l in laureates:
        place = (((l.get("birth") or {}).get("place") or {}).get("countryNow") or {}).get("en")
        n = match(place) if place else None
        if place and not n:
            n = {"USA": "United States", "the Netherlands": "Netherlands", "Northern Ireland": "United Kingdom",
                 "Scotland": "United Kingdom", "Guadeloupe": "France", "Faroe Islands (Denmark)": "Denmark"}.get(place)
        if n:
            nob[n] = nob.get(n, 0) + 1
    for n in names:
        put("nobel", n, nob.get(n, 0))
    sources["nobel"] = "Nobel Prize API (laureates by birth country, today's borders)"

    # Flags --------------------------------------------------------------
    if FLAG_FILE.exists():
        for r in csv.DictReader(FLAG_FILE.open(encoding="utf-8")):
            put("flag_colours", r["country"], int(r["colours"]))
        sources["flag_colours"] = "Hand-compiled (distinct colours on the national flag, counting white and black)"

    # Hand fixes for gaps and known-bad source values --------------------
    for r in csv.DictReader(OVERRIDE_FILE.open(encoding="utf-8")):
        n = match(r["country"]) or r["country"]
        if n not in stats:
            print("  override for unknown country", r["country"])
            continue
        stats[n][r["stat"]] = float(r["value"])
    for name in names:  # recompute derived values after overrides
        s = stats[name]
        if s.get("population") and (s.get("land") or s.get("area")):
            s["density"] = s["population"] / (s.get("land") or s["area"])

    # Report + write -----------------------------------------------------
    keys = sorted({k for s in stats.values() for k in s})
    ok = True
    for k in keys:
        missing = [n for n in names if stats[n].get(k) is None]
        if missing:
            print(f"  {k}: missing {len(missing)}: {', '.join(missing[:12])}{' …' if len(missing) > 12 else ''}")
    out = {"sources": sources, "countries": {}}
    for c in countries:
        s = stats[c["name"]]
        out["countries"][c["id"]] = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in sorted(s.items())}
    OUT_FILE.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT_FILE.relative_to(ROOT)}")
    return ok


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
