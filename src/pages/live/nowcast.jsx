import { useEffect, useRef, useState } from 'react';
import { LIVE_API } from '../../lib/links';
import { km, num, LEVEL, LEVEL_COL } from '../here/lib';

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
  const warned = n.warned.filter(has);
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

// the HMDA outline (public/live/hmda.geojson), fetched once for every small map that draws it
let ringP = null;
export function useHmdaRing() {
  const [ring, setRing] = useState(null);
  useEffect(() => {
    ringP ||= fetch(`${BASE}live/hmda.geojson`).then((r) => (r.ok ? r.json() : null)).then((d) => d?.features?.[0]?.geometry?.coordinates?.[0] || null).catch(() => null);
    let on = true; ringP.then((r) => { if (on) setRing(r); });
    return () => { on = false; };
  }, []);
  return ring;
}

// ── the station map: the HMDA boundary, dots in the warning colours; with a place, rings at 10, 20 and 30 km around it ─────────────
// warnedOnly (the City's theme cards, Teja 1 Jan 2027): only the stations with a warning are drawn, named; with none,
// the boundary is filled in the no-warning green and says so.
export function StationMap({ stations, place, centre = [17.42, 78.45], reach = 62, height = 150, names = 0, warnedOnly = false, label }) {
  const ref = useRef(null); const [w, setW] = useState(0); const ring = useHmdaRing();
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    setW(Math.floor(el.clientWidth));
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width))); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [lat0, lon0] = place ? [place.lat, place.lon] : centre;
  const k = (Math.min(w, height) / 2 - 8) / reach;          // px per km
  const xy = (lat, lon) => [w / 2 + (lon - lon0) * 111.32 * Math.cos((lat0 * Math.PI) / 180) * k, height / 2 - (lat - lat0) * 110.57 * k];
  const quiet = warnedOnly && !(stations || []).some((s) => s.level > 0);
  const inside = (stations || []).filter((s) => !warnedOnly || s.level > 0).map((s) => ({ s, p: xy(s.lat, s.lon) })).filter(({ p }) => p[0] > 6 && p[0] < w - 6 && p[1] > 6 && p[1] < height - 6);
  // names: the warned ones first, then the nearest to the middle; left of the dot when there is no room on the right
  const named = new Set([...inside].filter((x) => (names > 0 && !place) || x.s.level > 0).sort((a, b) => (b.s.level || 0) - (a.s.level || 0) || Math.hypot(a.p[0] - w / 2, a.p[1] - height / 2) - Math.hypot(b.p[0] - w / 2, b.p[1] - height / 2)).slice(0, names || 2).map((x) => x.s.station));
  return (
    <div className="nc-map" ref={ref} style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={label}>
          {place && RINGS.map((r) => (
            <g key={r}>
              <circle cx={w / 2} cy={height / 2} r={r * k} fill={r === RINGS[RINGS.length - 1] ? '#F9FAFB' : 'none'} stroke="#9CA3AF" strokeDasharray="3 3" />
              <text className="fg-axis" x={w / 2} y={height / 2 + r * k + 3} textAnchor="middle" stroke="#fff" strokeWidth="3" paintOrder="stroke">{r} km</text>
            </g>
          )).reverse()}
          {ring && <path d={`M${ring.map(([lon, lat]) => xy(lat, lon).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`} fill={place ? 'none' : quiet ? ncColour(0) : '#F9FAFB'} fillOpacity={quiet ? 0.45 : 1} stroke="#6B7280" strokeWidth="1" strokeLinejoin="round" />}
          {quiet && <text className="fg-axis b" x={w / 2} y={height / 2 + 4} textAnchor="middle">No warning</text>}
          {inside.map(({ s, p }) => (
            <g key={s.station}>
              <circle cx={p[0]} cy={p[1]} r={s.level > 0 ? 6 : 4.5} fill={ncColour(s.level)} stroke="rgba(0,0,0,.35)" />
              {named.has(s.station) && <text className={`fg-axis${s.level > 0 ? ' b' : ''}`} x={p[0] > w - 90 ? p[0] - 8 : p[0] + 8} y={p[1] + 4} textAnchor={p[0] > w - 90 ? 'end' : 'start'} stroke="#fff" strokeWidth="3" paintOrder="stroke">{s.station}</text>}
            </g>
          ))}
          {place && <path d={`M${w / 2} ${height / 2} l-5 -11 a5.5 5.5 0 1 1 10 0 z`} fill="#111827" />}
        </svg>
      )}
    </div>
  );
}

// ── the radar loop ──────────────────────────────────────────────────────────────────────────────────────────────
// IMD's scale on the picture runs from 1 to over 100 mm an hour, dark blue to red; the strip repeats it in small.
const SCALE = 'linear-gradient(90deg,#1B0A8C,#1E4FE0 18%,#3FA9F5 34%,#B8ECFF 46%,#FFFFFF 52%,#FFF3C4 58%,#FFD400 66%,#FF8A00 78%,#E81010 90%,#B00000)';
export function RadarLoop({ radar, devCopy }) {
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
        {loop && <button type="button" className="radar-btn" onClick={stop} aria-label={play ? 'Pause the radar loop' : 'Play the radar loop'}>{play ? 'Pause' : 'Play'}</button>}
        {when && <span className="radar-time">{clock(when)}</span>}
      </div>
      <div className="radar-scale" aria-hidden="true"><span>1</span><i style={{ background: SCALE }} /><span>100+ mm an hour</span></div>
      <p className="fg-cap">IMD radar, rain rate{loop ? `, last ${Math.round((+new Date(frames[frames.length - 1].fetched_at) - +new Date(frames[0].fetched_at)) / 60000)} minutes` : ''}</p>
    </div>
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
export function gaugeHere(st, gs) {
  const v = num(st?.rainfall_mm) ?? 0;
  if (v <= 0 || v >= 0.5) return v;
  const wet = (gs || []).filter((g) => g.v > 0);
  return counts({ s: st, v }, wet.filter((g) => g.s !== st)) ? v : 0;
}
export { num };
