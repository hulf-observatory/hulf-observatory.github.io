import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';
import { MAPS_URL, DATA_URL, TOOLS_URL, STORIES_URL, CONTRIBUTE_URL } from '../../lib/links';

// Slim header shared by the Observatory's pages (visual standard, 24 Oct 2026): a white bar with a hairline
// under it. On the home page Live, Layers, Tools, Stories and Contribute are the big buttons, so the bar lists only Data access and
// About; Live is a big button there too, so it leaves the bar. Elsewhere "Live" carries a pulsing dot and stays in the bar
// on phones when the rest fold into the menu.
export default function AppHeader() {
  // routes are also served as /about/ etc. (a file per route, so they answer 200); compare without the slash
  const pathname = useLocation().pathname.replace(/(.)\/$/, '$1');
  const isHome = pathname === '/';
  const [open, setOpen] = useState(false);
  const burgerRef = useRef(null);
  const menuRef = useRef(null);

  // the menu is a one-shot: it closes when the route changes, on Escape (focus goes back
  // to the burger) and on any pointer down outside the burger and the menu card
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); burgerRef.current?.focus(); } };
    const onDown = (e) => {
      if (burgerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [open]);

  const links = (
    <>
      {!isHome && <Link to="/live" className="obs-live" aria-current={pathname.startsWith('/live') ? 'page' : undefined}>
        <i className="obs-live-dot" aria-hidden="true" />Live
      </Link>}
      {!isHome && <a href={MAPS_URL + '/'} rel="noopener">Layers</a>}
      {!isHome && <span className="obs-tools">
        <a href={TOOLS_URL} rel="noopener">Tools</a>
        <span className="obs-sub">
          <a href="/lakes/">Lake Atlas</a>
          <a href="/access/">Accessibility Atlas</a>
          <a href="/timeline/">City Timeline</a>
        </span>
      </span>}
      {!isHome && <a href={STORIES_URL} rel="noopener">Stories</a>}
      {!isHome && <a href={CONTRIBUTE_URL} rel="noopener">Contribute</a>}
      <a href={DATA_URL} rel="noopener">Data access</a>
      <Link to="/about" aria-current={pathname === '/about' ? 'page' : undefined}>About</Link>
    </>
  );

  return (
    <header className={`obs-header${isHome ? ' is-home' : ''}`}>
      <Link to="/" className="obs-brand" aria-label="Hyderabad Urban Observatory, home">
        <span className="obs-logo"><Logo /></span><span className="obs-word">Hyderabad Urban Observatory</span>
      </Link>
      <nav className="obs-nav" aria-label="Observatory">{links}</nav>
      {!isHome && <Link to="/live" className="obs-live obs-live-bar" aria-current={pathname.startsWith('/live') ? 'page' : undefined}>
        <i className="obs-live-dot" aria-hidden="true" />Live
      </Link>}
      <button type="button" ref={burgerRef} className="obs-burger" aria-label="Menu" aria-expanded={open}
        aria-controls="obs-menu" onClick={() => setOpen((o) => !o)}><span /></button>
      {open && <nav className="obs-menu" id="obs-menu" ref={menuRef} aria-label="Observatory">
        {links}
        {/* the home page has no footer on a phone, so its two links sit in the menu there (Teja, 2 Jan 2027) */}
        {isHome && <Link to="/disclaimer">Disclaimer</Link>}
        {isHome && <a href="mailto:hulf.observatory@gmail.com">Feedback: hulf.observatory@gmail.com</a>}
      </nav>}
    </header>
  );
}
