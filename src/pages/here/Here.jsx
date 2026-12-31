import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import useDocumentTitle from '../../lib/useDocumentTitle';
import { MAPS_URL, CONTRIBUTE_URL } from '../../lib/links';
import {
  num, titleCase, hiBand, rainBand, aqiBand, LEVEL, LEVEL_COL, km, fmtKm, nearest, fmtDay, fmtTime, fmtStamp,
  loadAll, find, square, forecast, lakeLookup, accessLookup, loadMapLibre, searchPlaces, radarPicture, radarDevCopy,
} from './lib';
import LiveSwitch from '../live/LiveSwitch';
import '../live/live.css';
import './here.css';

// /live/here/ (the "A place" side of Live; /here/ sends people on to it) — everything the Observatory knows about one spot. The place comes first (a search, a click on the map, or
// the phone's location), then a Summary card and one card per theme. Desktop: a grid. Phone: one card per swipe, with
// the card names in a row above (Teja, 31 Dec 2026). The place is never sent to us or written into the address.

const SITE = 'https://hyderabad.urbanobservatory.in';
const EXAMPLES = [['Charminar', 17.3616, 78.4747], ['Gachibowli', 17.4401, 78.3489], ['Secunderabad station', 17.4344, 78.5013], ['Shamshabad airport', 17.2403, 78.4294]];
// A desktop has no GPS and its guessed location can be kilometres off, so only touch devices get the button.
const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const isPhone = () => window.matchMedia('(max-width: 767px)').matches;
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const walk = (m) => (m == null ? null : m < 1 ? 'under 1 min' : `${Math.round(m)} min`);

