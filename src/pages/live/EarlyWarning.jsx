import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveJson } from './data';
import { squares, ranked, gauges, bandOf, wettestByDay } from './warning';
import { API, num, hiBand, rainBand, LEVEL, LEVEL_COL, fmtStamp, savedPlace, placeBrief, onDay } from '../here/lib';
import { useNowcast, cityNowcast, localNowcast, sayNowcast, sayAreas, clock, rainToday, StationMap, KINDS, nowcastKind } from './nowcast';
import { BandGraph, DayBars } from './ForecastGraphs';
import LiveTabs, { useLiveTab } from './LiveTabs';

// The Forecast and warning group at the top of the City view (Teja, 31 Dec 2026): what is happening, from the
// stations, and what is coming, from IMD's forecast squares (called "the region" in the words, never "squares") — three cards in the look of the cards below, each with a
// picture: IMD's nowcast stations for the next three hours (1 Jan 2027; the radar and the gauges moved to the Rain card
// under Now), a bar for each day's wettest square, and the heat index from the lowest to the highest square.
// Above it, one line for the place this device remembers.

const Arrow = () => <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M3 9 L9 3 M4.5 3 H9 V7.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;

function YourPlace({ grid, nc }) {
  const [p] = useState(savedPlace);
  if (!p) return null;
  const b = placeBrief(grid, p); const n = localNowcast(nc, p.lat, p.lon);
  const lv = Math.max(b?.lv.level || 0, n?.level || 0);
  return (
    <p className="live-yours">
      {(b || n) && <i className="ew-dot small" style={{ background: LEVEL_COL[lv] }} />}
      <span>Local warning: <b>{p.label || 'the place you last opened'}</b>
        {n && <> · {n.level > 0 ? <b>{sayNowcast(n, false)}</b> : sayNowcast(n)}</>}
        {b && <> · {b.lv.level > 0 ? <b>{LEVEL[b.lv.level]}: {b.lv.what.toLowerCase()} forecast on {onDay(b.lv.t)}</b> : 'no warning in the days ahead'}</>}
      </span>
      <Link to="/live/here">Open <Arrow /></Link>
    </p>
  );
}

