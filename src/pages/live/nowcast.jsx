import { useEffect, useRef, useState } from 'react';
import { LIVE_API } from '../../lib/links';
import { km, num, LEVEL, LEVEL_COL, loadMapLibre } from '../here/lib';

// The next three hours, and the rain now (Teja, 1 Jan 2027).
// - IMD's station nowcast (live-feed/nowcast.py → nowcast.json): a warning for the area around each named station,
//   for the three hours after it is issued. It names the weather (rain, thunderstorm, lightning, hail, dust) and how
//   strong, not how many mm. The City page shows the highest level and the areas that have it; the Local page the
//   stations around the chosen place, on a small map with distance rings.
// - The radar: the rain pictures of the last two hours as a loop (radar.json → frames), nothing read from them.
// - The gauges today, without the stray 0.1–0.2 mm a single gauge can show.

const DEV = import.meta.env.DEV;
const BASE = import.meta.env.BASE_URL;
const NONE = '#D1D5DB';                                   // a station with no current nowcast
export const ncColour = (level) => (level == null ? NONE : LEVEL_COL[level]);

// IMD's categories in a few words (its full wording is in nowcast.json → warnings)
const SHORT = {
  2: 'light rain', 7: 'moderate rain', 12: 'heavy rain',
  4: 'light thunderstorm', 9: 'moderate thunderstorm', 14: 'severe thunderstorm', 15: 'very severe thunderstorm',
  6: 'low chance of lightning', 11: 'moderate chance of lightning', 19: 'high chance of lightning',
  17: 'thunderstorm with hail', 5: 'slight dust storm', 10: 'moderate dust storm', 18: 'severe dust storm',
  3: 'light snow', 8: 'moderate snow', 13: 'heavy snow',
};
export const themes = (s) => [...(s.cats || []).map((c) => SHORT[c]).filter(Boolean), ...(s.other ? [s.other] : [])];
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
// Several stations, in one phrase: only those at the highest level, and of each kind of weather only the strongest.
const KIND = { rain: [2, 7, 12], thunderstorm: [4, 9, 14, 15], lightning: [6, 11, 19], hail: [17], 'dust storm': [5, 10, 18], snow: [3, 8, 13] };
const strongest = (ss) => {
  const top = Math.max(0, ...ss.map((s) => s.level || 0)); const cats = new Set(ss.filter((s) => (s.level || 0) === top).flatMap((s) => s.cats || []));
  return Object.entries(KIND).map(([kind, ids]) => [kind, [...ids].reverse().find((c) => cats.has(c))]).filter(([, c]) => c);
};
export const KINDS = [['rain', 'Rain'], ['thunderstorm', 'Thunderstorm and gusts'], ['lightning', 'Lightning'], ['hail', 'Hail'], ['dust storm', 'Dust storm']];
// n: cityNowcast() or localNowcast(); its stations: n.stations (city) or n.around (a place)
export function nowcastKind(n, kind) {
  const ids = KIND[kind]; const has = (s) => (s.cats || []).some((c) => ids.includes(c));
  const warned = n.warned.filter(has).map((s) => ({ ...s, say: SHORT[[...ids].reverse().find((c) => s.cats.includes(c))] }));   // each with its own wording
  const cat = [...ids].reverse().find((c) => warned.some((s) => (s.cats || []).includes(c)));
  return { warned, level: Math.max(0, ...warned.map((s) => s.level || 0)), what: cat ? SHORT[cat] : null,
    stations: (n.stations || n.around || []).map((s) => (s.level == null ? s : { ...s, level: has(s) ? s.level : 0 })) };
}
export const sayThemes = (ss) => list(strongest(ss).map(([, c]) => SHORT[c]));     // "moderate rain and moderate thunderstorm"
export const sayKinds = (ss) => list(strongest(ss).map(([kind]) => kind));         // "rain and thunderstorm", for the one-line places
export const sayAreas = (ss, max = 3) => (ss.length > max ? `${ss.slice(0, max).map((s) => s.station).join(', ')} and ${ss.length - max} more` : list(ss.map((s) => s.station)));
// 1:00 pm, India time
export const clock = (t) => (t ? new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/^0:/, '12:') : '');

// the latest nowcast; a station whose issue has run out counts as having none
export function useNowcast() {
  const [nc, setNc] = useState(null);
  useEffect(() => {
    const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    get(`${LIVE_API}/nowcast.json`).catch(() => (DEV ? get(`${BASE}_mock-here/nowcast.json`) : null)).then(setNc).catch(() => setNc(null));
  }, []);
  return nc;
}
const live = (s) => s.level != null && s.valid_until && +new Date(s.valid_until) > Date.now();
const current = (nc) => (nc?.stations || []).map((s) => (live(s) ? s : { ...s, level: null, cats: [], other: null }));

