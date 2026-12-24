import { NAV } from '../lib/constants.js';

export function Header({ view, onNavigate }) {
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
    </header>
  );
}
