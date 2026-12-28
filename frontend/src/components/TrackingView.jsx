import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { STATES } from '../lib/constants.js';
import { dur, fmt } from '../lib/format.js';
import { EventCard } from './EventCard.jsx';
import { KeyValue, StatePill } from './Pills.jsx';

export function TrackingView({ ticketId, token }) {
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setError('');
      setRefreshing(true);
      const res = await api.publicTrack(ticketId, token);
      setTicket(res);
    } catch (err) {
      if (!silent) setError(err?.message || 'Unable to load ticket status.');
    } finally {
      setRefreshing(false);
    }
  }, [ticketId, token]);

  useEffect(() => {
    load(false);
    const id = setInterval(() => {
      if (!document.hidden) load(true);
    }, 20_000);
    return () => clearInterval(id);
  }, [load]);

  const stepIndex = ticket ? STATES.indexOf(ticket.state) : -1;
  const onHold = ticket?.state === 'On hold' && ticket?.closeAt;
  const lastResolution = ticket?.events
    ? [...ticket.events].reverse().find((e) => e.t === 'out' && e.kind === 'closed' && e.note)
    : null;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header>
        <div className="brand-btn" style={{ cursor: 'default' }}>
          <img src="/wissda-logo.png" alt="Wissda" className="brand-logo" />
        </div>
        <div style={{ flex: 1, color: '#D3E8E8', fontWeight: 600 }}>
          Ticket Status Tracker <span className="storage-badge">View only</span>
        </div>
        {ticket && (
          <button
            type="button"
            className="b d"
            style={{ minHeight: 36, padding: '4px 12px', fontSize: 14 }}
            disabled={refreshing}
            onClick={() => load(true)}
          >
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        )}
      </header>

      <main style={{ flex: 1 }}>
        {error ? (
          <div className="wrap">
            <section className="card st" style={{ background: '#FFE3DB', color: '#8F2410' }}>
              <h1>Cannot open ticket link</h1>
              <p>{error}</p>
              <p className="mute">
                Please open the latest link directly from your Wissda IT Help Desk email.
              </p>
            </section>
          </div>
        ) : !ticket ? (
          <div className="wrap">
            <section className="card">
              <p className="mute">Loading ticket status...</p>
            </section>
          </div>
        ) : (
          <>
            <section style={{ background: 'var(--deep)', color: '#fff' }}>
              <div className="wrap" style={{ paddingBlock: '22px 28px', gap: 18 }}>
                <div className="row sb">
                  <div>
                    <div className="row" style={{ gap: 10, marginBottom: 6 }}>
                      <span style={{ color: 'var(--sun)', fontWeight: 700, fontSize: 17 }}>
                        {ticket.id}
                      </span>
                      <StatePill text={ticket.state} />
                    </div>
                    <h1>{ticket.subj}</h1>
                    <p style={{ color: '#D3E8E8', fontSize: 16, marginTop: 4 }}>
                      Opened by {ticket.caller} · {fmt(ticket.created)} IST
                    </p>
                  </div>
                </div>
                <ol className="step" aria-label="Ticket progress">
                  {STATES.map((s, j) => (
                    <li
                      key={s}
                      className={j === stepIndex ? 'nw' : j < stepIndex ? 'dn' : ''}
                      aria-current={j === stepIndex ? 'step' : undefined}
                    >
                      {s}
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            <div className="wrap det">
              <div className="st" style={{ gap: 16 }}>
                <div className="row sb">
                  <h2 style={{ fontSize: 22 }}>Updates</h2>
                  <span className="mute">
                    {ticket.events.length} message{ticket.events.length === 1 ? '' : 's'} · IST (Asia/Kolkata)
                  </span>
                </div>
                {ticket.events.map((ev, idx) => (
                  <EventCard
                    key={idx}
                    incident={ticket}
                    event={ev}
                    fixHead={ticket.fixHead}
                  />
                ))}
                <p className="mute" style={{ marginLeft: 29, fontSize: 14 }}>
                  This is a view-only status page. To follow up or share more details, reply
                  directly to the email thread in Outlook.
                </p>
              </div>

              <aside className="st" style={{ gap: 16 }}>
                {lastResolution && (
                  <section
                    className="card st"
                    style={{ background: '#D7F5E8', color: '#084D39', gap: 8 }}
                  >
                    <h2>Resolution notes</h2>
                    <div className="pre" style={{ fontSize: 15 }}>
                      {lastResolution.note}
                    </div>
                  </section>
                )}

                {onHold && (
                  <section className="card st" style={{ background: '#FFEFC7', gap: 8 }}>
                    <h2>Waiting for your reply</h2>
                    <div className="big" style={{ fontSize: 26 }}>
                      {dur(ticket.closeAt - Date.now())} left
                    </div>
                    <p className="mute" style={{ color: '#5A3800' }}>
                      If the quick fix solved it, no action is needed. We&apos;ll close the
                      ticket automatically after {ticket.days} days.
                    </p>
                  </section>
                )}

                <section className="card st">
                  <h2>Ticket summary</h2>
                  <KeyValue label="Ticket">{ticket.id}</KeyValue>
                  <KeyValue label="Status">
                    <StatePill text={ticket.state} />
                  </KeyValue>
                  <KeyValue label="Assigned to">
                    {ticket.tech || 'Help desk team'}
                  </KeyValue>
                  <KeyValue label="Channel">{ticket.ch}</KeyValue>
                  <KeyValue label="Last updated">{fmt(ticket.updated)} IST</KeyValue>
                </section>
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