// when IMD's last issue ran to, for the gap before the next one arrives (it issues about every three hours)
export const lastNowcastEnd = (nc) => (nc?.stations || []).map((s) => s.valid_until).filter(Boolean).sort().pop() || null;
// the city: the stations on the HMDA map (the box of the gauges), the highest level and who has it
export function cityNowcast(nc) {
  const st = current(nc).filter((s) => s.lat > 16.9 && s.lat < 17.95 && s.lon > 77.9 && s.lon < 79.1);
  const on = st.filter((s) => s.level != null);
  if (!on.length) return null;
  const level = Math.max(...on.map((s) => s.level));
  return { stations: st, on, level, warned: on.filter((s) => s.level > 0).sort((a, b) => b.level - a.level), until: on.map((s) => s.valid_until).sort().pop(), issued: on.map((s) => s.issued_at).sort().pop() };
}

// one place: the stations within `reach` km (the nearest one if none is that near); its level is their highest.
// A nowcast is for an area, not a spot, so no single station is "the" one for a place.
export const RINGS = [10, 20, 30];
export function localNowcast(nc, lat, lon, reach = 30) {
  const st = current(nc).map((s) => ({ ...s, d: km(lat, lon, s.lat, s.lon) })).sort((a, b) => a.d - b.d);
  const on = st.filter((s) => s.level != null);
  if (!on.length) return null;
  const near = on.filter((s) => s.d <= reach); const used = near.length ? near : on.slice(0, 1);
  const level = Math.max(...used.map((s) => s.level));
  return { around: st.filter((s) => s.d <= 48), used, level, warned: used.filter((s) => s.level > 0).sort((a, b) => b.level - a.level), until: used.map((s) => s.valid_until).sort().pop(), issued: used.map((s) => s.issued_at).sort().pop() };
}
// "No warning in the next 3 hours" / "Be aware: moderate rain in the next 3 hours around Shamshabad and Chevella"
export const sayNowcast = (n, areas = true) => (n.level > 0
  ? `${LEVEL[n.level]}: ${sayKinds(n.warned) || 'a warning'} in the next 3 hours${areas ? ` around ${sayAreas(n.warned.filter((s) => s.level === n.level))}` : ''}`
  : 'No warning in the next 3 hours');

// One clear line on what a tab covers and until when (Teja, 2 Jan 2027): the name, the time it holds for, the source.
// `none` is the grey look for "No information": IMD has sent nothing current, which is not the same as no warning.
export const NO_INFO = '#9CA3AF';
// `dot` is a warning colour, shown before the words.
// quiet (no warning): the cards above already say so, so the line is small and grey; warned: tinted in its level's colour
export const Valid = ({ what, when, note, none, dot }) => (
  <p className={`live-valid${none ? ' none' : ''}${!none && dot === LEVEL_COL[0] ? ' quiet' : ''}${!none && dot && dot !== LEVEL_COL[0] ? ` lv-${LEVEL_COL.indexOf(dot)}` : ''}`}><b>{what}</b><span>{(none || dot === LEVEL_COL[0]) && <i className="ew-dot small" style={{ background: none ? NO_INFO : dot }} />}<span className="live-when">{when}</span></span>{note && <small>{note}</small>}</p>
);
// What a tab can warn of, above its line (Teja, 2 Jan 2027): the legend of the four levels, then one card for each
// kind of warning, with its colour dot and its level in words. The line under it gives the details. items: [title, level]
export const Watch = ({ items, title, none }) => (
  <div className="nc-watch">
    {title && <h3 className="nc-watch-h">{title}</h3>}
    <p className="nc-legend">{LEVEL.map((l, i) => <span key={l}><i className="ew-dot small" style={{ background: LEVEL_COL[i] }} />{l}</span>)}</p>
    {/* cards in the day cards' style, tinted when warned; too many for the width, the row slides sideways */}
    <div className="day-scroll"><div className="watch-grid" style={{ '--n': items.length }}>{[...items].sort((p, q) => (q[1] || 0) - (p[1] || 0)).map(([title, level]) => (
      // none: nothing has come from the source, which is not the same as no warning, so the card is grey and says so
      <div key={title} className={`live-card day-card watch-card lv-${none ? 0 : level || 0}${none ? ' none' : ''}`}>
        <h3 className="live-title"><i className="ew-dot small" style={{ background: none ? NO_INFO : LEVEL_COL[level || 0] }} />{title}</h3>
        <p className="watch-lv">{none ? 'No information' : LEVEL[level || 0]}</p>
      </div>
    ))}</div></div>
  </div>
);
// the Live tab's kinds: IMD's five nowcast kinds and nothing else (Teja, 2 Jan 2027). What the stations measure now
// (heat index, rain) is not mixed in: a station can be faulty, so its warning stays on its own card below.
export const liveWatch = (n) => KINDS.map(([kind, title]) => [title, n ? nowcastKind(n, kind).level : 0]);
export const StationsBelow = () => <p className="nc-below">Heat and rain measured at the stations are in the cards below.</p>;
export const nowcastGap = (nc, where = 'here') => (lastNowcastEnd(nc) ? `IMD’s last 3-hour forecast ran up to ${clock(lastNowcastEnd(nc))}. The next one has not come yet.` : `IMD has no 3-hour forecast for the stations ${where}.`);

