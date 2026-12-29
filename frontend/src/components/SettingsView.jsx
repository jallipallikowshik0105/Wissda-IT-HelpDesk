import { useEffect, useState } from 'react';
import { PRI, TAX, VPN_STEPS } from '../lib/constants.js';
import { fmt, noteText } from '../lib/format.js';
import { api } from '../lib/api.js';
import { OutboundBody } from './EventCard.jsx';
import { StatePill } from './Pills.jsx';
import { UsersTab } from './UsersTab.jsx';

export function SettingsView({
  state,
  ui,
  busy,
  currentUser,
  onUiChange,
  onUpdateSettings,
  onTestConnection,
  onOutlookSubscribe,
  onOutlookSync,
  onToast,
  onRefreshState,
}) {
  const c = state.cfg;
  const [localTh, setLocalTh] = useState(c.th);
  const [localOpen, setLocalOpen] = useState(c.open);
  const [localHead, setLocalHead] = useState(c.head);
  const [localNote, setLocalNote] = useState(c.note);
  const [outlookStatus, setOutlookStatus] = useState(null);

  const refreshOutlookStatus = () => {
    api.outlookStatus().then(setOutlookStatus).catch(() => {});
  };

  useEffect(() => {
    setLocalTh(c.th);
    setLocalOpen(c.open);
    setLocalHead(c.head);
    setLocalNote(c.note);
  }, [c.th, c.open, c.head, c.note]);

  useEffect(() => {
    if (ui.set === 'mail') {
      refreshOutlookStatus();
    }
  }, [ui.set]);

  const checkboxRow = (k, title, desc) => (
    <label className="c">
      <input
        type="checkbox"
        checked={Boolean(c[k])}
        onChange={(e) => onUpdateSettings({ [k]: e.target.checked })}
      />
      <span>
        <b>{title}</b>
        <br />
        <span className="mute">{desc}</span>
      </span>
    </label>
  );

  const disabledField = (label, value) => (
    <label className="f">
      <b>{label}</b>
      <input value={value} disabled />
    </label>
  );

  const previewCfg = { ...c, open: localOpen, head: localHead, note: localNote };

  return (
    <div className="wrap">
      <div className="row sb">
        <h1>Settings</h1>
        <div className="row tabs" style={{ gap: 8 }}>
          {[
            ['mail', 'Outlook mailbox'],
            ['ai', 'AI and auto-close'],
            ['tpl', 'Email template'],
            ['users', 'Users & roles'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={ui.set === k}
              onClick={() => onUiChange({ set: k })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="mute">Changes save as you make them and apply straight away.</p>

      {ui.set === 'mail' && (
        <div className="cols half">
          <section className="card st">
            <div className="row sb">
              <h2>Microsoft 365 connection</h2>
              {outlookStatus?.configured ? (
                <StatePill text="Connected (Microsoft Graph)" state="Resolved" />
              ) : (
                <StatePill text="Not configured" state="On hold" />
              )}
            </div>
            <p className="mute">
              Credentials are read securely from Vercel / backend environment variables
              (<code>AZURE_TENANT_ID</code>, <code>AZURE_CLIENT_ID</code>,{' '}
              <code>AZURE_CLIENT_SECRET</code>, <code>HELP_DESK_MAILBOX</code>).
            </p>
            <div className="cols half" style={{ gap: 14 }}>
              {disabledField(
                'Mailbox address',
                outlookStatus?.mailbox || 'Set HELP_DESK_MAILBOX'
              )}
              {disabledField('Sign-in type', 'OAuth 2.0, Microsoft Graph')}
              {disabledField(
                'Tenant ID',
                outlookStatus?.configured ? 'Configured in env' : 'Set AZURE_TENANT_ID'
              )}
              {disabledField(
                'Client ID',
                outlookStatus?.configured ? 'Configured in env' : 'Set AZURE_CLIENT_ID'
              )}
              {disabledField(
                'Client secret',
                outlookStatus?.configured ? '••••••••••••' : 'Set AZURE_CLIENT_SECRET'
              )}
              {disabledField(
                'Real-time webhook',
                outlookStatus?.subscriptions?.length
                  ? `Active (expires ${fmt(Date.parse(outlookStatus.subscriptions[0].expirationDateTime))})`
                  : 'Not enabled yet'
              )}
            </div>
            <p className="mute">
              Scopes: <code>Mail.ReadWrite</code> and <code>Mail.Send</code> (Application
              permissions).
            </p>
            {outlookStatus?.webhookUrl && (
              <p className="mute" style={{ wordBreak: 'break-all' }}>
                Webhook URL: <code>{outlookStatus.webhookUrl}</code>
                <br />
                Auto-renewed daily at 06:00 UTC via Vercel Cron — no manual renewal needed.
              </p>
            )}
            {outlookStatus?.error && (
              <p style={{ color: '#B02E18', fontWeight: 600 }}>{outlookStatus.error}</p>
            )}
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="b"
                disabled={busy}
                onClick={async () => {
                  await onTestConnection();
                  refreshOutlookStatus();
                }}
              >
                Test connection
              </button>
              <button
                type="button"
                className="b p"
                disabled={busy || !outlookStatus?.configured}
                onClick={async () => {
                  await onOutlookSubscribe();
                  refreshOutlookStatus();
                }}
              >
                {outlookStatus?.subscriptions?.length
                  ? 'Renew webhook'
                  : 'Enable real-time webhook'}
              </button>
              <button
                type="button"
                className="b"
                disabled={busy || !outlookStatus?.configured}
                onClick={onOutlookSync}
              >
                Sync inbox now
              </button>
            </div>
          </section>

          <section className="card st">
            <h2>Which emails to accept</h2>
            {checkboxRow(
              'igAuto',
              'Ignore automatic replies and out-of-office',
              'Stops two mailboxes answering each other in a loop'
            )}
            {checkboxRow(
              'igNo',
              'Ignore no-reply and mailer-daemon senders',
              'Delivery failures go to the log only'
            )}
            {checkboxRow(
              'link',
              'Link replies by incident number',
              'An email with a known number in its subject joins that incident'
            )}
          </section>
        </div>
      )}

      {ui.set === 'ai' && (
        <>
          <div className="cols half">
            <section className="card st" style={{ background: 'var(--deep)', color: '#fff' }}>
              <h2>When may AI answer by itself?</h2>
              <div className="row" style={{ alignItems: 'baseline' }}>
                <span className="big" style={{ fontSize: 54 }}>
                  {Number(localTh).toFixed(2)}
                </span>
                <span>confidence or higher</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="0.95"
                step="0.05"
                value={localTh}
                aria-label="Confidence threshold"
                style={{ accentColor: 'var(--sun)', width: '100%', height: 32 }}
                onChange={(e) => setLocalTh(Number(e.target.value))}
                onMouseUp={(e) => onUpdateSettings({ th: Number(e.target.value) })}
                onTouchEnd={(e) => onUpdateSettings({ th: Number(e.target.value) })}
                onKeyUp={(e) => onUpdateSettings({ th: Number(e.target.value) })}
              />
              <p style={{ color: '#C9D2E3' }}>
                Try 0.95, then send the Outlook question by email. It will go to a person.
              </p>
            </section>

            <section className="card st">
              <h2>Gemini models</h2>
              <div className="cols half" style={{ gap: 14 }}>
                {disabledField('Primary model', 'gemini-3.5-flash-lite')}
                {disabledField('Fallback model', 'gemini-3.5-flash')}
              </div>
              <label className="f">
                <b>Simulate an outage</b>
                <select
                  value={c.down}
                  onChange={(e) => onUpdateSettings({ down: e.target.value })}
                >
                  <option value="none">No outage</option>
                  <option value="primary">Primary model is down</option>
                  <option value="both">Both models are down</option>
                </select>
              </label>
            </section>

            <section className="card st">
              <h2>Auto-close and assignment</h2>
              <label className="f">
                <b>Close after this many days with no reply</b>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={c.days}
                  onChange={(e) => onUpdateSettings({ days: Number(e.target.value) })}
                />
              </label>
              {checkboxRow(
                'auto',
                'Assign a random active technician',
                'When a caller replies and the incident moves to In progress'
              )}
              {checkboxRow(
                'pause',
                'Pause the SLA clock while on hold',
                'Time spent waiting for the caller does not count'
              )}
              {checkboxRow(
                'thanks',
                'Close when the caller says it worked',
                'Without this, a thank-you reply reopens the incident'
              )}
            </section>

            <section className="card st">
              <h2>SLA targets, in hours</h2>
              <div className="cols half" style={{ gap: 14 }}>
                {PRI.map((p) => (
                  <label key={p} className="f">
                    <b>{p}</b>
                    <input
                      type="number"
                      min={1}
                      value={c.sla[p]}
                      onChange={(e) =>
                        onUpdateSettings({
                          sla: { ...c.sla, [p]: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <p className="mute">New targets apply to incidents created from now on.</p>
              <h2>Active technicians</h2>
              <div className="cols half" style={{ gap: '4px 14px' }}>
                {Object.keys(c.techs).map((t) => (
                  <label key={t} className="c">
                    <input
                      type="checkbox"
                      checked={Boolean(c.techs[t])}
                      onChange={(e) =>
                        onUpdateSettings({ techs: { [t]: e.target.checked } })
                      }
                    />
                    {t}
                  </label>
                ))}
              </div>
            </section>
          </div>

          <section className="card">
            <h2>Categories AI can choose</h2>
            <table style={{ marginTop: 8 }}>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Subcategories</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(TAX).map(([cat, subs]) => (
                  <tr key={cat}>
                    <td>
                      <b>{cat}</b>
                    </td>
                    <td>{subs.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {ui.set === 'tpl' && (
        <div className="cols half">
          <section className="card st">
            <h2>Edit the email</h2>
            <label className="f">
              <b>Opening line</b>
              <input
                value={localOpen}
                onChange={(e) => setLocalOpen(e.target.value)}
                onBlur={(e) => onUpdateSettings({ open: e.target.value })}
              />
            </label>
            <label className="f">
              <b>Quick fix heading</b>
              <input
                value={localHead}
                onChange={(e) => setLocalHead(e.target.value)}
                onBlur={(e) => onUpdateSettings({ head: e.target.value })}
              />
            </label>
            <label className="f">
              <b>Auto-close note</b>
              <textarea
                rows={4}
                value={localNote}
                onChange={(e) => setLocalNote(e.target.value)}
                onBlur={(e) => onUpdateSettings({ note: e.target.value })}
              />
            </label>
            <p className="mute">
              Write {'{days}'} where the number of days should go. New emails use your
              changes.
            </p>
          </section>

          <section className="st">
            <div className="row sb">
              <h2>Live preview</h2>
              <div className="row tabs" style={{ gap: 6 }}>
                <button
                  type="button"
                  aria-pressed={ui.prev === 'fix'}
                  onClick={() => onUiChange({ prev: 'fix' })}
                >
                  AI has a quick fix
                </button>
                <button
                  type="button"
                  aria-pressed={ui.prev === 'ack'}
                  onClick={() => onUiChange({ prev: 'ack' })}
                >
                  No quick fix
                </button>
              </div>
            </div>
            <div className="card st mail">
              <b>RE: VPN says connection failed [WSD-10054]</b>
              <div>Hi Rahul,</div>
              <OutboundBody
                incId="WSD-10054"
                fixHead={localHead}
                event={{
                  kind: ui.prev,
                  b: localOpen,
                  steps: VPN_STEPS,
                  note: noteText(previewCfg),
                }}
              />
              <div>Wissda IT Help Desk</div>
            </div>
          </section>
        </div>
      )}

      {ui.set === 'users' && (
        <UsersTab
          currentUser={currentUser}
          onToast={onToast}
          onRefreshState={onRefreshState}
        />
      )}
    </div>
  );
}
