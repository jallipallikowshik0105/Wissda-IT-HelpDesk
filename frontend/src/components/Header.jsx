import { NAV } from '../lib/constants.js';

export function Header({
  view,
  onNavigate,
  busy,
  refreshing,
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
}) {
  return (
    <header>
      <button
        type="button"
        className="brand-btn"
        onClick={() => onNavigate('home')}
        aria-label="Wissda Home"
      >
        <img src="/wissda-logo.png" alt="Wissda" className="brand-logo" />
      </button>
      <nav aria-label="Main">
        {NAV.map(([key, label]) => {
          const active = view === key || (key === 'queue' && view === 'detail');
          return (
            <button
              key={key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(key)}
            >
              {label}
            </button>
          );
        })}
      </nav>
      {onRefresh && (
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="storage-badge"
            style={{
              marginLeft: 0,
              border: 0,
              cursor: 'pointer',
              padding: '6px 11px',
              background: autoRefresh ? '#12805C' : '#435560',
              color: '#fff',
            }}
            title="Click to pause or resume 20-second auto-refresh"
            onClick={onToggleAutoRefresh}
          >
            {refreshing ? 'Syncing...' : autoRefresh ? 'Live · 20s' : 'Auto-refresh off'}
          </button>
          <button
            type="button"
            className="b d"
            style={{ minHeight: 36, padding: '4px 12px', fontSize: 14 }}
            disabled={busy || refreshing}
            onClick={onRefresh}
          >
            Refresh
          </button>
        </div>
      )}
    </header>
  );
}
