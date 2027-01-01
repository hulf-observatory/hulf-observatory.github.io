import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MAPS_URL, TOOLS_URL, STORIES_URL, CONTRIBUTE_URL, LIVE_API } from '../lib/links';
import { API, savedPlace, placeBrief, nearest, num, onDay, LEVEL, LEVEL_COL } from './here/lib';
import { localNowcast } from './live/nowcast';
import useDocumentTitle from '../lib/useDocumentTitle';

// the map viewer, the tools and the stories are each their own site; Live is a page of this one
const ACTIONS = [
  { label: 'Layers', href: MAPS_URL + '/' },
  { label: 'Tools', href: TOOLS_URL },
  { label: 'Stories', href: STORIES_URL },
  { label: 'Contribute', href: CONTRIBUTE_URL },
];

const ArrowIcon = () => (
  <svg className="home-action-arrow" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 17 17 7M8 7h9v9" />
  </svg>
);

// The place panel, on phones and desktop (Teja, 1 Jan 2027). A first visit is asked where to check; a device that
// remembers a place sees it with its warning, what the nearest stations read now and what is forecast, then is asked
// what to see. Everything opens the Local page; nothing here is sent anywhere.
const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const openTab = (tab) => () => { try { sessionStorage.setItem('obs-live-tab', tab); } catch { /* private window */ } };

function HomePlace() {
  const [p] = useState(savedPlace);
  const [D, setD] = useState({}); const [finding, setFinding] = useState(false); const [note, setNote] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    if (!p) return;
    const put = (k) => (v) => setD((d) => ({ ...d, [k]: v }));
    get(`${LIVE_API}/forecast-grid.json`).then(put('grid')); get(`${LIVE_API}/nowcast.json`).then(put('nc'));
    get(`${LIVE_API}/heatindex.json`).then(put('hi')); get(`${LIVE_API}/air.json`).then(put('air')); get(`${API}/rain/stations.json`).then(put('rain'));
  }, [p]);
  const gps = () => {
    if (!navigator.geolocation) { navigate('/live/here'); return; }
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (g) => navigate({ pathname: '/live/here', hash: `#${g.coords.latitude.toFixed(5)},${g.coords.longitude.toFixed(5)}` }),
      () => { setFinding(false); setNote('Could not get your location. Search a place instead.'); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  if (!p) {
    return (
      <section className="home-panel" aria-label="Choose a place">
        <h2>Where do you want to check?</h2>
        <div className="home-panel-row">
          <button type="button" className="home-panel-btn primary" onClick={gps}>{finding ? 'Finding you…' : 'Use my location'}</button>
          <Link to="/live/here" className="home-panel-btn">Search a place</Link>
          <Link to="/live" className="home-panel-btn">The whole city</Link>
        </div>
        <p className="home-panel-note">{note || 'Warnings, forecast and readings for your own area. Your location stays on this device.'}</p>
      </section>
    );
  }
  const b = placeBrief(D.grid, p); const n = localNowcast(D.nc, p.lat, p.lon);
  const lv = Math.max(b?.lv.level || 0, n?.level || 0);       // the days ahead (grid) and the next three hours (nowcast)
  const hi = nearest(D.hi?.stations, p.lat, p.lon, (s) => num(s.heat_index_c) != null && !s.doubtful);
  const rain = nearest(D.rain?.readings, p.lat, p.lon); const air = nearest(D.air?.stations, p.lat, p.lon, (s) => num(s.aqi) != null);
  return (
    <section className="home-panel" aria-label="Your place">
      <Link to="/live/here" className="home-panel-place">
        <i className="home-panel-dot" style={{ background: LEVEL_COL[lv] }} aria-hidden="true" />
        <b>{p.label || 'Your place'}</b><span>{b || n ? LEVEL[lv] : ''}</span><ArrowIcon />
      </Link>
      <dl className="home-panel-kv">
        <div><dt>Now</dt><dd>
          {rain && <span>Rain <b>{(num(rain.s.rainfall_mm) ?? 0).toFixed(1)} mm</b></span>}
          {hi && <span>Feels like <b>{Math.round(num(hi.s.heat_index_c))} °C</b></span>}
          {air && <span>AQI <b>{Math.round(num(air.s.aqi))}</b></span>}
          {!rain && !hi && !air && <span>Loading…</span>}
        </dd></div>
        <div><dt>Ahead</dt><dd>
          <span>Next 3 hours: <b>{n ? LEVEL[n.level].toLowerCase() : '–'}</b></span>
          <span>Days ahead: <b>{b ? (b.lv.level > 0 ? `${b.lv.what.toLowerCase()} on ${onDay(b.lv.t)}` : 'no warning') : '–'}</b></span>
        </dd></div>
      </dl>
      <h2>What do you want to see?</h2>
      <div className="home-panel-row">
        <Link to="/live/here" onClick={openTab('now')} className="home-panel-btn primary">What’s happening now</Link>
        <Link to="/live/here" onClick={openTab('h3')} className="home-panel-btn">What’s coming</Link>
        <a href={CONTRIBUTE_URL} rel="noopener" className="home-panel-btn">Tell us what you see here</a>
      </div>
    </section>
  );
}

export default function Home() {
  useDocumentTitle();
  // a click or tap on the terrain itself nudges the eye to the three buttons
  const [hint, setHint] = useState(false);
  const timer = useRef(0);
  useEffect(() => {
    const onDown = (e) => {
      if (e.target.closest && e.target.closest('a, button, nav')) return;
      setHint(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setHint(false), 2200);
    };
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <main className="home-main">
      {hint && <p className="home-hint">Dive deeper — explore the city's layers, tools and stories</p>}
      <HomePlace />
      <div className={`home-actions${hint ? ' is-hint' : ''}`}>
        <Link to="/live" className="home-action home-action--live"><i className="obs-live-dot" aria-hidden="true" />Live<ArrowIcon /></Link>
        {ACTIONS.map(({ label, href }) => (
          <a key={label} href={href} rel="noopener" className="home-action">
            {label}
            <ArrowIcon />
          </a>
        ))}
      </div>
      <p className="home-credit">
        Terrain: FABDEM 30 m · HMDA region · heights 22× · GHMC in slate, lakes in blue
      </p>
    </main>
  );
}
