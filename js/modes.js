// Gamemode definitions and per-country values.
// Works in the browser and in Node (tests), so it holds no DOM code.

export const MODES = [
    // Geography
    { key: 'area', name: 'Area', icon: '🗺️', group: 'Geography', stat: 'area', unit: 'km²', desc: 'Total area. Russia is huge, but huge countries ask Expert questions.' },
    { key: 'population', name: 'Population', icon: '👥', group: 'Geography', stat: 'population', unit: 'people', desc: 'Number of people. India and China dominate.' },
    { key: 'coastline', name: 'Coastline', icon: '🏖️', group: 'Geography', stat: 'coastline', unit: 'km', desc: 'Coastline length. Landlocked countries are worth nothing.' },
    { key: 'high_ground', name: 'High Ground', icon: '🏔️', group: 'Geography', stat: 'high_point', unit: 'm', desc: 'Height of the highest point. Himalayan and Andean countries win.' },
    { key: 'crowded', name: 'Crowded', icon: '🏙️', group: 'Geography', stat: 'density', unit: 'per km²', desc: 'People per km². Tiny, packed places like Monaco and Singapore shine.' },
    { key: 'wide_open', name: 'Wide Open', icon: '🏜️', group: 'Geography', stat: 'density', reverse: true, unit: 'pts', desc: 'The emptier the better: lowest population density scores most.' },
    { key: 'tiny_titans', name: 'Tiny Titans', icon: '🐜', group: 'Geography', stat: 'area', reverse: true, unit: 'pts', desc: 'The smaller the better: Vatican City is the jackpot.' },
    // Nature
    { key: 'birds', name: 'Birdwatcher', icon: '🦜', group: 'Nature', stat: 'birds', unit: 'bird species', desc: 'Bird species recorded. Colombia, Peru and Brazil lead.' },
    { key: 'mammals', name: 'Wild Kingdom', icon: '🐆', group: 'Nature', stat: 'mammals', unit: 'mammal species', desc: 'Native mammal species. Indonesia and Brazil lead.' },
    { key: 'forest', name: 'Forest Cover', icon: '🌲', group: 'Nature', stat: 'forest', unit: '% forest', desc: 'Share of land covered by forest. Suriname beats Russia here.' },
    // Economy
    { key: 'big_money', name: 'Big Money', icon: '💰', group: 'Economy', stat: 'gdp', unit: 'USD GDP', money: true, desc: 'Nominal GDP in US dollars.' },
    { key: 'rich_list', name: 'Rich List', icon: '💎', group: 'Economy', stat: 'gdp_pc', unit: 'USD per person', money: true, desc: 'GDP per person. Monaco and Liechtenstein beat the giants.' },
    { key: 'black_gold', name: 'Black Gold', icon: '🛢️', group: 'Economy', stat: 'oil', unit: 'barrels', desc: 'Proven oil reserves. Most countries are worth zero.' },
    { key: 'coffee', name: 'Coffee Run', icon: '☕', group: 'Economy', stat: 'coffee', unit: 'tonnes', desc: 'Coffee production. Brazil, Vietnam, Indonesia, Colombia.' },
    { key: 'tourists', name: 'Tourist Trap', icon: '📸', group: 'Economy', stat: 'tourists', unit: 'visitors', desc: 'International tourist arrivals (2019).' },
    // Culture and sport
    { key: 'podium', name: 'Podium', icon: '🥇', group: 'Culture & Sport', stat: 'medals', unit: 'medals', desc: 'All-time Olympic medals, summer and winter.' },
    { key: 'world_cup', name: 'World Cup', icon: '⚽', group: 'Culture & Sport', stat: 'world_cup', unit: 'appearances', desc: "Men's FIFA World Cup appearances." },
    { key: 'nobel', name: 'Nobel', icon: '🏅', group: 'Culture & Sport', stat: 'nobel', unit: 'laureates', desc: 'Nobel laureates by country of birth.' },
    { key: 'babel', name: 'Babel', icon: '🗣️', group: 'Culture & Sport', stat: 'languages', unit: 'languages', desc: 'Living languages. Papua New Guinea has over 800.' },
    // Party
    { key: 'alphabet', name: 'Alphabet', icon: '🔤', group: 'Party', stat: 'letters', unit: 'letters', desc: 'Letters in the country name. Long names win.' },
    { key: 'flag_colours', name: 'Flag Colours', icon: '🏳️‍🌈', group: 'Party', stat: 'flag_colours', unit: 'colours', desc: 'Distinct colours on the flag.' },
    { key: 'napoleon', name: 'Napoleon', icon: '⚔️', group: 'Party', special: 'napoleon', unit: 'pts', desc: 'Build an empire: each country is 1 point, and you must expand into neighbours. Complete a region for a big bonus.' },
    { key: 'mixed', name: 'Mixed Bag', icon: '🎲', group: 'Party', special: 'mixed', unit: 'pts', desc: 'The mode changes every round. Each claim scores its share of the world total for that round\'s mode.' },
    { key: 'mystery', name: 'Mystery', icon: '❓', group: 'Party', special: 'mystery', unit: 'pts', desc: 'A secret mode is drawn. Nobody knows what counts until the game ends.' },
];

