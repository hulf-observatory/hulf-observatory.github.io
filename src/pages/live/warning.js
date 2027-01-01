// Early warning for the whole city: what the forecast squares and the stations say, and where the most is.
// The rules (heat index formula and bands, rain classes, which days count) are the place view's: ../here/lib.js.
import { forecast, hiBand, rainBand, num, fmtDay, daysLevel } from '../here/lib';

// every forecast square with its days ahead: [{ t, label, temp (highest), rain (total), hi (highest) }], its 3-hour
// steps (for the graphs) and its warning level (lv)
// A square marked outside is beyond HMDA: only the Forecast page's map draws it (Teja, 1 Jan 2027); hmdaSquares
// leaves those out, for every card, graph and line that speaks of the region.
export const hmdaSquares = (grid) => squares(grid).filter((c) => !c.outside);
export function squares(grid) {
  if (!grid?.cells) return [];
  return grid.cells.map((c) => {
    const f = forecast({ grid }, c);
    const days = (f?.days || []).map((d, i) => ({ t: d.t, key: fmtDay(d.t), label: i === 0 ? 'Rest of today' : fmtDay(d.t), temp: d.max, rain: d.rain, hi: d.hi }));
    return { lat: c.lat, lon: c.lon, name: c.name, district: c.district, outside: !!c.outside, days, steps: f?.steps || [], lv: daysLevel(days) };
  }).filter((c) => c.days.length);
}

// a square's value for one measure: over all the days ahead, or on one day
export function valueOf(cell, measure, when = 'all') {
  const vs = cell.days.filter((d) => when === 'all' || d.key === when).map((d) => d[measure]).filter((v) => v != null);
  return vs.length ? Math.max(...vs) : null;
}

export const ranked = (cells, measure, when) => cells.map((c) => ({ c, v: valueOf(c, measure, when) })).filter((r) => r.v != null).sort((a, b) => b.v - a.v);

// the gauges in and around HMDA (a box, as the stations file covers the whole state), most rain first
export const gauges = (rain) => (rain?.readings || [])
  .filter((s) => +s.latitude > 16.9 && +s.latitude < 17.95 && +s.longitude > 77.9 && +s.longitude < 79.1)
  .map((s) => ({ s, v: num(s.rainfall_mm) ?? 0 })).sort((a, b) => b.v - a.v);   // TGDPS sends no value when there is no rain

// lowest and highest square at each 3-hour step, for a band graph: [{ t, lo, hi }]
export function bandOf(cells, key) {
  return (cells[0]?.steps || []).map((s, i) => {
    const vs = cells.map((c) => c.steps[i]?.[key]).filter((v) => v != null);
    return vs.length ? { t: s.t, lo: Math.min(...vs), hi: Math.max(...vs) } : null;
  }).filter(Boolean);
}
// the wettest square on each day ahead: [{ t, v }]
export const wettestByDay = (cells) => (cells[0]?.days || []).map((d, i) => ({ t: d.t, v: Math.max(...cells.map((c) => c.days[i]?.rain ?? 0)) }));

// the city's level: the highest of rain coming, heat coming, rain now and heat now
export function cityLevel({ wet, hiTop, rainTop, hiNow }) {
  return Math.max(0, wet ? rainBand(wet.v)[3] : 0, hiTop ? hiBand(hiTop.v)[3] : 0, rainTop ? rainBand(rainTop.v)[3] : 0, hiNow != null ? hiBand(hiNow)[3] : 0);
}
