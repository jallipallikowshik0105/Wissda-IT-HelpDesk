import { STATES } from '../lib/constants.js';
import { fmt, timerLabel } from '../lib/format.js';
import { StatePill, TagPill } from './Pills.jsx';

const PAGE_SIZE = 12;
const TAB_LABELS = {
  New: 'New (needs review)',
  'On hold': 'On hold (quick fix sent)',
};

const PRI_RANK = { Critical: 0, High: 1, Moderate: 2, Low: 3 };

export function QueueView({
  state,
  ui,
  busy,
  onUiChange,
  onNavigate,
  onOpenIncident,
  onBulkUpdate,
  onToast,
}) {
  const q = ui.q.toLowerCase();
  const sortMode = ui.sort || 'newest';
  const filtered = state.incs
    .filter(
      (x) =>
        (ui.tab === 'All' || x.state === ui.tab) &&
        (!q ||
          [x.id, x.subj, x.caller, x.ch, x.cat, x.sub, x.tech]
            .join(' ')
            .toLowerCase()
            .includes(q))
    )
    .sort((a, b) => {
      if (sortMode === 'oldest') {
        return a.created - b.created || a.id.localeCompare(b.id);
      }
      if (sortMode === 'updated') {
        return b.updated - a.updated || b.id.localeCompare(a.id);
      }
      if (sortMode === 'priority') {
        return (
          (PRI_RANK[a.pri] ?? 9) - (PRI_RANK[b.pri] ?? 9) ||
          b.created - a.created ||
          b.id.localeCompare(a.id)
        );
      }
      // Default: newest created first, tie-broken by highest incident ID
      return b.created - a.created || b.id.localeCompare(a.id);
    });

  const maxPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const page = Math.min(ui.page, maxPage);
  const rows = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const selectedIds = Object.keys(ui.ck);
  const selectedCount = selectedIds.length;

  const toggleCheck = (id, checked) => {
    const next = { ...ui.ck };
    if (checked) next[id] = 1;
    else delete next[id];
    onUiChange({ ck: next });
  };

  const handleCopyCsv = async () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const list = filtered.filter((x) => !selectedCount || ui.ck[x.id]);
    const csv = [
      ['Incident', 'Description', 'Caller', 'Channel', 'Category', 'Subcategory', 'State', 'Assigned to'],
      ...list.map((x) => [x.id, x.subj, x.caller, x.ch, x.cat, x.sub, x.state, x.tech]),
    ]
      .map((r) => r.map(esc).join(','))
      .join('\n');
    try {
      await navigator.clipboard.writeText(csv);
      onToast(`${list.length} incidents copied. Paste them into Excel.`);
    } catch {
      onToast('Your browser blocked copying.');
    }
  };

  return (
    <div className="wrap">
      <div className="row sb">
        <h1>Incidents</h1>
        <div className="row">
          <label>
            <span className="sr">Search incidents</span>
            <input
              type="search"
              value={ui.q}
              onChange={(e) => onUiChange({ q: e.target.value, page: 0 })}
              placeholder="Search number, caller or problem"
              style={{ width: 'min(300px, 80vw)' }}
            />
          </label>
          <label>
            <span className="sr">Sort incidents</span>
            <select
              value={sortMode}
              onChange={(e) => onUiChange({ sort: e.target.value, page: 0 })}
            >
              <option value="newest">Newest first</option>
              <option value="updated">Recently updated</option>
              <option value="oldest">Oldest first</option>
              <option value="priority">Priority (highest)</option>
            </select>
          </label>
          <button type="button" className="b p" onClick={() => onNavigate('home')}>
            Report a problem
          </button>
        </div>
      </div>

      <div className="row tabs" style={{ gap: 8 }}>
        {['All', ...STATES].map((tab) => {
          const count =
            tab === 'All'
              ? state.incs.length
              : state.incs.filter((x) => x.state === tab).length;
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={ui.tab === tab}
              onClick={() => onUiChange({ tab, page: 0, ck: {} })}
            >
              {TAB_LABELS[tab] || tab}{' '}
              <span style={{ fontWeight: 400 }}>{count}</span>
            </button>
          );
        })}
      </div>

      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="row" style={{ background: '#D8E8E8', padding: '12px 18px' }}>
          <b>
            {selectedCount
              ? `${selectedCount} selected`
              : 'Select incidents to change them together'}
          </b>
          <label>
            <span className="sr">Assign selected to</span>
            <select
              value=""
              disabled={!selectedCount || busy}
              onChange={(e) => {
                if (e.target.value) {
                  onBulkUpdate(selectedIds, 'assign', e.target.value);
                }
              }}
            >
              <option value="">Assign to</option>
              {Object.keys(state.cfg.techs).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr">Change state of selected</span>
            <select
              value=""
              disabled={!selectedCount || busy}
              onChange={(e) => {
                if (e.target.value) {
                  onBulkUpdate(selectedIds, 'state', e.target.value);
                }
              }}
            >
              <option value="">Change state</option>
              <option value="In progress">In progress</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>
          </label>
          <button type="button" className="b" onClick={handleCopyCsv}>
            Copy as CSV
          </button>
        </div>

        <div className="scroll">
          <table style={{ minWidth: 1240, fontSize: 15 }}>
            <thead>
              <tr>
                <th>
                  <span className="sr">Select</span>
                </th>
                {[
                  'Incident',
                  'Short description',
                  'Caller',
                  'Channel',
                  'Category',
                  'AI confidence',
                  'State',
                  'Auto-close',
                  'Assigned to',
                  'Updated',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr
                  key={x.id}
                  style={ui.ck[x.id] ? { background: '#E6F1F1' } : undefined}
                >
                  <td>
                    <input
                      type="checkbox"
                      checked={Boolean(ui.ck[x.id])}
                      aria-label={`Select ${x.id}`}
                      onChange={(e) => toggleCheck(x.id, e.target.checked)}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ln"
                      onClick={() => onOpenIncident(x.id)}
                    >
                      {x.id}
                    </button>
                  </td>
                  <td style={{ minWidth: 190 }}>{x.subj}</td>
                  <td>{x.caller}</td>
                  <td>{x.ch}</td>
                  <td>
                    {x.cat
                      ? x.cat + (x.sub === '(None)' ? '' : ` > ${x.sub}`)
                      : 'Not set'}
                  </td>
                  <td>
                    {x.err ? (
                      <TagPill text="AI error" ok={false} />
                    ) : x.conf >= state.cfg.th ? (
                      <TagPill text={`${Math.round(x.conf * 100)}% AI fix`} ok />
                    ) : (
                      <TagPill text={`${Math.round(x.conf * 100)}% review`} ok={false} />
                    )}
                  </td>
                  <td>
                    <StatePill text={x.state} />
                  </td>
                  <td
                    style={{
                      whiteSpace: 'nowrap',
                      color: x.state === 'On hold' ? '#704500' : 'var(--mute)',
                      fontWeight: x.state === 'On hold' ? 700 : 400,
                    }}
                  >
                    {timerLabel(x, state.now)}
                  </td>
                  <td>
                    {x.tech ||
                      (x.by === 'AI' ? (
                        'AI quick fix'
                      ) : x.state === 'New' ? (
                        <span style={{ color: '#A8123A' }}>Unassigned</span>
                      ) : (
                        'Nobody yet'
                      ))}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmt(x.updated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <p style={{ padding: '28px 18px' }}>
            No incidents match. Clear the search or pick another state.
          </p>
        )}

        <div
          className="row sb"
          style={{ padding: '12px 18px', borderTop: '1px solid var(--line)' }}
        >
          <span>
            {filtered.length
              ? `${page * PAGE_SIZE + 1} to ${page * PAGE_SIZE + rows.length} of ${filtered.length}`
              : '0 incidents'}
          </span>
          <div className="row">
            <button
              type="button"
              className="b"
              disabled={page === 0}
              onClick={() => onUiChange({ page: page - 1 })}
            >
              Previous
            </button>
            <button
              type="button"
              className="b"
              disabled={(page + 1) * PAGE_SIZE >= filtered.length}
              onClick={() => onUiChange({ page: page + 1 })}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
