import { fmt } from '../lib/format.js';
import { TagPill } from './Pills.jsx';

export function OutboundBody({ incId, event, fixHead }) {
  if (event.kind === 'fix') {
    return (
      <>
        <div>
          {event.b} Your number is <b>{incId}</b>.
        </div>
        <div>
          <b>{fixHead}</b>
          {event.steps && event.steps.length > 0 && (
            <ol>
              {event.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          )}
        </div>
        <div
          className="pre"
          style={{
            background: '#FFEFC7',
            color: '#5A3800',
            borderRadius: 8,
            padding: '10px 14px',
          }}
        >
          {event.note}
        </div>
      </>
    );
  }
  if (event.kind === 'ack') {
    return (
      <div>
        {event.b} Your number is <b>{incId}</b>. A technician will look at this and reply to you
        here.
      </div>
    );
  }
  if (event.kind === 'closed') {
    return (
      <>
        <div>{event.b || `We closed ${incId}.`}</div>
        {event.note && (
          <div
            className="pre"
            style={{
              background: '#D7F5E8',
              color: '#084D39',
              borderRadius: 8,
              padding: '10px 14px',
            }}
          >
            <b>Resolution notes:</b> {event.note}
          </div>
        )}
        <div>Reply to this email if the problem comes back and we&apos;ll reopen it.</div>
      </>
    );
  }
  return <div className="pre">{event.b}</div>;
}

const DOT_COLORS = {
  in: '#E5486D',
  chat: '#E5486D',
  sys: '#8FA3AD',
  ai: '#0A1633',
  out: '#FF8200',
  note: '#0A1633',
};

export function EventCard({ incident, event, fixHead }) {
  const firstName = (incident.caller || '').split(' ')[0];
  const color = DOT_COLORS[event.t] || '#8FA3AD';
  const isAdmin = event.who === 'Admin';
  const heading = {
    in: `${event.who}${event.subject ? ' emailed the help desk' : ' replied'}`,
    chat: `Chat with ${event.who}`,
    sys: 'Update',
    ai: 'AI triage note',
    out:
      event.kind === 'tech'
        ? `${event.who} replied to ${firstName}`
        : event.kind === 'closed' && event.who
          ? `${event.who} sent resolution email to ${firstName}`
          : `Reply sent to ${firstName} on the same email thread`,
    note: `${event.who} added a note`,
  }[event.t];

  const isTeal = event.t === 'ai' || event.t === 'note';

  return (
    <article className="ev">
      <i style={{ background: color }} />
      <div style={isTeal ? { background: '#F4F3EF' } : undefined}>
        <div className="row sb">
          <div className="row" style={{ gap: 8 }}>
            <b>{heading}</b>
            {isAdmin && (event.t === 'out' || event.t === 'note') && (
              <span
                className="pill"
                style={{ background: '#0B0D10', color: '#FF8200', fontSize: 12, fontWeight: 700 }}
              >
                {event.t === 'note' ? 'Admin' : 'Admin replied'}
              </span>
            )}
          </div>
          <span className="mute">{fmt(event.at)}</span>
        </div>

        {event.t === 'ai' ? (
          <>
            <div className="row" style={{ gap: 8 }}>
              <TagPill text="Internal only" bg="#fff" />
              <TagPill text={`Quick fix emailed: ${event.sent ? 'yes' : 'no'}`} bg="#fff" />
            </div>
            {event.err ? (
              <div>AI triage was unavailable. The incident stays New for the IT team.</div>
            ) : (
              <>
                <div>{event.sum}</div>
                <div className="row" style={{ gap: '6px 28px' }}>
                  <span>
                    Confidence <b>{Number(event.conf || 0).toFixed(2)}</b>
                  </span>
                  <span>
                    Priority <b>{event.pri}</b>
                  </span>
                  <span>
                    Category <b>{event.cat}</b>
                  </span>
                </div>
              </>
            )}
          </>
        ) : event.t === 'out' ? (
          <OutboundBody incId={incident.id} event={event} fixHead={fixHead} />
        ) : (
          <>
            {event.subject && <div className="mute">Subject: {event.subject}</div>}
            {event.chip && (
              <div>
                <span
                  className="pill"
                  style={{
                    whiteSpace: 'normal',
                    borderRadius: 8,
                    padding: '6px 12px',
                    background: '#DFE9FF',
                    color: '#1C43B8',
                  }}
                >
                  {event.chip}
                </span>
              </div>
            )}
            <div className="pre">{event.b}</div>
          </>
        )}
      </div>
    </article>
  );
}
