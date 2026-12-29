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
  const navItems = NAV.filter(
    ([key]) => (key !== 'settings' && key !== 'logs') || isAdmin
  );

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
                background: autoRefresh ? '#059669' : '#64748B',
                color: '#fff',
              }}
              title="Click to pause or resume 20-second auto-refresh"
              onClick={onToggleAutoRefresh}
            >
              {refreshing ? 'Syncing...' : autoRefresh ? 'Live · 20s' : 'Auto-refresh off'}
            </button>
            <button
              type="button"
              className="b hdr"
              disabled={busy || refreshing}
              onClick={onRefresh}
            >
              Refresh
            </button>
          </>
        )}
        {currentUser && (
          <div className="row" style={{ gap: 8, marginLeft: 4 }}>
            <span style={{ color: '#C7CCD4', fontSize: 14, whiteSpace: 'nowrap' }}>
              <b style={{ color: '#FFFFFF' }}>{currentUser.name}</b>{' '}
              <span
                className="pill"
                style={{
                  background: currentUser.role === 'Admin' ? '#FF8200' : 'rgba(255,255,255,0.16)',
                  color: currentUser.role === 'Admin' ? '#0B0D10' : '#FFFFFF',
                  fontSize: 12,
                  padding: '2px 9px',
                  fontWeight: 700,
                }}
              >
                {currentUser.role}
              </span>
            </span>
            {onLogout && (
              <button
                type="button"
                className="b hdr"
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
