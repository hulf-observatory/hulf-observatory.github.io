import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Arrow from '../../components/ui/Arrow';
import { Link } from 'react-router-dom';
import useDocumentTitle from '../../lib/useDocumentTitle';
import { MAPS_URL, CONTRIBUTE_URL } from '../../lib/links';
import {
  num, titleCase, hiBand, rainBand, aqiBand, LEVEL, LEVEL_COL, km, fmtKm, nearest, fmtDay, fmtStamp,
  loadAll, find, square, forecast, lakeLookup, accessLookup, loadMapLibre, searchPlaces, radarDevCopy,
  savedPlace, savePlace, daysLevel, onDay, fcMade,
  loadLakeTiles, LAKE_TILES,
} from './lib';
import LiveSwitch, { LiveSource } from '../live/LiveSwitch';
import LiveTabs, { useLiveTab } from '../live/LiveTabs';
import { BandGraph, DayBars } from '../live/ForecastGraphs';
import { CategoryBar, DotDensity, WindGrid, AQI, HEAT_INDEX } from '../live/Graphics';
import { gauges } from '../live/warning';
import { hideCityName, localNowcast, sayThemes, sayKinds, themes, clock, gaugeHere, ncColour, StationMap, RadarLoop, GaugeMap, KINDS, nowcastKind, Valid, nowcastGap } from '../live/nowcast';
import '../live/live.css';
import './here.css';

// /live/here/ (the "A place" side of Live; /here/ sends people on to it) — everything the Observatory knows about one spot. The place comes first (a search, a click on the map, or
// the phone's location), then a Summary card and one card per theme. Desktop: a grid. Phone: one card per swipe, with
// the card names in a row above (Teja, 31 Dec 2026). The place is never sent to us or written into the address; this
// browser remembers the last one, so the page opens on it again, and a link to it can be copied.
// The flow: with no place yet the page is only the chooser; with a place, its name stands on top with "Check another
// place", and the cards follow in the groups and the card look of the City page.

const SITE = 'https://hyderabad.urbanobservatory.in';
const EXAMPLES = [['Charminar', 17.3616, 78.4747], ['Gachibowli', 17.4401, 78.3489], ['Secunderabad station', 17.4344, 78.5013], ['Shamshabad airport', 17.2403, 78.4294]];
// A desktop has no GPS and its guessed location can be kilometres off, so only touch devices get the button.
const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const isPhone = () => window.matchMedia('(max-width: 767px)').matches;
const GH = () => 130;                             // graph height, the same on a phone since its cards scroll
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const walk = (m) => (m == null ? null : m < 1 ? 'under 1 min' : `${Math.round(m)} min`);

const COULD_NOT = 'This reading could not be loaded. Try again in a few minutes.';

