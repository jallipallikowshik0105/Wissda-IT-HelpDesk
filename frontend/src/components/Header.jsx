import { NAV } from '../lib/constants.js';

export function Header({
  view,
  onNavigate,
  currentUser,
  onLogout,
  busy,
  refreshing,
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
}) {
  const isAdmin = currentUser?.role === 'Admin';
  const navItems = NAV.filter(([key]) => key !== 'settings' || isAdmin);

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
        {navItems.map(([key, label]) => {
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
      <div className="row" style={{ gap: 8 }}>
        {onRefresh && (
          <>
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
          </>
        )}
        {currentUser && (
          <div className="row" style={{ gap: 8, marginLeft: 4 }}>
            <span style={{ color: '#D3E8E8', fontSize: 14, whiteSpace: 'nowrap' }}>
              <b style={{ color: '#fff' }}>{currentUser.name}</b>{' '}
              <span
                className="pill"
                style={{
                  background: currentUser.role === 'Admin' ? '#FFC845' : '#1D555E',
                  color: currentUser.role === 'Admin' ? '#0C2B31' : '#9FE3DC',
                  fontSize: 12,
                  padding: '1px 8px',
                }}
              >
                {currentUser.role}
              </span>
            </span>
            {onLogout && (
              <button
                type="button"
                className="b d"
                style={{ minHeight: 36, padding: '4px 12px', fontSize: 14 }}
                onClick={onLogout}
              >
                Sign out
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
