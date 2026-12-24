export const TIMEZONE = 'Asia/Kolkata';

export const sum = (arr) => arr.reduce((a, b) => a + b, 0);

export const fmt = (t) =>
  new Date(t).toLocaleString('en-GB', {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

export const fmtClock = (t) =>
  new Date(t).toLocaleString('en-GB', {
    timeZone: TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

export const day = (t) =>
  new Date(t).toLocaleDateString('en-GB', {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'short',
  });

export const startOfTodayIST = (nowMs = Date.now()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return Date.parse(`${get('year')}-${get('month')}-${get('day')}T00:00:00+05:30`);
};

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
