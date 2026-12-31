import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveJson } from './data';
import { squares, ranked, gauges, cityLevel } from './warning';
import { API, num, hiBand, rainBand, LEVEL, LEVEL_COL, fmtStamp, radarPicture } from '../here/lib';

// The Early warning row at the top of the City view (Teja, 31 Dec 2026): what is coming, from IMD's forecast squares,
// and what is happening, from the stations — each with the place where it is most. The radar card shows the picture
// only; rain read from the radar waits for the heavy-rain work.
export default function EarlyWarning() {
  const { data: grid } = useLiveJson('forecast-grid.json');
  const { data: hi } = useLiveJson('heatindex.json');
  const { data: radar } = useLiveJson('radar.json');
  const [rain, setRain] = useState(null);
  useEffect(() => { fetch(`${API}/rain/stations.json`).then((r) => (r.ok ? r.json() : null)).then(setRain).catch(() => {}); }, []);

  const cells = squares(grid);
  if (!cells.length) return null;                      // no forecast: the row is left out, the cards below stand as before
  const wet = ranked(cells, 'rain')[0]; const hiTop = ranked(cells, 'hi')[0]; const hot = ranked(cells, 'temp')[0];
  const gs = gauges(rain); const rainTop = gs[0]; const raining = gs.filter((g) => g.v > 0).length;
  const hiNow = (hi?.stations || []).map((s) => ({ s, v: num(s.heat_index_c) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v)[0];
  const top = cityLevel({ wet, hiTop, rainTop, hiNow: hiNow?.v });
  // what raises the city's level, so the line says why and where
  const why = !top ? [] : [
    wet && rainBand(wet.v)[3] === top && `rain coming around ${wet.c.name}`,
    hiTop && hiBand(hiTop.v)[3] === top && `heat coming around ${hiTop.c.name}`,
    rainTop && rainBand(rainTop.v)[3] === top && `rain now at ${rainTop.s.location}`,
    hiNow && hiBand(hiNow.v)[3] === top && `heat now at ${hiNow.s.name}, heat index ${Math.round(hiNow.v)} °C`,
  ].filter(Boolean);
  const run = `IMD Mausamgram, run of ${fmtStamp(grid.run_time)}`;

  return (
    <section className="ew" aria-labelledby="ew-h">
      <div className="ew-head">
        <h2 id="ew-h">Early warning</h2>
        <p><i className="ew-dot" style={{ background: LEVEL_COL[top] }} />
          {top ? <span><b>{LEVEL[top]}</b>: {why.join('; ')}.</span> : <span><b>No warning</b> anywhere in HMDA: nothing in the forecast or the readings calls for one.</span>}</p>
      </div>
      <div className="ew-cards">
        <Card title="Rain coming" value={wet.v.toFixed(1)} unit="mm in a day" band={rainBand(wet.v)} date={run} to="/live/forecast?view=rain">
          {wet.v > 0.05 ? <>The most in any square in the days ahead, around <b>{wet.c.name}</b>.</> : 'No rain is forecast in any square in the days ahead.'}
        </Card>
        <Card title="Heat coming" value={hiTop ? Math.round(hiTop.v) : '–'} unit="°C heat index" band={hiTop ? hiBand(hiTop.v) : null} date={run} to="/live/forecast?view=hi">
          {hiTop && <>The highest in any square in the days ahead, around <b>{hiTop.c.name}</b>. </>}
          {hot && <>Hottest air: {Math.round(hot.v)} °C around {hot.c.name}.</>}
        </Card>
        <Card title="Rain now" value={rainTop ? rainTop.v.toFixed(1) : '–'} unit="mm since 8:30 am" band={rainTop ? rainBand(rainTop.v) : null}
          date={rain ? `TGDPS, ${fmtStamp(rain.as_of)}` : 'TGDPS'} to="/live/weather#s-rain">
          {!rainTop ? 'The gauge readings could not be loaded.' : rainTop.v > 0 ? <>The most at any gauge, at <b>{rainTop.s.location}</b>. Rain at {raining} of {gs.length} gauges.</>
            : `No rain at any of the ${gs.length} gauges in and around HMDA.`}
        </Card>
        <article className="ew-card">
          <h3>Radar</h3>
          <div className="ew-grow">
            <img className="ew-thumb" src={radarPicture} alt="IMD Hyderabad radar: surface rainfall intensity" loading="lazy" onError={(e) => { e.target.style.display = 'none'; }} />
            <p className="ew-line">The latest picture from the Hyderabad radar.</p>
          </div>
          <p className="ew-date">IMD radar{radar?.pictures?.sri ? `, fetched ${fmtStamp(radar.pictures.sri.fetched_at)}` : ''}</p>
          <Link className="ew-open" to="/live/forecast#radar">Explore ↗</Link>
        </article>
      </div>
    </section>
  );
}

function Card({ title, value, unit, band, date, to, children }) {
  return (
    <article className="ew-card">
      <h3>{title}</h3>
      <div className="ew-grow">
        <div className="ew-num">{value}<small>{unit}</small></div>
        <p className="ew-line">{children}</p>
        {band && <p className="ew-line"><i className="ew-dot small" style={{ background: band[2] }} /><b>{band[1]}</b></p>}
      </div>
      <p className="ew-date">{date}</p>
      <Link className="ew-open" to={to}>Explore ↗</Link>
    </article>
  );
}
