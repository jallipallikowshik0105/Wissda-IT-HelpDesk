import { useState } from 'react';
import { STATES, TAX } from '../lib/constants.js';
import { fmt, timerLabel } from '../lib/format.js';
import { StatePill, TagPill } from './Pills.jsx';

const PAGE_SIZE = 12;
const TAB_LABELS = {
  New: 'New (needs review)',
  'On hold': 'On hold (quick fix sent)',
};
const PRI_RANK = { Critical: 0, High: 1, Moderate: 2, Low: 3 };

const EMPTY_COL_FILTERS = {
  id: '',
  subj: '',
  caller: '',
  ch: 'All',
  cat: 'All',
  conf: 'All',
  state: 'All',
  autoClose: 'All',
  tech: 'All',
  updated: '',
};

const COLUMNS = [
  ['id', 'Incident'],
  ['subj', 'Short description'],
  ['caller', 'Caller'],
  ['ch', 'Channel'],
  ['cat', 'Category'],
  ['conf', 'AI confidence'],
  ['state', 'State'],
  ['autoClose', 'Auto-close'],
  ['tech', 'Assigned to'],
  ['updated', 'Updated (IST)'],
];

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
  const [colFilters, setColFilters] = useState(EMPTY_COL_FILTERS);
  const [sortBy, setSortBy] = useState(ui.sort || 'updated');
  const [sortDir, setSortDir] = useState('desc');

  const setCol = (key, value) => {
    setColFilters((prev) => ({ ...prev, [key]: value }));
    onUiChange({ page: 0 });
  };

  const hasColFilters = Object.entries(colFilters).some(
    ([, v]) => v && v !== 'All'
  );
  const hasAnyFilter = hasColFilters || Boolean(ui.q) || ui.tab !== 'All';

  const clearAllFilters = () => {
    setColFilters(EMPTY_COL_FILTERS);
    onUiChange({ q: '', tab: 'All', page: 0, ck: {} });
  };

  const handleSortClick = (key) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'updated' || key === 'created' || key === 'id' || key === 'conf' ? 'desc' : 'asc');
    }
    onUiChange({ page: 0 });
  };

  const handleSortSelect = (val) => {
    if (val === 'updated') {
      setSortBy('updated');
      setSortDir('desc');
    } else if (val === 'newest') {
      setSortBy('created');
      setSortDir('desc');
    } else if (val === 'oldest') {
      setSortBy('created');
      setSortDir('asc');
    } else if (val === 'id') {
      setSortBy('id');
      setSortDir('desc');
    } else if (val === 'priority') {
      setSortBy('pri');
      setSortDir('asc');
    }
    onUiChange({ sort: val, page: 0 });
  };

  const q = ui.q.toLowerCase();
  const fId = colFilters.id.toLowerCase();
  const fSubj = colFilters.subj.toLowerCase();
  const fCaller = colFilters.caller.toLowerCase();
  const fUpd = colFilters.updated.toLowerCase();

  const filtered = state.incs
    .filter((x) => {
      if (ui.tab !== 'All' && x.state !== ui.tab) return false;
      if (
        q &&
        ![x.id, x.subj, x.caller, x.ch, x.cat, x.sub, x.tech]
          .join(' ')
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (fId && !x.id.toLowerCase().includes(fId)) return false;
      if (fSubj && !(x.subj || '').toLowerCase().includes(fSubj)) return false;
      if (fCaller && !(x.caller || '').toLowerCase().includes(fCaller)) return false;
      if (colFilters.ch !== 'All' && x.ch !== colFilters.ch) return false;
      if (colFilters.cat !== 'All') {
        if (colFilters.cat === '__none__' && x.cat) return false;
        if (colFilters.cat !== '__none__' && x.cat !== colFilters.cat) return false;
      }
      if (colFilters.conf !== 'All') {
        if (colFilters.conf === 'err' && !x.err) return false;
        if (colFilters.conf === 'fix' && (x.err || x.conf < state.cfg.th)) return false;
        if (colFilters.conf === 'review' && (x.err || x.conf >= state.cfg.th)) return false;
      }
      if (colFilters.state !== 'All' && x.state !== colFilters.state) return false;
      if (colFilters.autoClose !== 'All') {
        const tl = timerLabel(x, state.now);
        if (colFilters.autoClose === 'running' && x.state !== 'On hold') return false;
        if (colFilters.autoClose !== 'running' && tl !== colFilters.autoClose) return false;
      }
      if (colFilters.tech !== 'All') {
        if (colFilters.tech === '__unassigned__' && (x.tech || x.by === 'AI')) return false;
        if (colFilters.tech === '__ai__' && x.by !== 'AI') return false;
        if (
          colFilters.tech !== '__unassigned__' &&
          colFilters.tech !== '__ai__' &&
          x.tech !== colFilters.tech
        ) {
          return false;
        }
      }
      if (fUpd && !fmt(x.updated).toLowerCase().includes(fUpd)) return false;
      return true;
    })
    .sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      let diff = 0;
      if (sortBy === 'updated') {
        diff = a.updated - b.updated || a.created - b.created || a.id.localeCompare(b.id);
      } else if (sortBy === 'created') {
        diff = a.created - b.created || a.updated - b.updated || a.id.localeCompare(b.id);
      } else if (sortBy === 'id') {
        diff = a.id.localeCompare(b.id);
      } else if (sortBy === 'pri') {
        diff = (PRI_RANK[a.pri] ?? 9) - (PRI_RANK[b.pri] ?? 9);
      } else if (sortBy === 'conf') {
        diff = (a.conf || 0) - (b.conf || 0);
      } else if (sortBy === 'autoClose') {
        diff = timerLabel(a, state.now).localeCompare(timerLabel(b, state.now));
      } else if (sortBy === 'tech') {
        diff = (a.tech || a.by || '').localeCompare(b.tech || b.by || '');
      } else {
        diff = String(a[sortBy] || '').localeCompare(String(b[sortBy] || ''));
      }
      return diff ? diff * mul : b.updated - a.updated || b.id.localeCompare(a.id);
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
      ['Incident', 'Description', 'Caller', 'Channel', 'Category', 'Subcategory', 'State', 'Assigned to', 'Updated (IST)'],
      ...list.map((x) => [x.id, x.subj, x.caller, x.ch, x.cat, x.sub, x.state, x.tech, fmt(x.updated)]),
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

  const dropdownVal =
    sortBy === 'updated' && sortDir === 'desc'
      ? 'updated'
      : sortBy === 'created' && sortDir === 'desc'
        ? 'newest'
        : sortBy === 'created' && sortDir === 'asc'
          ? 'oldest'
          : sortBy === 'id' && sortDir === 'desc'
            ? 'id'
            : sortBy === 'pri'
              ? 'priority'
              : 'updated';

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
              style={{ width: 'min(290px, 80vw)' }}
            />
          </label>
          <label>
            <span className="sr">Sort incidents</span>
            <select value={dropdownVal} onChange={(e) => handleSortSelect(e.target.value)}>
              <option value="updated">Updated (newest first)</option>
              <option value="newest">Created (newest first)</option>
              <option value="oldest">Created (oldest first)</option>
              <option value="id">Incident number (high to low)</option>
              <option value="priority">Priority (highest)</option>
            </select>
          </label>
          {hasAnyFilter && (
            <button type="button" className="b" onClick={clearAllFilters}>
              Clear filters
            </button>
          )}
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
        <div className="row" style={{ background: '#F4F3EF', padding: '12px 18px', borderBottom: '1px solid var(--line)' }}>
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
          <span className="mute" style={{ marginLeft: 'auto', fontSize: 14 }}>
            Showing {filtered.length} matching incident{filtered.length === 1 ? '' : 's'} · Times in IST (Asia/Kolkata)
          </span>
        </div>

        <div className="scroll">
          <table className="queue-table" style={{ minWidth: 1320, fontSize: 15 }}>
            <thead>
              <tr>
                <th>
                  <span className="sr">Select</span>
                </th>
                {COLUMNS.map(([key, label]) => {
                  const active = sortBy === key;
                  return (
                    <th key={key}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSortClick(key)}
                      >
                        {label}
                        <span className="sort-ind" aria-hidden="true">
                          {active ? (sortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
              <tr className="filter-row">
                <th />
                <th>
                  <input
                    aria-label="Filter incident number"
                    placeholder="WSD-..."
                    value={colFilters.id}
                    onChange={(e) => setCol('id', e.target.value)}
                  />
                </th>
                <th>
                  <input
                    aria-label="Filter short description"
                    placeholder="Filter..."
                    value={colFilters.subj}
                    onChange={(e) => setCol('subj', e.target.value)}
                  />
                </th>
                <th>
                  <input
                    aria-label="Filter caller"
                    placeholder="Name..."
                    value={colFilters.caller}
                    onChange={(e) => setCol('caller', e.target.value)}
                  />
                </th>
                <th>
                  <select
                    aria-label="Filter channel"
                    value={colFilters.ch}
                    onChange={(e) => setCol('ch', e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="Email">Email</option>
                    <option value="Chat">Chat</option>
                  </select>
                </th>
                <th>
                  <select
                    aria-label="Filter category"
                    value={colFilters.cat}
                    onChange={(e) => setCol('cat', e.target.value)}
                  >
                    <option value="All">All</option>
                    {Object.keys(TAX).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__none__">Not set</option>
                  </select>
                </th>
                <th>
                  <select
                    aria-label="Filter AI confidence"
                    value={colFilters.conf}
                    onChange={(e) => setCol('conf', e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="fix">AI fix</option>
                    <option value="review">Needs review</option>
                    <option value="err">AI error</option>
                  </select>
                </th>
                <th>
                  <select
                    aria-label="Filter state"
                    value={colFilters.state}
                    onChange={(e) => setCol('state', e.target.value)}
                  >
                    <option value="All">All</option>
                    {STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </th>
                <th>
                  <select
                    aria-label="Filter auto-close"
                    value={colFilters.autoClose}
                    onChange={(e) => setCol('autoClose', e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="running">Running</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="Closed by timer">Closed by timer</option>
                    <option value="Caller confirmed">Caller confirmed</option>
                    <option value="Not running">Not running</option>
                  </select>
                </th>
                <th>
                  <select
                    aria-label="Filter assigned technician"
                    value={colFilters.tech}
                    onChange={(e) => setCol('tech', e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="__unassigned__">Unassigned</option>
                    <option value="__ai__">AI quick fix</option>
                    {Object.keys(state.cfg.techs).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </th>
                <th>
                  <input
                    aria-label="Filter updated date or time"
                    placeholder="25 Dec..."
                    value={colFilters.updated}
                    onChange={(e) => setCol('updated', e.target.value)}
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr
                  key={x.id}
                  style={ui.ck[x.id] ? { background: '#FFF3E6' } : undefined}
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
            No incidents match. Clear the filters or pick another state.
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
