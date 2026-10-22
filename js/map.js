// World map drawn with D3 + TopoJSON. Countries are keyed by the ids in data/countries.json.
/* global d3, topojson */

const SMALL_AREA = 2500;           // km²: countries smaller than this also get a clickable dot
const EXTRA_POINTS = { '798': [179.2, -8.5] }; // Tuvalu isn't in Natural Earth's 50m map

export class WorldMap {
    constructor(svg, topo, { inGame, areaOf, onHover, onClick }) {
        this.svg = d3.select(svg);
        this.onHover = onHover;
        this.onClick = onClick;
        const features = topojson.feature(topo, topo.objects.countries).features
            .filter(f => f.properties.name !== 'Antarctica');
        this.projection = d3.geoNaturalEarth1();
        this.path = d3.geoPath(this.projection);
        this.size();

        this.root = this.svg.append('g');
        this.root.append('path').attr('class', 'sphere').datum({ type: 'Sphere' }).attr('d', this.path);

        this.shapes = this.root.append('g').selectAll('path')
            .data(features)
            .join('path')
            .attr('class', f => 'country' + (f.id && inGame(f.id) ? ' playable' : ' inert'))
            .attr('data-id', f => f.id || null)
            .attr('d', this.path);

        // dots for micro-states so they can be clicked at all
        const centroids = {};
        for (const f of features) {
            if (!f.id || !inGame(f.id) || centroids[f.id]) continue;
            if ((areaOf(f.id) ?? Infinity) < SMALL_AREA) centroids[f.id] = largestPartCentroid(f);
        }
        for (const [id, ll] of Object.entries(EXTRA_POINTS)) if (inGame(id)) centroids[id] = ll;
        this.dots = this.root.append('g').selectAll('circle')
            .data(Object.entries(centroids).map(([id, ll]) => ({ id, ll })))
            .join('circle')
            .attr('class', 'dot playable')
            .attr('data-id', d => d.id)
            .attr('r', 3.2);
        this.placeDots();

        const playable = this.root.selectAll('.playable');
        playable
            .on('mousemove', (e, d) => this.onHover?.(d.id, e))
            .on('mouseleave', () => this.onHover?.(null))
            .on('click', (e, d) => { e.stopPropagation(); this.onClick?.(d.id); });

        this.zoom = d3.zoom().scaleExtent([1, 40]).on('zoom', e => {
            this.k = e.transform.k;
            this.root.attr('transform', e.transform);
            this.root.selectAll('path.country').attr('stroke-width', 0.5 / e.transform.k);
            this.dots.attr('r', 3.2 / Math.sqrt(e.transform.k)).attr('stroke-width', 1 / e.transform.k);
        });
        this.svg.call(this.zoom).on('dblclick.zoom', null);
        this.k = 1;
        window.addEventListener('resize', () => this.resize());
    }

    size() {
        const el = this.svg.node();
        const w = el.clientWidth || 900, h = el.clientHeight || 500;
        this.svg.attr('viewBox', `0 0 ${w} ${h}`);
        this.projection.fitExtent([[6, 6], [w - 6, h - 6]], { type: 'Sphere' });
    }

    resize() {
        this.size();
        this.root.selectAll('path').attr('d', this.path);
        this.placeDots();
    }

    placeDots() {
        this.dots.attr('cx', d => this.projection(d.ll)[0]).attr('cy', d => this.projection(d.ll)[1]);
    }

    // style(id) -> {fill, cls}
    paint(style) {
        this.root.selectAll('.playable').each(function (d) {
            const s = style(d.id);
            d3.select(this).attr('fill', s.fill).attr('class', (this.tagName === 'circle' ? 'dot' : 'country') + ' playable ' + (s.cls || ''));
        });
    }

    zoomBy(f) { this.svg.transition().duration(250).call(this.zoom.scaleBy, f); }
    resetZoom() { this.svg.transition().duration(350).call(this.zoom.transform, d3.zoomIdentity); }

    focus(id) {
        const shape = this.shapes.filter(d => d.id === id);
        let box;
        if (!shape.empty()) {
            const parts = shape.data().map(f => this.path.bounds(largestPart(f)));
            box = parts[0];
        } else {
            const dot = this.dots.filter(d => d.id === id).datum();
            if (!dot) return;
            const [x, y] = this.projection(dot.ll);
            box = [[x - 10, y - 10], [x + 10, y + 10]];
        }
        const [[x0, y0], [x1, y1]] = box;
        const vb = this.svg.attr('viewBox').split(' ').map(Number);
        const w = vb[2], h = vb[3];
        const k = Math.min(30, 0.5 / Math.max((x1 - x0) / w, (y1 - y0) / h));
        const t = d3.zoomIdentity.translate(w / 2, h / 2).scale(Math.max(1.5, k)).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
        this.svg.transition().duration(600).call(this.zoom.transform, t);
    }
}

// Overseas bits (French Guiana, Alaska…) would drag a centroid into the sea; use the biggest piece.
function largestPart(f) {
    if (f.geometry.type !== 'MultiPolygon') return f;
    let best = null, bestArea = -1;
    for (const poly of f.geometry.coordinates) {
        const g = { type: 'Polygon', coordinates: poly };
        const a = d3.geoArea(g);
        if (a > bestArea) { bestArea = a; best = g; }
    }
    return { type: 'Feature', geometry: best };
}

function largestPartCentroid(f) {
    return d3.geoCentroid(largestPart(f));
}
