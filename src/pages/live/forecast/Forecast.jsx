import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import useDocumentTitle from '../../../lib/useDocumentTitle';
import { useLiveJson } from '../data';
import { squares, ranked } from '../warning';
import { hiBand, rainBand, fmtStamp, loadMapLibre, radarPicture } from '../../here/lib';
import '../live.css';
import './forecast.css';

// /live/forecast/ — the city side of the forecast: IMD Mausamgram's 56 squares over HMDA, which square has how much
// and where the most is. Opened from the Early warning cards on /live/. A square opens its spot in the place view.

const VIEWS = {
  temp: { name: 'Temperature', unit: '°C', what: 'Highest temperature', dp: 0, ramp: ['#FCEBD9', '#F7C694', '#EE9550', '#D3612A', '#8F3212'] },
  rain: { name: 'Rain', unit: 'mm', what: 'Rain in a day', dp: 1 },
  hi: { name: 'Heat index', unit: '°C', what: 'Highest heat index', dp: 0 },
};
const HI_STEPS = [['#A9D5B4', '≤ 35'], ['#F3E08C', '36–45'], ['#F2B46E', '46–55'], ['#D9665B', '> 55']];
// IMD's classes for rain in 24 hours (the colours of rainBand in ../../here/lib.js); very and extremely heavy share the darkest
const RAIN_STEPS = [['#F3F4F6', '0'], ['#E4EDF6', '≤ 2.4'], ['#B7CDE4', '≤ 15.5'], ['#7FA6CE', '≤ 64.4'], ['#3F76B0', '≤ 115.5'], ['#123F70', 'more']];

// colour for a value: IMD's bands for the heat index and its classes for rain, so a colour means the same every day;
// temperature takes five equal steps between the lowest and highest square
function scale(view, vals) {
  if (view === 'hi') return { col: (v) => hiBand(v)[2], legend: HI_STEPS, note: 'IMD’s bands: no warning, be aware, be prepared, take action' };
  if (view === 'rain') return { col: (v) => rainBand(v)[2], legend: RAIN_STEPS, note: 'IMD’s classes: no rain, very light, light, moderate, heavy, very heavy and above' };
  const { ramp, dp } = VIEWS[view]; const lo = Math.min(...vals); const hi = Math.max(...vals);
  if (hi - lo < 1e-9) return { col: () => ramp[0], legend: [[ramp[0], lo.toFixed(dp)]] };
  const step = (hi - lo) / 5;
  return { col: (v) => ramp[Math.min(4, Math.floor((v - lo) / step))], legend: ramp.map((c, i) => [c, `${(lo + i * step).toFixed(dp)}+`]) };
}

