// The Here page's data and rules: where each number comes from, the national standards used for levels, and the
// point lookups. Nothing here knows about the screen.
import { LIVE_API } from '../../lib/links';

export const API = LIVE_API.replace(/\/live$/, '');          // https://api.urbanobservatory.in
const BASE = import.meta.env.BASE_URL;
const DEV = import.meta.env.DEV;

export const num = (v) => (v == null || v === '' || v === 'None' || Number.isNaN(+v) ? null : +v);
export const titleCase = (s) => String(s || '').toLowerCase().replace(/(^|[\s\-(.])([a-z])/g, (m, a, b) => a + b.toUpperCase());

// On a local checkout the server does not have the newest files yet and the survey API only answers the live site,
// so a file that fails falls back to a copy in public/_mock-here/ (never committed). Not used in a build.
const json = (url, devCopy) => fetch(url)
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .catch(() => (DEV && devCopy ? fetch(`${BASE}_mock-here/${devCopy}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null));

// ── standards ──────────────────────────────────────────────────────────────────────────────────────────────────
// Heat index: the US National Weather Service formula, as on the Live page (live-feed/summary.py).
export function heatIndex(t, rh) {
  const f = (t * 9) / 5 + 32;
  let hi = 0.5 * (f + 61 + (f - 68) * 1.2 + rh * 0.094);
  if ((hi + f) / 2 >= 80) {
    hi = -42.379 + 2.04901523 * f + 10.14333127 * rh - 0.22475541 * f * rh - 6.83783e-3 * f * f - 5.481717e-2 * rh * rh
      + 1.22874e-3 * f * f * rh + 8.5282e-4 * f * rh * rh - 1.99e-6 * f * f * rh * rh;
    if (rh < 13 && f >= 80 && f <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(f - 95)) / 17);
    else if (rh > 85 && f >= 80 && f <= 87) hi += ((rh - 85) / 10) * ((87 - f) / 5);
  }
  return ((hi - 32) * 5) / 9;
}
// [upper limit, name, colour, warning level 0–3]
// IMD's experimental heat index bands, named by its warning levels; the muted colours of the Weather and air page.
const HI = [[35, 'No warning', '#A9D5B4', 0], [45, 'Be aware', '#F3E08C', 1], [55, 'Be prepared', '#F2B46E', 2], [1e9, 'Take action', '#D9665B', 3]];
export const hiBand = (v) => HI.find((b) => Math.round(v) <= b[0]);
// IMD's classes for rain in 24 hours. Heavy and above raise a level (Teja to confirm the levels).
const RAIN = [[0.05, 'No rain', '#F3F4F6', 0], [2.4, 'Very light rain', '#E4EDF6', 0], [15.5, 'Light rain', '#B7CDE4', 0], [64.4, 'Moderate rain', '#7FA6CE', 0],
  [115.5, 'Heavy rain', '#3F76B0', 1], [204.4, 'Very heavy rain', '#123F70', 2], [1e9, 'Extremely heavy rain', '#123F70', 3]];
export const rainBand = (v) => RAIN.find((b) => v <= b[0]);
// CPCB's National Air Quality Index bands, muted as on the Live page.
const AQI = [[50, 'Good', '#8FC9A0'], [100, 'Satisfactory', '#C9E09C'], [200, 'Moderate', '#F3E08C'], [300, 'Poor', '#F2B46E'], [400, 'Very poor', '#D9665B'], [1e9, 'Severe', '#A84540']];
export const aqiBand = (v) => AQI.find((b) => v <= b[0]);
export const LEVEL = ['No warning', 'Be aware', 'Be prepared', 'Take action'];
export const LEVEL_COL = ['#A9D5B4', '#F3E08C', '#F2B46E', '#D9665B'];

// ── geometry ───────────────────────────────────────────────────────────────────────────────────────────────────
export const km = (a, b, c, d) => { const r = Math.PI / 180; const x = (d - b) * r * Math.cos(((a + c) * r) / 2); const y = (c - a) * r; return 6371 * Math.sqrt(x * x + y * y); };
export const fmtKm = (d) => (d < 1 ? `${Math.round(d * 100) * 10} m` : `${d.toFixed(1)} km`);
function inRing(x, y, ring) {
  let c = false;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
    const [xi, yi] = ring[i]; const [xk, yk] = ring[k];
    if ((yi > y) !== (yk > y) && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) c = !c;
  }
  return c;
}
const inPoly = (x, y, p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h));
const inGeom = (x, y, g) => (!g ? false : g.type === 'Polygon' ? inPoly(x, y, g.coordinates) : g.type === 'MultiPolygon' ? g.coordinates.some((p) => inPoly(x, y, p)) : false);
export function nearest(list, lat, lon, ok = () => true) {
  let best = null;
  for (const s of list || []) {
    const a = num(s.lat ?? s.latitude); const o = num(s.lon ?? s.longitude);
    if (a == null || o == null || !ok(s)) continue;
    const d = km(lat, lon, a, o);
    if (!best || d < best.d) best = { s, d };
  }
  return best;
}

// ── time (always India time, whatever the reader's clock) ──────────────────────────────────────────────────────
const IST = { timeZone: 'Asia/Kolkata' };
export const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', IST);
export const fmtDay = (t) => new Date(t).toLocaleDateString('en-GB', { ...IST, weekday: 'short', day: 'numeric', month: 'short' });
export const wkDay = (t) => new Date(t).toLocaleDateString('en-GB', { ...IST, weekday: 'short' });
export const fmtTime = (t) => new Date(t).toLocaleTimeString('en-GB', { ...IST, hour: '2-digit', minute: '2-digit' });
// a forecast made on an earlier day: IMD posts the day's run around noon, some days later (Teja, 2 Jan 2027)
export const fcMade = (runTime) => `IMD forecast, made ${fmtStamp(runTime)}.${runTime && dayKey(runTime) !== dayKey(Date.now()) ? ' Today’s forecast is not posted yet.' : ''}`;
export const fmtStamp = (s) => { if (!s) return ''; const d = new Date(s); return Number.isNaN(+d) ? String(s) : d.toLocaleString('en-GB', { ...IST, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

// ── everything that is the same for every place, loaded once ───────────────────────────────────────────────────
let all = null;
export function loadAll() {
  if (all) return all;
  const D = {};
  const set = (k) => (v) => { D[k] = v; };
  all = Promise.all([
    json(`${BASE}here/boundaries.json`).then((v) => { D.noBounds = !v?.layers?.length; D.layers = Object.fromEntries((v?.layers || []).map((l) => [l.id, l])); }),
    json(`${BASE}here/sections.json`).then(set('sections')),
    json(`${LIVE_API}/forecast-grid.json`, 'forecast-grid.json').then(set('grid')),
    json(`${API}/rain/stations.json`).then(set('rain')),
    json(`${LIVE_API}/heatindex.json`).then(set('hi')),
    json(`${LIVE_API}/air.json`).then(set('air')),
    json(`${LIVE_API}/wind.json`).then(set('wind')),
    json(`${LIVE_API}/groundwater.json`).then(set('gw')),
    json(`${LIVE_API}/reservoirs.json`).then(set('res')),
    json(`${LIVE_API}/tankers.json`).then(set('tank')),
    json(`${LIVE_API}/radar.json`).then(set('radar')),
    json(`${LIVE_API}/nowcast.json`, 'nowcast.json').then(set('nc')),
    json(`${API}/lakes/grid_lookup/manifest.json`).then(set('lgrid')),
    json(`${API}/lakes/graph.json`).then(set('lgraph')),
    ...['flood', 'walking', 'bus-stops', 'water-supply'].map((s) => json(`${API}/contribute/${s}/reports.json`, `contribute-${s}.json`)
      .then((v) => { (D.contrib ||= {})[s] = v?.features || null; })),
  ]).then(() => D);
  return all;
}

export const find = (D, id, lat, lon) => D.layers?.[id]?.features.find((f) => inGeom(lon, lat, f.g)) || null;

// the Mausamgram square a point is in: the page floors to 0.125°, so a square is named by its south-west corner
export function square(D, lat, lon) {
  const g = D.grid?.cell_deg || 0.125;
  const a = Math.floor(lat / g) * g; const o = Math.floor(lon / g) * g;
  return { lat: a, lon: o, size: g, cell: D.grid?.cells.find((c) => Math.abs(c.lat - a) < 1e-6 && Math.abs(c.lon - o) < 1e-6) || null };
}

// The steps still to come for one square, and each day's highest and lowest temperature, rain total and highest heat
// index. Temperature is the bias-corrected series where the run has it. A day is listed only when at least six of its
// eight steps are still ahead, except today, which is "the rest of today".
export function forecast(D, cell) {
  if (!cell?.temp || !D.grid?.run_time) return null;
  const t0 = +new Date(D.grid.run_time); const now = Date.now(); const stepMs = (D.grid.step_hours || 3) * 3600e3;
  const steps = [];
  for (let i = 1; i < cell.temp.length; i++) {
    const t = t0 + i * stepMs;
    if (t <= now) continue;
    const temp = cell.temp_bc?.[i] ?? cell.temp[i]; const rh = cell.rh?.[i];
    if (temp == null) continue;
    steps.push({ t, temp, rain: cell.rain?.[i] ?? 0, hi: rh != null ? heatIndex(temp, rh) : null, rh: rh ?? null,
      wind: cell.wind?.[i] != null ? cell.wind[i] * 3.6 : null, cloud: cell.cloud?.[i] ?? null });   // the grid's wind is in m/s
  }
  if (!steps.length) return { stale: true };
  const days = [];
  for (const s of steps) { const k = dayKey(s.t); let d = days.find((x) => x.k === k); if (!d) days.push(d = { k, t: s.t, s: [] }); d.s.push(s); }
  const max = (a) => Math.max(...a); const his = (d) => d.s.map((x) => x.hi).filter((v) => v != null);
  const kept = days.filter((d, i) => i === 0 || d.s.length >= 6);
  return {
    next: steps[0],
    steps: kept.flatMap((d) => d.s),          // the 3-hour steps of the days listed, for the graphs
    days: kept.map((d) => ({
      t: d.t, max: max(d.s.map((x) => x.temp)), min: Math.min(...d.s.map((x) => x.temp)), rain: d.s.reduce((a, x) => a + x.rain, 0), hi: his(d).length ? max(his(d)) : null,
    })),
  };
}

// A square's or a place's warning level from its days ahead: the highest of each day's rain class and heat index band,
// with what raises it and on which day. days: [{ t, rain, hi }]
export function daysLevel(days) {
  let best = { level: 0 };
  for (const d of days || []) {
    const r = rainBand(d.rain); if (r[3] > best.level) best = { level: r[3], what: r[1], t: d.t, v: `${d.rain.toFixed(0)} mm in a day`, n: d.rain.toFixed(0) };
    if (d.hi != null) { const h = hiBand(d.hi); if (h[3] > best.level) best = { level: h[3], what: `Heat index ${Math.round(d.hi)} °C`, t: d.t, v: `${Math.round(d.hi)} °C`, n: `${Math.round(d.hi)}°` }; }
  }
  return best;
}
export const onDay = (t) => (dayKey(t) === dayKey(Date.now()) ? 'the rest of today' : fmtDay(t));

// ── the place this device remembers ─────────────────────────────────────────────────────────────────────────────
// Kept in this browser only (localStorage), never sent to us: A place opens on it again, and the City page and the
// phone home page show its warning first.
const PLACE_KEY = 'obs-place';
export function savedPlace() {
  try { const p = JSON.parse(localStorage.getItem(PLACE_KEY)); return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null; } catch { return null; }
}
export function savePlace(p) {
  try { localStorage.setItem(PLACE_KEY, JSON.stringify({ lat: +(+p.lat).toFixed(5), lon: +(+p.lon).toFixed(5), label: p.label || null })); } catch { /* private window */ }
}
// the remembered place's level and next three hours, from the forecast grid alone
export function placeBrief(grid, p) {
  if (!grid || !p) return null;
  const f = forecast({ grid }, square({ grid }, p.lat, p.lon).cell);
  if (!f?.days) return null;
  return { lv: daysLevel(f.days), next: f.next };
}

// ── lookups that need their own request for each place ─────────────────────────────────────────────────────────
// Lake Atlas: the nearest cell of its 105 m grid says which lake or river the water from a spot runs to.
export async function lakeLookup(D, lat, lon) {
  const m = D.lgrid; if (!m) return null;
  const [w, s, e, n] = m.bbox; if (lon < w || lon > e || lat < s || lat > n) return null;
  const c = Math.min(m.grid_dim - 1, Math.floor((lon - w) / m.lon_step)); const r = Math.min(m.grid_dim - 1, Math.floor((lat - s) / m.lat_step));
  const t = await json(`${API}/lakes/grid_lookup/tile_${String(c).padStart(2, '0')}_${String(r).padStart(2, '0')}.json`);
  let best = null; let bd = Infinity;
  for (const cell of t?.cells || []) { const d = (cell[0] - lon) ** 2 + (cell[1] - lat) ** 2; if (d < bd) { bd = d; best = cell; } }
  if (!best) return null;
  const id = best[3] != null ? m.lake_ids[best[3]] : null;
  return { elev: best[2], lakeId: id, lake: id ? D.lgraph?.lakes?.[id] || null : null, river: best[4] != null ? (m.river_names[best[4]] || '').trim() || null : null, toRiver: best[5] ?? null };
}

// Accessibility Atlas: walking minutes to the nearest of each kind, per 65 m hexagon (H3 level 10, files per level-7 parent).
let h3 = null;
export async function accessLookup(lat, lon) {
  try {
    h3 ||= import(/* @vite-ignore */ `${window.location.origin}${BASE}here/vendor/h3-js.js`);
    const { latLngToCell, cellToParent } = await h3;
    const cell = latLngToCell(lat, lon, 10);
    const shard = await json(`${API}/access/data/cells/${cellToParent(cell, 7)}.json`);
    return shard?.[cell] || null;
  } catch { return null; }
}

// MapLibre is only needed here, so it is loaded from public/here/vendor/ when the page opens, not bundled.
let ml = null;
export function loadMapLibre() {
  ml ||= new Promise((resolve, reject) => {
    if (window.maplibregl) { resolve(window.maplibregl); return; }
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `${BASE}here/vendor/maplibre-gl.css`; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = `${BASE}here/vendor/maplibre-gl.js`;
    s.onload = () => resolve(window.maplibregl); s.onerror = reject; document.head.appendChild(s);
  });
  return ml;
}

// The Lake Atlas's map file (lakes, streams, rivers, flow paths) is read with the PMTiles library, loaded like
// MapLibre only when a card needs it.
let pm = null;
export function loadLakeTiles() {
  pm ||= loadMapLibre().then((maplibregl) => new Promise((resolve, reject) => {
    const reg = () => { maplibregl.addProtocol('pmtiles', new window.pmtiles.Protocol().tile); resolve(maplibregl); };
    if (window.pmtiles) { reg(); return; }
    const s = document.createElement('script'); s.src = `${BASE}here/vendor/pmtiles.js`; s.onload = reg; s.onerror = reject; document.head.appendChild(s);
  }));
  return pm;
}
export const LAKE_TILES = `pmtiles://${API}/lakes/lakes.pmtiles`;

// Place search: Photon (komoot's public OpenStreetMap geocoder), limited to a box around HMDA.
export const searchPlaces = (q) => json(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=17.4&lon=78.47&limit=5&bbox=77.9,16.9,79.1,17.95`)
  .then((r) => (r?.features || []).map((f) => ({ name: f.properties.name || f.properties.street || 'Place', where: [...new Set([f.properties.locality, f.properties.district, f.properties.city].filter(Boolean))].join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })));

export const radarPicture = `${LIVE_API}/radar-sri.gif`;
export const radarDevCopy = DEV ? `${BASE}_mock-here/radar-sri.gif` : null;
