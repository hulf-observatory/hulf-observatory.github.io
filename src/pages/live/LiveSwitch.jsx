import { Link } from 'react-router-dom';

// Live is seen two ways (Teja, 31 Dec 2026): the whole city (/live/) or one place (/live/here/). It is the first
// choice on both pages, so it is two tiles with a line each, in the house segmented-toggle look.
export default function LiveSwitch({ at }) {
  const seg = (id, to, label, sub) => (
    <Link to={to} className={at === id ? 'on' : ''} aria-current={at === id ? 'page' : undefined}><b>{label}</b><span>{sub}</span></Link>
  );
  return (
    <>
    <nav className="live-switch" aria-label="Live view">
      {seg('city', '/live', 'City', 'The whole Hyderabad region (HMDA)')}
      {seg('place', '/live/here', 'Local', 'Your own area: its warning, forecast and readings')}
    </nav>
    <LiveSource />
    </>
  );
}

// Where all of Live comes from, at the top of each Live page (Teja, 1 Jan 2027). Phones get the short form.
export function LiveSource() {
  return (
    <p className="live-src">
      <span className="src-long">Readings, forecasts and warnings here are gathered from public sources (IMD, TGDPS, CPCB and others) and shown as published. For official warnings, follow IMD and the local authorities. </span>
      <span className="src-short">From public sources, shown as published. For official warnings, follow IMD. </span>
      <Link to="/disclaimer">Disclaimer</Link>
    </p>
  );
}