export default function Here() {
  useDocumentTitle('Live');
  const [D, setD] = useState(null);
  const [place, setPlace] = useState(null);          // { lat, lon, label }
  const [late, setLate] = useState(null);            // { acc, lk } once this place's own lookups are in
  const [note, setNote] = useState('');
  const [slide, setSlide] = useState(0);
  const deck = useRef(null); const strip = useRef(null);

  useEffect(() => { loadAll().then(setD); }, []);
  useEffect(() => { document.body.classList.add('is-here'); return () => document.body.classList.remove('is-here', 'here-place'); }, []);
  useEffect(() => { document.body.classList.toggle('here-place', !!place); }, [place]);
  // a link from another page can open a square or a place: /live/here/#17.4375,78.4375
  useEffect(() => { const m = window.location.hash.match(/^#(-?[\d.]+),(-?[\d.]+)$/); if (m) setPlace({ lat: +m[1], lon: +m[2] }); }, []);
  useEffect(() => {
    setLate(null); setSlide(0);
    if (deck.current) deck.current.scrollLeft = 0;
    if (!place || !D) return undefined;
    let alive = true;
    Promise.all([accessLookup(place.lat, place.lon), lakeLookup(D, place.lat, place.lon)]).then(([acc, lk]) => { if (alive) setLate({ acc, lk }); });
    return () => { alive = false; };
  }, [place, D]);

  const view = useMemo(() => (place && D ? build(D, place, late) : null), [D, place, late]);

  const go = (id) => {
    const i = view.cards.findIndex((c) => c.id === id); if (i < 0) return;
    if (isPhone()) deck.current?.scrollTo({ left: i * deck.current.clientWidth, behavior: 'smooth' });
    else document.getElementById(`here-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const onScroll = () => { const d = deck.current; if (d && isPhone()) setSlide(Math.round(d.scrollLeft / d.clientWidth)); };
  useEffect(() => {   // keep the current card's name in sight in the row of names
    const b = strip.current?.children[slide]; if (b) strip.current.scrollTo({ left: b.offsetLeft - (strip.current.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
  }, [slide]);

  return (
    <main className="content-main here">
      <LiveSwitch at="place" />
      <section className="here-loc">
        <div className="here-loc-text">
          <div className="here-titlerow">
            <div>
              <h1>{view ? view.title : place ? 'Finding this place…' : 'Choose a place'}</h1>
              <p className="here-sub">{view ? view.sub : note || 'Everything the Observatory knows about one spot: warnings, weather, water, boundaries and more.'}</p>
            </div>
            {place && <button type="button" className="here-btn here-change" onClick={() => { setPlace(null); setNote(''); }}>Change</button>}
          </div>
          <Picker onPick={(p) => { setNote(''); setPlace(p); }} onNote={setNote} />
        </div>
        <PlaceMap D={D} place={place} onPick={setPlace} />
      </section>

      {!place && <p className="here-empty">Pick a place to see its cards.</p>}
      {place && !view && <p className="here-empty">Loading…</p>}
      {view && view.outside && <p className="here-empty">This place is outside the Hyderabad metropolitan area (HMDA). The Observatory covers HMDA only.</p>}
      {view && !view.outside && (
        <>
          <nav className="here-strip" ref={strip} aria-label="Cards">
            {view.cards.map((c, i) => <button type="button" key={c.id} className={i === slide ? 'on' : ''} onClick={() => go(c.id)}>{c.name}</button>)}
          </nav>
          <div className="here-deck" ref={deck} onScroll={onScroll}>
            {view.cards.map((c) => (
              <section className="here-slide" key={c.id}>
                <article id={`here-${c.id}`} className={`here-card${c.wide ? ' wide' : ''}`}>
                  <p className="here-eyebrow">{c.eyebrow}</p>
                  {c.title && <h2>{c.title}</h2>}
                  <div className="here-body">{c.body(go)}</div>
                  {(c.source || c.link) && (
                    <div className="here-foot">
                      <span>{c.source}</span>
                      {c.link && (c.link.to ? <Link to={c.link.to}>{c.link.label} ↗</Link> : <a href={c.link.href} rel="noopener">{c.link.label} ↗</a>)}
                    </div>
                  )}
                </article>
              </section>
            ))}
          </div>
        </>
      )}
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
          {hits.map((h, i) => <li key={i}><button type="button" onClick={() => { setQ(''); setHits([]); onPick({ lat: h.lat, lon: h.lon, label: h.name }); }}>{h.name} <small>{h.where}</small></button></li>)}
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

// ── small pieces ───────────────────────────────────────────────────────────────────────────────────────────────
const Dot = ({ c, small }) => <i className={`here-dot${small ? ' small' : ''}`} style={{ background: c }} />;
const Tag = ({ b }) => <span className="here-tag" style={{ background: b[2] }}>{b[1]}</span>;
const KV = ({ rows }) => <dl className="here-kv">{rows.filter(Boolean).map(([k, v, s]) => <div key={k}><dt>{k}</dt><dd>{v}{s && <small> {s}</small>}</dd></div>)}</dl>;
const Big = ({ v, unit }) => <div className="here-num">{v}<small>{unit}</small></div>;

// ── the cards for one place ────────────────────────────────────────────────────────────────────────────────────
function build(D, place, late) {
  const { lat, lon } = place;
  const at = (id) => find(D, id, lat, lon)?.p || null;
  const ward = at('wards_2026'); const mandal = at('mandals');
  const title = place.label || ward?.ward || mandal?.mandal || 'This place';
  const sub = [ward ? `${ward.ward} ward, ${ward.circle} circle` : mandal ? `${mandal.mandal} mandal` : null,
    ward?.corporation || (mandal ? `${titleCase(mandal.district)} district` : null), `${lat.toFixed(4)}, ${lon.toFixed(4)}`].filter(Boolean).join(' · ');
  if (!find(D, 'hmda', lat, lon)) return { title, sub, outside: true };

  // readings near here
  const st = nearest(D.rain?.readings, lat, lon, (s) => num(s.temperature_c) != null || num(s.rainfall_mm) != null);
  const rainNow = st ? num(st.s.rainfall_mm) ?? 0 : null;                       // TGDPS sends no value when there is no rain
  const hiSt = nearest(D.hi?.stations, lat, lon, (s) => num(s.heat_index_c) != null); const hiNow = hiSt ? num(hiSt.s.heat_index_c) : null;
  const wind = nearest(D.wind?.stations, lat, lon, (s) => num(s.speed_kmh) != null);
  const air = nearest(D.air?.stations, lat, lon, (s) => num(s.aqi) != null); const aqi = air ? num(air.s.aqi) : null;
  const gw = nearest(D.gw?.stations, lat, lon, (s) => num(s.depth_m) != null);
  const gdiff = gw && num(gw.s.depth_last_year_m) != null ? num(gw.s.depth_m) - num(gw.s.depth_last_year_m) : null;
  const sec = nearest(D.sections, lat, lon);
  const tk = sec ? (D.tank?.stations || []).find((t) => sec.s.names.includes(String(t.section).toUpperCase())) : null;
  const rs = D.res?.stations || []; const rt = rs.reduce((a, r) => a + (num(r.tmc) || 0), 0); const rc = rs.reduce((a, r) => a + (num(r.capacity_tmc) || 0), 0);

  // forecast for the square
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
    { k: 'radar rain', when: 'Now', b: null, txt: 'not available yet', src: 'IMD radar' },
  ];
  const top = Math.max(0, ...rows.map((r) => r.b?.[3] ?? 0));
  const reasons = rows.filter((r) => (r.b?.[3] ?? 0) > 0).map((r) => (r.k === 'rain' ? `${r.b[1]} ${r.when.toLowerCase()}` : `Heat ${r.when.toLowerCase()}`)).join(' · ');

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

  const cards = [
    { id: 'sum', name: 'Summary', wide: true, eyebrow: 'Summary',
      body: (go) => {
        const Row = ({ to, k, v }) => <button type="button" className="here-srow" onClick={() => go(to)}><span>{k}</span><b>{v}</b></button>;
        return (
          <>
            <button type="button" className="here-warnhead" onClick={() => go('warn')}><Dot c={LEVEL_COL[top]} /><span className="here-num">{LEVEL[top]}</span><span className="here-line">{top ? reasons : 'for this place'}</span></button>
            <div className="here-srows">
              <Row to="rain" k="Rain" v={rainNow != null ? `${rainNow.toFixed(1)} mm since 8:30 am` : '–'} />
              <Row to="fc" k="Next 3 hours" v={fc?.next ? `${fc.next.temp.toFixed(0)} °C, ${fc.next.rain < 0.05 ? 'no rain' : `${fc.next.rain.toFixed(1)} mm rain`}` : '–'} />
              <Row to="fc" k="Days ahead" v={tMax != null ? `up to ${tMax.toFixed(0)} °C, ${rainDay < 0.05 ? 'no rain' : `up to ${rainDay.toFixed(1)} mm in a day`}` : '–'} />
              <Row to="heat" k="Heat index" v={hiNow != null ? `${Math.round(hiNow)} °C, ${hiBand(hiNow)[1].toLowerCase()}` : '–'} />
              <Row to="air" k="Air" v={aqi != null ? `AQI ${Math.round(aqi)}, ${aqiBand(aqi)[1].toLowerCase()}` : '–'} />
              <Row to="water" k="Groundwater" v={gw ? `${num(gw.s.depth_m).toFixed(1)} m below ground` : '–'} />
              <Row to="now" k="Place" v={ward ? `${ward.ward} ward, ${ward.circle} circle` : mandal ? `${mandal.mandal} mandal` : '–'} />
              <Row to="access" k="On foot" v={!late ? '…' : !acc?.near ? '–' : near.bus_stop == null ? 'no bus stop within 15 min' : `bus stop ${walk(near.bus_stop)}`} />
              <Row to="catch" k="Rain flows to" v={flowsTo} />
              <Row to="contrib" k="Near you" v={haveReports ? `${nearCount} ${nearCount === 1 ? 'report' : 'reports'} within 1 km` : '–'} />
            </div>
          </>
        );
      } },

    { id: 'warn', name: 'Warning', wide: true, eyebrow: 'Early warning', title: 'Warnings for this place',
      body: () => (
        <>
          <div className="here-warnhead"><Dot c={LEVEL_COL[top]} /><span className="here-num">{LEVEL[top]}</span><span className="here-line">{top ? reasons : 'Nothing in the forecast or the readings near here calls for one.'}</span></div>
          <div className="here-wrows">
            {rows.map((r) => (
              <div className="here-wrow" key={r.when + r.k}>
                <div><span className="t">{r.when} · {r.k}</span><b>{r.b ? <><Dot c={r.b[2]} />{r.b[1]}</> : '–'}</b></div>
                <div className="d">{r.txt}<span className="t">{r.src}</span></div>
              </div>
            ))}
          </div>
        </>
      ),
      source: 'Levels: IMD’s rain classes and heat index bands. Not an official warning.' },

    { id: 'rain', name: 'Rain', eyebrow: 'Readings now', title: st ? `Rain at ${st.s.location}` : 'Rain near here',
      body: () => (st ? (
        <>
          <Big v={rainNow.toFixed(1)} unit="mm since 8:30 am" />
          <p className="here-line"><Tag b={rainBand(rainNow)} /></p>
          <p className="here-line">Nearest gauge, <b>{fmtKm(st.d)}</b> away{st.s.mandal ? `, ${st.s.mandal}` : ''}. Last update {fmtStamp(st.s.time)}.</p>
        </>
      ) : <p className="here-line">No gauge reading near here.</p>),
      source: 'TGDPS automatic weather stations', link: { label: 'City rain', to: '/live/weather#s-rain' } },

    { id: 'fc', name: 'Forecast', eyebrow: 'Forecast', title: `14 km square around ${sq.cell?.name || 'here'}`,
      body: () => (!fc ? <p className="here-line">No forecast for this square yet.</p>
        : fc.stale ? <p className="here-line">The latest forecast run has ended. A new one is posted each day around noon.</p> : (
          <>
            <p className="here-h3">Next 3 hours, to {fmtTime(fc.next.t)}</p>
            <div className="here-three">
              <div><b>{fc.next.temp.toFixed(0)} °C</b><span>temperature</span></div>
              <div><b>{fc.next.rain.toFixed(1)} mm</b><span>rain</span></div>
              <div><b>{fc.next.hi != null ? `${Math.round(fc.next.hi)} °C` : '–'}</b><span>heat index</span></div>
            </div>
            <table className="here-table">
              <thead><tr><th>Days ahead</th><th>Max</th><th>Min</th><th>Rain</th><th>Heat index</th></tr></thead>
              <tbody>
                {fc.days.map((d, i) => (
                  <tr key={d.t}><td>{i === 0 ? 'Rest of today' : fmtDay(d.t)}</td><td><b>{d.max.toFixed(0)}°</b></td><td>{d.min.toFixed(0)}°</td><td>{d.rain.toFixed(1)} mm</td>
                    <td>{d.hi != null ? <>{Math.round(d.hi)}° <Dot small c={hiBand(d.hi)[2]} /></> : '–'}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )),
      source: `IMD Mausamgram${run ? `, run of ${run}` : ''}. One forecast for the whole square. Heat index is our sum.` },

    { id: 'radar', name: 'Radar', eyebrow: 'Radar', title: 'Rain seen by radar',
      body: () => (
        <>
          <img className="here-radar" src={radarPicture} alt="IMD Hyderabad radar: surface rainfall intensity" loading="lazy"
            onError={(e) => { if (radarDevCopy && !e.target.dataset.dev) { e.target.dataset.dev = '1'; e.target.src = radarDevCopy; } else e.target.style.display = 'none'; }} />
          <p className="here-line">The latest picture from the Hyderabad radar. <b>Rain for this spot, read from the radar, is not available yet.</b></p>
        </>
      ),
      source: `IMD Doppler weather radar, Hyderabad: surface rainfall intensity, 150 km.${D.radar?.pictures?.sri ? ` Fetched ${fmtStamp(D.radar.pictures.sri.fetched_at)}.` : ''}` },

    { id: 'heat', name: 'Heat', eyebrow: 'Weather now', title: 'Heat index',
      body: () => (hiSt ? (
        <>
          <Big v={Math.round(hiNow)} unit="°C feels like" />
          <p className="here-line"><Tag b={hiBand(hiNow)} /></p>
          <KV rows={[['Temperature', `${num(hiSt.s.temp_c).toFixed(1)} °C`], ['Humidity', `${Math.round(num(hiSt.s.rh_pct))} %`], ['Station', hiSt.s.name, `${fmtKm(hiSt.d)} away`],
            wind ? ['Wind', `${num(wind.s.speed_kmh).toFixed(1)} km/h from the ${DIRS[Math.round(num(wind.s.from_deg) / 45) % 8]}`, `${wind.s.name.split(',')[0]}, ${fmtKm(wind.d)}`] : null]} />
        </>
      ) : <p className="here-line">No reading near here.</p>),
      source: `TGDPS; heat index by the US National Weather Service formula, IMD’s bands. As of ${fmtStamp(D.hi?.as_of)}.`, link: { label: 'City weather', to: '/live/weather#s-hi' } },

    { id: 'air', name: 'Air', eyebrow: 'Air pollution', title: 'Air quality',
      body: () => (air ? (
        <>
          <Big v={Math.round(aqi)} unit="AQI" />
          <p className="here-line"><Tag b={aqiBand(aqi)} /></p>
          <KV rows={[['PM2.5', num(air.s.pm25) != null ? `${num(air.s.pm25).toFixed(0)} µg/m³` : '–'], ['PM10', num(air.s.pm10) != null ? `${num(air.s.pm10).toFixed(0)} µg/m³` : '–'], ['Monitor', air.s.name.split(',')[0], `${fmtKm(air.d)} away`]]} />
          {air.d > 5 && <p className="here-line">The nearest monitor is far from here, so this may not match the air at this spot.</p>}
        </>
      ) : <p className="here-line">No monitor reading.</p>),
      source: `${D.air?.source || 'CPCB/TSPCB'}. As of ${fmtStamp(D.air?.as_of)}.`, link: { label: 'City air', to: '/live/weather#s-air' } },

    { id: 'water', name: 'Water', eyebrow: 'Water', title: 'Groundwater, tankers, reservoirs',
      body: () => (
        <>
          <KV rows={[
            gw ? ['Groundwater', `${num(gw.s.depth_m).toFixed(1)} m below ground`, `${gw.s.name} well, ${fmtKm(gw.d)} away${gdiff != null ? `; ${Math.abs(gdiff).toFixed(1)} m ${gdiff > 0 ? 'drop' : 'rise'} on last year` : ''}`] : null,
            tk ? ['Tankers', `${(+tk.bookings).toLocaleString('en-IN')} booked`, `${titleCase(tk.section)} section, ${D.tank.as_of}`] : sec ? ['Tankers', '–', `${sec.s.section} section: no count this month`] : null,
            rc ? ['Reservoirs', `${Math.round((rt / rc) * 100)} % full`, `the city’s ${rs.length} reservoirs together, ${D.res.as_of}`] : null,
          ]} />
          {sec && sec.d > 4 && <p className="here-line">The nearest tanker section is far from here.</p>}
        </>
      ),
      source: 'Telangana Ground Water Dept and CGWB; HMWSSB', link: { label: 'City water', to: '/live' } },

    { id: 'now', name: 'Today', eyebrow: 'Boundaries', title: 'Where this is today',
      body: () => <KV rows={[
        ward ? ['Ward', ward.ward, `no. ${ward.ward_no}`] : null, ward ? ['Circle', ward.circle, `no. ${ward.circle_no}`] : null, ward ? ['Zone', ward.zone] : null, ward ? ['Corporation', ward.corporation] : null,
        find(D, 'scb', lat, lon) ? ['Cantonment', 'Secunderabad Cantonment Board'] : null, mandal ? ['Mandal', mandal.mandal, `${titleCase(mandal.district)} district`] : null,
        asm ? ['Assembly seat', asm.name] : null, pin ? ['Pincode', pin.pincode, pin.office] : null,
      ]} />,
      source: 'GHMC ward map, Dec 2025; Govt of Telangana; Chief Electoral Officer; Dept of Posts.', link: { label: 'Open in Layers', href: `${MAPS_URL}/` } },

    { id: 'old', name: 'Before', eyebrow: 'Boundaries', title: 'Where this was before',
      body: () => <KV rows={[
        old.w150 ? ['GHMC ward (150 wards)', titleCase(old.w150.ward), `no. ${old.w150.ward_no}`] : null,
        old.c07 ? ['GHMC circle, 2007–2025', titleCase(String(old.c07.circle).replace(/^\d+-/, ''))] : null, old.c07 ? ['GHMC zone, 2007–2025', old.c07.zone] : null,
        old.cen ? ['Census ward, 2011', old.cen.ward, old.cen.pop ? `${(+old.cen.pop).toLocaleString('en-IN')} people` : null] : null,
        ['GHMC (to 2025)', inside('ghmc')], ['MCH (old city corporation)', inside('mch')], ['HUDA · CDA · HADA', ['huda', 'cda', 'hada'].map(inside).join(' · ')],
        old.d10 ? ['District (10 districts)', titleCase(old.d10.district)] : null,
      ]} />,
      source: 'GHMC; HMDA; Census of India, 2011; Survey of India.', link: { label: 'Open in Layers', href: `${MAPS_URL}/` } },

    { id: 'access', name: 'On foot', eyebrow: 'Access', title: 'On foot from here',
      body: () => (!late ? <p className="here-line">Loading…</p> : !acc?.near ? <p className="here-line">No walking data for this spot.</p> : (
        <table className="here-table">
          <thead><tr><th>Nearest</th><th>Walk</th></tr></thead>
          <tbody>
            {[['Bus stop', ['bus_stop']], ['Metro or MMTS station', ['metro', 'mmts']], ['School', ['school']], ['Anganwadi', ['anganwadi']], ['Park or playground', ['park', 'playground']], ['Health care', ['healthcare']], ['Public toilet', ['public_toilet']]]
              .map(([n, c]) => <tr key={n}><td>{n}</td><td>{best(c) == null ? <span className="far">over 15 min</span> : <b>{walk(best(c))}</b>}</td></tr>)}
          </tbody>
        </table>
      )),
      source: 'Accessibility Atlas: walking time along streets, up to 15 minutes.', link: { label: 'Open the Accessibility Atlas', href: `${SITE}/access/` } },

    { id: 'catch', name: 'Catchment', eyebrow: 'Catchment', title: 'Where the rain goes',
      body: () => (!late ? <p className="here-line">Loading…</p> : !lk ? <p className="here-line">No catchment data for this spot.</p> : (
        <>
          <p className="here-line first">Rain falling here flows to</p>
          <div className="here-num mid">{lk.lake || lk.river ? flowsTo : 'no lake or river found'}</div>
          <KV rows={[
            lk.lake?.tr ? ['Then towards', `the ${lk.lake.tr}`] : null, !lk.lake && lk.river && lk.toRiver ? ['Distance to the river', fmtKm(lk.toRiver / 1000)] : null,
            lk.lake?.ca ? ['The lake’s catchment', `${(lk.lake.ca / 1e6).toFixed(1)} sq km`] : null, lk.elev != null ? ['Ground height here', `${Math.round(lk.elev)} m above sea level`] : null,
          ]} />
        </>
      )),
      source: 'Lake Atlas: flow paths worked out from terrain; lake outlines from HMDA.', link: { label: 'Open the Lake Atlas here', href: `${SITE}/lakes/?pt=${lon.toFixed(5)},${lat.toFixed(5)}` } },

    { id: 'contrib', name: 'Contribute', wide: true, eyebrow: 'Contribute', title: 'What people have told us near here',
      body: () => (
        <>
          {haveReports && (
            <div className="here-three">
              <div><b>{reports('flood')}</b><span>flood reports within 1 km</span></div>
              <div><b>{reports('walking') + reports('bus-stops')}</b><span>street and bus stop reports within 1 km</span></div>
              <div><b>{reports('water-supply')}</b><span>water supply answers within 1 km</span></div>
            </div>
          )}
          <p className="here-line first">Add what you see at this place:</p>
          <div className="here-cta">
            <a className="here-btn" href={`${CONTRIBUTE_URL}flood/`}>Report flooding</a>
            <a className="here-btn" href={`${CONTRIBUTE_URL}streets/`}>Safer streets and bus stops</a>
            <a className="here-btn" href={`${CONTRIBUTE_URL}water-supply/`}>Water supply survey</a>
          </div>
        </>
      ),
      source: 'Community reports to the Observatory.', link: { label: 'All contributions', href: CONTRIBUTE_URL } },
  ];
  return { title, sub, cards };
}
