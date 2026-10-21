# Gamemode proposals

Each gamemode is one number per country. In that mode, claiming a country adds its number
(or its rank, see GAME_DESIGN.md §2.5) to your score. Some modes are **reverse**: the lowest
total wins, or small values score high.

**To approve modes:** tick `[x]` next to the ones you want in `QUESTIONS_FOR_YOU.md` (Q20).
I won't collect any data until you've approved the modes.

Notes on sources: they are all free and public, and almost all cover every country we have.
Taiwan and the micro-states are the usual gaps; I'll flag any missing values instead of
making them up.

## Geography
| Mode | What scores | Likely source | Notes |
|---|---|---|---|
| **Area** | Land + water area (km²) | World Bank / CIA World Factbook | Your example. Russia dominates. |
| **Population** | Number of people | World Bank / UN WPP | India and China dominate. |
| **Coastline** | Coastline length (km) | CIA World Factbook | Canada is massive; landlocked countries score 0, which makes them traps. |
| **High Ground** | Highest point (m) | CIA World Factbook | Himalayan and Andean countries win. |
| **Neighbours** | Number of land borders | CIA World Factbook | China and Russia have 14 each. Islands score 0. |
| **Crowded** | Population density (people/km²) | Derived | Rewards tiny places: Monaco, Singapore, Bangladesh. |
| **Wide Open** (reverse) | Lowest population density | Derived | Mongolia, Namibia, Australia. |
| **Tiny Titans** (reverse) | Smallest area | Derived | The opposite of Area: Vatican-sized picks win. |

## Nature
| Mode | What scores | Likely source | Notes |
|---|---|---|---|
| **Birdwatcher** | Bird species count | Avibase / BirdLife | Your example. Colombia, Peru and Brazil lead. |
| **Wild Kingdom** | Mammal species count | IUCN Red List | |
| **Forest Cover** | % of land that is forest | World Bank / FAO | Suriname and Gabon beat Russia here. |
| **Ring of Fire** | Number of Holocene volcanoes | Smithsonian GVP | Indonesia, Japan, USA. |
| **Protected Planet** | % of land protected | World Bank / WDPA | |

## Economy
| Mode | What scores | Likely source | Notes |
|---|---|---|---|
| **Big Money** | GDP, nominal (USD) | World Bank / IMF | |
| **Rich List** | GDP per capita | World Bank / IMF | Luxembourg, Monaco and Qatar beat the giants. |
| **Black Gold** | Proven oil reserves (barrels) | EIA / OPEC | Most countries score 0, so it's a high-risk mode. |
| **Coffee Run** | Coffee production (tonnes) | FAO / ICO | Brazil, Vietnam, Colombia, Ethiopia. |
| **Tourist Trap** | International tourist arrivals | UN Tourism / World Bank | |

## Culture and sport
| Mode | What scores | Likely source | Notes |
|---|---|---|---|
| **Heritage** | UNESCO World Heritage Sites | UNESCO | Italy and China lead. |
| **Podium** | All-time Olympic medals | Olympedia / IOC | |
| **World Cup** | FIFA men's World Cup appearances | FIFA | Many countries have 0. |
| **Nobel** | Nobel laureates by country of birth | Nobel Foundation | Counting is fiddly. I'd use birth country. |
| **Babel** | Languages spoken | Ethnologue / Glottolog | PNG, Indonesia and Nigeria lead. Exact counts are licensed, so I'd use Glottolog. |

## Wildcard / party
| Mode | What scores | Notes |
|---|---|---|
| **Mystery** | A random mode, revealed only at the end | Adds bluffing. |
| **Mixed Bag** | Each round uses a different mode | Keeps games varied. |
| **Alphabet** | Letters in the country name | No data needed. A silly warm-up mode. |
| **Flag Colours** | Number of colours on the flag | Easy to compile by hand. |

My suggested starter set, if you want a recommendation: **Area, Population, Birdwatcher,
Coastline, Rich List, Heritage, Tiny Titans, Mystery.** This mixes "big country" modes with
modes where small countries win, so no single strategy works every time.
