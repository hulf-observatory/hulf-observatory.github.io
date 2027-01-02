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
const deg = (v) => (v == null ? '–' : `${Math.round(v)}°`);

// days: [{ t, rain, hi, max, min, where (words or links after the rain), warn (a line for a warned day) }] from the squares;
// station: cityStation(); `region` words the rain and heat as the highest in the region, not at one place
export default function DayCards({ days, station, region }) {
  if (!days?.length) return null;
  const fc = Object.fromEntries((station?.forecast || []).map((f) => [f.date, f]));
  return (
    <>
      <div className="day-grid" style={{ '--n': days.length }}>
        {days.map((d, i) => {
          const f = fc[dayKey(d.t)]; const rb = rainBand(d.rain ?? 0); const hb = d.hi != null ? hiBand(d.hi) : null;
          const lv = Math.max(rb[3], hb ? hb[3] : 0);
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
            </div>
          );
        })}
      </div>
      <p className="day-src">{station ? `Words, high and low: IMD city forecast for ${stationName(station)}${station.updated ? `, issued ${fmtStamp(`${station.updated.replace(' ', 'T')}+05:30`)}` : ''}. ` : ''}Rain and heat index: IMD forecast squares{region ? ', the highest in the region' : ''}.</p>
    </>
  );
}
