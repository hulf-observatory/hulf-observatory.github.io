import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveJson } from './data';
import { hmdaSquares, ranked, gauges, bandOf, wettestByDay } from './warning';
import { API, num, hiBand, rainBand, LEVEL, LEVEL_COL, fmtStamp, savedPlace, placeBrief, onDay } from '../here/lib';
import { useNowcast, cityNowcast, localNowcast, sayNowcast, clock, rainToday, StationMap, KINDS, nowcastKind, Valid, nowcastGap, NO_INFO } from './nowcast';
import { BandGraph, DayBars } from './ForecastGraphs';
import LiveTabs, { useLiveTab } from './LiveTabs';

// The Forecast and warning group at the top of the City view (Teja, 31 Dec 2026): what is happening, from the
// stations, and what is coming, from IMD's forecast squares (called "the region" in the words, never "squares") — three cards in the look of the cards below, each with a
// picture: IMD's nowcast stations for the next three hours (1 Jan 2027; the radar and the gauges moved to the Rain card
// under Now), a bar for each day's wettest square, and the heat index from the lowest to the highest square.
// Above it, one line for the place this device remembers.

const Arrow = () => <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M3 9 L9 3 M4.5 3 H9 V7.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;

const jump = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });   // a warning box opens its card

export default function EarlyWarning({ children }) {
  const [tab, setTab] = useLiveTab();
  const { data: grid, error: gridError } = useLiveJson('forecast-grid.json');
  const { data: hi } = useLiveJson('heatindex.json');
  const { data: radar } = useLiveJson('radar.json');
  const [rain, setRain] = useState(null);
  useEffect(() => { fetch(`${API}/rain/stations.json`).then((r) => (r.ok ? r.json() : null)).then(setRain).catch(() => {}); }, []);

  const cells = hmdaSquares(grid);
  const nc = useNowcast(); const city = cityNowcast(nc);
  // no forecast: the group is left out and the cards below stand as before, under a grey line that says so
  // (no information is not the same as no warning)
  if (!cells.length) return <>{(grid || gridError) && <p className="live-level"><i className="ew-dot" style={{ background: NO_INFO }} /><span><b>No information</b> on the forecast and warning just now. The readings below are as the stations sent them.</span></p>}{children}</>;
  const days = cells[0].days;
  const wet = ranked(cells, 'rain')[0]; const hiTop = ranked(cells, 'hi')[0]; const hot = ranked(cells, 'temp')[0];
  const rainTop = rainToday(gauges(rain)).top;
  const hiNow = (hi?.stations || []).filter((s) => !s.doubtful).map((s) => ({ s, v: num(s.heat_index_c) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v)[0];
  const warned = cells.filter((c) => c.lv.level > 0).sort((a, b) => b.lv.level - a.lv.level);
  // only the event, and where: the squares with a warning, then what the stations show now
  // each tab says its own status (Teja, 2 Jan 2027): Live = the stations now and the next 3 hours; Next 5 days = the grid
  const nowLv = Math.max(0, rainTop ? rainBand(rainTop.v)[3] : 0, hiNow ? hiBand(hiNow.v)[3] : 0);
  const liveLv = Math.max(nowLv, city?.level || 0);
  const fcWhy = warned.length > 0 && `${warned[0].lv.what} around ${warned.slice(0, 3).map((c) => c.name).join(', ')}${warned.length > 3 ? ` and ${warned.length - 3} more` : ''} on ${onDay(warned[0].lv.t)}`;
  const why = [
    rainTop && rainBand(rainTop.v)[3] > 0 && `${rainBand(rainTop.v)[1].toLowerCase()} now at ${rainTop.s.location}`,
    hiNow && hiBand(hiNow.v)[3] > 0 && `heat now at ${hiNow.s.name}, heat index ${Math.round(hiNow.v)} °C`,
  ].filter(Boolean);
  const run = `IMD forecast, made ${fmtStamp(grid.run_time)}`;
  // the strongest reason leads the line, the rest go in the small text under it (a long line wraps badly on a phone)
  const liveWhy = [city?.level > 0 && { l: city.level, s: sayNowcast(city).replace(/^.*?: /, '') }, rainTop && rainBand(rainTop.v)[3] > 0 && { l: rainBand(rainTop.v)[3], s: why.find((w) => w.includes(' now at ') && !w.startsWith('heat')) }, hiNow && hiBand(hiNow.v)[3] > 0 && { l: hiBand(hiNow.v)[3], s: why.find((w) => w.startsWith('heat')) }].filter((r) => r && r.s).sort((p, q) => q.l - p.l).map((r) => r.s);
  const hiPts = bandOf(cells, 'hi');
  const days5 = Math.max(0, ...cells.map((c) => c.lv.level));
  // the highest 3-hour value of one measure over the days ahead, and the area that has it
  const peak = (key) => cells.map((c) => { const s = c.steps.filter((x) => x[key] != null).sort((a, b) => b[key] - a[key])[0]; return { c, v: s ? s[key] : -Infinity, t: s?.t }; }).sort((a, b) => b.v - a.v)[0];
  // a card leads with the range over the region and says the day of the highest (review, 2 Jan 2027): one area's
  // extreme alone read as the whole city's forecast
  const span = (key) => { const b = bandOf(cells, key); return b.length ? `${Math.round(Math.min(...b.map((p) => p.lo)))}–${Math.round(Math.max(...b.map((p) => p.hi)))}` : '–'; };
  const dayOf = (r, key) => (r?.c.days.find((d) => d[key] === r.v) || {}).t;
  const when = (t) => (t == null ? '' : onDay(t) === 'the rest of today' ? ' today' : ` on ${onDay(t)}`);

  // the legend and the theme boxes show only when something is warned: else the line on top has said it once
  const fcWarned = (wet && rainBand(wet.v)[3] > 0) || (hiTop && hiBand(hiTop.v)[3] > 0);

  return (
    <>
      <LiveTabs tab={tab} onTab={setTab} dots={{ live: liveLv > 0 && LEVEL_COL[liveLv], fc: days5 > 0 && LEVEL_COL[days5] }} />
      <section className="ew" aria-label="Forecast and warning">
        {/* by theme (Teja, 1 Jan 2027): IMD's nowcast for the next three hours, then its grid for the days ahead */}
        {tab === 'live' && <>
        {/* one line for the stations now and the nowcast (Teja, 2 Jan 2027): two lines read as two warnings */}
        <Valid what={city ? 'Now and next 3 hours' : 'Now'} dot={LEVEL_COL[liveLv]}
          when={liveLv ? `${LEVEL[liveLv]}: ${liveWhy[0]}` : city ? 'No warning' : 'No warning at any station'}
          note={`${liveWhy.length > 1 ? `Also: ${liveWhy.slice(1).join('; ')}. ` : ''}${city ? `Stations now · IMD forecast for the next 3 hours, valid until ${clock(city.until)}` : `Next 3 hours: no information. ${nowcastGap(nc)}`}`} />
        {city && city.level > 0 && <p className="nc-legend">{LEVEL.map((l, i) => <span key={l}><i className="ew-dot small" style={{ background: LEVEL_COL[i] }} />{l}</span>)}</p>}
        {/* a theme with no warning is a plain button-like tag, in the home page's look; only a warned theme gets a card */}
        {city && city.level > 0 && <p className="nc-quiet">{KINDS.slice(0, 3).filter(([kind]) => !nowcastKind(city, kind).warned.length).map(([kind, title]) => <span key={kind}><i className="ew-dot small" style={{ background: LEVEL_COL[0] }} />{title}<small>No warning</small></span>)}</p>}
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
        <Valid what="Next 5 days" dot={LEVEL_COL[days5]} when={`${days5 > 0 ? `${LEVEL[days5]}: ${fcWhy}` : 'No warning'}, ${days.length > 1 ? `${days[0].key} to ${days[days.length - 1].key}` : `the rest of today, ${days[0].key}`}`} note={`${run}. The shaded part of each graph runs from the lowest to the highest area.`} />
        {fcWarned && <p className="nc-legend">{LEVEL.map((l, i) => <span key={l}><i className="ew-dot small" style={{ background: LEVEL_COL[i] }} />{l}</span>)}</p>}
        {/* the two themes that carry a warning level, each opening its card below */}
        {fcWarned && <p className="nc-quiet">
          <button type="button" onClick={jump('fc-rain')}><i className="ew-dot small" style={{ background: LEVEL_COL[rainBand(wet.v)[3]] }} />Rain<small>{rainBand(wet.v)[3] > 0 ? `${rainBand(wet.v)[1]} around ${wet.c.name}` : 'No warning'}</small></button>
          {hiTop && <button type="button" onClick={jump('fc-heat')}><i className="ew-dot small" style={{ background: LEVEL_COL[hiBand(hiTop.v)[3]] }} />Heat<small>{hiBand(hiTop.v)[3] > 0 ? `${LEVEL[hiBand(hiTop.v)[3]]} around ${hiTop.c.name}` : 'No warning'}</small></button>}
        </p>}
        <div className="live-grid">
          <Card title="Temperature" value={span('temp')} unit="°C" to="/live/forecast#temp"
            graphic={<><BandGraph pts={bandOf(cells, 'temp')} label="Temperature over the days ahead, lowest to highest across the region" /></>}>
            {hot && <>Hottest{when(dayOf(hot, 'temp'))}, around <b>{hot.c.name}</b>.</>}
          </Card>
          <Card title="Humidity" value={span('rh')} unit="%" to="/live/forecast#humidity"
            graphic={<><BandGraph pts={bandOf(cells, 'rh')} colour="#3F76B0" fill="#E3ECF5" unit="%" label="Humidity over the days ahead, lowest to highest across the region" /></>}>
            Most humid{when(peak('rh').t)}, around <b>{peak('rh').c.name}</b>.
          </Card>
          <Card id="fc-heat" title="Heat index" value={hiTop ? Math.round(hiTop.v) : '–'} unit="°C feels like" band={hiTop ? hiBand(hiTop.v) : null} to="/live/forecast#heat"
            graphic={hiPts.length > 1 && <><BandGraph pts={hiPts} thresh={36} label="Heat index over the days ahead, lowest to highest across the region" /><p className="fg-cap">Dashes: “be aware” from 36°</p></>}>
            {hiTop && <>Highest{when(dayOf(hiTop, 'hi'))}, around <b>{hiTop.c.name}</b>.</>}
          </Card>
          <Card id="fc-rain" title="Rain" value={wet.v.toFixed(wet.v < 10 ? 1 : 0)} unit="mm in a day" band={rainBand(wet.v)} to="/live/forecast#rain"
            graphic={<><DayBars days={wettestByDay(cells)} label="Rain in the wettest area on each day ahead" /><p className="fg-cap">The wettest area each day, mm</p></>}>
            {wet.v > 0.05 ? <>Wettest{when(dayOf(wet, 'rain'))}, around <b>{wet.c.name}</b>.</> : 'No rain is forecast anywhere in the region.'}
          </Card>
          <Card title="Wind" value={Math.round(peak('wind').v)} unit="km/h" to="/live/forecast#wind"
            graphic={<><BandGraph pts={bandOf(cells, 'wind')} colour="#3F76B0" fill="#E3ECF5" unit="" label="Wind speed over the days ahead, lowest to highest across the region" /></>}>
            Strongest{when(peak('wind').t)}, around <b>{peak('wind').c.name}</b>.
          </Card>
          <Card title="Cloud" value={Math.round(peak('cloud').v)} unit="% of the sky" to="/live/forecast#cloud"
            graphic={<><BandGraph pts={bandOf(cells, 'cloud')} colour="#6B7280" fill="#ECEEF1" unit="%" label="Cloud cover over the days ahead, lowest to highest across the region" /></>}>
            Most{when(peak('cloud').t)}, around <b>{peak('cloud').c.name}</b>.
          </Card>
        </div>
        </>}
      </section>
      {/* Live: the warnings for the next three hours sit above the readings now */}
      {tab === 'live' && children}
    </>
  );
}

function Card({ id, title, value, unit, band, date, to, graphic, children }) {
  return (
    <Link to={to} id={id} className="live-card">
      <div className="live-card-text">
        <h3 className="live-title">{title}</h3>
        <div className={`live-value${String(value).includes('–') && String(value).length > 2 ? ' range' : ''}`}>{value}<span className="live-unit">{unit}</span></div>
        <p className="live-line">{children}</p>
        {band && <p className="live-compare"><i className="ew-dot small" style={{ background: band[2] }} />{band[1]}</p>}
        {date && <p className="live-updated">{date}</p>}
        <span className="live-open" aria-label={`Explore ${title.toLowerCase()}`}>Explore <Arrow /></span>
      </div>
      <div className="live-card-graphic ew-gfx">{graphic}</div>
    </Link>
  );
}
