import { useState } from 'react';
import { api, setAuthToken } from '../lib/api.js';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'demo.admin@wissda.com', pwd: 'DemoAdmin@2026' },
  { role: 'Technician', email: 'sofia.reyes@wissda.com', pwd: 'DemoTech@2026' },
  { role: 'Viewer', email: 'demo.viewer@wissda.com', pwd: 'DemoView@2026' },
];

export function LoginView({ onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.login(email.trim(), password);
      setAuthToken(res.token);
      onLoggedIn(res.user);
    } catch (err) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.pwd);
    setError('');
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at 50% 45%, #102657 0%, #0A1633 48%, #05080F 100%)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
      }}
    >
      <div
        className="card st"
        style={{
          width: 'min(450px, 100%)',
          padding: 32,
          gap: 20,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div className="st" style={{ gap: 12, justifyItems: 'start' }}>
          <img
            src="/wissda-logo.png"
            alt="Wissda"
            style={{ height: 34, width: 'auto', display: 'block' }}
          />
          <div>
            <h1 style={{ fontSize: 28 }}>IT Help Desk Sign in</h1>
            <p className="mute" style={{ marginTop: 4 }}>
              Sign in with your assigned account to manage tickets.
            </p>
          </div>
        </div>

        <form className="st" onSubmit={handleSubmit}>
          <label className="f">
            <b>Email</b>
            <input
              type="email"
              required
              autoFocus
              autoComplete="email"
              placeholder="name@wissda.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="f">
            <b>Password</b>
            <div style={{ position: 'relative' }}>
              <input
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingRight: 44 }}
              />
              <button
                type="button"
                className="pwd-eye-btn"
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                onClick={() => setShowPwd((v) => !v)}
              >
                {showPwd ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                )}
              </button>
            </div>
          </label>

          {error && (
            <div
              style={{
                background: '#FFE3DB',
                color: '#8F2410',
                padding: '10px 14px',
                borderRadius: 10,
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <button type="submit" className="b y" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div
          style={{
            borderTop: '1px solid var(--line)',
            paddingTop: 14,
            display: 'grid',
            gap: 8,
          }}
        >
          <span className="mute" style={{ fontSize: 13, fontWeight: 600 }}>
            Quick fill demo accounts
          </span>
          <div className="row" style={{ gap: 6 }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="b"
                style={{ minHeight: 34, padding: '4px 12px', fontSize: 13 }}
                onClick={() => fillDemo(acc)}
              >
                {acc.role}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