export default function Forecast() {
  useDocumentTitle('Forecast by square · Live');
  const { data: grid, error } = useLiveJson('forecast-grid.json');
  const { data: radar } = useLiveJson('radar.json');
  const [params, setParams] = useSearchParams();
  const view = VIEWS[params.get('view')] ? params.get('view') : 'temp';
  const [when, setWhen] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState(null);
  const navigate = useNavigate();
  const { hash } = useLocation();

  const cells = useMemo(() => squares(grid), [grid]);
  const G = grid?.cell_deg || 0.125;
  const days = cells[0]?.days || [];
  const rows = useMemo(() => ranked(cells, view, when), [cells, view, when]);
  const sc = useMemo(() => (rows.length ? scale(view, rows.map((r) => r.v)) : null), [rows, view]);
  const V = VIEWS[view]; const top = rows[0];
  const dry = view === 'rain' && top && top.v < 0.05;
  const open = (c) => navigate(`/live/here#${(c.lat + G / 2).toFixed(4)},${(c.lon + G / 2).toFixed(4)}`);

  useEffect(() => { if (hash && rows.length) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash, rows.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const day = days.find((d) => d.key === when);
  const whenTxt = when === 'all' || !day ? 'in the days ahead' : day.label === 'Rest of today' ? 'in the rest of today' : `on ${day.label}`;
  const title = !top ? '' : dry ? `No rain is forecast in any square ${whenTxt}`
    : view === 'temp' ? `The hottest square ${whenTxt} is around ${top.c.name}, ${top.v.toFixed(0)} °C`
      : view === 'rain' ? `The wettest square ${whenTxt} is around ${top.c.name}, ${top.v.toFixed(1)} mm in a day`
        : `The heat index is highest around ${top.c.name} ${whenTxt}, ${Math.round(top.v)} °C`;
  const max = Math.max(...rows.map((r) => r.v), 1e-9);

  return (
    <main className="content-main content-main--lg fq">
      <div className="fq-body">
        <div className="page-intro lt-intro">
          <span className="eyebrow-live"><Link to="/live">Live</Link> · HMDA</span>
          <h1>Forecast by square</h1>
        </div>
        {!cells.length && <p className="live-note">{error ? 'The forecast could not be loaded. Try again in a few minutes.' : grid ? 'The latest forecast run has ended. A new one is posted each day around noon.' : 'Loading…'}</p>}
        {cells.length > 0 && sc && (
          <figure className="lt-fig" id="grid">
            <h2 className="lt-fig-title">{title}</h2>
            <p className="lt-fig-sub">{V.what}, {V.unit} · the {cells.length} forecast squares over HMDA · {when === 'all' || !day ? `${days[0].label.toLowerCase()} to ${days[days.length - 1].label}` : day.label}</p>
            <div className="fq-ctl">
              <div className="fq-row"><span className="fq-lab">View</span>
                <div className="fq-tabs">{Object.entries(VIEWS).map(([k, v]) => <button type="button" key={k} className={k === view ? 'on' : ''} onClick={() => { setPicked(null); setParams({ view: k }, { replace: true }); }}>{v.name}</button>)}</div>
              </div>
              <div className="fq-row"><span className="fq-lab">When</span>
                <div className="fq-tabs">
                  <button type="button" className={when === 'all' ? 'on' : ''} onClick={() => setWhen('all')}>Days ahead</button>
                  {days.map((d) => <button type="button" key={d.key} className={when === d.key ? 'on' : ''} onClick={() => setWhen(d.key)}>{d.label}</button>)}
                </div>
              </div>
            </div>
            <div className="fq-split">
              <div>
                <SquareMap rows={rows} col={sc.col} dp={V.dp} G={G} outlineTop={!dry} onPick={setPicked} />
                <div className="fq-legend">
                  <span>{V.unit}</span>
                  <div className="fq-steps">{sc.legend.map(([c, l]) => <span key={c + l}><i style={{ background: c }} />{l}</span>)}</div>
                  <span>{sc.note || 'five equal steps, light = less'}</span>
                </div>
                <p className="fq-picked">{picked
                  ? <>Square around <b>{picked.c.name}</b>: {picked.v.toFixed(V.dp)} {V.unit}. <button type="button" onClick={() => open(picked.c)}>Open this place ↗</button></>
                  : 'Click a square to see its value, then open it as a place.'}</p>
              </div>
              <div>
                <ol className="fq-list">
                  {(showAll ? rows : rows.slice(0, 10)).map((r, i) => (
                    <li key={`${r.c.lat},${r.c.lon}`}>
                      <button type="button" onClick={() => open(r.c)} title="Open this place">
                        <span className="k">{i + 1}</span><span className="n">{r.c.name} <span className="k">{r.c.district}</span></span><span className="v">{r.v.toFixed(V.dp)} {V.unit}</span>
                        <span className="bar"><i style={{ width: `${Math.max(0, (r.v / max) * 100)}%`, background: sc.col(r.v) }} /></span>
                      </button>
                    </li>
                  ))}
                </ol>
                {rows.length > 10 && <button type="button" className="fq-more" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show the top 10' : `Show all ${rows.length} squares`}</button>}
              </div>
            </div>
            <p className="lt-fig-foot">Source: IMD Mausamgram, run of {fmtStamp(grid.run_time)}, 3-hourly steps; temperature is its bias-corrected series. Hyderabad Urban Observatory.</p>
          </figure>
        )}

        <h2 className="fq-blk" id="radar">Radar</h2>
        <figure className="lt-fig">
          <h3 className="lt-fig-title">The Hyderabad radar’s latest picture</h3>
          <p className="lt-fig-sub">Rain intensity at the surface, mm per hour · 150 km around the radar</p>
          <img className="fq-radar" src={radarPicture} alt="IMD Hyderabad radar: surface rainfall intensity" loading="lazy" />
          <p className="lt-fig-foot">Source: IMD Doppler weather radar, Hyderabad, as IMD publishes it.{radar?.pictures?.sri ? ` Fetched ${fmtStamp(radar.pictures.sri.fetched_at)}.` : ''}</p>
        </figure>

        <details className="fq-about" id="about">
          <summary>About this data</summary>
          <p>IMD&apos;s Mausamgram gives a forecast for every square of one-eighth of a degree, about 14 km across here. {cells.length || 56} of
            those squares touch the Hyderabad metropolitan area (HMDA). Each square has one forecast for its whole area, in
            3-hour steps for five days, from a run that starts at 5:30 am and is posted around noon. A square is named after
            the circle or mandal at its centre.</p>
          <p>A day&apos;s temperature is the highest of its steps and its rain is the sum of its steps. A day is listed when at
            least six of its eight steps are still ahead; today is the rest of today. The heat index is our sum from the
            forecast temperature and humidity, by the US National Weather Service formula, shown in IMD&apos;s bands.</p>
          <p>Rain and heat as measured now, station by station, are on the <Link to="/live/weather#s-rain">Weather and air</Link> page.</p>
        </details>
      </div>
    </main>
  );
}

// the squares on a map: filled by value, the value written on each, the highest outlined
function SquareMap({ rows, col, dp, G, outlineTop, onPick }) {
  const box = useRef(null); const map = useRef(null);
  const [ready, setReady] = useState(false);
  const pick = useRef(onPick); pick.current = onPick;
  const byKey = useRef({});
  useEffect(() => {
    let gone = false;
    loadMapLibre().then((maplibregl) => {
      if (gone || !box.current) return;
      const m = new maplibregl.Map({ container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', bounds: [[77.95, 16.85], [79.15, 18.0]], fitBoundsOptions: { padding: 8 }, attributionControl: { compact: true } });
      map.current = m;
      m.on('load', () => {
        const base = import.meta.env.BASE_URL;
        m.addSource('cells', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({ id: 'cells', type: 'fill', source: 'cells', paint: { 'fill-color': ['get', 'col'], 'fill-opacity': 0.78, 'fill-outline-color': '#ffffff' } });
        m.addSource('hmda', { type: 'geojson', data: `${base}live/hmda.geojson` });
        m.addLayer({ id: 'hmda', type: 'line', source: 'hmda', paint: { 'line-color': '#111827', 'line-width': 1.4 } });
        m.addSource('corp', { type: 'geojson', data: `${base}live/corporations_2026.geojson` });
        m.addLayer({ id: 'corp', type: 'line', source: 'corp', paint: { 'line-color': '#374151', 'line-width': 0.8 } });
        m.addLayer({ id: 'top', type: 'line', source: 'cells', filter: ['==', ['get', 'top'], 1], paint: { 'line-color': '#111827', 'line-width': 3 } });
        m.addLayer({ id: 'lab', type: 'symbol', source: 'cells', layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-allow-overlap': true }, paint: { 'text-color': '#111827', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 } });
        m.on('click', 'cells', (e) => { const r = byKey.current[e.features[0].properties.key]; if (r) pick.current(r); });
        m.on('mouseenter', 'cells', () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', 'cells', () => { m.getCanvas().style.cursor = ''; });
        setReady(true);
      });
    }).catch(() => {});
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    byKey.current = Object.fromEntries(rows.map((r) => [`${r.c.lat},${r.c.lon}`, r]));
    map.current.getSource('cells').setData({
      type: 'FeatureCollection',
      features: rows.map((r, i) => ({
        type: 'Feature', properties: { key: `${r.c.lat},${r.c.lon}`, col: col(r.v), label: r.v.toFixed(dp), top: i === 0 && outlineTop ? 1 : 0 },
        geometry: { type: 'Polygon', coordinates: [[[r.c.lon, r.c.lat], [r.c.lon + G, r.c.lat], [r.c.lon + G, r.c.lat + G], [r.c.lon, r.c.lat + G], [r.c.lon, r.c.lat]]] },
      })),
    });
  }, [rows, col, dp, G, outlineTop, ready]);
  return <div className="fq-map" ref={box} />;
}
