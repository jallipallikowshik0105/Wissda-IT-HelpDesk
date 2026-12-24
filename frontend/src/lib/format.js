export const sum = (arr) => arr.reduce((a, b) => a + b, 0);

export const fmt = (t) =>
  new Date(t).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export const fmtClock = (t) =>
  new Date(t).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export const day = (t) =>
  new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export const dur = (ms) => {
  const m = Math.max(0, Math.round(ms / 6e4));
  const h = Math.floor(m / 60);
  return h >= 48
    ? `${Math.floor(h / 24)} days ${h % 24} h`
    : h
      ? `${h} h ${m % 60} min`
      : `${m} min`;
};

export const hrs = (h) => (h % 24 ? `${h} hours` : `${h / 24}${h === 24 ? ' day' : ' days'}`);

export const isOpen = (x) => x.state !== 'Closed' && x.state !== 'Resolved';

export const isMissed = (x, now) =>
  Boolean(x.miss) || (isOpen(x) && Boolean(x.due) && x.due < now);

export const timerLabel = (x, now) =>
  x.state === 'On hold'
    ? `Closes in ${dur(x.closeAt - now)}`
    : x.how === 'timer'
      ? 'Closed by timer'
      : x.how === 'caller'
        ? 'Caller confirmed'
        : x.left != null
          ? 'Cancelled'
          : 'Not running';

export const noteText = (cfg) => cfg.note.replace(/\{days\}/g, cfg.days);
