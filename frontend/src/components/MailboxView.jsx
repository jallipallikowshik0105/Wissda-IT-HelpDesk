import { ME, SAMPLES } from '../lib/constants.js';
import { fmt } from '../lib/format.js';
import { OutboundBody } from './EventCard.jsx';

export function MailboxView({
  state,
  mail,
  busy,
  onMailChange,
  onSendMail,
  onReplyMail,
  onOpenIncident,
}) {
  const threads = state.incs
    .filter((x) => x.caller === ME && x.ch === 'Email')
    .sort((a, b) => b.updated - a.updated);
  const selected =
    mail.sel !== 'new' ? state.incs.find((x) => x.id === mail.sel) : null;

  const handleSend = (e) => {
    e.preventDefault();
    if (busy) return;
    onSendMail(mail.subject, mail.body);
  };

  const handleReply = (e) => {
    e.preventDefault();
    if (busy || !selected) return;
    onReplyMail(selected.id, mail.reply);
  };

  return (
    <div className="wrap">
      <div>
        <h1>Employee mailbox</h1>
        <p className="mute">
          You are {ME}, an employee writing to IT from Outlook. Send an email, then reply to
          the answer to see what happens. No real email is sent.
        </p>
      </div>

      <div className="box">
        <div className="lst">
          <button
            type="button"
            className="b p"
            onClick={() => onMailChange({ sel: 'new', reply: '' })}
          >
            New email
          </button>

          {threads.map((t) => (
            <button
              key={t.id}
              type="button"
              className="t"
              aria-current={selected?.id === t.id ? 'true' : undefined}
              onClick={() => onMailChange({ sel: t.id, reply: '' })}
            >
              <b>{t.subj}</b>
              <br />
              {t.id}, {t.state}
            </button>
          ))}

          {state.ignored.map((g, idx) => (
            <div key={idx} style={{ padding: '8px 14px' }} className="mute">
              <b>{g.s}</b>
              <br />
              Ignored by the help desk, {fmt(g.at)}
            </div>
          ))}

          {threads.length + state.ignored.length === 0 && (
            <p className="mute" style={{ padding: 8 }}>
              Emails you send will appear here.
            </p>
          )}
        </div>

        <div style={{ padding: 22 }} className="st">
          {selected ? (
            <>
              <div className="row sb">
                <h2>
                  {selected.subj} [{selected.id}]
                </h2>
                <button
                  type="button"
                  className="b"
                  onClick={() => onOpenIncident(selected.id)}
                >
                  See it as the IT team
                </button>
              </div>

              {(selected.ev || [])
                .filter((e) => e.t === 'in' || e.t === 'out')
                .map((e, idx) => (
                  <article
                    key={idx}
                    className="mail"
                    style={e.t === 'in' ? undefined : { background: '#F2F9F9' }}
                  >
                    <div className="row sb">
                      <b>
                        {e.t === 'in'
                          ? 'You'
                          : e.kind === 'tech'
                            ? `${e.who}, IT Help Desk`
                            : 'IT Help Desk'}
                      </b>
                      <span className="mute">{fmt(e.at)}</span>
                    </div>
                    {e.t === 'in' ? (
                      <div className="pre">{e.b}</div>
                    ) : (
                      <>
                        <div>Hi {ME.split(' ')[0]},</div>
                        <OutboundBody
                          incId={selected.id}
                          event={e}
                          fixHead={state.cfg.head}
                        />
                      </>
                    )}
                  </article>
                ))}

              <form onSubmit={handleReply} className="st">
                <div className="row" style={{ gap: 8 }}>
                  <b>Quick replies</b>
                  <button
                    type="button"
                    className="b"
                    onClick={() =>
                      onMailChange({
                        reply: 'I tried all three steps and it is still not working.',
                      })
                    }
                  >
                    Still not working
                  </button>
                  <button
                    type="button"
                    className="b"
                    onClick={() =>
                      onMailChange({ reply: 'That worked, thank you.' })
                    }
                  >
                    That worked
                  </button>
                </div>
                <textarea
                  rows={3}
                  aria-label="Your reply"
                  placeholder="Reply on the same thread"
                  value={mail.reply}
                  onChange={(e) => onMailChange({ reply: e.target.value })}
                />
                <div>
                  <button type="submit" className="b p" disabled={busy}>
                    Send reply
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <h2>New email to the help desk</h2>
              <div className="row" style={{ gap: 8 }}>
                <b>Try a sample</b>
                {Object.entries(SAMPLES).map(([k, s]) => (
                  <button
                    key={k}
                    type="button"
                    className="b"
                    onClick={() => onMailChange({ subject: s[1], body: s[2] })}
                  >
                    {s[0]}
                  </button>
                ))}
              </div>
              <form onSubmit={handleSend} className="st">
                <label className="f">
                  <b>Subject</b>
                  <input
                    value={mail.subject}
                    onChange={(e) => onMailChange({ subject: e.target.value })}
                  />
                </label>
                <label className="f">
                  <b>Message</b>
                  <textarea
                    rows={8}
                    value={mail.body}
                    onChange={(e) => onMailChange({ body: e.target.value })}
                  />
                </label>
                <div>
                  <button type="submit" className="b p" disabled={busy}>
                    Send email
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
