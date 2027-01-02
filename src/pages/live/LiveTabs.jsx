import { useEffect, useState } from 'react';

// The two tabs inside City and inside Local: Live (the readings now with IMD's nowcast for the next three hours)
// and Forecast (its grid for the days ahead). Three tabs became two on 1 Jan 2027 (Teja): now and the next
// three hours read as one thing. The tab last opened is kept for this visit, so coming back from an Explore
// page lands where one left.
const KEY = 'obs-live-tab';
export const TABS = [['live', 'Live', ''], ['fc', 'Next 5 days', '']];

export function useLiveTab() {
  // 'd5' is the old name of Forecast; anything else ('now', 'h3') is Live
  const [tab, set] = useState(() => { try { const t = sessionStorage.getItem(KEY); return t === 'fc' || t === 'd5' ? 'fc' : 'live'; } catch { return 'live'; } });
  const setTab = (t) => { set(t); try { sessionStorage.setItem(KEY, t); } catch { /* private mode */ } };
  return [tab, setTab];
}

// phones: a small button above the tab bar, once one has scrolled down, that goes back to the top
function BackToTop() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(window.scrollY > 500);
    f(); window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  if (!on) return null;
  return <button type="button" className="live-totop" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><span aria-hidden="true">↑</span> Top</button>;
}

// `dots`: a warning colour for a tab, so a warning under the tab that is not open is not missed (Teja, 2 Jan 2027)
export default function LiveTabs({ tab, onTab, dots = {}, children }) {
  return (
    <>
      <div className="live-tabs" role="tablist" aria-label="What to show">
        <div className="live-tabs-seg">
          {TABS.map(([id, label, sub]) => (
            <button type="button" key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)}><b>{label}{dots[id] && <i className="ew-dot small live-tabdot" style={{ background: dots[id] }} aria-label="has a warning" />}</b>{sub && <span>{sub}</span>}</button>
          ))}
        </div>
        {children}
      </div>
      <BackToTop />
    </>
  );
}