export default function Here() {
  const [D, setD] = useState(null);
  const [place, setPlace] = useState(null);          // { lat, lon, label }
  const [late, setLate] = useState(null);            // { acc, lk } once this place's own lookups are in
  const [note, setNote] = useState('');
  const [slide, setSlide] = useState(0);
  const [choosing, setChoosing] = useState(false);   // "Check another place": the chooser is back, the old place kept behind it
  const [keep, setKeep] = useState(false);           // the Save panel
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useLiveTab();                // Forecast and warning | Now
  const deck = useRef(null); const want = useRef(null);
  const picking = !place || choosing;

  const linked = useRef(null);
  useEffect(() => { loadAll().then(setD); }, []);
  useEffect(() => { document.body.classList.add('is-here'); return () => document.body.classList.remove('is-here', 'here-place'); }, []);
  useEffect(() => { document.body.classList.toggle('here-place', !picking); }, [picking]);
  // a link from another page can open a square or a place: /live/here/#17.4375,78.4375
  // otherwise the page opens on the place this browser remembers
  useEffect(() => {
    const m = window.location.hash.match(/^#(-?[\d.]+),(-?[\d.]+)$/); const s = savedPlace();
    // a place opened from a link is a look, not a choice: it does not replace the place this browser remembers
    if (m) { const p = { lat: +m[1], lon: +m[2] }; if (s) linked.current = p; setPlace(p); } else if (s) setPlace({ lat: s.lat, lon: s.lon, label: s.label });
  }, []);
  useEffect(() => {
    setLate(null); setSlide(0);
    if (deck.current) deck.current.scrollLeft = 0;
    if (!place || !D) return undefined;
    let alive = true;
    Promise.all([accessLookup(place.lat, place.lon), lakeLookup(D, place.lat, place.lon)]).then(([acc, lk]) => { if (alive) setLate({ acc, lk }); });
    return () => { alive = false; };
  }, [place, D]);

  const view = useMemo(() => (place && D ? build(D, place, late) : null), [D, place, late]);
  useEffect(() => { if (view && !view.outside && !view.failed && place !== linked.current) savePlace({ ...place, label: view.title }); }, [view?.title, place]);   // eslint-disable-line react-hooks/exhaustive-deps
  useDocumentTitle(view && !picking ? `${view.title} · Live` : 'Live');     // the name a phone offers for a home-screen icon
  const choose = (p) => { setNote(''); setChoosing(false); setKeep(false); setCopied(false); setPlace(p); };
  const link = () => `${window.location.origin}${import.meta.env.BASE_URL}live/here/#${place.lat.toFixed(4)},${place.lon.toFixed(4)}`;
  const copy = () => { navigator.clipboard?.writeText(link()).then(() => setCopied(true)).catch(() => {}); };

  // each card belongs to one tab, by its group; the Summary (phones only) opens both
  const all = useMemo(() => { let t = 'live'; return (view?.cards || []).map((c) => { if (c.group) t = c.group === 'Next 5 days' ? 'fc' : 'live'; return { ...c, tab: c.phone ? 'top' : t }; }); }, [view]);
  const shown = all.filter((c) => !c.tab || c.tab === tab);
  const show = (id) => {
    const i = shown.findIndex((c) => c.id === id); if (i < 0) return;
    document.getElementById(`here-${id}`)?.scrollIntoView({ behavior: 'smooth', block: isPhone() ? 'start' : 'center' });
  };
  const go = (id) => {     // a Summary row: its card may be under the other tab
    const c = all.find((x) => x.id === id); if (!c) return;
    if (c.tab && c.tab !== tab) { want.current = id; setTab(c.tab); } else show(id);
  };
  useEffect(() => {        // a new tab starts at its first card, or at the card a Summary row asked for
    const id = want.current; want.current = null;
    if (id) show(id);
  }, [tab]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="content-main here">
      <LiveSwitch at="place" />
      <section className="here-loc">
        <div className="here-loc-text">
          <div className="here-titlerow">
            <div>
              <h1>{picking ? 'Choose a place' : view ? view.title : 'Finding this place…'}</h1>
              <p className="here-sub">{picking ? note || 'See the warning, forecast and readings for one spot.' : view?.sub}</p>
            </div>
            {!picking && (
              <div className="here-acts">
                <button type="button" className="here-btn primary d-only" onClick={copy}>{copied ? 'Link copied' : 'Copy link to this place'}</button>
                <button type="button" className="here-btn" onClick={() => { setChoosing(true); setKeep(false); }}><span className="d-only">Check another place</span><span className="m-only">Change place</span></button>
                {TOUCH && <button type="button" className="here-btn" aria-expanded={keep} onClick={() => setKeep(!keep)}><span className="d-only">Save to home screen</span><span className="m-only">Add to home screen</span></button>}
              </div>
            )}
          </div>
          {!picking && keep && view && (
            <div className="here-keep">
              <b>Keep {view.title} on your home screen</b>
              <p><b>iPhone (Safari):</b> tap the Share button, then “Add to Home Screen”, then “Add”.</p>
              <p><b>Android (Chrome):</b> tap the ⋮ menu, then “Add to Home screen”, then “Add”.</p>
              <p>The icon opens this page, and this {isPhone() ? 'phone' : 'device'} remembers the place.</p>
              <div className="here-row"><button type="button" className="here-btn" onClick={copy}>{copied ? 'Link copied' : 'Copy link to this place'}</button><button type="button" className="here-btn" onClick={() => setKeep(false)}>Close</button></div>
            </div>
          )}
          {!picking && !keep && view && !view.outside && !view.failed && <p className="here-hint d-only">{place === linked.current ? 'Opened from a warning. ' : 'This device remembers this place: the City page shows its local warning first. '}Click the map to move the pin.</p>}
          {picking && <Picker onPick={choose} onNote={setNote} />}
          {choosing && place && <button type="button" className="here-back" onClick={() => setChoosing(false)}>← Back to {view?.title || 'the place'}</button>}
        </div>
        <PlaceMap D={D} place={place} onPick={choose} />
      </section>

      {!picking && !view && <p className="here-empty">Loading…</p>}
      {!picking && view && view.failed && <p className="here-empty">The boundaries could not be loaded. Check the connection and try again in a few minutes.</p>}
      {!picking && view && view.outside && <p className="here-empty">This place is outside the Hyderabad metropolitan area (HMDA). The Observatory covers HMDA only.</p>}
      {!picking && view && !view.outside && !view.failed && (
        <>
          <LiveTabs tab={tab} onTab={setTab} dots={view.dots} />
          {/* phones: the Summary is the way in, under Live only: small rows, each opening its card under the right tab */}
          {tab === 'live' && all.filter((c) => c.tab === 'top').map((c) => <article key={c.id} id={`here-${c.id}`} className="here-card here-sum m-only"><div className="here-main"><div className="here-body">{c.body(go)}</div></div></article>)}
          <div className="here-deck" ref={deck}>
            {shown.map((c) => (
              <Fragment key={c.id}>
                {c.group === 'About this place' && <div className="here-grp"><h2>{c.group}</h2>{c.groupNote}</div>}
                {c.group === 'Next 5 days' && c.groupNote}
                <section className={`here-slide${c.phone ? ' m-only' : ''}`}>
                  <article id={`here-${c.id}`} className={`here-card${c.bare ? ' bare' : ''}${c.wide ? ' wide' : ''}${c.two ? ' two' : ''}${c.gfx ? ' has-gfx' : ''}`}>
                    <div className="here-main">
                      {c.title && <h3>{!c.link ? c.title : c.link.to ? <Link to={c.link.to}>{c.title}<Arrow /></Link> : <a href={c.link.href} rel="noopener">{c.title}<Arrow /></a>}</h3>}
                      <div className="here-body">{c.body(go)}</div>
                      {c.source && (
                        <div className="here-foot">
                          {c.source && <details className="here-about"><summary>About this</summary><span>{c.source}</span></details>}
                        </div>
                      )}
                    </div>
                    {c.gfx && <div className="here-gfx">{c.gfx}</div>}
                  </article>
                </section>
              </Fragment>
            ))}
          </div>
        </>
      )}
      <div className="here-src"><LiveSource /></div>
    </main>
  );
}

// ── choosing a place ───────────────────────────────────────────────────────────────────────────────────────────
function Picker({ onPick, onNote }) {
  const [q, setQ] = useState(''); const [hits, setHits] = useState([]); const [finding, setFinding] = useState(false);
  useEffect(() => {
    if (q.trim().length < 3) { setHits([]); return undefined; }
    const id = setTimeout(() => searchPlaces(q.trim()).then(setHits), 350);
    return () => clearTimeout(id);
  }, [q]);
  const gps = () => {
    if (!navigator.geolocation) { onNote('This browser cannot give a location. Type a place or tap the map.'); return; }
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setFinding(false); onPick({ lat: p.coords.latitude, lon: p.coords.longitude }); },
      () => { setFinding(false); onNote('Could not get your location. Type a place or tap the map.'); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  return (
    <div className="here-pick">
      <div className="here-row">
        {TOUCH && <button type="button" className="here-btn primary" onClick={gps}>{finding ? 'Finding you…' : 'Use my location'}</button>}
        <input className="here-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={TOUCH ? 'Or type a place, e.g. Ameerpet' : 'Type a place, e.g. Ameerpet'} autoComplete="off" aria-label="Search for a place" />
      </div>
      {hits.length > 0 && (
        <ul className="here-results">
          {hits.map((h, i) => <li key={i}><button type="button" onClick={() => { setQ(''); setHits([]); onPick({ lat: h.lat, lon: h.lon, label: h.name }); }}>{/[A-Z]/.test(h.name) ? h.name : titleCase(h.name)} <small>{h.where}</small></button></li>)}
        </ul>
      )}
      <div className="here-row">
        {EXAMPLES.map(([n, lat, lon]) => <button type="button" key={n} className="here-chip" onClick={() => onPick({ lat, lon, label: n })}>{n}</button>)}
      </div>
      <p className="here-hint">{TOUCH ? 'You can also tap the map. Your location stays on this device; it is not sent to us or stored.' : 'Or click the map, or try one of these places.'}</p>
    </div>
  );
}

// the small map: a pin, the ward's outline, and the forecast square as a dashed box
function PlaceMap({ D, place, onPick }) {
  const box = useRef(null); const map = useRef(null); const marker = useRef(null); const lib = useRef(null);
  const [ready, setReady] = useState(false);
  const pick = useRef(onPick); pick.current = onPick;
  useEffect(() => {
    let gone = false;
    loadMapLibre().then((maplibregl) => {
      if (gone || !box.current) return;
      lib.current = maplibregl;
      const m = new maplibregl.Map({ container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', center: [78.47, 17.4], zoom: 9.3, attributionControl: { compact: true } });
      map.current = m;
      m.on('load', () => {
        const empty = { type: 'FeatureCollection', features: [] };
        m.addSource('sq', { type: 'geojson', data: empty });
        m.addLayer({ id: 'sq', type: 'line', source: 'sq', paint: { 'line-color': '#111827', 'line-width': 1.2, 'line-dasharray': [3, 3] } });
        m.addSource('ward', { type: 'geojson', data: empty });
        m.addLayer({ id: 'ward', type: 'line', source: 'ward', paint: { 'line-color': '#111827', 'line-width': 1.5 } });
        setReady(true);
      });
      m.on('click', (e) => pick.current({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    }).catch(() => {});
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const m = map.current; if (!m) return undefined;
    marker.current?.remove(); marker.current = null;
    const t = setTimeout(() => map.current?.resize(), 80);   // on phones the map is hidden while a place is shown
    if (!place) return () => clearTimeout(t);
    marker.current = new lib.current.Marker({ color: '#111827' }).setLngLat([place.lon, place.lat]).addTo(m);
    m.easeTo({ center: [place.lon, place.lat], zoom: Math.max(m.getZoom(), 11.5), duration: 1200 });
    if (!ready || !D) return () => clearTimeout(t);
    const s = square(D, place.lat, place.lon); const w = find(D, 'wards_2026', place.lat, place.lon);
    m.getSource('sq').setData({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[s.lon, s.lat], [s.lon + s.size, s.lat], [s.lon + s.size, s.lat + s.size], [s.lon, s.lat + s.size], [s.lon, s.lat]]] } });
    m.getSource('ward').setData(w ? { type: 'Feature', geometry: w.g } : { type: 'FeatureCollection', features: [] });
    return () => clearTimeout(t);
  }, [place, D, ready]);
  return <div className="here-map" ref={box} />;
}

// the small map of the "Where the rain goes" card: the pin, the lake the rain here flows into (filled) with the
// path its water takes onward, or the streams and the river when the rain goes straight to a river. The route
// from the pin to the lake or river is not drawn: the Lake Atlas keeps paths from each lake, not from each spot.
function FlowMap({ D, place, lk }) {
  const box = useRef(null);
  useEffect(() => {
    let gone = false; let m = null;
    loadLakeTiles().then((maplibregl) => {
      if (gone || !box.current) return;
      const ids = []; let id = lk.lakeId;
      while (id && D.lgraph?.lakes?.[id] && ids.length < 60 && !ids.includes(id)) { ids.push(id); id = D.lgraph.lakes[id].d?.[0]; }
      const bb = lk.lake?.bb; const r = Math.max(0.012, ((lk.toRiver || 0) / 111000) * 1.4);
      const bounds = bb ? [[Math.min(bb[0], place.lon), Math.min(bb[1], place.lat)], [Math.max(bb[2], place.lon), Math.max(bb[3], place.lat)]]
        : [[place.lon - r, place.lat - r], [place.lon + r, place.lat + r]];
      m = box.current.__map = new maplibregl.Map({ container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', bounds, fitBoundsOptions: { padding: { top: 48, right: 28, bottom: 24, left: 28 }, maxZoom: 15 }, minZoom: 9.6, interactive: false, attributionControl: false });   // the credit is in the card's source line
      m.on('load', () => {
        if (gone) return;
        hideCityName(m);
        const first = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;   // ours go under the base map's names
        const add = (l) => m.addLayer({ source: 'lk', ...l }, first);
        m.addSource('lk', { type: 'vector', url: LAKE_TILES, attribution: 'Lake Atlas' });
        add({ id: 'streams', type: 'line', 'source-layer': 'streams', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#3F76B0', 'line-width': 1, 'line-opacity': 0.6 } });
        add({ id: 'rivers', type: 'fill', 'source-layer': 'rivers', paint: { 'fill-color': '#123F70', 'fill-opacity': 0.75 } });
        add({ id: 'lakes', type: 'fill', 'source-layer': 'lakes', paint: { 'fill-color': '#B7CDE4', 'fill-opacity': 0.9 } });
        if (ids.length) {
          add({ id: 'catch', type: 'fill', 'source-layer': 'catchments', filter: ['==', ['get', 'lake_id'], ids[0]], paint: { 'fill-color': '#3F76B0', 'fill-opacity': 0.14 } });
          add({ id: 'catch-line', type: 'line', 'source-layer': 'catchments', filter: ['==', ['get', 'lake_id'], ids[0]], paint: { 'line-color': '#123F70', 'line-width': 1.5, 'line-dasharray': [3, 2] } });
          add({ id: 'path', type: 'line', 'source-layer': 'paths', filter: ['in', ['get', 'lake'], ['literal', ids]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#123F70', 'line-width': 2.5 } });
          add({ id: 'lake', type: 'fill', 'source-layer': 'lakes', filter: ['==', ['get', 'lake_id'], ids[0]], paint: { 'fill-color': '#3F76B0' } });
          add({ id: 'lake-line', type: 'line', 'source-layer': 'lakes', filter: ['==', ['get', 'lake_id'], ids[0]], paint: { 'line-color': '#111827', 'line-width': 1.5 } });
        }
        new maplibregl.Marker({ color: '#111827', scale: 0.8 }).setLngLat([place.lon, place.lat]).addTo(m);
        // the graph's box is the lake's whole catchment, so once the tiles are in, fit the pin and the lake itself
        if (ids.length) m.once('idle', () => {
          if (gone) return;
          let w = place.lon, e = place.lon, s0 = place.lat, n = place.lat; let hit = false;
          const walk = (c) => { if (typeof c[0] === 'number') { hit = true; w = Math.min(w, c[0]); e = Math.max(e, c[0]); s0 = Math.min(s0, c[1]); n = Math.max(n, c[1]); } else c.forEach(walk); };
          m.querySourceFeatures('lk', { sourceLayer: 'catchments', filter: ['==', ['get', 'lake_id'], ids[0]] }).forEach((f) => walk(f.geometry.coordinates));   // the whole catchment in view
          m.querySourceFeatures('lk', { sourceLayer: 'lakes', filter: ['==', ['get', 'lake_id'], ids[0]] }).forEach((f) => walk(f.geometry.coordinates));
          if (hit) m.fitBounds([[w, s0], [e, n]], { padding: { top: 48, right: 28, bottom: 24, left: 28 }, maxZoom: 15, duration: 0 });
        });
      });
    }).catch(() => {});
    return () => { gone = true; m?.remove(); };
  }, [place.lat, place.lon, lk.lakeId, lk.toRiver]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="here-flow" ref={box} role="img" aria-label={lk.lake ? 'Map: this place, the lake its rain flows into and the path of the water onward' : 'Map: this place, the streams around it and the river'} />;
}

// ── small pieces ───────────────────────────────────────────────────────────────────────────────────────────────
const jump = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });   // a warning box opens its card
const say = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;   // 1 report, 4 reports
const Dot = ({ c, small }) => <i className={`here-dot${small ? ' small' : ''}`} style={{ background: c }} />;
const Tag = ({ b }) => <span className="here-tag" style={{ background: b[2] }}>{b[1]}</span>;
// a row's name can be a link to its own page: [name, value, small note, to]
const KV = ({ rows }) => <dl className="here-kv">{rows.filter(Boolean).map(([k, v, s, to]) => <div key={k}><dt>{to ? <Link to={to}>{k}</Link> : k}</dt><dd>{v}{s && <small> {s}</small>}</dd></div>)}</dl>;
const Big = ({ v, unit }) => <div className="here-num">{v}<small>{unit}</small></div>;

// ── the cards for one place ────────────────────────────────────────────────────────────────────────────────────
function build(D, place, late) {
  const { lat, lon } = place;
  const at = (id) => find(D, id, lat, lon)?.p || null;
  const ward = at('wards_2026'); const mandal = at('mandals');
  const title = (place.label && !/[A-Z]/.test(place.label) ? titleCase(place.label) : place.label) || ward?.ward || mandal?.mandal || 'This place';
  const sub = [ward ? `${ward.ward} ward, ${ward.circle} circle` : mandal ? `${mandal.mandal} mandal` : null,
    ward?.corporation || (mandal ? `${titleCase(mandal.district)} district` : null), `${lat.toFixed(4)}, ${lon.toFixed(4)}`].filter(Boolean).join(' · ');
  if (D.noBounds) return { title, sub, failed: true };   // no boundaries to test against: not the same as outside HMDA
  if (!find(D, 'hmda', lat, lon)) return { title, sub, outside: true };

  // readings near here
  const st = nearest(D.rain?.readings, lat, lon, (s) => num(s.temperature_c) != null || num(s.rainfall_mm) != null);
  const rainNow = st ? gaugeHere(st.s, gauges(D.rain)) : null;   // TGDPS sends no value when there is no rain; stray 0.1–0.2 mm reads as none
  const nc = localNowcast(D.nc, lat, lon);                                       // IMD's nowcast for the stations around here
  const hiSt = nearest(D.hi?.stations, lat, lon, (s) => num(s.heat_index_c) != null && !s.doubtful);   // a reading far from its neighbours is passed over
  const hiNow = hiSt ? num(hiSt.s.heat_index_c) : null;
  const wind = nearest(D.wind?.stations, lat, lon, (s) => num(s.speed_kmh) != null);
  const air = nearest(D.air?.stations, lat, lon, (s) => num(s.aqi) != null); const aqi = air ? num(air.s.aqi) : null;
  const gw = nearest(D.gw?.stations, lat, lon, (s) => num(s.depth_m) != null);
  const gdiff = gw && num(gw.s.depth_last_year_m) != null ? num(gw.s.depth_m) - num(gw.s.depth_last_year_m) : null;
  const sec = nearest(D.sections, lat, lon);
  const tk = sec ? (D.tank?.stations || []).find((t) => sec.s.names.includes(String(t.section).toUpperCase())) : null;
  // the five city reservoirs, as on the City card and the Reservoirs page (the file also lists three far river dams)
  const rs = (D.res?.stations || []).filter((r) => /osman|himayat|singur|manjira|akkam/i.test(r.name)); const rt = rs.reduce((a, r) => a + (num(r.tmc) || 0), 0); const rc = rs.reduce((a, r) => a + (num(r.capacity_tmc) || 0), 0);

  // forecast for the square
  const stepLine = (key) => (fc?.steps || []).filter((x) => x[key] != null).map((x) => ({ t: x.t, lo: x[key], hi: x[key] }));   // one measure, every 3 hours
  const stepTop = (key) => (fc?.steps || []).filter((x) => x[key] != null).sort((a, b) => b[key] - a[key])[0];
  const sq = square(D, lat, lon); const fc = forecast(D, sq.cell);
  const rainDay = fc?.days ? Math.max(...fc.days.map((d) => d.rain)) : null;
  const his = fc?.days ? fc.days.map((d) => d.hi).filter((v) => v != null) : []; const hiMax = his.length ? Math.max(...his) : null;
  const tMax = fc?.days ? Math.max(...fc.days.map((d) => d.max)) : null;
  const run = D.grid?.run_time ? fmtStamp(D.grid.run_time) : null;

  // early warning: what is coming (the square's forecast) and what is happening (readings near here)
  const rows = [
    { k: 'rain', when: 'Coming', b: rainDay != null ? rainBand(rainDay) : null, txt: rainDay != null ? `up to ${rainDay.toFixed(1)} mm in a day` : 'no forecast', src: 'grid forecast' },
    { k: 'heat', when: 'Coming', b: hiMax != null ? hiBand(hiMax) : null, txt: hiMax != null ? `heat index up to ${Math.round(hiMax)} °C` : 'no forecast', src: 'grid forecast' },
    { k: 'rain', when: 'Now', b: rainNow != null ? rainBand(rainNow) : null, txt: rainNow != null ? `${rainNow.toFixed(1)} mm since 8:30 am` : 'no reading', src: 'nearest gauge' },
    { k: 'heat', when: 'Now', b: hiNow != null ? hiBand(hiNow) : null, txt: hiNow != null ? `heat index ${Math.round(hiNow)} °C` : 'no reading', src: 'nearest station' },
  ];
  // each tab says its own status (Teja, 2 Jan 2027): the nearest stations now, then the next 3 hours, under Live
  const nowRows = rows.filter((r) => r.when === 'Now' && (r.b?.[3] ?? 0) > 0);
  const nowLv = Math.max(0, ...nowRows.map((r) => r.b[3]));
  // one line for the stations now and the nowcast (Teja, 2 Jan 2027): two lines read as two warnings
  const liveLv = Math.max(nowLv, nc?.level || 0);
  const liveWhy = [nc?.level > 0 && { l: nc.level, s: `${sayKinds(nc.warned) || 'a warning'} in the next 3 hours` }, ...nowRows.map((r) => ({ l: r.b[3], s: r.k === 'rain' ? `${r.b[1].toLowerCase()} now, ${r.txt}` : `${r.txt} now` }))].filter(Boolean).sort((p, q) => q.l - p.l).map((r) => r.s);
  const nowLine = (
    <Valid what={nc ? 'Now and next 3 hours' : 'Now'} dot={LEVEL_COL[liveLv]}
      when={liveLv ? `${LEVEL[liveLv]}: ${liveWhy[0]}` : nc ? 'No warning' : 'No warning at the nearest stations'}
      note={`${liveWhy.length > 1 ? `Also: ${liveWhy.slice(1).join('; ')}. ` : ''}${nc ? `Nearest stations now · IMD forecast for the next 3 hours, valid until ${clock(nc.until)}` : `Next 3 hours: no information. ${nowcastGap(D.nc, 'around here')}`}`} />
  );
  const wetDay = fc?.days ? fc.days.reduce((a, d) => (d.rain > a.rain ? d : a)) : null;
  const hiDay = his.length ? fc.days.reduce((a, d) => ((d.hi ?? -99) > (a.hi ?? -99) ? d : a)) : null;
  const lv = fc?.days ? daysLevel(fc.days) : { level: 0 };
  const dots = { live: liveLv > 0 && LEVEL_COL[liveLv], fc: lv.level > 0 && LEVEL_COL[lv.level] };
  const noFc = !fc ? 'No forecast for this place yet.' : fc.stale ? 'The latest forecast run has ended. A new one is posted each day around noon.' : null;
  const fcSource = `${D.grid?.run_time ? fcMade(D.grid.run_time) : 'IMD forecast.'} One forecast covers about 14 km around ${sq.cell?.name || 'here'}.`;

  // this place's own lookups (they arrive a moment later)
  const acc = late?.acc; const lk = late?.lk; const near = acc?.near || {};
  const best = (cats) => cats.reduce((b, c) => (near[c] != null && (b == null || near[c] < b) ? near[c] : b), null);
  const flowsTo = !late ? '…' : lk?.lake ? lk.lake.n || 'a lake without a name' : lk?.river ? `the ${lk.river}` : '–';
  const reports = (s) => (D.contrib?.[s] || []).filter((f) => km(lat, lon, f.geometry.coordinates[1], f.geometry.coordinates[0]) <= 1).length;
  const nearCount = ['flood', 'walking', 'bus-stops', 'water-supply'].reduce((n, s) => n + reports(s), 0);
  const haveReports = Object.values(D.contrib || {}).some(Boolean);
  const old = { w150: at('wards_150'), c07: at('circles_2007'), cen: at('census_2011'), d10: at('districts_10') };
  const inside = (id) => (find(D, id, lat, lon) ? 'Inside' : 'Outside');
  const pin = at('pincodes'); const asm = at('assembly');

  const fcWarned = !noFc && (rainBand(wetDay.rain)[3] > 0 || (hiDay && hiBand(hiDay.hi)[3] > 0));
  const cards = [
    { id: 'sum', name: 'Summary', phone: true,
      body: (go) => {
        const Row = ({ to, k, v }) => <button type="button" className="here-srow" onClick={() => go(to)}><span>{k}</span><b>{v}</b><i aria-hidden="true">›</i></button>;
        return (
          <>
            <div className="here-srows">
              <Row to="temp" k="Temperature" v={hiSt ? `${num(hiSt.s.temp_c).toFixed(1)} °C` : '–'} />
              <Row to="rain" k="Rain" v={rainNow != null ? `${rainNow.toFixed(1)} mm since 8:30 am` : '–'} />
              <Row to="next3" k="Next 3 hours" v={nc ? (nc.level > 0 ? `${LEVEL[nc.level]}: ${sayKinds(nc.warned) || 'a warning'}` : `No warning, until ${clock(nc.until)}`) : 'No information'} />
              <Row to="heatfc" k="Next 5 days" v={tMax != null ? `up to ${tMax.toFixed(0)} °C, ${rainDay < 0.05 ? 'no rain' : `up to ${rainDay.toFixed(1)} mm in a day`}` : '–'} />
              <Row to="heat" k="Heat index" v={hiNow != null ? `${Math.round(hiNow)} °C, ${hiBand(hiNow)[1].toLowerCase()}` : '–'} />
              <Row to="air" k="Air" v={aqi != null ? `AQI ${Math.round(aqi)}, ${aqiBand(aqi)[1].toLowerCase()}` : '–'} />
              <Row to="water" k="Groundwater" v={gw ? `${num(gw.s.depth_m).toFixed(1)} m below ground` : '–'} />
              <p className="here-shead">About this place</p>
              <Row to="now" k="Place" v={ward ? `${ward.ward} ward, ${ward.circle} circle` : mandal ? `${mandal.mandal} mandal` : '–'} />
              {ward && <Row to="access" k="On foot" v={!late ? '…' : !acc?.near ? '–' : near.bus_stop == null ? 'no bus stop within 15 min' : `bus stop ${walk(near.bus_stop)}`} />}
              <Row to="catch" k="Rain flows to" v={flowsTo} />
              <Row to="contrib" k="Near you" v={haveReports ? `${nearCount} ${nearCount === 1 ? 'report' : 'reports'} within 1 km` : '–'} />
            </div>
            <LiveSource />
          </>
        );
      } },

    { id: 'next3', name: 'Next 3 hours', wide: true, bare: true, group: 'Next 3 hours',
      // as on the City page: the issue time and the legend once, a plain tag for a theme with no warning, and for a
      // warned theme its stations; the ring map only when something is warned
      body: () => (!nc ? nowLine : (
        <>
          {nowLine}
          {/* the legend and the themes' tags only when something is warned: else the line on top has said it */}
          {nc.level > 0 && <p className="nc-legend">{LEVEL.map((l, i) => <span key={l}><Dot c={LEVEL_COL[i]} small />{l}</span>)}</p>}
          {nc.level > 0 && <p className="nc-quiet">{KINDS.slice(0, 3).filter(([kind]) => !nowcastKind(nc, kind).warned.length).map(([kind, title]) => <span key={kind}><Dot c={LEVEL_COL[0]} small />{title}<small>No warning</small></span>)}</p>}
          {KINDS.map(([kind, title]) => ({ kind, title, k: nowcastKind(nc, kind) })).filter((x) => x.k.warned.length).map(({ kind, title, k }) => (
            <div key={kind} className="live-card nc-card nc-local">
              <h3 className="live-title"><Dot c={LEVEL_COL[k.level]} />{title}</h3>
              <ul className="nc-list">{k.warned.map((st) => <li key={st.station}><Dot c={LEVEL_COL[st.level]} small /><b>{st.station}</b><span>{st.say} · {fmtKm(st.d)}</span></li>)}</ul>
            </div>
          ))}
          {nc.level > 0 && <><StationMap height={isPhone() ? 180 : 230} reach={40} place={place} stations={nc.around} label="IMD nowcast stations around this place, in the colour of their warning, with rings at 10, 20 and 30 km" /><p className="fg-cap">Rings at 10, 20 and 30 km. Map: OpenFreeMap, OpenStreetMap</p></>}
        </>
      )) },

    // the days ahead, in the City page's themes (Teja, 1 Jan 2027): temperature, humidity, heat index · rain, wind, cloud
    { id: 'tempfc', name: 'Temperature', title: 'Temperature', group: 'Next 5 days', groupNote: (
        <div className="here-top">
          {noFc ? <Valid none what="Next 5 days" when="No information" note={noFc} />
            : <Valid what="Next 5 days" dot={LEVEL_COL[lv.level]} when={`${lv.level > 0 ? `${LEVEL[lv.level]}: ${lv.what.toLowerCase()} on ${onDay(lv.t)}` : 'No warning'}, ` + (fc.days.length > 1 ? `${fmtDay(fc.days[0].t)} to ${fmtDay(fc.days[fc.days.length - 1].t)}` : `the rest of today, ${fmtDay(fc.days[0].t)}`)} note={fcSource} />}
          {fcWarned && <p className="nc-legend">{LEVEL.map((l, i) => <span key={l}><Dot c={LEVEL_COL[i]} small />{l}</span>)}</p>}
          {fcWarned && <p className="nc-quiet">
            <button type="button" onClick={jump('here-rainfc')}><Dot c={LEVEL_COL[rainBand(wetDay.rain)[3]]} small />Rain<small>{rainBand(wetDay.rain)[3] > 0 ? `${rainBand(wetDay.rain)[1]}, ${onDay(wetDay.t)}` : 'No warning'}</small></button>
            {hiDay && <button type="button" onClick={jump('here-heatfc')}><Dot c={LEVEL_COL[hiBand(hiDay.hi)[3]]} small />Heat<small>{hiBand(hiDay.hi)[3] > 0 ? `${LEVEL[hiBand(hiDay.hi)[3]]}, ${onDay(hiDay.t)}` : 'No warning'}</small></button>}
          </p>}
        </div>
      ),
      body: () => (noFc || !stepTop('temp') ? <p className="here-line">{noFc || 'Not in this forecast.'}</p> : (
        <>
          <Big v={Math.round(stepTop('temp').temp)} unit="°C" />
          <p className="here-line">Highest on <b>{onDay(stepTop('temp').t)}</b>.</p>
        </>
      )),
      gfx: !noFc && stepTop('temp') && <><BandGraph height={GH()} pts={stepLine('temp')} colour="#D3612A" fill="#FCEBD9" unit="G°C" label="Temperature forecast for the days ahead" /><p className="fg-cap">Temperature at this place, every 3 hours</p></>,
      link: { label: 'Forecast', to: '/live/forecast#temp' } },

    { id: 'humfc', name: 'Humidity', title: 'Humidity',
      body: () => (noFc || !stepTop('rh') ? <p className="here-line">{noFc || 'Not in this forecast.'}</p> : (
        <>
          <Big v={Math.round(stepTop('rh').rh)} unit="%" />
          <p className="here-line">Highest on <b>{onDay(stepTop('rh').t)}</b>.</p>
        </>
      )),
      gfx: !noFc && stepTop('rh') && <><BandGraph height={GH()} pts={stepLine('rh')} colour="#3F76B0" fill="#E3ECF5" unit="G%" label="Humidity forecast for the days ahead" /><p className="fg-cap">Humidity at this place, every 3 hours</p></>,
      link: { label: 'Forecast', to: '/live/forecast#humidity' } },

    { id: 'heatfc', name: 'Heat forecast', title: 'Heat index',
      body: () => (noFc || !hiDay ? <p className="here-line">{noFc || 'No heat index in this forecast.'}</p> : (
        <>
          <Big v={Math.round(hiDay.hi)} unit="°C feels like" />
          <p className="here-line">Highest on <b>{onDay(hiDay.t)}</b>.</p>
          <p className="here-line"><Tag b={hiBand(hiDay.hi)} /></p>
        </>
      )),
      gfx: !noFc && hiDay && <><BandGraph height={GH()} pts={fc.steps.filter((x) => x.hi != null).map((x) => ({ t: x.t, lo: x.hi, hi: x.hi }))} thresh={36} label="Heat index forecast for the days ahead" /><p className="fg-cap">Heat index at this place. Dashes: “be aware” from 36°</p></>,
      source: 'Heat index is our sum, from the forecast temperature and humidity.', link: { label: 'Forecast', to: '/live/forecast#heat' } },

    { id: 'rainfc', name: 'Rain forecast', title: 'Rain',
      body: () => (noFc ? <p className="here-line">{noFc}</p> : (
        <>
          <Big v={wetDay.rain.toFixed(wetDay.rain < 10 ? 1 : 0)} unit="mm in a day" />
          <p className="here-line">{wetDay.rain > 0.05 ? <>Most on <b>{onDay(wetDay.t)}</b>.</> : 'No rain forecast.'}</p>
          <p className="here-line"><Tag b={rainBand(wetDay.rain)} /></p>
        </>
      )),
      gfx: !noFc && <><DayBars height={GH()} days={fc.days.map((d) => ({ t: d.t, v: d.rain }))} label="Rain forecast for each day ahead" /><p className="fg-cap">Rain each day at this place, mm</p></>,
      link: { label: 'Forecast', to: '/live/forecast#rain' } },

    { id: 'windfc', name: 'Wind', title: 'Wind',
      body: () => (noFc || !stepTop('wind') ? <p className="here-line">{noFc || 'Not in this forecast.'}</p> : (
        <>
          <Big v={Math.round(stepTop('wind').wind)} unit="km/h" />
          <p className="here-line">Strongest on <b>{onDay(stepTop('wind').t)}</b>.</p>
        </>
      )),
      gfx: !noFc && stepTop('wind') && <><BandGraph height={GH()} pts={stepLine('wind')} colour="#3F76B0" fill="#E3ECF5" unit="Gkm/h" label="Wind forecast for the days ahead" /><p className="fg-cap">Wind at this place, every 3 hours, km/h</p></>,
      link: { label: 'Forecast', to: '/live/forecast#wind' } },

    { id: 'cloudfc', name: 'Cloud', title: 'Cloud',
      body: () => (noFc || !stepTop('cloud') ? <p className="here-line">{noFc || 'Not in this forecast.'}</p> : (
        <>
          <Big v={Math.round(stepTop('cloud').cloud)} unit="% of the sky" />
          <p className="here-line">Most on <b>{onDay(stepTop('cloud').t)}</b>.</p>
        </>
      )),
      gfx: !noFc && stepTop('cloud') && <><BandGraph height={GH()} pts={stepLine('cloud')} colour="#6B7280" fill="#ECEEF1" unit="G% of the sky" label="Cloud forecast for the days ahead" /><p className="fg-cap">Cloud over this place, every 3 hours</p></>,
      link: { label: 'Forecast', to: '/live/forecast#cloud' } },

    // Now, in the City page's order (Teja, 1 Jan 2027): temperature, humidity, heat index · rain, radar · wind, air · water
    { id: 'temp', name: 'Temperature', title: 'Temperature', group: 'Now', groupNote: <p>The nearest stations to this place</p>,
      body: () => (hiSt ? (
        <>
          <Big v={num(hiSt.s.temp_c).toFixed(1)} unit="°C" />
          <p className="here-line">At the nearest station, <b>{hiSt.s.name}</b>, {fmtKm(hiSt.d)} away.</p>
        </>
      ) : <p className="here-line">{D.hi ? 'No reading near here.' : COULD_NOT}</p>),
      source: `TGDPS. As of ${fmtStamp(D.hi?.as_of)}.`, link: { label: 'Temperature', to: '/live/weather#s-temp' } },

    { id: 'humid', name: 'Humidity', title: 'Humidity',
      gfx: hiSt && <DotDensity value={num(hiSt.s.rh_pct)} colour="#185FA5" label={`Humidity ${Math.round(num(hiSt.s.rh_pct))} %`} />,
      body: () => (hiSt ? (
        <>
          <Big v={Math.round(num(hiSt.s.rh_pct))} unit="%" />
          <p className="here-line">At the nearest station, <b>{hiSt.s.name}</b>, {fmtKm(hiSt.d)} away.</p>
        </>
      ) : <p className="here-line">{D.hi ? 'No reading near here.' : COULD_NOT}</p>),
      source: `TGDPS. As of ${fmtStamp(D.hi?.as_of)}.`, link: { label: 'Humidity', to: '/live/weather#s-rh' } },

    { id: 'heat', name: 'Heat', title: 'Heat index',
      gfx: hiNow != null && <CategoryBar value={Math.round(hiNow)} {...HEAT_INDEX} unit="°" label={`Heat index ${Math.round(hiNow)} °C`} />,
      body: () => (hiSt ? (
        <>
          <Big v={Math.round(hiNow)} unit="°C feels like" />
          <p className="here-line"><Tag b={hiBand(hiNow)} /></p>
          <p className="here-line">From the temperature and humidity at <b>{hiSt.s.name}</b>.</p>
        </>
      ) : <p className="here-line">{D.hi ? 'No reading near here.' : COULD_NOT}</p>),
      source: `TGDPS; heat index by the US National Weather Service formula, IMD’s bands. As of ${fmtStamp(D.hi?.as_of)}.`, link: { label: 'Heat index', to: '/live/weather#s-hi' } },

    { id: 'rain', name: 'Rain', title: 'Rain',
      body: () => (st ? (
        <>
          <Big v={rainNow.toFixed(1)} unit="mm today" />
          <p className="here-line">At the nearest gauge, <b>{st.s.location}</b>, {fmtKm(st.d)} away.</p>
          <p className="here-line"><Tag b={rainBand(rainNow)} /></p>
        </>
      ) : <p className="here-line">{D.rain ? 'No gauge reading near here.' : COULD_NOT}</p>),
      gfx: st && <><GaugeMap place={place} wet={gauges(D.rain).filter((g) => gaugeHere(g.s, gauges(D.rain)) > 0).map((g) => ({ lat: +g.s.latitude, lon: +g.s.longitude }))} label="The HMDA boundary with the Musi and its two reservoirs, this place as a dark dot, and a blue dot at each gauge with rain today" /><p className="fg-cap">Dark dot: this place. Blue dots: gauges with rain today. HMDA, the Musi and its reservoirs</p></>,
      source: `Since 8:30 am · TGDPS${st ? `, ${fmtStamp(st.s.time)}` : ''}`, link: { label: 'Rain', to: '/live/weather#s-rain' } },

    // the radar in a card of its own, as on the City page (Teja, 1 Jan 2027)
    { id: 'radar', name: 'Radar', title: 'Radar',
      body: () => null,
      gfx: <RadarLoop radar={D.radar} devCopy={radarDevCopy} />,
      },

    { id: 'wind', name: 'Wind', title: 'Wind',
      gfx: wind && num(wind.s.from_deg) != null && <WindGrid from={num(wind.s.from_deg)} colour="#185FA5" label="Arrows pointing where the wind is going" />,
      body: () => (wind ? (
        <>
          <Big v={num(wind.s.speed_kmh).toFixed(1)} unit="km/h" />
          <p className="here-line">From the {DIRS[Math.round(num(wind.s.from_deg) / 45) % 8]}.</p>
          <p className="here-line">At the nearest station, <b>{wind.s.name.split(',')[0]}</b>, {fmtKm(wind.d)} away.</p>
        </>
      ) : <p className="here-line">No wind reading near here.</p>),
      source: `${D.wind?.source || 'CPCB/TSPCB and Weather Union'}.${D.wind?.as_of ? ` As of ${fmtStamp(D.wind.as_of)}.` : ''}`, link: { label: 'Wind', to: '/live/weather#s-wind' } },

    { id: 'air', name: 'Air', title: 'Air quality',
      gfx: aqi != null && <CategoryBar value={Math.round(aqi)} {...AQI} label={`AQI ${Math.round(aqi)}`} />,
      body: () => (air ? (
        <>
          <Big v={Math.round(aqi)} unit="AQI" />
          <p className="here-line"><Tag b={aqiBand(aqi)} /></p>
          <KV rows={[['PM2.5', num(air.s.pm25) != null ? `${num(air.s.pm25).toFixed(0)} µg/m³` : '–'], ['PM10', num(air.s.pm10) != null ? `${num(air.s.pm10).toFixed(0)} µg/m³` : '–'], ['Monitor', air.s.name.split(',')[0], `${fmtKm(air.d)} away`]]} />
          {air.d > 5 && <p className="here-line">The nearest monitor is far from here, so this may not match the air at this spot.</p>}
        </>
      ) : <p className="here-line">No monitor reading.</p>),
      source: `${D.air?.source || 'CPCB/TSPCB'}. As of ${fmtStamp(D.air?.as_of)}.`, link: { label: 'Air quality', to: '/live/weather#s-air' } },

    { id: 'water', name: 'Water', title: 'Water',
      body: () => (
        <>
          <KV rows={[
            gw ? ['Groundwater', `${num(gw.s.depth_m).toFixed(1)} m below ground`, `${gw.s.name} well, ${fmtKm(gw.d)} away${gdiff != null ? `; ${Math.abs(gdiff).toFixed(1)} m ${gdiff > 0 ? 'drop' : 'rise'} on last year` : ''}`, '/live/groundwater'] : null,
            tk ? ['Tankers', `${(+tk.bookings).toLocaleString('en-IN')} booked`, `${titleCase(tk.section)} section, ${D.tank.as_of}`, '/live/tankers'] : sec ? ['Tankers', '–', `${sec.s.section} section: no count this month`, '/live/tankers'] : null,
            rc ? ['Reservoirs', `${((rt / rc) * 100).toFixed(1)} % full`, `the ${rs.length} city reservoirs together, ${D.res.as_of}`, '/live/reservoirs'] : null,
          ]} />
          {sec && sec.d > 4 && <p className="here-line">The nearest tanker section is far from here.</p>}
        </>
      ),
      source: 'Telangana Ground Water Dept and CGWB; HMWSSB' },

    { id: 'now', name: 'Today', title: 'Where this is today', group: 'About this place', groupNote: <p>{ward ? 'Boundaries, walking times and where the rain goes' : 'Boundaries and where the rain goes'}</p>,
      body: () => <KV rows={[
        ward ? ['Ward', ward.ward, `no. ${ward.ward_no}`] : null, ward ? ['Circle', ward.circle, `no. ${ward.circle_no}`] : null, ward ? ['Zone', ward.zone] : null, ward ? ['Corporation', ward.corporation] : null,
        find(D, 'scb', lat, lon) ? ['Cantonment', 'Secunderabad Cantonment Board'] : null, // outside the wards the district and the mandal are the place's own rows (Teja, 2 Jan 2027)
        !ward && mandal ? ['District', titleCase(mandal.district)] : null, mandal ? ['Mandal', mandal.mandal, ward ? `${titleCase(mandal.district)} district` : null] : null,
        asm ? ['Assembly seat', asm.name] : null, pin ? ['Pincode', pin.pincode, pin.office] : null,
      ]} />,
      source: 'GHMC ward map, Dec 2025; Govt of Telangana; Chief Electoral Officer; Dept of Posts.', link: { label: 'Layers', href: `${MAPS_URL}/` } },

    { id: 'old', name: 'Before', title: 'Where this was before',
      body: () => <details className="here-more"><summary>{ward ? 'Show the older wards, circles and districts' : 'Show the older boundaries'}</summary><KV rows={[
        old.w150 ? ['GHMC ward (150 wards)', titleCase(old.w150.ward), `no. ${old.w150.ward_no}`] : null,
        old.c07 ? ['GHMC circle, 2007–2025', titleCase(String(old.c07.circle).replace(/^\d+-/, ''))] : null, old.c07 ? ['GHMC zone, 2007–2025', old.c07.zone] : null,
        old.cen ? ['Census ward, 2011', old.cen.ward, old.cen.pop ? `${(+old.cen.pop).toLocaleString('en-IN')} people` : null] : null,
        // outside the wards only what the place was inside is listed: a row of "Outside" says nothing
        ...(ward ? [['GHMC (to 2025)', inside('ghmc')], ['MCH (old city corporation)', inside('mch')], ['HUDA · CDA · HADA', ['huda', 'cda', 'hada'].map(inside).join(' · ')]]
          : [find(D, 'ghmc', lat, lon) ? ['GHMC (to 2025)', 'Inside'] : null, find(D, 'mch', lat, lon) ? ['MCH (old city corporation)', 'Inside'] : null,
            ...[['huda', 'HUDA'], ['cda', 'CDA'], ['hada', 'HADA']].map(([id, n]) => (find(D, id, lat, lon) ? [n, 'Inside'] : null))]),
        old.d10 ? ['District (10 districts)', titleCase(old.d10.district)] : null,
      ]} /></details>,
      source: 'GHMC; HMDA; Census of India, 2011; Survey of India.', link: { label: 'Layers', href: `${MAPS_URL}/` } },

    // a place outside the wards has no walking times: the card is left out (Teja, 2 Jan 2027)
    ward && { id: 'access', name: 'On foot', title: 'Accessibility Atlas',
      body: () => (!late ? <p className="here-line">Loading…</p> : !acc?.near ? <p className="here-line">No walking data for this spot.</p> : (
        <table className="here-table">
          <thead><tr><th>Nearest</th><th>Walk</th></tr></thead>
          <tbody>
            {[['Bus stop', ['bus_stop']], ['Metro or MMTS station', ['metro', 'mmts']], ['School', ['school']], ['Anganwadi', ['anganwadi']], ['Park or playground', ['park', 'playground']], ['Health care', ['healthcare']], ['Public toilet', ['public_toilet']]]
              .map(([n, c]) => <tr key={n}><td>{n}</td><td>{best(c) == null ? <span className="far">over 15 min</span> : <b>{walk(best(c))}</b>}</td></tr>)}
          </tbody>
        </table>
      )),
      source: 'Accessibility Atlas: walking time along streets, up to 15 minutes.', link: { label: 'Accessibility Atlas', href: `${SITE}/access/` } },

    { id: 'catch', name: 'Catchment', title: 'Lake Atlas',
      body: () => (!late ? <p className="here-line">Loading…</p> : !lk ? <p className="here-line">No catchment data for this spot.</p> : (
        <>
          {(lk.lake || lk.river) && <p className="here-line">{lk.lake ? 'Rain that falls here flows to' : 'Rain that falls here flows straight to'}</p>}
          <div className="here-num mid">{lk.lake || lk.river ? flowsTo : 'no lake or river found'}</div>
          <KV rows={[
            lk.lake?.tr ? ['Then towards', `the ${lk.lake.tr}`] : null, !lk.lake && lk.river && lk.toRiver ? ['Distance to the river', fmtKm(lk.toRiver / 1000)] : null,
            lk.lake?.ca ? ['The lake’s catchment', `${(lk.lake.ca / 1e6).toFixed(1)} sq km`] : null, lk.elev != null ? ['Ground height here', `${Math.round(lk.elev)} m above sea level`] : null,
          ]} />
          {(lk.lake || lk.river) && <><FlowMap D={D} place={place} lk={lk} /><p className="fg-cap">Map: OpenFreeMap, OpenStreetMap</p></>}
        </>
      )),
      source: 'Lake Atlas: flow paths worked out from terrain; lake outlines from HMDA. Base map © OpenStreetMap contributors, OpenFreeMap.', link: { label: 'Lake Atlas', href: `${SITE}/lakes/?pt=${lon.toFixed(5)},${lat.toFixed(5)}` } },

    { id: 'contrib', name: 'Contribute', title: 'Contribute',
      body: () => (
        <>
          <KV rows={[
            ['Flooding', haveReports ? say(reports('flood'), 'report') : '–', 'within 1 km'],
            ['Streets, bus stops', haveReports ? say(reports('walking') + reports('bus-stops'), 'report') : '–', 'within 1 km'],
            ['Water supply', haveReports ? say(reports('water-supply'), 'answer') : '–', 'within 1 km'],
          ]} />
          <div className="here-cta">
            <a className="here-btn" href={`${CONTRIBUTE_URL}flood/`}>Report flooding</a>
            <a className="here-btn" href={`${CONTRIBUTE_URL}streets/`}>Streets</a>
            <a className="here-btn" href={`${CONTRIBUTE_URL}water-supply/`}>Water supply</a>
          </div>
        </>
      ),
      source: 'Community reports to the Observatory.', link: { label: 'Contribute', href: CONTRIBUTE_URL } },
  ].filter(Boolean);
  return { title, sub, cards, dots };
}
