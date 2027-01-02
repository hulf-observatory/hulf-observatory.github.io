import { useEffect, useMemo, useRef, useState } from 'react';
import Arrow from '../../../components/ui/Arrow';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import useDocumentTitle from '../../../lib/useDocumentTitle';
import { useLiveJson } from '../data';
import { squares, ranked, bandOf, wettestByDay } from '../warning';
import { hiBand, rainBand, LEVEL, LEVEL_COL, fmtStamp, loadMapLibre, radarPicture, onDay } from '../../here/lib';
import { BandGraph, DayBars } from '../ForecastGraphs';
import { LiveSource } from '../LiveSwitch';
import { useNowcast, cityNowcast, sayNowcast, clock, RadarLoop, Valid, nowcastGap, themes, sayKinds } from '../nowcast';
import '../live.css';
import './forecast.css';

// /live/forecast/ — the bigger view behind the Forecast and warning cards on /live/ (Teja, 31 Dec 2026): the days
// ahead as graphs over IMD Mausamgram's 56 squares, and a plain map that shows only the squares with a warning.
// A click on the map gives that spot's forecast and opens it in the place view.

const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

export default function Forecast() {
  useDocumentTitle('Next 5 days on the map · Live');
  const { data: grid, error } = useLiveJson('forecast-grid.json');
  const { data: radar } = useLiveJson('radar.json');
  const nc = useNowcast(); const city = cityNowcast(nc);   // IMD's station nowcast: the next three hours
  const [picked, setPicked] = useState(null);          // { lat, lon, c } — c is the square there, if any
  const navigate = useNavigate();
  const { hash } = useLocation();

  const allCells = useMemo(() => squares(grid), [grid]);                  // the map draws every square in its area
  const cells = useMemo(() => allCells.filter((c) => !c.outside), [allCells]);   // the rest speaks of HMDA only
  const G = grid?.cell_deg || 0.125;
  const days = cells[0]?.days || [];
  const warned = useMemo(() => cells.filter((c) => c.lv.level > 0).sort((a, b) => b.lv.level - a.lv.level), [cells]);
  // the list under the map names every warned square the map colours, those outside HMDA too (Teja, 2 Jan 2027)
  const warnedAll = useMemo(() => allCells.filter((c) => c.lv.level > 0).sort((a, b) => b.lv.level - a.lv.level || a.outside - b.outside), [allCells]);
  const tPts = useMemo(() => bandOf(cells, 'temp'), [cells]);
  const hiPts = useMemo(() => bandOf(cells, 'hi'), [cells]);
  const open = (lat, lon) => navigate(`/live/here#${lat.toFixed(4)},${lon.toFixed(4)}`);
  const pick = (lat, lon) => {
    const a = Math.floor(lat / G) * G; const o = Math.floor(lon / G) * G;
    setPicked({ lat, lon, c: cells.find((c) => Math.abs(c.lat - a) < 1e-6 && Math.abs(c.lon - o) < 1e-6) || null });
  };

  useEffect(() => { if (hash && cells.length) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash, cells.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = days.length ? days[days.length - 1].label : '';
  const title = !cells.length ? '' : warned.length
    ? `${warned[0].lv.what} is forecast around ${warned.slice(0, 3).map((c) => c.name).join(', ')}${warned.length > 3 ? ` and ${warned.length - 3} more areas` : ''} on ${onDay(warned[0].lv.t)}`
    : `No warning anywhere in the region${days.length > 1 ? ` up to ${last}` : ' in the rest of today'}`;

  // the shortcut rows: the most each theme reaches over the days ahead
  const top = (key) => Math.max(-Infinity, ...cells.flatMap((c) => c.steps.map((x) => x[key]).filter((v) => v != null)));
  const r0 = (v, u) => (Number.isFinite(v) ? `up to ${Math.round(v)}${u}` : '–');
  const wetV = ranked(cells, 'rain')[0]?.v; const hiV = ranked(cells, 'hi')[0]?.v; const hotV = ranked(cells, 'temp')[0]?.v;
  const jumps = cells.length ? [
    ['next3', 'Next 3 hours', city ? (city.level > 0 ? `${LEVEL[city.level].toLowerCase()}: ${sayKinds(city.warned) || 'a warning'}` : `no warning, until ${clock(city.until)}`) : 'no information', city ? city.level : null],
    ['temp', 'Temperature', r0(hotV, ' °C')],
    ['heat', 'Heat index', hiV != null ? `${r0(hiV, ' °C')}${hiBand(hiV)[3] > 0 ? `, ${hiBand(hiV)[1].toLowerCase()}` : ''}` : '–', hiV != null ? hiBand(hiV)[3] : null],
    ['rain', 'Rain', wetV != null ? (wetV < 0.05 ? 'no rain' : `up to ${wetV.toFixed(1)} mm in a day`) : '–', wetV != null ? rainBand(wetV)[3] : null],
    ['humidity', 'Humidity', r0(top('rh'), ' %')],
    ['wind', 'Wind', r0(top('wind'), ' km/h')],
    ['cloud', 'Cloud', r0(top('cloud'), ' % of the sky')],
    ['radar', 'Radar', 'rain in the last 2 hours'],
  ] : [];

  return (
    <main className="content-main content-main--lg fq">
      <div className="fq-body">
        <div className="page-intro lt-intro">
          <span className="eyebrow-live"><Link to="/live">Live</Link> · HMDA</span>
          <h1>Next 5 days on the map</h1>
        </div>
        <LiveSource />
        {!cells.length && <p className="live-note">{error ? 'The forecast could not be loaded. Try again in a few minutes.' : grid ? 'The latest forecast run has ended. A new one is posted each day around noon.' : 'Loading…'}</p>}
        {cells.length > 0 && <div className="fq-top">
            {/* the legend once, above the shortcuts and the map */}
            <p className="nc-legend">{LEVEL.map((l, i) => <span key={l}><i className="ew-dot small" style={{ background: LEVEL_COL[i] }} />{l}</span>)}</p>
            {/* shortcuts like the phone Summary (Teja, 1 Jan 2027): a name, the most it reaches, an arrow; each goes to its part below */}
            <div className="fq-jump">{jumps.map(([id, t, v, lvl]) => (
              <button type="button" key={id} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                {lvl != null && <i className="ew-dot small" style={{ background: LEVEL_COL[lvl] }} />}<span>{t}</span><b>{v}</b><i className="fq-go" aria-hidden="true">›</i>
              </button>
            ))}</div>
        </div>}
        {cells.length > 0 && (
          <figure className="lt-fig" id="grid">
            <h2 className="lt-fig-title">{title}</h2>
            <Valid what="Next 5 days" when={days.length > 1 ? `${days[0].key} to ${days[days.length - 1].key}` : `the rest of today, ${days[0].key}`} note={`IMD’s forecast for the Hyderabad region (HMDA). Each square on the map is about 14 km wide.`} />
            {/* the next three hours: IMD's nowcast, and the areas it warns, each with its weather */}
            <div id="next3" className="fq-next3">
              {city ? <Valid what="Next 3 hours" dot={LEVEL_COL[city.level]} when={`${city.level > 0 ? sayNowcast(city).replace(/ in the next 3 hours/, '') : 'No warning'}, valid until ${clock(city.until)}`} note={`IMD forecast for the next 3 hours, made ${clock(city.issued)}`} />
                : <Valid none what="Next 3 hours" when="No information" note={nowcastGap(nc)} />}
              {city && city.level > 0 && <ul className="nc-list">{city.warned.map((st) => <li key={st.station}><i className="ew-dot small" style={{ background: LEVEL_COL[st.level] }} /><b>{st.station}</b><span>{themes(st).join(', ')}</span></li>)}</ul>}
            </div>
            <div className="fq-split">
              {/* the map comes first on a phone, and sits at the right on a wide screen */}
              <div className="fq-where">
                <h3 className="fq-h" id="where">Warning map <span>· each square in its warning’s colour</span></h3>
                <WarnMap cells={allCells} G={G} picked={picked} onPick={pick} />
                {picked ? <Spot p={picked} onOpen={() => open(picked.lat, picked.lon)} />
                  : <p className="fq-picked">{TOUCH ? 'Tap' : 'Click'} the map to see the forecast for that spot.</p>}
                {warnedAll.length > 0 && (
                  <ul className="fq-wlist">
                    {warnedAll.map((c) => (
                      <li key={`${c.lat},${c.lon}`}>
                        <span><button type="button" onClick={() => open(c.lat + G / 2, c.lon + G / 2)}>{c.name}</button>{c.outside ? ' (outside HMDA)' : ''} · {onDay(c.lv.t)}</span>
                        <span>{c.lv.what}{c.lv.what.startsWith('Heat') ? '' : `, ${c.lv.v}`}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="fq-h" id="temp">Temperature <span>· °C, lowest to highest across the region</span></h3>
                <BandGraph big height={170} pts={tPts} label="Temperature over the days ahead, lowest to highest across the region" />
                <h3 className="fq-h" id="heat">Heat index <span>· °C, lowest to highest across the region</span></h3>
                <BandGraph big height={170} pts={hiPts} thresh={36} threshLabel="be aware from 36°" label="Heat index over the days ahead, lowest to highest across the region" />
                <h3 className="fq-h" id="rain">Rain <span>· mm in a day, the wettest area</span></h3>
                <DayBars big height={150} days={wettestByDay(cells)} label="Rain in the wettest area on each day ahead" />
                <h3 className="fq-h" id="humidity">Humidity <span>· %, lowest to highest across the region</span></h3>
                <BandGraph big height={150} pts={bandOf(cells, 'rh')} colour="#3F76B0" fill="#E3ECF5" unit="%" label="Humidity over the days ahead, lowest to highest across the region" />
                <h3 className="fq-h" id="wind">Wind <span>· km/h, lowest to highest across the region</span></h3>
                <BandGraph big height={150} pts={bandOf(cells, 'wind')} colour="#3F76B0" fill="#E3ECF5" unit="" label="Wind speed over the days ahead, lowest to highest across the region" />
                <h3 className="fq-h" id="cloud">Cloud <span>· % of the sky, lowest to highest across the region</span></h3>
                <BandGraph big height={150} pts={bandOf(cells, 'cloud')} colour="#6B7280" fill="#ECEEF1" unit="%" label="Cloud cover over the days ahead, lowest to highest across the region" />
              </div>
            </div>
            <p className="lt-fig-foot">Source: IMD forecast (Mausamgram), made {fmtStamp(grid.run_time)}, in 3-hour steps; temperature is IMD’s corrected series. Heat index is our sum from the forecast temperature and humidity. Levels: IMD’s rain classes and heat index bands; not an official warning. Hyderabad Urban Observatory.</p>
          </figure>
        )}

        <figure className="lt-fig">
          <h2 className="lt-fig-title" id="radar" style={{ scrollMarginTop: 12 }}>Radar Animation</h2>
          {radar?.frames?.length ? (
            <div className="fq-radar-loop"><RadarLoop radar={radar} side={<>
              <p className="lt-fig-sub">Rain intensity at the surface, mm per hour · 150 km around the radar</p>
              <p className="lt-fig-foot">Source: IMD Doppler weather radar, Hyderabad, as IMD publishes it.{radar?.pictures?.sri ? ` Fetched ${fmtStamp(radar.pictures.sri.fetched_at)}.` : ''}</p>
            </>} /></div>
          ) : (
            <>
              <p className="lt-fig-sub">Rain intensity at the surface, mm per hour · 150 km around the radar</p>
              <img className="fq-radar" src={radarPicture} alt="IMD Hyderabad radar: surface rainfall intensity" loading="lazy" />
              <p className="lt-fig-foot">Source: IMD Doppler weather radar, Hyderabad, as IMD publishes it.</p>
            </>
          )}
        </figure>

        <details className="fq-about" id="about">
          <summary>About this data</summary>
          <p>IMD&apos;s Mausamgram gives a forecast for every square of one-eighth of a degree, about 14 km across here. {cells.length || 56} of
            those squares touch the Hyderabad metropolitan area (HMDA). Each square has one forecast for its whole area, in
            3-hour steps for five days, from a run that starts at 5:30 am and is posted around noon. A square is named after
            the circle or mandal at its centre.</p>
          <p>A day&apos;s temperature is the highest of its steps and its rain is the sum of its steps. A day is listed when at
            least six of its eight steps are still ahead; today is the rest of today. The heat index is our sum from the
            forecast temperature and humidity, by the US National Weather Service formula, shown in IMD&apos;s bands. A square
            has a warning when a day&apos;s rain is in IMD&apos;s heavy class or above, or its heat index is 36 °C or more.</p>
          <p>Rain and heat as measured now, station by station, are on the <Link to="/live/weather#s-rain">Weather and air</Link> page.</p>
        </details>
      </div>
    </main>
  );
}

// the forecast for the spot clicked: its square's days, and a way into the place view
function Spot({ p, onOpen }) {
  if (!p.c) return <p className="fq-picked">That spot is outside the forecast area. <button type="button" onClick={onOpen}>Local warning and forecast<Arrow /></button></p>;
  const { c } = p;
  return (
    <div className="fq-spot">
      <p className="fq-picked"><i className="ew-dot small" style={{ background: LEVEL_COL[c.lv.level] }} /><b>{LEVEL[c.lv.level]}</b> around <b>{c.name}</b>, {c.district}</p>
      <table className="fq-days">
        <thead><tr><th>Day</th><th>Max</th><th>Rain</th><th>Heat index</th></tr></thead>
        <tbody>
          {c.days.map((d) => (
            <tr key={d.t}><td>{d.label}</td><td>{d.temp.toFixed(0)}°</td>
              <td>{d.rain.toFixed(1)} mm{rainBand(d.rain)[3] > 0 && <i className="ew-dot small" style={{ background: LEVEL_COL[rainBand(d.rain)[3]], marginLeft: 6 }} />}</td>
              <td>{d.hi != null ? <>{Math.round(d.hi)}°<i className="ew-dot small" style={{ background: hiBand(d.hi)[2], marginLeft: 6 }} /></> : '–'}</td></tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="fq-more" onClick={onOpen}>Local warning and forecast<Arrow /></button>
    </div>
  );
}

// a plain map to pan and zoom: the HMDA outline, and only the squares with a warning, filled in their level's colour
// with the value written on them. A click anywhere picks that spot.
function WarnMap({ cells, G, picked, onPick }) {
  const box = useRef(null); const map = useRef(null); const marker = useRef(null); const lib = useRef(null);
  const [ready, setReady] = useState(false);
  const pick = useRef(onPick); pick.current = onPick;
  useEffect(() => {
    let gone = false;
    loadMapLibre().then((maplibregl) => {
      if (gone || !box.current) return;
      lib.current = maplibregl;
      const m = new maplibregl.Map({ container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', bounds: [[77.95, 16.85], [79.15, 18.0]], fitBoundsOptions: { padding: 8 }, minZoom: 7, maxZoom: 11, maxBounds: [[76.6, 15.9], [80.5, 18.95]],   // stays on the region: a square is 14 km, so closer shows nothing more
        attributionControl: { compact: true } });
      map.current = m;
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      m.on('load', () => {
        m.addSource('cells', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({ id: 'cells', type: 'fill', source: 'cells', paint: { 'fill-color': ['get', 'col'], 'fill-opacity': ['get', 'op'] } });
        m.addLayer({ id: 'cells-line', type: 'line', source: 'cells', paint: { 'line-color': '#111827', 'line-width': ['get', 'lw'], 'line-opacity': ['get', 'lo'] } });
        m.addSource('hmda', { type: 'geojson', data: `${import.meta.env.BASE_URL}live/hmda.geojson` });
        m.addLayer({ id: 'hmda', type: 'line', source: 'hmda', paint: { 'line-color': '#111827', 'line-width': 1.4 } });
        m.addLayer({ id: 'lab', type: 'symbol', source: 'cells', layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#111827', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 } });
        setReady(true);
      });
      m.on('click', (e) => pick.current(e.lngLat.lat, e.lngLat.lng));
      m.getCanvas().style.cursor = 'pointer';
    }).catch(() => {});
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    map.current.getSource('cells').setData({
      type: 'FeatureCollection',
      // every square in its level's colour: a warned one strong with a dark edge, a quiet one light green
      features: cells.map((c) => ({
        type: 'Feature', properties: { col: LEVEL_COL[c.lv.level], label: c.lv.level > 0 ? c.lv.n : '', op: c.lv.level > 0 ? 0.8 : 0.4, lw: c.lv.level > 0 ? 1.5 : 0.5, lo: c.lv.level > 0 ? 1 : 0.25 },
        geometry: { type: 'Polygon', coordinates: [[[c.lon, c.lat], [c.lon + G, c.lat], [c.lon + G, c.lat + G], [c.lon, c.lat + G], [c.lon, c.lat]]] },
      })),
    });
  }, [cells, G, ready]);
  useEffect(() => {
    marker.current?.remove(); marker.current = null;
    if (picked && map.current && lib.current) marker.current = new lib.current.Marker({ color: '#111827' }).setLngLat([picked.lon, picked.lat]).addTo(map.current);
  }, [picked]);
  return <div className="fq-map" ref={box} />;
}
