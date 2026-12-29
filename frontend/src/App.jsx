import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getAuthToken, setAuthToken, setUnauthorizedHandler } from './lib/api.js';
import { Header } from './components/Header.jsx';
import { Toast } from './components/Toast.jsx';
import { HomeView } from './components/HomeView.jsx';
import { QueueView } from './components/QueueView.jsx';
import { DetailView } from './components/DetailView.jsx';
import { LogsView } from './components/LogsView.jsx';
import { SettingsView } from './components/SettingsView.jsx';
import { LoginView } from './components/LoginView.jsx';
import { TrackingView } from './components/TrackingView.jsx';

const INITIAL_UI = {
  tab: 'All',
  q: '',
  sort: 'updated',
  page: 0,
  ck: {},
  range: '30',
  ch: 'All',
  mode: 'reply',
  draft: '',
  set: 'mail',
  logT: 'All',
  logR: 'All',
  logQ: '',
  prev: 'fix',
};

const AUTO_REFRESH_MS = 20_000;

function parseTrackingRoute() {
  const m = window.location.pathname.match(/^\/track\/([^/?#]+)/i);
  if (!m) return null;
  const params = new URLSearchParams(window.location.search);
  return {
    ticketId: decodeURIComponent(m[1]),
    token: params.get('t') || '',
  };
}

export default function App() {
  const trackingRoute = parseTrackingRoute();
  if (trackingRoute) {
    return (
      <TrackingView
        ticketId={trackingRoute.ticketId}
        token={trackingRoute.token}
      />
    );
  }

  return <HelpdeskApp />;
}

function parseIncidentRoute() {
  const m = window.location.pathname.match(/^\/incidents\/([^/?#]+)/i);
  return m ? decodeURIComponent(m[1]) : null;
}

function HelpdeskApp() {
  const initialIncidentId = useRef(parseIncidentRoute());
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [data, setData] = useState(null);
  const [mailbox, setMailbox] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [view, setView] = useState(initialIncidentId.current ? 'detail' : 'home');
  const [selectedId, setSelectedId] = useState(initialIncidentId.current);
  const [ui, setUi] = useState(INITIAL_UI);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);
  const busyRef = useRef(false);
  const refreshingRef = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const handleLogout = useCallback(() => {
    api.logout().catch(() => {});
    setAuthToken('');
    setCurrentUser(null);
    setData(null);
    setSelectedId(null);
    initialIncidentId.current = null;
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    setView('home');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken('');
      setCurrentUser(null);
      setData(null);
    });
  }, []);

  const showToast = useCallback((msg) => {
    if (!msg) return;
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 5500);
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      setError('');
      const [health, state] = await Promise.all([api.health(), api.getState()]);
      setMailbox(health.mailbox || '');
      setData(state);
    } catch (err) {
      if (err?.status === 401) return;
      setError(
        err?.message || 'Unable to connect to the Node.js backend.'
      );
    }
  }, []);

  // Verify existing session token on initial load
  useEffect(() => {
    let active = true;
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return undefined;
    }
    api
      .me()
      .then((res) => {
        if (!active) return;
        setCurrentUser(res.user);
      })
      .catch(() => {
        if (!active) return;
        setAuthToken('');
        setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load workspace once signed in
  useEffect(() => {
    if (currentUser) {
      loadWorkspace();
    }
  }, [currentUser, loadWorkspace]);

  // Silent background refresh (preserves drafts, search, and open view)
  const refreshState = useCallback(
    async ({ showFeedback = false } = {}) => {
      if (busyRef.current || refreshingRef.current || !currentUser) return;
      try {
        refreshingRef.current = true;
        setRefreshing(true);
        const state = await api.getState();
        if (!busyRef.current && state) {
          setData(state);
          if (showFeedback) showToast('Refreshed.');
        }
      } catch {
        if (showFeedback) showToast('Could not refresh right now.');
      } finally {
        refreshingRef.current = false;
        setRefreshing(false);
      }
    },
    [showToast, currentUser]
  );

  // Auto-refresh every 20 seconds while tab is visible (and immediately on tab focus)
  useEffect(() => {
    if (!autoRefresh || !currentUser || !data || error) return undefined;

    const tick = () => {
      if (!document.hidden) refreshState();
    };
    const id = setInterval(tick, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) refreshState();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [autoRefresh, currentUser, data, error, refreshState]);

  const runAction = useCallback(
    async (fn, onResult) => {
      try {
        setBusy(true);
        const res = await fn();
        if (res?.state) setData(res.state);
        if (res?.toast) showToast(res.toast);
        if (onResult) onResult(res);
      } catch (err) {
        showToast(err?.message || 'Something went wrong.');
      } finally {
        setBusy(false);
      }
    },
    [showToast]
  );

  const patchUi = (patch) => setUi((prev) => ({ ...prev, ...patch }));

  const navigate = (nextView) => {
    if ((nextView === 'settings' || nextView === 'logs') && currentUser?.role !== 'Admin') {
      return;
    }
    setView(nextView);
    if (nextView !== 'detail' && window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    window.scrollTo(0, 0);
  };

  const openIncident = (id) => {
    setSelectedId(id);
    patchUi({ draft: '' });
    setView('detail');
    window.history.replaceState({}, '', `/incidents/${encodeURIComponent(id)}`);
    window.scrollTo(0, 0);
  };

  const openTab = (tab, keepSearch = false) => {
    patchUi({ tab, page: 0, ck: {}, ...(keepSearch ? {} : { q: '' }) });
    navigate('queue');
  };

  const findQuery = (query) => {
    patchUi({ q: query, tab: 'All', page: 0, ck: {} });
    navigate('queue');
  };

  if (authChecking) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--deep)',
          display: 'grid',
          placeItems: 'center',
          color: '#C9D2E3',
          fontWeight: 600,
        }}
      >
        Loading Wissda IT Help Desk...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginView
        onLoggedIn={(user) => {
          setCurrentUser(user);
          if (initialIncidentId.current) {
            setSelectedId(initialIncidentId.current);
            setView('detail');
          } else {
            setView('home');
          }
        }}
      />
    );
  }

  if (error) {
    return (
      <>
        <Header
          view={view}
          onNavigate={navigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
        <main style={{ flex: '1 0 auto', width: '100%' }}>
          <div className="wrap">
            <section className="card st" style={{ background: '#FFE3DB' }}>
              <h1>Could not connect to backend API</h1>
              <p>{error}</p>
              <div>
                <button type="button" className="b r" onClick={loadWorkspace}>
                  Retry
                </button>
              </div>
            </section>
          </div>
        </main>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <Header
          view={view}
          onNavigate={navigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
        <main style={{ flex: '1 0 auto', width: '100%' }}>
          <div className="wrap">
            <section className="card">
              <p className="mute">Loading Wissda IT Help Desk...</p>
            </section>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header
        view={view}
        onNavigate={navigate}
        currentUser={currentUser}
        onLogout={handleLogout}
        busy={busy}
        refreshing={refreshing}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
        onRefresh={() => refreshState({ showFeedback: true })}
      />

      <main style={{ flex: '1 0 auto', width: '100%' }}>
        {view === 'home' && (
          <HomeView
            state={data}
            ui={ui}
            mailbox={mailbox}
            busy={busy}
            showDashboard={currentUser.role !== 'Viewer'}
            onUiChange={patchUi}
            onOpenIncident={openIncident}
            onOpenTab={openTab}
            onFind={findQuery}
            onChatAsk={(payload) => runAction(() => api.chatAsk(payload))}
            onChatYes={() => runAction(() => api.chatYes())}
            onChatNo={() => runAction(() => api.chatNo())}
            onChatCreate={(subj) => runAction(() => api.chatCreate(subj))}
            onChatReset={() => runAction(() => api.chatReset())}
          />
        )}

        {view === 'queue' && (
          <QueueView
            state={data}
            ui={ui}
            busy={busy}
            onUiChange={patchUi}
            onNavigate={navigate}
            onOpenIncident={openIncident}
            onBulkUpdate={(ids, action, value) =>
              runAction(
                () => api.bulkUpdate({ ids, action, value }),
                () => patchUi({ ck: {} })
              )
            }
            onToast={showToast}
          />
        )}

        {view === 'detail' && (
          <DetailView
            state={data}
            incidentId={selectedId}
            ui={ui}
            busy={busy}
            currentUser={currentUser}
            onUiChange={patchUi}
            onNavigate={navigate}
            onSetState={(id, st, extra) =>
              runAction(() => api.setIncidentState(id, st, extra))
            }
            onUpdateIncident={(id, patch) =>
              runAction(() => api.updateIncident(id, patch))
            }
            onPostMessage={(id, mode, body) =>
              runAction(
                () => api.postMessage(id, { mode, body }),
                () => patchUi({ draft: '' })
              )
            }
            onToast={showToast}
          />
        )}

        {view === 'logs' && currentUser.role === 'Admin' && (
          <LogsView
            state={data}
            ui={ui}
            onUiChange={patchUi}
            onOpenIncident={openIncident}
          />
        )}

        {view === 'settings' && currentUser.role === 'Admin' && (
          <SettingsView
            state={data}
            ui={ui}
            busy={busy}
            currentUser={currentUser}
            onUiChange={patchUi}
            onUpdateSettings={(patch) => runAction(() => api.updateSettings(patch))}
            onTestConnection={() => runAction(() => api.testConnection())}
            onOutlookSubscribe={() => runAction(() => api.outlookSubscribe())}
            onOutlookSync={() => runAction(() => api.outlookSync())}
            onToast={showToast}
            onRefreshState={() => refreshState({ showFeedback: false })}
          />
        )}
      </main>

      <Toast message={toastMsg} />
    </>
  );
}
