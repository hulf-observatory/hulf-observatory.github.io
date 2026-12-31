import { Link } from 'react-router-dom';

// Live is seen two ways (Teja, 31 Dec 2026): the whole city (/live/) or one place (/live/here/).
// The house segmented toggle, at the top of both pages.
export default function LiveSwitch({ at }) {
  const seg = (id, to, label) => <Link to={to} className={at === id ? 'on' : ''} aria-current={at === id ? 'page' : undefined}>{label}</Link>;
  return (
    <nav className="live-switch" aria-label="Live view">
      {seg('city', '/live', 'City')}
      {seg('place', '/live/here', 'A place')}
    </nav>
  );
}