// a small map around one place: the base map's big city name ("Hyderabad") would sit under the pin, so it is hidden
export const hideCityName = (m) => m.getStyle().layers.filter((l) => l.type === 'symbol' && /^label_city/.test(l.id)).forEach((l) => m.setLayoutProperty(l.id, 'visibility', 'none'));

// ── the station map: the HMDA boundary, dots in the warning colours; with a place, rings at 10, 20 and 30 km around it ─────────────
// warnedOnly (the City's theme cards, Teja 1 Jan 2027): only the stations with a warning are drawn, named; with none,
// the boundary is filled in the no-warning green and says so.
// `points` ([{ lat, lon, colour, r, name }]) draws any dots in the same look: the rain gauges use it.
export function StationMap({ stations, points, place, reach = 62, height = 150, warnedOnly = false, rings = true, label }) {
  const box = useRef(null);
  const shown = (stations || []).filter((s) => !warnedOnly || s.level > 0);
  const dots = points || shown.map((s) => ({ lat: s.lat, lon: s.lon, name: s.level > 0 ? s.station : '', colour: ncColour(s.level), r: s.level > 0 ? 7 : 5 }));
  const key = dots.map((d) => `${d.lat},${d.lon},${d.colour},${d.r}`).join('|');
  useEffect(() => {
    let gone = false; let m = null;
    Promise.all([loadMapLibre(), fetch(`${BASE}live/hmda.geojson`).then((r) => (r.ok ? r.json() : null)).catch(() => null)]).then(([maplibregl, hmda]) => {
      if (gone || !box.current) return;
      const dLat = reach / 110.57; const lat0 = place ? place.lat : 17.42; const lon0 = place ? place.lon : 78.45; const dLon = reach / (111.32 * Math.cos((lat0 * Math.PI) / 180));
      m = new maplibregl.Map({ container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', bounds: [[lon0 - dLon, lat0 - dLat], [lon0 + dLon, lat0 + dLat]], fitBoundsOptions: { padding: 4 }, interactive: false, attributionControl: false });
      m.on('load', () => {
        if (gone) return;
        if (place) hideCityName(m);
        if (hmda) { m.addSource('hmda', { type: 'geojson', data: hmda }); m.addLayer({ id: 'hmda', type: 'line', source: 'hmda', paint: { 'line-color': '#374151', 'line-width': 1.2 } }); }
        if (place && rings) {
          const circle = (r) => ({ type: 'Feature', properties: { r: `${r} km` }, geometry: { type: 'LineString', coordinates: Array.from({ length: 73 }, (_, i) => { const a = (i * 5 * Math.PI) / 180; return [place.lon + (r / (111.32 * Math.cos((place.lat * Math.PI) / 180))) * Math.sin(a), place.lat + (r / 110.57) * Math.cos(a)]; }) } });
          m.addSource('rings', { type: 'geojson', data: { type: 'FeatureCollection', features: RINGS.map(circle) } });
          m.addLayer({ id: 'rings', type: 'line', source: 'rings', paint: { 'line-color': '#4B5563', 'line-width': 1, 'line-dasharray': [3, 3] } });
          m.addLayer({ id: 'ring-names', type: 'symbol', source: 'rings', layout: { 'symbol-placement': 'line', 'text-field': ['get', 'r'], 'text-size': 10, 'text-font': ['Noto Sans Regular'], 'symbol-spacing': 600 }, paint: { 'text-color': '#374151', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
        }
        m.addSource('st', { type: 'geojson', data: { type: 'FeatureCollection', features: dots.map((d) => ({ type: 'Feature', properties: { name: d.name || '', colour: d.colour, r: d.r }, geometry: { type: 'Point', coordinates: [d.lon, d.lat] } })) } });
        m.addLayer({ id: 'st', type: 'circle', source: 'st', paint: { 'circle-radius': ['get', 'r'], 'circle-color': ['get', 'colour'], 'circle-stroke-color': 'rgba(0,0,0,.45)', 'circle-stroke-width': ['case', ['>', ['get', 'r'], 3], 1, 0.4] } });
        m.addLayer({ id: 'st-names', type: 'symbol', source: 'st', layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-font': ['Noto Sans Bold'], 'text-offset': [0, 1.1], 'text-anchor': 'top' }, paint: { 'text-color': '#111827', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
        if (place) new maplibregl.Marker({ color: '#111827', scale: 0.7 }).setLngLat([place.lon, place.lat]).addTo(m);
      });
    }).catch(() => {});
    return () => { gone = true; m?.remove(); };
  }, [key, place?.lat, place?.lon, reach]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="nc-map" ref={box} style={{ height }} role="img" aria-label={label} />;
}

// ── the radar loop ──────────────────────────────────────────────────────────────────────────────────────────────
// IMD's scale on the picture runs from 1 to over 100 mm an hour, dark blue to red; the strip repeats it in small.
const SCALE = 'linear-gradient(90deg,#1B0A8C,#1E4FE0 18%,#3FA9F5 34%,#B8ECFF 46%,#FFFFFF 52%,#FFF3C4 58%,#FFD400 66%,#FF8A00 78%,#E81010 90%,#B00000)';
// the scale and the caption on their own, for a card that puts them beside the picture (the City page's Radar card)
export function RadarInfo({ radar }) {
  const frames = (radar?.frames || []).slice(-12);
  return (
    <div className="radar-side">
      <div className="radar-scale" aria-hidden="true"><span>Light rain</span><i style={{ background: SCALE }} /><span>Heavy</span></div>
      <p className="fg-cap">IMD radar: rain falling now, from 1 to over 100 mm an hour{frames.length > 1 ? `, last ${Math.round((+new Date(frames[frames.length - 1].fetched_at) - +new Date(frames[0].fetched_at)) / 60000)} minutes` : ''}</p>
    </div>
  );
}
export function RadarLoop({ radar, devCopy, side, info = true }) {
  const frames = (radar?.frames || []).slice(-12);
  const loop = frames.length > 1;
  const [i, setI] = useState(0); const [play, setPlay] = useState(true); const [ok, setOk] = useState(true);
  useEffect(() => { frames.forEach((f) => { const im = new Image(); im.src = `${LIVE_API}/${f.file}`; }); }, [frames.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loop || !play) return undefined;
    const id = setInterval(() => setI((n) => (n + 1) % (frames.length + 2)), 500);      // the last picture is held for two beats
    return () => clearInterval(id);
  }, [loop, play, frames.length]);
  const at = Math.min(i, frames.length - 1);
  const src = loop ? `${LIVE_API}/${frames[at].file}` : `${LIVE_API}/radar-sri.gif`;
  const when = loop ? frames[at].fetched_at : radar?.pictures?.sri?.fetched_at;
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); setPlay(!play); };
  if (!ok) return null;
  return (
    <div className="radar">
      <div className="radar-pic">
        <img src={src} alt="IMD Hyderabad radar: rain rate" loading="lazy"
          onError={(e) => { if (devCopy && !e.target.dataset.dev) { e.target.dataset.dev = '1'; e.target.src = devCopy; } else setOk(false); }} />
        {loop && <button type="button" className="radar-btn" onClick={stop} aria-label={play ? 'Pause the radar loop' : 'Play the radar loop'}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">{play ? <path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" /> : <path d="M5 3l8 5-8 5z" fill="currentColor" />}</svg></button>}
        {when && <span className="radar-time">{clock(when)}</span>}
      </div>
      {/* `side` (the Forecast page): the words and the scale sit beside the picture on a wide screen, so it can be larger */}
      {info && <div className="radar-side">
        {side}
        <div className="radar-scale" aria-hidden="true"><span>Light rain</span><i style={{ background: SCALE }} /><span>Heavy</span></div>
        <p className="fg-cap">IMD radar: rain falling now, from 1 to over 100 mm an hour{loop ? `, last ${Math.round((+new Date(frames[frames.length - 1].fetched_at) - +new Date(frames[0].fetched_at)) / 60000)} minutes` : ''}</p>
      </div>}
    </div>
  );
}

// ── the gauges on a plain drawing (Teja, 2 Jan 2027) ─────────────────────────────────────────────────────────────
// No base map: the HMDA outline shaded, the Musi with Osman Sagar and Himayat Sagar (public/live/water.geojson, from
// the Lake Atlas's river and lake outlines, simplified), and a small dot only for each gauge that has rain today.
const KX = Math.cos((17.4 * Math.PI) / 180);
export function GaugeMap({ wet, place, label }) {
  const [g, setG] = useState(null);
  useEffect(() => {
    const get = (f) => fetch(`${BASE}live/${f}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([get('hmda.geojson'), get('water.geojson')]).then(([hmda, water]) => setG({ hmda, water }));
  }, []);
  if (!g?.hmda) return <div className="nc-map" style={{ height: 150 }} />;
  const polys = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates).map((p) => p[0]);
  const outline = g.hmda.features.flatMap((f) => polys(f.geometry));
  const xs = outline.flat().map((p) => p[0]); const ys = outline.flat().map((p) => p[1]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const W = 300; const H = ((y1 - y0) / ((x1 - x0) * KX)) * W;
  const path = (rings) => rings.map((r) => `M${r.map((p) => `${(((p[0] - x0) / (x1 - x0)) * W).toFixed(1)},${(((y1 - p[1]) / (y1 - y0)) * H).toFixed(1)}`).join('L')}Z`).join('');
  const water = (g.water?.features || []).flatMap((f) => polys(f.geometry));
  return (
    <svg className="gauge-map" viewBox={`-6 -6 ${W + 12} ${H + 12}`} role="img" aria-label={label}>
      <defs><clipPath id="gm-hmda"><path d={path(outline)} /></clipPath></defs>
      <path d={path(outline)} fill="#EEF1F4" stroke="#6B7280" strokeWidth="1" strokeLinejoin="round" />
      <path d={path(water)} fill="#8DB8DE" stroke="#8DB8DE" strokeWidth="1.2" strokeLinejoin="round" clipPath="url(#gm-hmda)" />
      {(wet || []).map((p) => <circle key={`${p.lat},${p.lon}`} cx={((p.lon - x0) / (x1 - x0)) * W} cy={((y1 - p.lat) / (y1 - y0)) * H} r="4.5" fill="#185FA5" stroke="#fff" strokeWidth="1" />)}
      {place && <circle cx={((place.lon - x0) / (x1 - x0)) * W} cy={((y1 - place.lat) / (y1 - y0)) * H} r="5.5" fill="#111827" stroke="#fff" strokeWidth="1.5" />}
    </svg>
  );
}

// ── the gauges today ────────────────────────────────────────────────────────────────────────────────────────────
// A single gauge can show 0.1 or 0.2 mm with no rain about (Teja, 1 Jan 2027). A gauge's rain counts when it has 0.5 mm
// or more, or when at least two other gauges within 10 km of it also show rain; a lone small reading reads as dry.
// gs: [{ s, v }] most rain first (warning.js → gauges)
const NEAR_KM = 10;
const counts = (g, wet) => g.v >= 0.5 || wet.filter((o) => o !== g && km(+g.s.latitude, +g.s.longitude, +o.s.latitude, +o.s.longitude) <= NEAR_KM).length >= 2;
export function rainToday(gs) {
  const wet = (gs || []).filter((g) => g.v > 0);
  const real = wet.filter((g) => counts(g, wet));
  return { real: real.length > 0, top: real[0] || null, wet: real.length, n: (gs || []).length };
}
// one gauge near a place: its reading, or 0 when it is a lone small one. st: the gauge's row in stations.json
// the gauges as dots for the station map: dry ones small and pale, wet ones blue
export const gaugePoints = (gs) => [...(gs || [])].reverse().map((g) => ({ lat: +g.s.latitude, lon: +g.s.longitude, colour: g.v > 0 ? '#185FA5' : '#B7CDE4', r: g.v > 0 ? 5 : 2.5, name: g.v >= 0.5 ? g.s.location : '' }));
export function gaugeHere(st, gs) {
  const v = num(st?.rainfall_mm) ?? 0;
  if (v <= 0 || v >= 0.5) return v;
  const wet = (gs || []).filter((g) => g.v > 0);
  return counts({ s: st, v }, wet.filter((g) => g.s !== st)) ? v : 0;
}
export { num };
