import { Link } from 'react-router-dom';
import { useFeedTrouble } from './data';

// Live is seen two ways (Teja, 31 Dec 2026): the whole city (/live/) or one place (/live/here/). It is the first
// choice on both pages, so it is two tiles with a line each, in the house segmented-toggle look.
export default function LiveSwitch({ at, h1 = false }) {
  const Name = h1 ? 'h1' : 'p';   // the section's name (Teja, 2 Jan 2027); the page heading on City, a label on Local, whose heading is the place
  const seg = (id, to, label, sub) => (
    <Link to={to} className={at === id ? 'on' : ''} aria-current={at === id ? 'page' : undefined}><b>{label}</b><span>{sub}</span></Link>
  );
  return (
    <>
    <Name className="live-name">Live now and forecast</Name>
    {/* what all of this is, said once under the title (Teja, 2 Jan 2027) */}
    <LiveSource />
    <nav className="live-switch" aria-label="Live view">
      {seg('city', '/live', 'City', 'All of Hyderabad')}
      {seg('place', '/live/here', 'Local', 'Your own area')}
    </nav>
    <FeedNotice />
    </>
  );
}

// shown when a refresh has failed, so old numbers are not read as new
export function FeedNotice() {
  return useFeedTrouble() ? <p className="live-stale" role="status">Some readings could not be refreshed. The numbers shown may be older than usual.</p> : null;
}

// Where all of Live comes from, in one short line: under the title of City and Local, and on the Forecast page.
export function LiveSource() {
  return (
    <p className="live-src">
      From public sources, shown as published. For official warnings, follow IMD.{' '}
      <Link to="/disclaimer">Disclaimer</Link>
    </p>
  );
}