export const MODE_BY_KEY = Object.fromEntries(MODES.map(m => [m.key, m]));
export const DATA_MODES = MODES.filter(m => !m.special).map(m => m.key);

// Regions for Napoleon mode: completing one is worth a bonus of 2 points per country in it.
export const REGIONS = {
    'British Isles': ['826', '372'],
    'Iberia': ['724', '620', '20'],
    'Benelux': ['56', '528', '442'],
    'Nordics': ['578', '752', '208', '246', '352'],
    'Baltics': ['233', '428', '440'],
    'Alps': ['756', '40', '438'],
    'Italy & friends': ['380', '674', '336', '470'],
    'Western Balkans': ['191', '705', '70', '688', '499', '383', '807', '8'],
    'Black Sea': ['642', '100', '804', '498'],
    'Caucasus': ['268', '51', '31'],
    'Central Asia': ['398', '860', '795', '762', '417'],
    'Levant': ['422', '760', '400', '376', '275'],
    'Arabia': ['682', '784', '512', '887', '634', '414', '48'],
    'Persia & Mesopotamia': ['364', '368'],
    'Maghreb': ['504', '12', '788', '434'],
    'Nile': ['818', '729', '728'],
    'Horn of Africa': ['231', '232', '262', '706'],
    'East Africa': ['404', '800', '834', '646', '108'],
    'Southern Africa': ['710', '516', '72', '426', '748'],
    'West Africa Coast': ['288', '768', '204', '566', '384', '430', '694'],
    'Indochina': ['704', '418', '116', '764', '104'],
    'Korea': ['410', '408'],
    'Indian Subcontinent': ['356', '586', '50', '144', '524', '64', '462'],
    'Maritime Southeast Asia': ['360', '608', '458', '702', '96', '626'],
    'North America': ['840', '124', '484'],
    'Central America': ['320', '84', '340', '222', '558', '188', '591'],
    'Greater Antilles': ['192', '332', '214', '388', '630'],
    'Andes': ['170', '218', '604', '68'],
    'Southern Cone': ['32', '152', '858', '600'],
    'Oceania': ['36', '554', '598', '242', '90', '548'],
};

let stats = {};       // id -> {stat: value}
let countries = [];   // [{id, name, ...}]
const cache = {};

export function loadModeData(statsJson, countryList) {
    stats = statsJson.countries;
    countries = countryList;
    for (const c of countries) {
        stats[c.id] = stats[c.id] || {};
        stats[c.id].letters = c.name.replace(/[^A-Za-z]/g, '').length;
    }
    for (const k in cache) delete cache[k];
}

