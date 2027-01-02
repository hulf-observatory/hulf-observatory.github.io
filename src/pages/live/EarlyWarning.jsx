import { Fragment, createContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveJson } from './data';
import { hmdaSquares, ranked, gauges } from './warning';
import { API, num, hiBand, rainBand, LEVEL, LEVEL_COL, fcMade, savedPlace, placeBrief, onDay } from '../here/lib';
import { useNowcast, cityNowcast, localNowcast, sayNowcast, sayKinds, clock, rainToday, StationMap, KINDS, nowcastKind, Valid, Watch, liveWatch, StationsBelow, nowcastGap, NO_INFO } from './nowcast';
import LiveTabs, { useLiveTab } from './LiveTabs';
import DayCards, { useCityForecast, cityStation } from './DayCards';

// The Forecast and warning group at the top of the City view (Teja, 31 Dec 2026): what is happening, from the
// stations, and what is coming, from IMD's forecast squares (called "the region" in the words, never "squares") — three cards in the look of the cards below, each with a
// picture: IMD's nowcast stations for the next three hours (1 Jan 2027; the radar and the gauges moved to the Rain card
// under Now), a bar for each day's wettest square, and the heat index from the lowest to the highest square.
// Above it, one line for the place this device remembers.

const Arrow = () => <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M3 9 L9 3 M4.5 3 H9 V7.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// the HMDA outline, to tell whether a warned place can open in Local (Local shows only places inside it)
const ring = (x, y, r) => { let inn = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inn = !inn; } return inn; };
function useInsideHmda() {
  const [polys, setPolys] = useState(null);
  useEffect(() => { fetch(`${import.meta.env.BASE_URL}live/hmda.geojson`).then((r) => (r.ok ? r.json() : null)).then((g) => setPolys(g ? g.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)) : null)).catch(() => {}); }, []);
  return polys ? (lat, lon) => polys.some((p) => ring(lon, lat, p[0])) : null;
}

// a place named in a warning line is itself the link (Teja, 2 Jan 2027): underlined, with the arrow, it opens Local for
// that place; one outside HMDA, which Local cannot show, opens the map that has it. No outline yet: plain words.
function Place({ at, inside, elsewhere }) {
  if (at.lat == null || at.lon == null || !inside) return at.name;
  const to = inside(+at.lat, +at.lon) ? { pathname: '/live/here', hash: `#${(+at.lat).toFixed(4)},${(+at.lon).toFixed(4)}` } : elsewhere;
  return <Link to={to} className="live-place">{at.name}<Arrow /></Link>;
}
// "A, B and C" or "A, B, C and 2 more", each name a link
const places = (ats, inside, elsewhere, max = 3) => {
  const show = ats.slice(0, max); const more = ats.length - show.length;
  return <>{show.map((at, i) => <Fragment key={`${at.lat},${at.lon}`}>{i > 0 && (i === show.length - 1 && !more ? ' and ' : ', ')}<Place at={at} inside={inside} elsewhere={elsewhere} /></Fragment>)}{more > 0 && ` and ${more} more`}</>;
};


// a station's warning for the card that shows its reading (Live.jsx reads it): { heatindex, rain } → { lv, text }
export const StationWarn = createContext({});

