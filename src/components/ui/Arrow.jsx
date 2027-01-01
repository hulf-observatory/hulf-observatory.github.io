// The one arrow of the site (Teja, 1 Jan 2027): the thin up-right arrow of the home page's buttons, drawn, never
// the "↗" character, which each font draws differently. It takes the colour and the size of the text around it.
export default function Arrow({ gap = 6 }) {
  return (
    <svg viewBox="0 0 12 12" width="0.8em" height="0.8em" aria-hidden="true" style={{ flex: 'none', marginLeft: gap, verticalAlign: '-0.02em' }}>
      <path d="M3 9 L9 3 M4.5 3 H9 V7.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
