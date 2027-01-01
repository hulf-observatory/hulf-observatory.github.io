import { useState } from 'react';

// The two tabs inside City and inside A place (Teja, 31 Dec 2026): the readings now, and what is coming.
// The tab last opened is kept for this visit, so coming back from an Explore page lands where one left.
const KEY = 'obs-live-tab';
// Now is the main one and opens first (Teja, 31 Dec). They are big tiles like City | Local (Teja, 1 Jan 2027).
// Three since 1 Jan 2027 (Teja): the forecast split into IMD's nowcast and its five-day grid.
export const TABS = [['now', 'Now', 'The latest readings'], ['h3', 'Next 3 hours', 'IMD’s warnings'], ['d5', 'Next 5 days', 'IMD’s forecast']];

export function useLiveTab() {
  const [tab, set] = useState(() => { try { const t = sessionStorage.getItem(KEY); return t === 'h3' || t === 'd5' ? t : t === 'fc' ? 'h3' : 'now'; } catch { return 'now'; } });
  const setTab = (t) => { set(t); try { sessionStorage.setItem(KEY, t); } catch { /* private mode */ } };
  return [tab, setTab];
}

export default function LiveTabs({ tab, onTab, children }) {
  return (
    <div className="live-tabs" role="tablist" aria-label="What to show">
      <div className="live-tabs-seg">
        {TABS.map(([id, label, sub]) => (
          <button type="button" key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)}><b>{label}</b><span>{sub}</span></button>
        ))}
      </div>
      {children}
    </div>
  );
}
