import { useState } from 'react';

// The two tabs inside City and inside A place (Teja, 31 Dec 2026): the readings now, and what is coming.
// The tab last opened is kept for this visit, so coming back from an Explore page lands where one left.
const KEY = 'obs-live-tab';
// Now is the main one and opens first (Teja, 31 Dec). They are big tiles like City | Local (Teja, 1 Jan 2027).
export const TABS = [['now', 'Now', 'The latest readings'], ['fc', 'Forecast and warning', 'The next 3 hours and the days ahead']];

export function useLiveTab() {
  const [tab, set] = useState(() => { try { return sessionStorage.getItem(KEY) === 'fc' ? 'fc' : 'now'; } catch { return 'now'; } });
  const setTab = (t) => { set(t); try { sessionStorage.setItem(KEY, t); } catch { /* private mode */ } };
  return [tab, setTab];
}

export default function LiveTabs({ tab, onTab, note, children }) {
  return (
    <div className="live-tabs" role="tablist" aria-label="What to show">
      <div className="live-tabs-seg">
        {TABS.map(([id, label, sub]) => (
          <button type="button" key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)}><b>{label}{note && tab === id && <i className="tab-note m-only" aria-live="polite">{note}</i>}</b><span>{sub}</span></button>
        ))}
      </div>
      {children}
    </div>
  );
}
