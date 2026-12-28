import { useState } from 'react';
import { api, setAuthToken } from '../lib/api.js';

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

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--deep)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
      }}
    >
      <div
        className="card st"
        style={{
          width: 'min(440px, 100%)',
          padding: 32,
          gap: 20,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.28)',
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
            <div className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
              <input
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="b"
                style={{ minHeight: 44, padding: '0 14px', flex: 'none' }}
                onClick={() => setShowPwd((v) => !v)}
              >
                {showPwd ? 'Hide' : 'Show'}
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

          <button type="submit" className="b p" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