export default function EarlyWarning({ children }) {
  const [tab, setTab] = useLiveTab();
  const { data: grid } = useLiveJson('forecast-grid.json');
  const { data: hi } = useLiveJson('heatindex.json');
  const [rain, setRain] = useState(null);
  useEffect(() => { fetch(`${API}/rain/stations.json`).then((r) => (r.ok ? r.json() : null)).then(setRain).catch(() => {}); }, []);

  const cells = squares(grid);
  const nc = useNowcast(); const city = cityNowcast(nc);
  if (!cells.length) return <><YourPlace grid={null} nc={nc} />{children}</>;   // no forecast: the group is left out, the cards below stand as before
  const wet = ranked(cells, 'rain')[0]; const hiTop = ranked(cells, 'hi')[0]; const hot = ranked(cells, 'temp')[0];
  const rainTop = rainToday(gauges(rain)).top;
  const hiNow = (hi?.stations || []).filter((s) => !s.doubtful).map((s) => ({ s, v: num(s.heat_index_c) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v)[0];
  const warned = cells.filter((c) => c.lv.level > 0).sort((a, b) => b.lv.level - a.lv.level);
  const top = Math.max(0, ...cells.map((c) => c.lv.level), rainTop ? rainBand(rainTop.v)[3] : 0, hiNow ? hiBand(hiNow.v)[3] : 0, city?.level || 0);
  // only the event, and where: the squares with a warning, then what the stations show now
  const why = [
    city?.level > 0 && sayNowcast(city).replace(/^.*?: /, ''),
    warned.length > 0 && `${warned[0].lv.what.toLowerCase()} forecast around ${warned.slice(0, 3).map((c) => c.name).join(', ')}${warned.length > 3 ? ` and ${warned.length - 3} more` : ''} on ${onDay(warned[0].lv.t)}`,
    rainTop && rainBand(rainTop.v)[3] > 0 && `${rainBand(rainTop.v)[1].toLowerCase()} now at ${rainTop.s.location}`,
    hiNow && hiBand(hiNow.v)[3] > 0 && `heat now at ${hiNow.s.name}, heat index ${Math.round(hiNow.v)} °C`,
  ].filter(Boolean);
  const run = `IMD Mausamgram, run of ${fmtStamp(grid.run_time)}`;
  const hiPts = bandOf(cells, 'hi');
  // the highest 3-hour value of one measure over the days ahead, and the area that has it
  const peak = (key) => cells.map((c) => ({ c, v: Math.max(-Infinity, ...c.steps.map((x) => x[key]).filter((v) => v != null)) })).sort((a, b) => b.v - a.v)[0];

  return (
    <>
      <YourPlace grid={grid} nc={nc} />
      <p className="live-level"><i className="ew-dot" style={{ background: LEVEL_COL[top] }} />
            {top ? <span><b>{LEVEL[top]}</b>: {why.join('; ')}.</span> : <span><b>No warning</b> anywhere in the region: in the next 3 hours, in the days ahead or at any station.</span>}</p>
      <LiveTabs tab={tab} onTab={setTab} />
      {tab === 'now' ? children : (
      <section className="ew" aria-label="Forecast and warning">
        {/* by theme (Teja, 1 Jan 2027): IMD's nowcast for the next three hours, then its grid for the days ahead */}
        <div className="live-grp"><h2>Next 3 hours</h2><p>{city ? `IMD nowcast, issued ${clock(city.issued)}, valid up to ${clock(city.until)}` : 'IMD has no current nowcast for the stations here.'}</p></div>
        {city && (
        <div className="live-grid">
          {KINDS.map(([kind, title], i) => ({ kind, title, k: nowcastKind(city, kind), always: i < 3 })).filter((x) => x.always || x.k.warned.length).map(({ kind, title, k }) => (
            <Card key={kind} title={title} value={k.warned.length} unit={`of ${city.on.length} areas warned`} band={[0, LEVEL[k.level], LEVEL_COL[k.level]]} to="/live/forecast"
              graphic={<><StationMap stations={k.stations} label={`IMD nowcast stations in and around HMDA, coloured where ${kind} is warned`} /><p className="fg-cap">IMD’s nowcast stations</p></>}>
              {k.warned.length ? <><b>{k.what.replace(/^./, (ch) => ch.toUpperCase())}</b> around {sayAreas(k.warned)}.</> : `No ${kind} warning.`}
            </Card>
          ))}
        </div>
        )}
        <div className="live-grp"><h2>Next 5 days</h2><p>{run}, for the whole region</p></div>
        <div className="live-grid">
          <Card title="Temperature" value={hot ? Math.round(hot.v) : '–'} unit="°C" to="/live/forecast#temp"
            graphic={<><BandGraph pts={bandOf(cells, 'temp')} label="Temperature over the days ahead, lowest to highest across the region" /><p className="fg-cap">Lowest to highest across the region</p></>}>
            {hot && <>The highest in the days ahead, around <b>{hot.c.name}</b>.</>}
          </Card>
          <Card title="Humidity" value={Math.round(peak('rh').v)} unit="%" to="/live/forecast"
            graphic={<><BandGraph pts={bandOf(cells, 'rh')} colour="#3F76B0" fill="#E3ECF5" unit="%" label="Humidity over the days ahead, lowest to highest across the region" /><p className="fg-cap">Lowest to highest across the region</p></>}>
            The highest in the days ahead, around <b>{peak('rh').c.name}</b>.
          </Card>
          <Card title="Heat index" value={hiTop ? Math.round(hiTop.v) : '–'} unit="°C feels like" band={hiTop ? hiBand(hiTop.v) : null} to="/live/forecast#heat"
            graphic={hiPts.length > 1 && <><BandGraph pts={hiPts} thresh={36} label="Heat index over the days ahead, lowest to highest across the region" /><p className="fg-cap">Lowest to highest. Dashes: “be aware” from 36°</p></>}>
            {hiTop && <>The highest in the days ahead, around <b>{hiTop.c.name}</b>.</>}
          </Card>
          <Card title="Rain" value={wet.v.toFixed(wet.v < 10 ? 1 : 0)} unit="mm in a day" band={rainBand(wet.v)} to="/live/forecast#rain"
            graphic={<><DayBars days={wettestByDay(cells)} label="Rain in the wettest area on each day ahead" /><p className="fg-cap">The wettest area each day, mm</p></>}>
            {wet.v > 0.05 ? <>The highest in the days ahead, around <b>{wet.c.name}</b>.</> : 'No rain is forecast anywhere in the region.'}
          </Card>
          <Card title="Wind" value={Math.round(peak('wind').v)} unit="km/h" to="/live/forecast"
            graphic={<><BandGraph pts={bandOf(cells, 'wind')} colour="#3F76B0" fill="#E3ECF5" unit="" label="Wind speed over the days ahead, lowest to highest across the region" /><p className="fg-cap">Lowest to highest across the region, km/h</p></>}>
            The strongest in the days ahead, around <b>{peak('wind').c.name}</b>.
          </Card>
          <Card title="Cloud" value={Math.round(peak('cloud').v)} unit="% of the sky" to="/live/forecast"
            graphic={<><BandGraph pts={bandOf(cells, 'cloud')} colour="#6B7280" fill="#ECEEF1" unit="%" label="Cloud cover over the days ahead, lowest to highest across the region" /><p className="fg-cap">Lowest to highest across the region</p></>}>
            The most in the days ahead, around <b>{peak('cloud').c.name}</b>.
          </Card>
        </div>
      </section>
      )}
    </>
  );
}

function Card({ title, value, unit, band, date, to, graphic, children }) {
  return (
    <Link to={to} className="live-card">
      <div className="live-card-text">
        <h3 className="live-title">{title}</h3>
        <div className="live-value">{value}<span className="live-unit">{unit}</span></div>
        <p className="live-line">{children}</p>
        {band && <p className="live-compare"><i className="ew-dot small" style={{ background: band[2] }} />{band[1]}</p>}
        {date && <p className="live-updated">{date}</p>}
        <span className="live-open" aria-label={`Explore ${title.toLowerCase()}`}>Explore <Arrow /></span>
      </div>
      <div className="live-card-graphic ew-gfx">{graphic}</div>
    </Link>
  );
}
