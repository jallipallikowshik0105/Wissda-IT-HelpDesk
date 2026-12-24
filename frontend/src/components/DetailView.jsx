import { useRef, useState } from 'react';
import { H, PRI, STATES, TAX } from '../lib/constants.js';
import { dur, fmt, hrs, isMissed, isOpen, timerLabel } from '../lib/format.js';
import { EventCard } from './EventCard.jsx';
import { KeyValue, StatePill, TagPill } from './Pills.jsx';

export function DetailView({
  state,
  incidentId,
  ui,
  busy,
  onUiChange,
  onNavigate,
  onSetState,
  onUpdateIncident,
  onPostMessage,
}) {
  const draftRef = useRef(null);
  const [evFilter, setEvFilter] = useState('All');
  const x = state.incs.find((item) => item.id === incidentId);

  if (!x) {
    return (
      <div className="wrap">
        <div className="card st">
          <h1>Incident not found</h1>
          <p className="mute">It may have been reset.</p>
          <div>
            <button type="button" className="b p" onClick={() => onNavigate('queue')}>
              Back to incidents
            </button>
          </div>
        </div>
      </div>
    );
  }

  const allEvents = x.ev || [];
  const events = allEvents.filter((ev) => {
    if (evFilter === 'All') return true;
    if (evFilter === 'msgs') return ev.t === 'in' || ev.t === 'out' || ev.t === 'chat';
    if (evFilter === 'ai') return ev.t === 'ai';
    if (evFilter === 'sys') return ev.t === 'sys';
    if (evFilter === 'note') return ev.t === 'note';
    return true;
  });
  const stepIndex = STATES.indexOf(x.state);
  const isReply = ui.mode === 'reply';
  const slaMs = state.cfg.sla[x.pri] * H;
  const onHold = x.state === 'On hold';
  const left = onHold
    ? x.remain ?? (x.due != null ? x.due - state.now : null)
    : x.due != null
      ? x.due - state.now
      : null;
  const missed = isMissed(x, state.now);
  const fixEvent = events.find((e) => e.kind === 'fix');

  const switchMode = (mode) => {
    onUiChange({ mode });
    setTimeout(() => draftRef.current?.focus(), 0);
  };

  const handlePost = (e) => {
    e.preventDefault();
    if (busy) return;
    onPostMessage(x.id, ui.mode, ui.draft);
  };

  return (
    <>
      <section style={{ background: 'var(--deep)', color: '#fff' }}>
        <div className="wrap" style={{ paddingBlock: '18px 26px', gap: 18 }}>
          <div className="row sb">
            <div>
              <button
                type="button"
                className="ln"
                style={{ color: 'var(--sun)' }}
                onClick={() => onNavigate('queue')}
              >
                Back to incidents
              </button>
              <h1>{x.subj}</h1>
              <p style={{ color: '#D3E8E8', fontSize: 17 }}>
                {x.id}, opened by {x.caller}
              </p>
            </div>
            <div className="row">
              <button type="button" className="b d" onClick={() => switchMode('reply')}>
                Reply
              </button>
              <button type="button" className="b d" onClick={() => switchMode('note')}>
                Internal note
              </button>
              {isOpen(x) ? (
                <button
                  type="button"
                  className="b y"
                  disabled={busy}
                  onClick={() => onSetState(x.id, 'Resolved')}
                >
                  Resolve
                </button>
              ) : (
                <button
                  type="button"
                  className="b d"
                  disabled={busy}
                  onClick={() => onSetState(x.id, 'In progress')}
                >
                  Reopen
                </button>
              )}
              {x.state !== 'Closed' && (
                <button
                  type="button"
                  className="b d"
                  disabled={busy}
                  onClick={() => onSetState(x.id, 'Closed')}
                >
                  Close
                </button>
              )}
            </div>
          </div>

          <ol className="step" aria-label="State">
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
            <h1 style={{ fontSize: 25 }}>Full history</h1>
            <span className="mute">
              {events.length} of {allEvents.length} entries · IST (Asia/Kolkata)
            </span>
          </div>
          <div className="row tabs" style={{ gap: 6 }}>
            {[
              ['All', 'All'],
              ['msgs', 'Emails / Chat'],
              ['ai', 'AI notes'],
              ['sys', 'Updates'],
              ['note', 'Internal notes'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={evFilter === k}
                onClick={() => setEvFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>

          {events.map((ev, idx) => (
            <EventCard
              key={idx}
              incident={x}
              event={ev}
              fixHead={state.cfg.head}
            />
          ))}

          <form
            onSubmit={handlePost}
            className="st"
            style={{
              marginLeft: 29,
              border: '2px solid var(--ink)',
              borderRadius: 14,
              padding: '16px 20px',
              background: isReply ? '#fff' : '#D2F2EF',
            }}
          >
            <div className="row tabs" style={{ gap: 6 }}>
              <button
                type="button"
                aria-pressed={isReply}
                onClick={() => switchMode('reply')}
              >
                Public reply (emails caller)
              </button>
              <button
                type="button"
                aria-pressed={!isReply}
                onClick={() => switchMode('note')}
              >
                Internal work note
              </button>
            </div>
            <textarea
              ref={draftRef}
              rows={4}
              aria-label="Message"
              value={ui.draft}
              onChange={(e) => onUiChange({ draft: e.target.value })}
              placeholder={
                isReply
                  ? `Write to ${x.caller.split(' ')[0]}`
                  : 'Write a note for the IT team'
              }
            />
            <div className="row sb">
              <span>
                {isReply
                  ? 'The caller gets this by email on the same thread.'
                  : 'Only the IT team can see this.'}
              </span>
              <button type="submit" className="b p" disabled={busy}>
                {isReply ? 'Send reply' : 'Save note'}
              </button>
            </div>
          </form>
        </div>

        <aside className="st" style={{ gap: 16 }}>
          <section className="card st" style={{ background: '#FFEFC7', gap: 9 }}>
            <h2>Auto-close timer</h2>
            <div className="big" style={{ fontSize: 29 }}>
              {onHold ? `${dur(x.closeAt - state.now)} left` : timerLabel(x, state.now)}
            </div>
            {onHold ? (
              <div className="track" style={{ background: '#fff' }}>
                <i
                  style={{
                    background: '#F2A600',
                    width: `${Math.min(100, ((state.now - x.sent) / (x.closeAt - x.sent)) * 100)}%`,
                  }}
                />
              </div>
            ) : x.left != null ? (
              <div>The caller replied with {dur(x.left)} left.</div>
            ) : null}
            <KeyValue label="Quick fix sent">
              {fixEvent ? fmt(fixEvent.at) : 'Not sent'}
            </KeyValue>
            <KeyValue label="Hold reason">{onHold ? 'Awaiting Caller' : 'None'}</KeyValue>
          </section>

          <section className="card st" style={{ gap: 9 }}>
            <h2>SLA</h2>
            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: missed ? '#B02E18' : 'inherit',
              }}
            >
              {missed
                ? isOpen(x) && left != null && left < 0
                  ? `Missed by ${dur(-left)}`
                  : 'Target missed'
                : isOpen(x)
                  ? `${dur(left)} left`
                  : 'Met the target'}
            </div>
            {isOpen(x) && left != null && (
              <div className="track">
                <i
                  style={{
                    width: `${Math.max(0, Math.min(100, (1 - left / slaMs) * 100))}%`,
                    background: missed ? '#C93A22' : undefined,
                  }}
                />
              </div>
            )}
            <span className="mute">
              Target is {hrs(state.cfg.sla[x.pri])} for {x.pri}.
              {onHold && x.remain != null ? ' The clock is paused while on hold.' : ''}
            </span>
          </section>

          <section className="card st">
            <h2>Details</h2>
            <KeyValue label="State">
              <StatePill text={x.state} />
            </KeyValue>
            <KeyValue label="Caller">{x.caller}</KeyValue>
            <KeyValue label="Channel">{x.ch}</KeyValue>
            <KeyValue label="AI processed">
              {x.err ? <TagPill text="Failed" ok={false} /> : <TagPill text="True" ok />}
            </KeyValue>

            <label className="f">
              <b>Priority</b>
              <select
                value={x.pri}
                disabled={busy}
                onChange={(e) => onUpdateIncident(x.id, { pri: e.target.value })}
              >
                {PRI.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="f">
              <b>Assigned to</b>
              <select
                value={x.tech || ''}
                disabled={busy}
                onChange={(e) => onUpdateIncident(x.id, { tech: e.target.value })}
              >
                <option value="">Nobody yet</option>
                {Object.keys(state.cfg.techs).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            {x.rand && (
              <div>
                <StatePill text="Randomly auto-assigned" state="In progress" />
              </div>
            )}

            <label className="f">
              <b>Category</b>
              <select
                value={x.cat}
                disabled={busy}
                onChange={(e) => onUpdateIncident(x.id, { cat: e.target.value })}
              >
                {!x.cat && <option value="">Not set</option>}
                {Object.keys(TAX).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="f">
              <b>Subcategory</b>
              <select
                value={x.sub}
                disabled={busy}
                onChange={(e) => onUpdateIncident(x.id, { sub: e.target.value })}
              >
                {(TAX[x.cat] || ['']).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub || 'Not set'}
                  </option>
                ))}
              </select>
            </label>
          </section>
        </aside>
      </div>
    </>
  );
}
