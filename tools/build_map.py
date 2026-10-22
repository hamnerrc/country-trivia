"""
Build data/world.json (map shapes) and data/neighbours.json (land borders, for Napoleon mode).

Source: world-atlas 2.0.2 countries-50m TopoJSON (Natural Earth), which uses the same ISO 3166-1
numeric ids as data/countries.json (zero-padded there; we strip the zeros).

Run:  python3 tools/build_map.py
"""

import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json"

# Shapes with no id (or the wrong one) in Natural Earth, mapped to our ids.
FIX_BY_NAME = {
    "Kosovo": "383",
    "Somaliland": "706",       # drawn as part of Somalia
    "N. Cyprus": "196",        # drawn as part of Cyprus
    "Ashmore and Cartier Is.": None,
    "Indian Ocean Ter.": None,
    "Siachen Glacier": None,
}

# Sea crossings that count as borders in Napoleon mode (tunnels, bridges, short straits).
SEA_LINKS = [
    ("826", "250"),  # UK - France (Channel Tunnel)
    ("826", "372"),  # UK - Ireland (Northern Ireland already borders; harmless)
    ("208", "752"),  # Denmark - Sweden (Øresund Bridge)
    ("724", "504"),  # Spain - Morocco (Strait of Gibraltar)
    ("380", "470"),  # Italy - Malta
    ("392", "410"),  # Japan - South Korea
    ("144", "356"),  # Sri Lanka - India
    ("702", "458"),  # Singapore - Malaysia (causeway)
    ("48", "682"),   # Bahrain - Saudi Arabia (causeway)
    ("36", "598"),   # Australia - Papua New Guinea (Torres Strait)
    ("36", "554"),   # Australia - New Zealand
    ("554", "242"),  # New Zealand - Fiji
    ("352", "578"),  # Iceland - Norway
    ("352", "304"),  # Iceland - Greenland
    ("304", "124"),  # Greenland - Canada
    ("840", "643"),  # USA - Russia (Bering Strait)
    ("840", "44"),   # USA - Bahamas
    ("840", "192"),  # USA - Cuba
    ("192", "388"),  # Cuba - Jamaica
    ("192", "332"),  # Cuba - Haiti
    ("214", "630"),  # Dominican Republic - Puerto Rico
    ("780", "862"),  # Trinidad and Tobago - Venezuela
    ("780", "308"),  # Trinidad and Tobago - Grenada
    ("308", "670"),  # Grenada - St Vincent
    ("670", "662"),  # St Vincent - St Lucia
    ("662", "52"),   # St Lucia - Barbados
    ("662", "212"),  # St Lucia - Dominica
    ("212", "28"),   # Dominica - Antigua and Barbuda
    ("28", "659"),   # Antigua - St Kitts and Nevis
    ("659", "630"),  # St Kitts - Puerto Rico
    ("132", "686"),  # Cabo Verde - Senegal
    ("678", "266"),  # Sao Tome - Gabon
    ("174", "508"),  # Comoros - Mozambique
    ("174", "450"),  # Comoros - Madagascar
    ("450", "480"),  # Madagascar - Mauritius
    ("450", "690"),  # Madagascar - Seychelles
    ("450", "508"),  # Madagascar - Mozambique
    ("462", "356"),  # Maldives - India
    ("608", "158"),  # Philippines - Taiwan
    ("158", "156"),  # Taiwan - China
    ("608", "458"),  # Philippines - Malaysia
    ("360", "702"),  # Indonesia - Singapore
    ("392", "643"),  # Japan - Russia
    ("40", "703"),   # (already borders) Austria - Slovakia
    ("196", "792"),  # Cyprus - Turkey
    ("196", "422"),  # Cyprus - Lebanon
    ("818", "682"),  # Egypt - Saudi Arabia (Red Sea)
    ("887", "262"),  # Yemen - Djibouti (Bab-el-Mandeb)
    ("96", "458"),   # Brunei - Malaysia
    ("598", "90"),   # Papua New Guinea - Solomon Islands
    ("90", "548"),   # Solomon Islands - Vanuatu
    ("548", "242"),  # Vanuatu - Fiji
    ("242", "776"),  # Fiji - Tonga
    ("242", "882"),  # Fiji - Samoa
    ("242", "798"),  # Fiji - Tuvalu
    ("798", "296"),  # Tuvalu - Kiribati
    ("296", "520"),  # Kiribati - Nauru
    ("296", "584"),  # Kiribati - Marshall Islands
    ("584", "583"),  # Marshall Islands - Micronesia
    ("583", "585"),  # Micronesia - Palau
    ("585", "608"),  # Palau - Philippines
    ("626", "36"),   # Timor-Leste - Australia
]


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    raw = CACHE / "countries-50m.json"
    if not raw.exists():
        raw.write_bytes(urllib.request.urlopen(URL, timeout=60).read())
    topo = json.loads(raw.read_text())
    ours = {c["id"] for c in json.loads((ROOT / "data" / "countries.json").read_text())}

    geoms = topo["objects"]["countries"]["geometries"]
    for g in geoms:
        name = g["properties"]["name"]
        if name in FIX_BY_NAME:
            gid = FIX_BY_NAME[name]
        else:
            gid = g.get("id")
            gid = gid.lstrip("0") if gid else None
        g["id"] = gid if gid in ours else None
        g["properties"] = {"name": name}

    # land borders: two countries border if their shapes share an arc
    arc_owners = {}

    def walk(arcs, gid):
        if isinstance(arcs, int):
            arc_owners.setdefault(arcs if arcs >= 0 else ~arcs, set()).add(gid)
        else:
            for a in arcs:
                walk(a, gid)

    for g in geoms:
        if g["id"]:
            walk(g.get("arcs", []), g["id"])
    nb = {cid: set() for cid in ours}
    for owners in arc_owners.values():
        for a in owners:
            for b in owners:
                if a != b:
                    nb[a].add(b)
    for a, b in SEA_LINKS:
        assert a in ours and b in ours, (a, b)
        nb[a].add(b)
        nb[b].add(a)

    (ROOT / "data" / "world.json").write_text(json.dumps(topo, separators=(",", ":")))
    (ROOT / "data" / "neighbours.json").write_text(
        json.dumps({k: sorted(v, key=int) for k, v in sorted(nb.items(), key=lambda kv: int(kv[0]))}, indent=0) + "\n")
    drawn = {g["id"] for g in geoms if g["id"]}
    print(f"countries drawn: {len(drawn)}/{len(ours)}; not drawn: {sorted(ours - drawn)}")
    lonely = [c for c, v in nb.items() if not v]
    print(f"no neighbours: {lonely}")


if __name__ == "__main__":
    main()
