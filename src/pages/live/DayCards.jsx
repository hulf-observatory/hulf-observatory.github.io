import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Arrow from '../../components/ui/Arrow';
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
const THEMES = [['temp', 'Temperature', '°', 'temp'], ['rh', 'Humidity', '%', 'humidity'], ['hi', 'Heat index', '°', 'heat'], ['wind', 'Wind', ' km/h', 'wind'], ['cloud', 'Cloud', '%', 'cloud']];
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
    const los = ends.map((e) => e[0][key]); const his = ends.map((e) => e[1][key]);
    return { name, unit, loV: Math.round(Math.min(...los)), hiV: Math.round(Math.max(...his)), lo: spread(ends.map((e) => e[0][key]), unit), loAt: clockOf(commonest(ends.map((e) => hourOf(e[0].t)))),
      hi: spread(ends.map((e) => e[1][key]), unit), hiAt: clockOf(commonest(ends.map((e) => hourOf(e[1].t)))), flat: ends.every((e) => Math.round(e[0][key]) === Math.round(e[1][key])) };
  }).filter(Boolean);
  // rain: the day's total (the wettest square's), and the three hours with the most of it
  const wet = cells.map((ss) => ({ ss, sum: ss.reduce((a, x) => a + (x.rain || 0), 0) })).sort((a, b) => b.sum - a.sum)[0];
  const peak = [...wet.ss].sort((a, b) => (b.rain || 0) - (a.rain || 0))[0];
  return { rows, rain: wet.sum >= 0.05 ? { sum: wet.sum, at: clockOf(hourOf(peak.t)) } : null, part: cells[0].length < 8 };
}

const deg = (v) => (v == null ? '–' : `${Math.round(v)}°`);

// One grid (Teja, 2 Jan 2027): a column for each day, a row for each theme, every cell its own small card. On a narrow
// screen the whole grid slides sideways together, so the days stay lined up; the row names stay put at the left.
// days: [{ t, rain, hi, max, min, where (words after the rain), warn (a line for a warned day) }] from the squares;
// station: cityStation(); stepsBy: the 3-hour steps, one list for a place or one for each square of the region;
// `region` words a value as a range across the region and links each row's name to its graph on the Forecast page
// heat index first: it is the row that can carry a warning (Teja, 2 Jan 2027)
const ROWS = [['Heat index', 'heat'], ['Temperature', 'temp'], ['Humidity', 'humidity'], ['Rain', 'rain'], ['Wind', 'wind'], ['Cloud', 'cloud']];
export default function DayCards({ days, station, region, stepsBy }) {
  if (!days?.length) return null;
  const fc = Object.fromEntries((station?.forecast || []).map((f) => [f.date, f]));
  const dets = days.map((d) => (stepsBy ? dayDetail(stepsBy, d.t) : null));
  const head = (t, id) => <h3 className="day-row-h"><span>{region && id ? <Link to={`/live/forecast#${id}`}>{t} <Arrow /></Link> : t}</span></h3>;
  return (
    <>
      <div className="day-scroll"><div className="day-grid" style={{ '--n': days.length }}>
        {days.map((d, i) => {
          const f = fc[dayKey(d.t)]; const lv = Math.max(rainBand(d.rain ?? 0)[3], d.hi != null ? hiBand(d.hi)[3] : 0);
          return (
            <div key={d.t} className={`live-card day-card${lv > 0 ? ` lv-${lv}` : ''}`}>
              <h3 className="live-title"><i className="ew-dot small" style={{ background: LEVEL_COL[lv] }} />{i === 0 ? 'Today' : fmtDay(d.t)}{i === 0 && <small>{fmtDay(d.t)}</small>}</h3>
              <p className="day-temp"><b>{deg(f?.max_c ?? d.max)}</b><span>/ {deg(f?.min_c ?? d.min)}</span><small>high / low</small></p>
              {f?.text && <p className="day-say">{say(f.text)}</p>}
              {lv > 0 && <p className="day-warn"><b>{LEVEL[lv]}</b>{d.warn ? <>: {d.warn}</> : null}</p>}
            </div>
          );
        })}
        {/* every cell in the day card's own style: the day, the big high / low, a small line for the times */}
        {stepsBy && ROWS.map(([t, id]) => (
          <Fragment key={t}>
            {head(t, id)}
            {days.map((d, i) => {
              const det = dets[i]; const r = det?.rows.find((x) => x.name === t); const rn = det?.rain;
              const lv = t === 'Rain' ? rainBand(d.rain ?? 0)[3] : t === 'Heat index' && d.hi != null ? hiBand(d.hi)[3] : null;
              const u = r?.unit.trim() === 'km/h' ? ['', ' km/h'] : [r?.unit, r?.unit];   // "15 / 4 km/h", "98% / 32%"
              return (
                <div key={d.t} className={`live-card day-card${lv > 0 ? ` lv-${lv}` : ''}`}>
                  <h3 className="live-title">{lv != null && <i className="ew-dot small" style={{ background: LEVEL_COL[lv] }} />}{i === 0 ? 'Today' : fmtDay(d.t)}</h3>
                  {t === 'Rain' ? (
                    <>
                      <p className="day-temp"><b>{rn ? `${rn.sum.toFixed(rn.sum < 10 ? 1 : 0)} mm` : 'None'}</b>{rn && <small>{region ? 'the most in any area' : 'in the day'}</small>}</p>
                      {rn && <p className="day-say">Most around {rn.at}{d.where ? `, ${d.where}` : ''}.</p>}
                    </>
                  ) : !r ? <p className="day-say">No information.</p> : (
                    <>
                      <p className="day-temp"><b>{r.hiV}{u[0]}</b><span>/ {r.loV}{u[1]}</span><small>high / low</small></p>
                      <p className="day-say">{r.flat ? 'The same all day.' : `High around ${r.hiAt}, low around ${r.loAt}.`}</p>
                    </>
                  )}
                </div>
              );
            })}
          </Fragment>
        ))}
      </div></div>
      <p className="day-src">{station ? `Words and the high / low on top: IMD city forecast for ${stationName(station)}${station.updated ? `, issued ${fmtStamp(`${station.updated.replace(' ', 'T')}+05:30`)}` : ''}. ` : ''}The rows: IMD forecast squares, in 3-hour steps, so a time is to the nearest 3 hours{region ? '. A high is the highest in any area and a low the lowest' : ''}.{dets[0]?.part ? ' Today covers only the hours still ahead.' : ''}</p>
    </>
  );
}
