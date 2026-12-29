import { useEffect, useRef, useState } from 'react';
import { BL, D, GR, OR, PRI, QUICK_TOPICS, SC, STATES, TAX } from '../lib/constants.js';
import { day, dur, hrs, isMissed, isOpen, startOfTodayIST, sum } from '../lib/format.js';
import { LegendItem } from './Pills.jsx';

export function HomeView({
  state,
  ui,
  mailbox,
  busy,
  showDashboard = true,
  onUiChange,
  onOpenIncident,
  onOpenTab,
  onFind,
  onChatAsk,
  onChatYes,
  onChatNo,
  onChatCreate,
  onChatReset,
}) {
  const [question, setQuestion] = useState('');
  const [draftSubj, setDraftSubj] = useState(state.chat.q || '');
  const msgsRef = useRef(null);

  useEffect(() => {
    setDraftSubj(state.chat.q || '');
  }, [state.chat.q, state.chat.step]);

  useEffect(() => {
    if (msgsRef.current) {
      msgsRef.current.scrollTop = msgsRef.current.scrollHeight;
    }
  }, [state.chat.msgs.length, state.chat.step]);

  const [dashCat, setDashCat] = useState('All');
  const [dashState, setDashState] = useState('All');

  const since =
    ui.range === '1'
      ? startOfTodayIST(state.now)
      : state.now - Number(ui.range) * D;

  const filtered = state.incs.filter(
    (x) =>
      x.created >= since &&
      (ui.ch === 'All' || x.ch === ui.ch) &&
      (dashCat === 'All' || (dashCat === '__none__' ? !x.cat : x.cat === dashCat)) &&
      (dashState === 'All' || x.state === dashState)
  );
  const totalDenom = filtered.length || 1;
  const solved = filtered.filter((x) => !isOpen(x));
  const aiSolved = solved.filter((x) => x.by === 'AI');
  const missedCount = filtered.filter((x) => isMissed(x, state.now)).length;
  const countState = (s) => filtered.filter((x) => x.state === s).length;
  const avgResp = filtered.length
    ? Math.round(sum(filtered.map((x) => x.resp || 0)) / filtered.length / 1e3)
    : 0;

  const cats = Object.keys(TAX)
    .map((k) => [
      k,
      filtered.filter((x) => x.cat === k).length,
      solved.filter((x) => x.cat === k).length,
    ])
    .sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...cats.map((x) => x[1]));
  const uncategorised = filtered.filter((x) => !x.cat).length;

  const weeks = [];
  for (let t = +new Date(2026, 11, 1); t <= state.now; t += 7 * D) {
    const list = solved.filter((x) => x.solved >= t && x.solved < t + 7 * D);
    weeks.push([
      t,
      Math.min(t + 6 * D, state.now),
      list.filter((x) => x.by === 'AI').length,
      list.filter((x) => x.by !== 'AI').length,
    ]);
  }
  const recentWeeks = weeks.slice(-5);
  const maxWeek = Math.max(1, ...recentWeeks.flatMap((w) => [w[2], w[3]]));

  const techs = Object.keys(state.cfg.techs)
    .map((t) => [
      t,
      filtered.filter((x) => x.tech === t && isOpen(x)).length,
      solved.filter((x) => x.by === t).length,
    ])
    .sort((a, b) => b[1] + b[2] - (a[1] + a[2]));
  const maxTech = Math.max(1, ...techs.map((t) => t[1] + t[2]));

  const newIncs = state.incs
    .filter((x) => x.state === 'New')
    .sort((a, b) => b.created - a.created);

  const c = state.chat;

  const handleChatSubmit = (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    setQuestion('');
    onChatAsk({ q: trimmed });
  };

  return (
    <>
      <section
        className="hero"
        style={showDashboard ? undefined : { minHeight: 'calc(100vh - 68px)', display: 'grid', alignItems: 'center' }}
      >
        <div>
          <div className="st" style={{ gap: 18 }}>
            <h1>What&apos;s not working today?</h1>
            <p>
              Ask in the chat and get a fix straight away. If it doesn&apos;t help, turn the same
              chat into an incident without typing it all again.
            </p>
            <div className="row" style={{ gap: 8 }}>
              {QUICK_TOPICS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className="chip"
                  disabled={busy}
                  onClick={() => onChatAsk({ topic: k })}
                >
                  {label}
                </button>
              ))}
            </div>
            <p>
              Prefer email? Send a message to{' '}
              <b style={{ color: '#FF9E33' }}>
                {mailbox || 'the IT help desk mailbox'}
              </b>{' '}
              and we&apos;ll reply with an incident number and troubleshooting steps.
            </p>
          </div>

          <div className="chat">
            <div className="top row sb">
              <h2>Ask the AI help desk</h2>
              <button
                type="button"
                className="ln"
                style={{ color: 'var(--ink)', minHeight: 40 }}
                disabled={busy}
                onClick={onChatReset}
              >
                Start over
              </button>
            </div>
            <div className="msgs" ref={msgsRef} aria-live="polite">
              {c.msgs.map((m, idx) => (
                <div key={idx} className={`m${m.u ? ' u' : ''}`}>
                  {m.t}
                </div>
              ))}
              {c.step === 'ask' && (
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="b g" disabled={busy} onClick={onChatYes}>
                    That fixed it
                  </button>
                  <button type="button" className="b o" disabled={busy} onClick={onChatNo}>
                    Still not working
                  </button>
                </div>
              )}
              {c.step === 'draft' && (
                <div
                  style={{ border: '2px solid #F0563D', borderRadius: 14, padding: 16 }}
                  className="st"
                >
                  <b>Create an incident from this chat</b>
                  <label className="f">
                    Short description
                    <input
                      value={draftSubj}
                      onChange={(e) => setDraftSubj(e.target.value)}
                    />
                  </label>
                  <span className="mute">
                    The IT team will see the whole chat, so you won&apos;t need to repeat anything.
                  </span>
                  <div>
                    <button
                      type="button"
                      className="b r"
                      disabled={busy}
                      onClick={() => onChatCreate(draftSubj)}
                    >
                      Create incident
                    </button>
                  </div>
                </div>
              )}
              {c.step === 'done' && (
                <div
                  style={{
                    background: '#D7F5E8',
                    color: '#084D39',
                    borderRadius: 14,
                    padding: '14px 16px',
                  }}
                >
                  <b>{c.id} created.</b> {c.after}{' '}
                  <button
                    type="button"
                    className="ln"
                    style={{ color: '#084D39' }}
                    onClick={() => onOpenIncident(c.id)}
                  >
                    Open the incident
                  </button>
                </div>
              )}
            </div>
            <form
              onSubmit={handleChatSubmit}
              className="row"
              style={{ borderTop: '1px solid var(--line)', padding: '14px 20px', flexWrap: 'nowrap' }}
            >
              <label style={{ flex: 1 }}>
                <span className="sr">Your question</span>
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Describe the problem"
                  autoComplete="off"
                />
              </label>
              <button type="submit" className="b p" disabled={busy}>
                Send
              </button>
            </form>
          </div>
        </div>
      </section>

      {showDashboard && (
      <div className="wrap">
        <div className="row sb">
          <div>
            <h1>How support is doing</h1>
            <p className="mute">Sample data. It updates as you use the application.</p>
          </div>
          <div className="row">
            <label className="row" style={{ gap: 8, flexWrap: 'nowrap', fontWeight: 600 }}>
              Created
              <select
                value={ui.range}
                onChange={(e) => onUiChange({ range: e.target.value })}
              >
                <option value="1">Today (IST)</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </label>
            <label className="row" style={{ gap: 8, flexWrap: 'nowrap', fontWeight: 600 }}>
              Channel
              <select value={ui.ch} onChange={(e) => onUiChange({ ch: e.target.value })}>
                <option value="All">Email and chat</option>
                <option value="Email">Email</option>
                <option value="Chat">Chat</option>
              </select>
            </label>
            <label className="row" style={{ gap: 8, flexWrap: 'nowrap', fontWeight: 600 }}>
              Category
              <select value={dashCat} onChange={(e) => setDashCat(e.target.value)}>
                <option value="All">All categories</option>
                {Object.keys(TAX).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__none__">Not set</option>
              </select>
            </label>
            <label className="row" style={{ gap: 8, flexWrap: 'nowrap', fontWeight: 600 }}>
              State
              <select value={dashState} onChange={(e) => setDashState(e.target.value)}>
                <option value="All">All states</option>
                {STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            {(ui.range !== '30' || ui.ch !== 'All' || dashCat !== 'All' || dashState !== 'All') && (
              <button
                type="button"
                className="b"
                onClick={() => {
                  onUiChange({ range: '30', ch: 'All' });
                  setDashCat('All');
                  setDashState('All');
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="k">
          <button
            type="button"
            onClick={() => onOpenTab('All', false)}
            style={{ background: '#0A1633', color: '#FFFFFF' }}
          >
            <b>Total incidents</b>
            <div className="big">{filtered.length}</div>
            {filtered.filter((x) => x.ch === 'Email').length} email,{' '}
            {filtered.filter((x) => x.ch === 'Chat').length} chat
          </button>
          <div style={{ background: '#FFF3E6', color: '#7A3E00', border: '1px solid #F7DEC2' }}>
            <b>Solved by AI</b>
            <div className="big">{Math.round((aiSolved.length / totalDenom) * 100)}%</div>
            {aiSolved.length} with no technician
          </div>
          <div style={{ background: '#E7F5EE', color: '#0E4C34', border: '1px solid #C9E8D8' }}>
            <b>Within SLA</b>
            <div className="big">
              {Math.round(((filtered.length - missedCount) / totalDenom) * 100)}%
            </div>
            {missedCount} missed the target
          </div>
          <button
            type="button"
            onClick={() => onOpenTab('On hold', false)}
            style={{ background: '#F5F5F0', color: '#111318', border: '1px solid var(--line)' }}
          >
            <b>On hold, {state.cfg.days}-day timer</b>
            <div className="big">{countState('On hold')}</div>
            Waiting for the caller
          </button>
          <button
            type="button"
            onClick={() => onOpenTab('In progress', false)}
            style={{ background: '#EEF2F8', color: '#0A1633', border: '1px solid #D5DEEB' }}
          >
            <b>In progress</b>
            <div className="big">{countState('In progress')}</div>
            Reopened or escalated
          </button>
          <div style={{ background: '#FFFFFF', border: '1px solid var(--line)' }}>
            <b>First response</b>
            <div className="big">
              {Math.floor(avgResp / 60)}m {avgResp % 60}s
            </div>
            Average
          </div>
        </div>

        <div className="cols">
          <section className="card st">
            <div className="row sb">
              <h2>Incidents created and solved, by category</h2>
              <div className="row">
                <LegendItem color={BL} label="Created" />
                <LegendItem color={GR} label="Solved" />
              </div>
            </div>
            {cats.map(([k, a, b]) => (
              <div
                key={k}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '128px 1fr',
                  gap: 12,
                  alignItems: 'center',
                }}
              >
                <button type="button" className="ln" onClick={() => onFind(k)}>
                  {k}
                </button>
                <div>
                  <div className="bar">
                    <i style={{ width: `${(a / maxCat) * 88}%`, background: BL }} />
                    {a}
                  </div>
                  <div className="bar" style={{ marginTop: 2 }}>
                    <i style={{ width: `${(b / maxCat) * 88}%`, background: GR }} />
                    {b}
                  </div>
                </div>
              </div>
            ))}
            {uncategorised > 0 && (
              <p className="mute">
                {uncategorised} not categorised yet because the AI was unavailable.
              </p>
            )}
          </section>

          <section className="card st">
            <h2>Where incidents are now</h2>
            <div
              style={{
                display: 'flex',
                gap: 2,
                height: 36,
                borderRadius: 6,
                overflow: 'hidden',
              }}
              aria-hidden="true"
            >
              {STATES.map((s) => (
                <i
                  key={s}
                  style={{ flex: countState(s), background: SC[s][2] }}
                />
              ))}
            </div>
            <table>
              <tbody>
                {STATES.map((s) => (
                  <tr key={s}>
                    <td style={{ paddingLeft: 0 }}>
                      <i className="sw" style={{ background: SC[s][2] }} />
                      <button
                        type="button"
                        className="ln"
                        onClick={() => onOpenTab(s, false)}
                      >
                        {s}
                      </button>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <b>{countState(s)}</b>
                    </td>
                    <td className="mute" style={{ textAlign: 'right', paddingRight: 0 }}>
                      {Math.round((countState(s) / totalDenom) * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <div className="cols">
          <section className="card st">
            <div className="row sb">
              <h2>Who solved them, week by week</h2>
              <div className="row">
                <LegendItem color={GR} label="AI quick fix" />
                <LegendItem color={OR} label="Technician" />
              </div>
            </div>
            <div className="wk">
              {recentWeeks.map(([a, b, x, y]) => (
                <div key={a}>
                  <div className="pr">
                    <span>
                      {x}
                      <i style={{ height: `${(x / maxWeek) * 140}px`, background: GR }} />
                    </span>
                    <span>
                      {y}
                      <i style={{ height: `${(y / maxWeek) * 140}px`, background: OR }} />
                    </span>
                  </div>
                  <div className="mute">
                    {day(a)}
                    {day(a) === day(b) ? '' : ` to ${day(b)}`}
                  </div>
                </div>
              ))}
            </div>
            <p className="mute">
              Of the {aiSolved.length} AI fixes,{' '}
              {aiSolved.filter((x) => x.how === 'caller').length} were confirmed by the caller
              and {aiSolved.filter((x) => x.how === 'timer').length} closed with no reply.
              Another {state.chatSolved} questions were solved in chat without an incident.
            </p>
          </section>

          <section className="card st">
            <h2>SLA by priority</h2>
            {PRI.map((p) => {
              const list = filtered.filter((x) => x.pri === p);
              const met = list.filter((x) => !isMissed(x, state.now)).length;
              const pct = list.length ? Math.round((met / list.length) * 100) : 100;
              return (
                <div key={p}>
                  <div className="row sb">
                    <span>
                      <b>{p}</b> <span className="mute">{hrs(state.cfg.sla[p])}</span>
                    </span>
                    <span>
                      <b>{list.length ? `${pct}%` : 'None'}</b>{' '}
                      <span className="mute">
                        {met} of {list.length}
                      </span>
                    </span>
                  </div>
                  <div className="track" style={{ marginTop: 6 }}>
                    <i style={{ width: `${list.length ? pct : 0}%` }} />
                  </div>
                </div>
              );
            })}
          </section>
        </div>

        <div className="cols">
          <section className="card st">
            <div className="row sb">
              <h2>Assigned to technicians</h2>
              <div className="row">
                <LegendItem color={BL} label="Open" />
                <LegendItem color={GR} label="Solved" />
              </div>
            </div>
            {techs.map(([t, a, b]) => (
              <div
                key={t}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '128px 1fr',
                  gap: 12,
                  alignItems: 'center',
                }}
              >
                <button type="button" className="ln" onClick={() => onFind(t)}>
                  {t}
                </button>
                <div className="bar">
                  <span
                    style={{
                      display: 'flex',
                      gap: 2,
                      width: `${((a + b) / maxTech) * 62}%`,
                    }}
                  >
                    <i
                      style={{
                        flex: a,
                        background: BL,
                        height: 18,
                        borderRadius: 0,
                      }}
                    />
                    <i
                      style={{
                        flex: b,
                        background: GR,
                        height: 18,
                        borderRadius: 0,
                      }}
                    />
                  </span>
                  <span style={{ whiteSpace: 'nowrap' }}>
                    {a} open, {b} solved
                  </span>
                </div>
              </div>
            ))}
          </section>

          <section className="card st" style={{ background: '#FFE3DB' }}>
            <h2>
              {newIncs.length} incident{newIncs.length === 1 ? ' needs' : 's need'} a person
            </h2>
            {newIncs.slice(0, 3).map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => onOpenIncident(x.id)}
                style={{
                  border: 0,
                  background: '#fff',
                  borderRadius: 10,
                  padding: '11px 15px',
                  textAlign: 'left',
                }}
              >
                <b>{x.id}</b>{' '}
                <span className="mute">{dur(state.now - x.created)} ago</span>
                <br />
                {x.subj}
              </button>
            ))}
            <div>
              <button
                type="button"
                className="b r"
                onClick={() => onOpenTab('New', false)}
              >
                Review new incidents
              </button>
            </div>
          </section>
        </div>
      </div>
      )}
    </>
  );
}
