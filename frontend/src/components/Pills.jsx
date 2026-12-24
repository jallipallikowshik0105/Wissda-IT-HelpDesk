import { SC } from '../lib/constants.js';

export function StatePill({ text, state }) {
  const key = state || text;
  const colors = SC[key] || SC.Closed;
  return (
    <span className="pill" style={{ background: colors[0], color: colors[1] }}>
      {text}
    </span>
  );
}

export function TagPill({ text, ok = true, bg }) {
  return (
    <span
      className="pill"
      style={{
        borderRadius: 6,
        background: bg || (ok ? '#D2F2EF' : '#FFE3DB'),
        color: ok ? '#07585F' : '#8F2410',
      }}
    >
      {text}
    </span>
  );
}

export function KeyValue({ label, children }) {
  return (
    <div className="kv">
      <span className="mute">{label}</span>
      <span>{children}</span>
    </div>
  );
}

export function LegendItem({ color, label }) {
  return (
    <span>
      <i className="sw" style={{ background: color }} />
      {label}
    </span>
  );
}
