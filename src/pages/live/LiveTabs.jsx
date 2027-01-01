import { useState } from 'react';

// The two tabs inside City and inside A place (Teja, 31 Dec 2026): the readings now, and what is coming.
// The tab last opened is kept for this visit, so coming back from an Explore page lands where one left.
const KEY = 'obs-live-tab';
export const TABS = [['now', 'Now'], ['fc', 'Forecast and warning']];   // Now is the main one and opens first (Teja, 31 Dec)

export function useLiveTab() {
  const [tab, set] = useState(() => { try { return sessionStorage.getItem(KEY) === 'fc' ? 'fc' : 'now'; } catch { return 'now'; } });
  const setTab = (t) => { set(t); try { sessionStorage.setItem(KEY, t); } catch { /* private mode */ } };
  return [tab, setTab];
}

export default function LiveTabs({ tab, onTab, children }) {
  return (
    <div className="live-tabs" role="tablist" aria-label="What to show">
      {TABS.map(([id, label]) => (
        <button type="button" key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)}>{label}</button>
      ))}
      {children}
    </div>
  );
}