export default function EarlyWarning({ children }) {
  const [tab, setTab] = useLiveTab();
  const { data: grid, error: gridError } = useLiveJson('forecast-grid.json');
  const { data: hi } = useLiveJson('heatindex.json');
  const { data: radar } = useLiveJson('radar.json');
  const [rain, setRain] = useState(null);
  useEffect(() => { fetch(`${API}/rain/stations.json`).then((r) => (r.ok ? r.json() : null)).then(setRain).catch(() => {}); }, []);

  const cells = hmdaSquares(grid);
  const nc = useNowcast(); const city = cityNowcast(nc);
  const inside = useInsideHmda();
  const imd = useCityForecast();
  // no forecast: the group is left out and the cards below stand as before, under a grey line that says so
  // (no information is not the same as no warning)
  if (!cells.length) return <>{(grid || gridError) && <p className="live-level"><i className="ew-dot" style={{ background: NO_INFO }} /><span><b>No information</b> on the forecast and warning just now. The readings below are as the stations sent them.</span></p>}{children}</>;
  const days = cells[0].days;
  const wet = ranked(cells, 'rain')[0]; const hiTop = ranked(cells, 'hi')[0];
  const rainTop = rainToday(gauges(rain)).top;
  const hiNow = (hi?.stations || []).filter((s) => !s.doubtful).map((s) => ({ s, v: num(s.heat_index_c) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v)[0];
  const warned = cells.filter((c) => c.lv.level > 0).sort((a, b) => b.lv.level - a.lv.level);
  // only the event, and where: the squares with a warning, then what the stations show now
  // each tab says its own status (Teja, 2 Jan 2027): Live = the stations now and the next 3 hours; Next 5 days = the grid
  const nowLv = Math.max(0, rainTop ? rainBand(rainTop.v)[3] : 0, hiNow ? hiBand(hiNow.v)[3] : 0);
  const liveLv = Math.max(nowLv, city?.level || 0);
  const why = [
    rainTop && rainBand(rainTop.v)[3] > 0 && `${rainBand(rainTop.v)[1].toLowerCase()} now at ${rainTop.s.location}`,
    hiNow && hiBand(hiNow.v)[3] > 0 && `heat now at ${hiNow.s.name}, heat index ${Math.round(hiNow.v)} °C`,
  ].filter(Boolean);
  const run = fcMade(grid.run_time);
  // the strongest reason leads the line, the rest go in the small text under it (a long line wraps badly on a phone)
  // each reason has its words twice: plain (`s`), and with its places as links (`j`)
  const liveWhys = [city?.level > 0 && { nc: true, l: city.level, s: sayNowcast(city).replace(/^.*?: /, ''), j: city?.level > 0 && <>{sayKinds(city.warned) || 'a warning'} in the next 3 hours around {places(city.warned.filter((x) => x.level === city.level).map((x) => ({ lat: x.lat, lon: x.lon, name: x.station })), inside, '/live/weather#s-rain')}</> }, rainTop && rainBand(rainTop.v)[3] > 0 && { l: rainBand(rainTop.v)[3], s: why.find((w) => w.includes(' now at ') && !w.startsWith('heat')), j: rainTop && <>{rainBand(rainTop.v)[1].toLowerCase()} now at <Place at={{ lat: rainTop.s.latitude, lon: rainTop.s.longitude, name: rainTop.s.location }} inside={inside} elsewhere="/live/weather#s-rain" /></> }, hiNow && hiBand(hiNow.v)[3] > 0 && { l: hiBand(hiNow.v)[3], s: why.find((w) => w.startsWith('heat')), j: hiNow && <>heat index {Math.round(hiNow.v)} °C now at <Place at={{ lat: hiNow.s.lat, lon: hiNow.s.lon, name: hiNow.s.name }} inside={inside} elsewhere="/live/weather#s-hi" /></> }].filter((r) => r && r.s).sort((p, q) => q.l - p.l);
  const ncWhy = liveWhys.find((r) => r.nc);
  // what the stations measure now, for their own cards below: the level and a line naming the station
  const stationWarn = {
    heatindex: hiNow && hiBand(hiNow.v)[3] > 0 ? { lv: hiBand(hiNow.v)[3], text: `heat index ${Math.round(hiNow.v)} °C at ${hiNow.s.name}` } : null,
    rain: rainTop && rainBand(rainTop.v)[3] > 0 ? { lv: rainBand(rainTop.v)[3], text: `${rainBand(rainTop.v)[1].toLowerCase()} at ${rainTop.s.location}` } : null,
  };
  const days5 = Math.max(0, ...cells.map((c) => c.lv.level));
  // each day ahead for the whole region: the wettest and the highest heat index among the squares, the high and low
  // (used only when IMD's city forecast is missing), and the squares warned on that day, as links
  const dayRows = days.map((d, i) => {
    const at = cells.map((c) => ({ c, d: c.days[i] })).filter((x) => x.d);
    const wetC = [...at].sort((a, b) => (b.d.rain ?? 0) - (a.d.rain ?? 0))[0];
    const his = at.map((x) => x.d.hi).filter((v) => v != null);
    const lvOf = (x) => Math.max(rainBand(x.d.rain ?? 0)[3], x.d.hi != null ? hiBand(x.d.hi)[3] : 0);
    const top = Math.max(0, ...at.map(lvOf)); const hit = at.filter((x) => lvOf(x) === top && top > 0).map((x) => x.c);
    const rainLed = wetC && rainBand(wetC.d.rain ?? 0)[3] === top;
    return { t: d.t, rain: wetC?.d.rain ?? 0, hi: his.length ? Math.max(...his) : null, max: Math.max(...at.map((x) => x.d.temp)), min: null,
      where: wetC ? `around ${wetC.c.name}` : null,
      warn: hit.length ? <>{rainLed ? rainBand(wetC.d.rain)[1].toLowerCase() : 'heat'} around {places(hit, inside, '/live/forecast#where')}</> : null };
  });

  return (
    <>
      <LiveTabs tab={tab} onTab={setTab} dots={{ live: liveLv > 0 && LEVEL_COL[liveLv], fc: days5 > 0 && LEVEL_COL[days5] }} />
      <section className="ew" aria-label="Forecast and warning">
        {/* by theme (Teja, 1 Jan 2027): IMD's nowcast for the next three hours, then its grid for the days ahead */}
        {tab === 'live' && <>
        {/* one line for the stations now and the nowcast (Teja, 2 Jan 2027): two lines read as two warnings */}
        {/* IMD's nowcast alone (Teja, 2 Jan 2027): no nowcast is "No information", and the stations' heat and rain keep to their cards */}
        <Watch title="Nowcast warnings" none={!city} items={liveWatch(city)} />
        {city ? <Valid what="Next 3 hours" dot={LEVEL_COL[city.level || 0]} when={ncWhy ? <>{LEVEL[city.level]}: {ncWhy.j}</> : 'No warning'} note={`IMD forecast for the next 3 hours, valid until ${clock(city.until)}`} />
          : <Valid none what="Next 3 hours" when="No information" note={nowcastGap(nc)} />}
        <StationsBelow />
        {/* every kind of warning this tab can carry, the quiet ones small and grey; only a warned kind gets a card */}
        {city && city.level > 0 && <div className="live-grid">
          {KINDS.map(([kind, title]) => ({ kind, title, k: nowcastKind(city, kind) })).filter((x) => x.k.warned.length).map(({ kind, title, k }) => (
            // the name with its colour dot; a map only where areas are warned; no Explore, as there is nothing more to open
            <div key={kind} className="live-card nc-card">
              <div className="live-card-text">
                <h3 className="live-title"><i className="ew-dot" style={{ background: LEVEL_COL[k.level] }} />{title}</h3>
                {k.warned.length ? <ul className="nc-list">{k.warned.map((st) => <li key={st.station}><i className="ew-dot small" style={{ background: LEVEL_COL[st.level] }} /><b>{st.station}</b><span>{st.say}</span></li>)}</ul> : <p className="nc-say">No warning</p>}
              </div>
              {k.warned.length > 0 && <div className="live-card-graphic ew-gfx"><StationMap warnedOnly stations={k.stations} label={`The areas in and around HMDA warned for ${kind}`} /><p className="fg-cap">Map: OpenFreeMap, OpenStreetMap</p></div>}
            </div>
          ))}
        </div>}
        </>}
        {tab === 'fc' && <>
        <Watch title="Forecast warnings" items={[['Rain', wet ? rainBand(wet.v)[3] : 0], ['Heat', hiTop ? hiBand(hiTop.v)[3] : 0]]} />
        <Valid what="Next 5 days" dot={LEVEL_COL[days5]} when={<>{days5 > 0 && warned.length ? <>{LEVEL[days5]}: {warned[0].lv.what} around {places(warned, inside, '/live/forecast#where')} on {onDay(warned[0].lv.t)}</> : 'No warning'}, {days.length > 1 ? `${days[0].key} to ${days[days.length - 1].key}` : `the rest of today, ${days[0].key}`}</>} note={run} />
        {/* the two kinds the forecast carries; a warned one opens its card below */}
        {/* one card for each day; the graphs are on the Forecast page (Teja, 2 Jan 2027) */}
        <DayCards region days={dayRows} station={cityStation(imd)} stepsBy={cells.map((c) => c.steps)} />
        <p className="day-more"><Link to="/live/forecast" className="live-open">Open graphs and map <Arrow /></Link></p>
        </>}
      </section>
      {/* Live: the warnings for the next three hours sit above the readings now */}
      {tab === 'live' && <StationWarn.Provider value={stationWarn}>{children}</StationWarn.Provider>}
    </>
  );
}
