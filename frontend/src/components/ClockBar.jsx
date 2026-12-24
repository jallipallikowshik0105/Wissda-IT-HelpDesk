import { fmtClock } from '../lib/format.js';

const STEPS = [
  [1, '1 hour'],
  [24, '1 day'],
  [48, '2 days'],
];

export function ClockBar({ now, storageMode, busy, onAdvance, onReset }) {
  return (
    <div id="clock" className="row sb" role="region" aria-label="Prototype controls">
      <span>
        <b>Prototype clock</b> {fmtClock(now)}
        {storageMode && (
          <span className="storage-badge">
            DB: {storageMode === 'supabase' ? 'Supabase' : 'In-memory fallback'}
          </span>
        )}
      </span>
      <div className="row" style={{ gap: 8 }}>
        <span>Skip ahead</span>
        {STEPS.map(([hours, label]) => (
          <button
            key={hours}
            type="button"
            className="b y"
            disabled={busy}
            onClick={() => onAdvance(hours)}
          >
            {label}
          </button>
        ))}
        <button type="button" className="b d" disabled={busy} onClick={onReset}>
          Reset prototype
        </button>
      </div>
    </div>
  );
}
