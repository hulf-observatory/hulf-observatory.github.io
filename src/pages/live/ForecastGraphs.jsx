import { useEffect, useRef, useState } from 'react';
import { dayKey, fmtDay, wkDay, rainBand } from '../here/lib';

// The forecast graphs of Live (Teja, 31 Dec 2026): a band or line over the days ahead, and one bar a day for rain.
// Small on the cards, big on /live/forecast/. Drawn at the box's real width so the type keeps its size.

function useWidth() {
  const ref = useRef(null); const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    setW(Math.floor(el.clientWidth));
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const today = () => dayKey(Date.now());
const dayName = (t, short) => (short ? wkDay(t).slice(0, 2) : dayKey(t) === today() ? 'Today' : fmtDay(t));

// the days under a time axis: a faint line at each midnight (India time), the day's name in the middle of each day
function DayAxis({ pts, x, y0, y1, short }) {
  const t0 = pts[0].t; const t1 = pts[pts.length - 1].t;
  return [...new Set(pts.map((p) => dayKey(p.t)))].map((k, i) => {
    const start = +new Date(`${k}T00:00:00+05:30`); const a = Math.max(t0, start); const b = Math.min(t1, start + 86400e3);
    return (
      <g key={k}>
        {i > 0 && <line x1={x(a)} x2={x(a)} y1={y0} y2={y1} stroke="#E5E7EB" />}
        {x(b) - x(a) > (short ? 13 : 52) && <text className="fg-axis" x={(x(a) + x(b)) / 2} y={y1 + 13} textAnchor="middle">{dayName(a, short)}</text>}
      </g>
    );
  });
}

// pts: [{ t, lo, hi }] — a band from lo to hi with the top as a line; one line when lo and hi are the same.
// thresh: a dashed line where a warning level starts.
export function BandGraph({ pts, thresh, threshLabel, big = false, height = 130, colour = '#D3612A', fill = '#FCEBD9', unit = '°', label }) {
  const [ref, w] = useWidth();
  let svg = null;
  if (w > 40 && pts.length > 1) {
    const h = height; const m = big ? { l: 34, r: 10, t: 12, b: 20 } : { l: 2, r: 26, t: 8, b: 16 };
    const vals = pts.flatMap((p) => [p.lo, p.hi]); const lo = Math.floor(Math.min(...vals) - 1); let hi = Math.ceil(Math.max(...vals) + 1);
    if (thresh != null && thresh - hi < 8) hi = Math.max(hi, thresh + 1);         // show the warning line when it is near
    const x = (t) => m.l + ((t - pts[0].t) / (pts[pts.length - 1].t - pts[0].t)) * (w - m.l - m.r);
    const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (h - m.t - m.b);
    const top = pts.map((p) => `${x(p.t).toFixed(1)},${y(p.hi).toFixed(1)}`);
    const bot = pts.map((p) => `${x(p.t).toFixed(1)},${y(p.lo).toFixed(1)}`).reverse();
    const single = pts.every((p) => p.lo === p.hi);
    const step = hi - lo > 60 ? 25 : hi - lo > 30 ? 10 : hi - lo > 12 ? 5 : 2; const ticks = [];   // few enough lines that the numbers never touch
    if (big) for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    const peak = pts.reduce((a, p) => (p.hi > a.hi ? p : a));
    svg = (
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
        {ticks.map((v) => <g key={v}><line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke="#F3F4F6" /><text className="fg-axis" x={m.l - 6} y={y(v) + 4} textAnchor="end">{v}{unit}</text></g>)}
        <DayAxis pts={pts} x={x} y0={m.t} y1={h - m.b} short={!big} />
        {!single && <polygon points={top.concat(bot).join(' ')} fill={fill} />}
        <polyline points={top.join(' ')} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" />
        {thresh != null && thresh <= hi && (
          <>
            <line x1={m.l} x2={w - m.r} y1={y(thresh)} y2={y(thresh)} stroke="#111827" strokeWidth="1.2" strokeDasharray="4 3" />
            {big ? <text className="fg-axis b" x={w - m.r} y={y(thresh) - 5} textAnchor="end">{threshLabel}</text>
              : <text className="fg-axis b" x={w - m.r + 3} y={y(thresh) + 4}>{thresh}{unit}</text>}
          </>
        )}
        {!big && <circle cx={x(peak.t)} cy={y(peak.hi)} r="3" fill={colour} />}
        <line x1={m.l} x2={w - m.r} y1={h - m.b} y2={h - m.b} stroke="#D1D5DB" />
      </svg>
    );
  }
  return <div className="fg" ref={ref} style={{ minHeight: height }}>{svg}</div>;
}

// days: [{ t, v }] — one bar a day, mm, coloured by IMD's rain class from moderate up. The scale is at least 10 mm, so
// tenths of a millimetre don't fill the graph.
export function DayBars({ days, big = false, height = 130, label }) {
  const [ref, w] = useWidth();
  let svg = null;
  if (w > 40 && days.length) {
    const h = height; const m = big ? { l: 34, r: 10, t: 18, b: 20 } : { l: 2, r: 2, t: 16, b: 16 };
    const top = Math.max(10, ...days.map((d) => d.v)); const max = top * 1.1; const bw = (w - m.l - m.r) / days.length;
    const y = (v) => m.t + (1 - v / max) * (h - m.t - m.b);
    svg = (
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
        {big && [0, top / 2, top].map((v) => <g key={v}><line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke="#F3F4F6" /><text className="fg-axis" x={m.l - 6} y={y(v) + 4} textAnchor="end">{Math.round(v)}</text></g>)}
        {days.map((d, i) => {
          const wet = d.v > 0.05; const x0 = m.l + i * bw + bw * 0.18; const bh = wet ? Math.max(2, h - m.b - y(d.v)) : 0; const cx = x0 + bw * 0.32;
          return (
            <g key={d.t}>
              {wet && <rect x={x0} y={h - m.b - bh} width={bw * 0.64} height={bh} fill={d.v <= 15.5 ? '#7FA6CE' : rainBand(d.v)[2]} />}
              <text className={`fg-axis${wet ? ' b' : ''}`} x={cx} y={h - m.b - bh - 4} textAnchor="middle">{!wet ? '0' : d.v < 10 ? d.v.toFixed(1) : Math.round(d.v)}</text>
              <text className="fg-axis" x={cx} y={h - m.b + 13} textAnchor="middle">{dayName(d.t, !big)}</text>
            </g>
          );
        })}
        <line x1={m.l} x2={w - m.r} y1={h - m.b} y2={h - m.b} stroke="#D1D5DB" />
      </svg>
    );
  }
  return <div className="fg" ref={ref} style={{ minHeight: height }}>{svg}</div>;
}
