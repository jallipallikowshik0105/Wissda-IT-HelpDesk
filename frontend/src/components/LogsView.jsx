import { fmt } from '../lib/format.js';
import { StatePill } from './Pills.jsx';

export function LogsView({ state, ui, onUiChange, onOpenIncident }) {
  const q = ui.logQ.toLowerCase();
  const isBad = (r) => /Failed/.test(r.r || '') || r.st === 503;
  const isIgn = (r) => /Ignored/.test(r.r || '');

  const filterList = (list) =>
    list.filter(
      (r) =>
        (!q || (r.id || r.ids || '').toLowerCase().includes(q)) &&
        (ui.logR === 'All' || (ui.logR === 'Failed' ? isBad(r) : isIgn(r)))
    );

  const statusPill = (text) => {
    const key = /Ignored/.test(text)
      ? 'Closed'
      : /Linked/.test(text)
        ? 'In progress'
        : /Failed|503/.test(text)
          ? 'New'
          : 'Resolved';
    return <StatePill text={text} state={key} />;
  };

  const incLink = (id) =>
    state.incs.some((x) => x.id === id) ? (
      <button type="button" className="ln" onClick={() => onOpenIncident(id)}>
        {id}
      </button>
    ) : (
      'None'
    );

  const renderTable = (kind, title, headers, list, renderRow) => {
    if (ui.logT !== 'All' && ui.logT !== kind) return null;
    return (
      <section className="card">
        <div className="row sb">
          <h2>{title}</h2>
          <span className="mute">
            Newest {Math.min(8, list.length)} of {list.length}
          </span>
        </div>
        {list.length > 0 ? (
          <div className="scroll">
            <table style={{ minWidth: 560, fontSize: 15, marginTop: 6 }}>
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(0, 8).map((r, idx) => (
                  <tr key={idx}>
                    {renderRow(r).map((cell, cIdx) => (
                      <td key={cIdx}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ paddingTop: 12 }}>Nothing matches these filters.</p>
        )}
      </section>
    );
  };

  const aiFiltered = filterList(state.logs.ai);
  const firstAi = aiFiltered[0];
  const inTable = renderTable(
    'in',
    'Inbound email',
    ['Time', 'Subject and sender', 'Result', 'Incident'],
    filterList(state.logs.in),
    (r) => [
      fmt(r.at),
      <>
        {r.s}
        <br />
        <span className="mute">{r.w}</span>
      </>,
      statusPill(r.r),
      incLink(r.id),
    ]
  );
  const outTable = renderTable(
    'out',
    'Outbound email',
    ['Time', 'Email and recipient', 'Result', 'Incident'],
    filterList(state.logs.out),
    (r) => [
      fmt(r.at),
      <>
        {r.s}
        <br />
        <span className="mute">{r.w}</span>
      </>,
      statusPill(r.r),
      incLink(r.id),
    ]
  );

  return (
    <div className="wrap">
      <div className="row sb">
        <div>
          <h1>Automation logs</h1>
          <p className="mute">Every background step, newest first</p>
        </div>
        <div className="row" style={{ alignItems: 'end' }}>
          <label className="f">
            <b>Incident number</b>
            <input
              value={ui.logQ}
              onChange={(e) => onUiChange({ logQ: e.target.value })}
              placeholder="INC00"
            />
          </label>
          <label className="f">
            <b>Log</b>
            <select
              value={ui.logT}
              onChange={(e) => onUiChange({ logT: e.target.value })}
            >
              <option value="All">All four logs</option>
              <option value="in">Inbound email</option>
              <option value="ai">Gemini AI calls</option>
              <option value="out">Outbound email</option>
              <option value="run">Auto-close runs</option>
            </select>
          </label>
          <label className="f">
            <b>Result</b>
            <select
              value={ui.logR}
              onChange={(e) => onUiChange({ logR: e.target.value })}
            >
              <option value="All">Any result</option>
              <option value="Failed">Failed only</option>
              <option value="Ignored">Ignored only</option>
            </select>
          </label>
        </div>
      </div>

      {(ui.logT === 'All' || ui.logT === 'ai') && (
        <div className="cols">
          {renderTable(
            'ai',
            'Gemini AI calls',
            ['Time', 'Incident', 'Model', 'Fallback', 'Took', 'Status', 'Outcome'],
            aiFiltered,
            (r) => [
              fmt(r.at),
              incLink(r.id),
              r.model,
              r.fb,
              `${r.ms} ms`,
              statusPill(String(r.st)),
              r.res,
            ]
          )}
          <section
            style={{
              background: 'var(--ink)',
              color: '#fff',
              borderRadius: 14,
              padding: 22,
            }}
          >
            <h2>{firstAi ? `Output for ${firstAi.id}` : 'Output'}</h2>
            <pre
              style={{
                margin: '12px 0 0',
                whiteSpace: 'pre-wrap',
                font: '14px/1.55 ui-monospace, Consolas, monospace',
                color: '#BFEFEA',
              }}
            >
              {firstAi ? firstAi.json : 'No calls match.'}
            </pre>
          </section>
        </div>
      )}

      {ui.logT === 'All' ? (
        <div className="cols half">
          {inTable}
          {outTable}
        </div>
      ) : (
        <>
          {inTable}
          {outTable}
        </>
      )}

      {renderTable(
        'run',
        'Hourly auto-close runs',
        ['Run', 'Incidents checked', 'Closed', 'Which'],
        filterList(state.logs.run),
        (r) => [fmt(r.at), r.n, r.c, r.ids || 'None were due']
      )}
    </div>
  );
}
