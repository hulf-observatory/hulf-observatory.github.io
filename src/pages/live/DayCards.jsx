import { useEffect, useState } from 'react';
import { API, LEVEL, LEVEL_COL, dayKey, fmtDay, fmtStamp, hiBand, rainBand, km } from '../here/lib';

// The days ahead, one card for each day (Teja, 2 Jan 2027): IMD's own words for the day ("Fog or mist would occur in
// early morning"), its high and low, then the rain and the heat index from the forecast squares, and the day's warning
// if it has one. The words are text, never a warning: only rain and heat carry a level. The graphs are a page deeper.
//
// Two IMD products meet on a card: the city forecast for the five Hyderabad stations in its city list (words, high
// and low; repo imd, collect.py → /weather/imd_city.json) and the forecast squares (rain, heat index).

const BASE = import.meta.env.BASE_URL;
const has = (d) => d && Object.values(d.stations || {}).some((s) => s.forecast?.length);
// the city forecast; while building, a copy in public/_mock-here stands in until the server sends the forecast half
export function useCityForecast() {
  const [d, setD] = useState(null);
  useEffect(() => {
    const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    get(`${API}/weather/imd_city.json`).then((v) => (has(v) || !import.meta.env.DEV ? v : get(`${BASE}_mock-here/imd_city.json`))).then((v) => setD(has(v) ? v : null));
  }, []);
  return d;
}
// the station whose forecast speaks for a place: Begumpet ("Hyderabad") for the city, else the nearest of the five
export function cityStation(d, place) {
  const ss = Object.entries(d?.stations || {}).map(([id, s]) => ({ id, ...s })).filter((s) => s.forecast?.length);
  if (!ss.length) return null;
  if (!place) return ss.find((s) => s.id === '43128') || ss[0];
  return ss.map((s) => ({ s, d: km(place.lat, place.lon, s.lat, s.lon) })).sort((a, b) => a.d - b.d)[0].s;
}
const STATION = { 43128: 'Begumpet', 99931: 'Rajendranagar', 99932: 'Hayathnagar', 99933: 'Hakimpet', 99934: 'Patancheru' };
export const stationName = (s) => STATION[s?.id] || s?.station || 'Hyderabad';
// IMD's sentence, as sent, in sentence case with a full stop
const say = (t) => { const s = String(t || '').trim().replace(/\s+/g, ' '); return s ? `${s[0].toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? '' : '.'}` : ''; };
// ── each day's low and high for every theme, with the time of day (Teja, 2 Jan 2027) ──────────────────────────────
// The squares come in 3-hour steps, so a time is "around 3 pm". stepsBy: one list of steps for a place, or one list
// for each square of the region; then a value is the range over the squares and the time is the commonest one.
const THEMES = [['temp', 'Temperature', '°'], ['rh', 'Humidity', '%'], ['hi', 'Heat index', '°'], ['wind', 'Wind', ' km/h'], ['cloud', 'Cloud', '%']];
const hourOf = (t) => +new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }) % 24;
const clockOf = (h) => (h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}`);
const commonest = (a) => { const n = {}; a.forEach((x) => { n[x] = (n[x] || 0) + 1; }); return +Object.keys(n).sort((p, q) => n[q] - n[p] || p - q)[0]; };
const spread = (vs, unit) => { const lo = Math.round(Math.min(...vs)); const hi = Math.round(Math.max(...vs)); return `${lo === hi ? lo : `${lo}–${hi}`}${unit}`; };
export function dayDetail(stepsBy, t) {
  const k = dayKey(t); const cells = stepsBy.map((ss) => ss.filter((x) => dayKey(x.t) === k)).filter((ss) => ss.length);
  if (!cells.length) return null;
  const rows = THEMES.map(([key, name, unit]) => {
    const ends = cells.map((ss) => { const v = ss.filter((x) => x[key] != null).sort((a, b) => a[key] - b[key]); return v.length ? [v[0], v[v.length - 1]] : null; }).filter(Boolean);
    if (!ends.length) return null;
    return { name, lo: spread(ends.map((e) => e[0][key]), unit), loAt: clockOf(commonest(ends.map((e) => hourOf(e[0].t)))),
      hi: spread(ends.map((e) => e[1][key]), unit), hiAt: clockOf(commonest(ends.map((e) => hourOf(e[1].t)))), flat: ends.every((e) => Math.round(e[0][key]) === Math.round(e[1][key])) };
  }).filter(Boolean);
  // rain: the day's total (the wettest square's), and the three hours with the most of it
  const wet = cells.map((ss) => ({ ss, sum: ss.reduce((a, x) => a + (x.rain || 0), 0) })).sort((a, b) => b.sum - a.sum)[0];
  const peak = [...wet.ss].sort((a, b) => (b.rain || 0) - (a.rain || 0))[0];
  return { rows, rain: wet.sum >= 0.05 ? { sum: wet.sum, at: clockOf(hourOf(peak.t)) } : null, part: cells[0].length < 8 };
}

const deg = (v) => (v == null ? '–' : `${Math.round(v)}°`);

// days: [{ t, rain, hi, max, min, where (words or links after the rain), warn (a line for a warned day) }] from the squares;
// station: cityStation(); `region` words the rain and heat as the highest in the region, not at one place
export default function DayCards({ days, station, region, stepsBy }) {
  const [more, setMore] = useState(false);          // one switch for all the days, so the cards stay one height
  if (!days?.length) return null;
  const fc = Object.fromEntries((station?.forecast || []).map((f) => [f.date, f]));
  return (
    <>
      <div className="day-grid" style={{ '--n': days.length }}>
        {days.map((d, i) => {
          const f = fc[dayKey(d.t)]; const rb = rainBand(d.rain ?? 0); const hb = d.hi != null ? hiBand(d.hi) : null;
          const lv = Math.max(rb[3], hb ? hb[3] : 0);
          const det = more && stepsBy ? dayDetail(stepsBy, d.t) : null;
          return (
            <div key={d.t} className={`live-card day-card${lv > 0 ? ' warned' : ''}`}>
              <h3 className="live-title"><i className="ew-dot small" style={{ background: LEVEL_COL[lv] }} />{i === 0 ? 'Today' : fmtDay(d.t)}{i === 0 && <small>{fmtDay(d.t)}</small>}</h3>
              <p className="day-temp"><b>{deg(f?.max_c ?? d.max)}</b><span>/ {deg(f?.min_c ?? d.min)}</span><small>high / low</small></p>
              {f?.text && <p className="day-say">{say(f.text)}</p>}
              <dl className="day-kv">
                <div><dt>Rain</dt><dd>{(d.rain ?? 0) < 0.05 ? 'none' : `${region ? 'up to ' : ''}${d.rain.toFixed(d.rain < 10 ? 1 : 0)} mm`}{(d.rain ?? 0) >= 0.05 && d.where ? <small> {d.where}</small> : null}</dd></div>
                {d.hi != null && <div><dt>Heat index</dt><dd>{region ? 'up to ' : ''}{Math.round(d.hi)} °C</dd></div>}
              </dl>
              {lv > 0 && <p className="day-warn"><b>{LEVEL[lv]}</b>{d.warn ? <>: {d.warn}</> : null}</p>}
              {det && (
                <dl className="day-det">
                  {det.rows.map((r) => <div key={r.name}><dt>{r.name}</dt><dd>{r.flat ? <span>{r.hi} all day</span> : <><span>low <b>{r.lo}</b> · {r.loAt}</span><span>high <b>{r.hi}</b> · {r.hiAt}</span></>}</dd></div>)}
                  <div><dt>Rain</dt><dd><span>{det.rain ? <>{region ? 'up to ' : ''}<b>{det.rain.sum.toFixed(det.rain.sum < 10 ? 1 : 0)} mm</b> · most around {det.rain.at}</> : 'none'}</span></dd></div>
                  {det.part && <p>{i === 0 ? 'The hours still ahead today.' : 'Not the whole day: the forecast ends here.'}</p>}
                </dl>
              )}
              {stepsBy && <button type="button" className="day-toggle" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Less' : 'More'}<span aria-hidden="true">{more ? ' ▴' : ' ▾'}</span></button>}
            </div>
          );
        })}
      </div>
      <p className="day-src">{station ? `Words, high and low: IMD city forecast for ${stationName(station)}${station.updated ? `, issued ${fmtStamp(`${station.updated.replace(' ', 'T')}+05:30`)}` : ''}. ` : ''}Rain and heat index: IMD forecast squares{region ? ', the highest in the region' : ''}.{more ? ` Lows, highs and their times: the forecast squares, in 3-hour steps${region ? '; a range is across the region' : ''}.` : ''}</p>
    </>
  );
}
