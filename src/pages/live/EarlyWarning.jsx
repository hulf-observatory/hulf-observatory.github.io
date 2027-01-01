import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveJson } from './data';
import { squares, ranked, gauges, bandOf, wettestByDay } from './warning';
import { API, num, hiBand, rainBand, LEVEL, LEVEL_COL, fmtStamp, fmtTime, radarPicture, savedPlace, placeBrief, onDay } from '../here/lib';
import { BandGraph, DayBars } from './ForecastGraphs';
import LiveTabs, { useLiveTab } from './LiveTabs';

// The Forecast and warning group at the top of the City view (Teja, 31 Dec 2026): what is happening, from the
// stations, and what is coming, from IMD's forecast squares (called "the region" in the words, never "squares") — three cards in the look of the cards below, each with a
// picture: the radar, a bar for each day's wettest square, and the heat index from the lowest to the highest square.
// Above it, one line for the place this device remembers.

const Arrow = () => <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M3 9 L9 3 M4.5 3 H9 V7.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;

function YourPlace({ grid }) {
  const [p] = useState(savedPlace);
  if (!p) return null;
  const b = placeBrief(grid, p);
  return (
    <p className="live-yours">
      {b && <i className="ew-dot small" style={{ background: LEVEL_COL[b.lv.level] }} />}
      <span>Local warning: <b>{p.label || 'the place you last opened'}</b>
        {b && <> · <b>{LEVEL[b.lv.level]}</b>{b.lv.level > 0 && `, ${b.lv.what.toLowerCase()} forecast on ${onDay(b.lv.t)}`} · next 3 hours {Math.round(b.next.temp)} °C, {b.next.rain > 0.05 ? `${b.next.rain.toFixed(1)} mm rain` : 'no rain'}</>}
      </span>
      <Link to="/live/here">Open <Arrow /></Link>
    </p>
  );
}

export default function EarlyWarning({ children }) {
  const [tab, setTab] = useLiveTab();
  const { data: grid } = useLiveJson('forecast-grid.json');
  const { data: hi } = useLiveJson('heatindex.json');
  const { data: radar } = useLiveJson('radar.json');
  const [rain, setRain] = useState(null);
  useEffect(() => { fetch(`${API}/rain/stations.json`).then((r) => (r.ok ? r.json() : null)).then(setRain).catch(() => {}); }, []);

  const cells = squares(grid);
  if (!cells.length) return <><YourPlace grid={null} />{children}</>;   // no forecast: the group is left out, the cards below stand as before
  const wet = ranked(cells, 'rain')[0]; const hiTop = ranked(cells, 'hi')[0]; const hot = ranked(cells, 'temp')[0];
  const gs = gauges(rain); const rainTop = gs[0]; const raining = gs.filter((g) => g.v > 0).length;
  const hiNow = (hi?.stations || []).map((s) => ({ s, v: num(s.heat_index_c) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v)[0];
  const warned = cells.filter((c) => c.lv.level > 0).sort((a, b) => b.lv.level - a.lv.level);
  const top = Math.max(0, ...cells.map((c) => c.lv.level), rainTop ? rainBand(rainTop.v)[3] : 0, hiNow ? hiBand(hiNow.v)[3] : 0);
  // only the event, and where: the squares with a warning, then what the stations show now
  const why = [
    warned.length > 0 && `${warned[0].lv.what.toLowerCase()} forecast around ${warned.slice(0, 3).map((c) => c.name).join(', ')}${warned.length > 3 ? ` and ${warned.length - 3} more` : ''} on ${onDay(warned[0].lv.t)}`,
    rainTop && rainBand(rainTop.v)[3] > 0 && `${rainBand(rainTop.v)[1].toLowerCase()} now at ${rainTop.s.location}`,
    hiNow && hiBand(hiNow.v)[3] > 0 && `heat now at ${hiNow.s.name}, heat index ${Math.round(hiNow.v)} °C`,
  ].filter(Boolean);
  const run = `IMD Mausamgram, run of ${fmtStamp(grid.run_time)}`;
  const hiPts = bandOf(cells, 'hi');

  return (
    <>
      <YourPlace grid={grid} />
      <p className="live-level"><i className="ew-dot" style={{ background: LEVEL_COL[top] }} />
            {top ? <span><b>{LEVEL[top]}</b>: {why.join('; ')}.</span> : <span><b>No warning</b> anywhere in the region, in the forecast or at any station.</span>}</p>
      <LiveTabs tab={tab} onTab={setTab} />
      {tab === 'now' ? children : (
      <section className="ew" aria-label="Forecast and warning">
        <div className="live-grid">
          <Card title="Rain now" value={rainTop ? rainTop.v.toFixed(1) : '–'} unit="mm today" band={rainTop ? rainBand(rainTop.v) : null}
            date={`Since 8:30 am · TGDPS${rain ? `, ${fmtStamp(rain.as_of)}` : ''}`} to="/live/weather#s-rain"
            graphic={<><img className="ew-thumb" src={radarPicture} alt="IMD Hyderabad radar: surface rainfall intensity" loading="lazy" onError={(e) => { e.target.style.display = 'none'; }} />
              <p className="fg-cap">Radar picture{radar?.pictures?.sri ? `, ${fmtTime(radar.pictures.sri.fetched_at)}` : ''}</p></>}>
            {!rainTop ? 'The gauge readings could not be loaded.' : rainTop.v > 0 ? <>The highest reading in the region, at <b>{rainTop.s.location}</b>. Rain at {raining} of {gs.length} gauges.</>
              : `No rain at any of the ${gs.length} gauges in and around HMDA.`}
          </Card>
          <Card title="Rain forecast" value={wet.v.toFixed(wet.v < 10 ? 1 : 0)} unit="mm in a day" band={rainBand(wet.v)} date={run} to="/live/forecast#rain"
            graphic={<><DayBars days={wettestByDay(cells)} label="Rain in the wettest area on each day ahead" /><p className="fg-cap">The wettest area each day, mm</p></>}>
            {wet.v > 0.05 ? <>The highest in the region in the days ahead, around <b>{wet.c.name}</b>.</> : 'No rain is forecast anywhere in the region in the days ahead.'}
          </Card>
          <Card title="Heat forecast" value={hiTop ? Math.round(hiTop.v) : '–'} unit="°C heat index" band={hiTop ? hiBand(hiTop.v) : null} date={run} to="/live/forecast#heat"
            graphic={hiPts.length > 1 && <><BandGraph pts={hiPts} thresh={36} label="Heat index over the days ahead, lowest to highest across the region" /><p className="fg-cap">Heat index, lowest to highest across the region. Dashes: “be aware” from 36°</p></>}>
            {hiTop && <>The highest in the region in the days ahead, around <b>{hiTop.c.name}</b>. </>}
            {hot && <>Hottest air {Math.round(hot.v)} °C.</>}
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
        <p className="live-updated">{date}</p>
        <span className="live-open" aria-label={`Explore ${title.toLowerCase()}`}>Explore <Arrow /></span>
      </div>
      <div className="live-card-graphic ew-gfx">{graphic}</div>
    </Link>
  );
}