export function rawStat(stat, id) {
    const v = stats[id]?.[stat];
    return typeof v === 'number' && isFinite(v) ? v : null;
}

// Every country's score value in a data mode: id -> number (missing data counts as 0).
export function modeValues(key) {
    if (cache[key]) return cache[key];
    const m = MODE_BY_KEY[key];
    const out = {};
    if (m.reverse) {
        // Log scale so the smallest is worth 100 and the largest 0.
        const vals = countries.map(c => rawStat(m.stat, c.id)).filter(v => v > 0);
        const lo = Math.log(Math.min(...vals)), hi = Math.log(Math.max(...vals));
        for (const c of countries) {
            const v = rawStat(m.stat, c.id);
            out[c.id] = v > 0 ? Math.round(100 * (hi - Math.log(v)) / (hi - lo)) : 0;
        }
    } else {
        for (const c of countries) out[c.id] = rawStat(m.stat, c.id) ?? 0;
    }
    return (cache[key] = out);
}

export function worldTotal(key) {
    return Object.values(modeValues(key)).reduce((a, b) => a + b, 0);
}

// Points for claiming a country in Mixed Bag: its share of the world total, in thousandths.
export function sharePoints(key, id) {
    return Math.round(1000 * modeValues(key)[id] / worldTotal(key) * 10) / 10;
}

const LENGTH_FACTOR = { short: 0.35, standard: 0.5, long: 0.7 };
const NAPOLEON_TARGET = { short: 10, standard: 16, long: 24 };

function topSum(vals, n) {
    return vals.sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
}

// Score needed to win. Half the value of the 8 best countries (standard length): with raw values
// a few giants can carry you, but they ask Expert questions.
export function targetFor(key, length) {
    const f = LENGTH_FACTOR[length] ?? 0.5;
    if (key === 'napoleon') return NAPOLEON_TARGET[length] ?? 16;
    if (key === 'mixed') {
        const shares = DATA_MODES.map(k => topSum(Object.keys(modeValues(k)).map(id => sharePoints(k, id)), 8));
        return Math.round(f * shares.reduce((a, b) => a + b, 0) / shares.length);
    }
    return niceRound(f * topSum(Object.values(modeValues(key)), 8));
}

function niceRound(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / p) * p;
}

// Question difficulty from the country's rank in the mode (risk/reward):
// top 8% Expert, next 17% Hard, next 30% Medium, the rest Easy.
export function tierByRank(key) {
    const cacheKey = 'tier:' + key;
    if (cache[cacheKey]) return cache[cacheKey];
    const vals = key === 'napoleon' ? Object.fromEntries(countries.map(c => [c.id, rawStat('area', c.id) ?? 0]))
        : modeValues(key);
    const ids = Object.keys(vals).sort((a, b) => vals[b] - vals[a]);
    const out = {};
    ids.forEach((id, i) => {
        const p = i / ids.length;
        out[id] = vals[id] <= 0 ? 1 : p < 0.08 ? 4 : p < 0.25 ? 3 : p < 0.55 ? 2 : 1;
    });
    return (cache[cacheKey] = out);
}

export function formatNumber(v) {
    if (v === null || v === undefined) return 'no data';
    const a = Math.abs(v);
    if (a >= 1e12) return trim(v / 1e12) + 'T';
    if (a >= 1e9) return trim(v / 1e9) + 'B';
    if (a >= 1e6) return trim(v / 1e6) + 'M';
    if (a >= 1e4) return trim(v / 1e3) + 'k';
    if (a >= 100 || Number.isInteger(v)) return Math.round(v).toLocaleString('en-US');
    return trim(v);
}

function trim(v) {
    return (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, '');
}

// "17.1M km²", "$30.8T", "42 pts"
export function formatValue(key, v) {
    const m = MODE_BY_KEY[key];
    if (!m) return formatNumber(v);
    if (m.money) return '$' + formatNumber(v);
    return `${formatNumber(v)} ${m.unit}`;
}
