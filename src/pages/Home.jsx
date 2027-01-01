import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAPS_URL, TOOLS_URL, STORIES_URL, CONTRIBUTE_URL, LIVE_API } from '../lib/links';
import { savedPlace, placeBrief, LEVEL, LEVEL_COL } from './here/lib';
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

// Phones only: one button above the others that takes people to their own place (Teja, 31 Dec 2026). When this phone
// remembers a place, the button names it and says its warning level, from the forecast grid.
function PlaceButton() {
  const [p] = useState(savedPlace);
  const [grid, setGrid] = useState(null); const [nc, setNc] = useState(null);
  useEffect(() => {
    if (!p || !window.matchMedia('(max-width: 767px)').matches) return;
    fetch(`${LIVE_API}/forecast-grid.json`).then((r) => (r.ok ? r.json() : null)).then(setGrid).catch(() => {});
    fetch(`${LIVE_API}/nowcast.json`).then((r) => (r.ok ? r.json() : null)).then(setNc).catch(() => {});
  }, [p]);
  const b = placeBrief(grid, p); const n = p ? localNowcast(nc, p.lat, p.lon) : null;
  const lv = Math.max(b?.lv.level || 0, n?.level || 0);       // the days ahead (grid) and the next three hours (nowcast)
  return (
    <Link to="/live/here" className="home-action home-place">
      {b && <i className="home-place-dot" style={{ background: LEVEL_COL[lv] }} aria-hidden="true" />}
      <span>{!p ? 'Local warning and forecast' : b ? `Local warning: ${p.label ? `${p.label} · ` : ''}${LEVEL[lv]}` : `Local warning${p.label ? `: ${p.label}` : ''}`}</span>
      <ArrowIcon />
    </Link>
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
      <div className={`home-actions${hint ? ' is-hint' : ''}`}>
        <PlaceButton />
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
