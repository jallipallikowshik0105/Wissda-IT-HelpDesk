import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './lib/api.js';
import { Header } from './components/Header.jsx';
import { ClockBar } from './components/ClockBar.jsx';
import { Toast } from './components/Toast.jsx';
import { HomeView } from './components/HomeView.jsx';
import { QueueView } from './components/QueueView.jsx';
import { DetailView } from './components/DetailView.jsx';
import { MailboxView } from './components/MailboxView.jsx';
import { LogsView } from './components/LogsView.jsx';
import { SettingsView } from './components/SettingsView.jsx';

const INITIAL_UI = {
  tab: 'All',
  q: '',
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

const INITIAL_MAIL = {
  sel: 'new',
  subject: '',
  body: '',
  reply: '',
};

const AUTO_REFRESH_MS = 20_000;

export default function App() {
  const [data, setData] = useState(null);
  const [storageMode, setStorageMode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [view, setView] = useState('home');
  const [selectedId, setSelectedId] = useState(null);
  const [ui, setUi] = useState(INITIAL_UI);
  const [mail, setMail] = useState(INITIAL_MAIL);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);
  const busyRef = useRef(false);
  const refreshingRef = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const showToast = useCallback((msg) => {
    if (!msg) return;
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 5500);
  }, []);

  const loadInitial = useCallback(async () => {
    try {
      setError('');
      const [health, state] = await Promise.all([api.health(), api.getState()]);
      setStorageMode(health.storage || '');
      setData(state);
    } catch (err) {
      setError(
        err?.message || 'Unable to connect to the Node.js backend at http://localhost:4000.'
      );
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  // Silent background refresh (preserves drafts, search, and open view)
  const refreshState = useCallback(async ({ showFeedback = false } = {}) => {
    if (busyRef.current || refreshingRef.current) return;
    try {
      refreshingRef.current = true;
      setRefreshing(true);
      const state = await api.getState();
      // Only apply if a user mutation didn't start while we were fetching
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
  }, [showToast]);

  // Auto-refresh every 20 seconds while tab is visible (and immediately on tab focus)
  useEffect(() => {
    if (!autoRefresh || !data || error) return undefined;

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
  }, [autoRefresh, data, error, refreshState]);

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
  const patchMail = (patch) => setMail((prev) => ({ ...prev, ...patch }));

  const navigate = (nextView) => {
    setView(nextView);
    window.scrollTo(0, 0);
  };

  const openIncident = (id) => {
    setSelectedId(id);
    patchUi({ draft: '' });
    navigate('detail');
  };

  const openTab = (tab, keepSearch = false) => {
    patchUi({ tab, page: 0, ck: {}, ...(keepSearch ? {} : { q: '' }) });
    navigate('queue');
  };

  const findQuery = (query) => {
    patchUi({ q: query, tab: 'All', page: 0, ck: {} });
    navigate('queue');
  };

  const openMailThread = (id) => {
    patchMail({ sel: id, reply: '' });
    navigate('mail');
  };

  if (error) {
    return (
      <>
        <Header view={view} onNavigate={navigate} />
        <main style={{ flex: '1 0 auto', width: '100%' }}>
          <div className="wrap">
            <section className="card st" style={{ background: '#FFE3DB' }}>
              <h1>Could not connect to backend API</h1>
              <p>{error}</p>
              <p className="mute">
                Start the Node.js server with <code>npm run dev:backend</code> (port 4000) and
                refresh this page.
              </p>
              <div>
                <button type="button" className="b r" onClick={loadInitial}>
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
        <Header view={view} onNavigate={navigate} />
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
      <Header view={view} onNavigate={navigate} />

      <main style={{ flex: '1 0 auto', width: '100%' }}>
        {view === 'home' && (
          <HomeView
            state={data}
            ui={ui}
            busy={busy}
            onUiChange={patchUi}
            onNavigate={navigate}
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
            onUiChange={patchUi}
            onNavigate={navigate}
            onSetState={(id, st) => runAction(() => api.setIncidentState(id, st))}
            onUpdateIncident={(id, patch) =>
              runAction(() => api.updateIncident(id, patch))
            }
            onPostMessage={(id, mode, body) =>
              runAction(
                () => api.postMessage(id, { mode, body }),
                () => patchUi({ draft: '' })
              )
            }
            onOpenMailThread={openMailThread}
          />
        )}

        {view === 'mail' && (
          <MailboxView
            state={data}
            mail={mail}
            busy={busy}
            onMailChange={patchMail}
            onSendMail={(subject, body) =>
              runAction(
                () => api.sendMail({ subject, body }),
                (res) =>
                  patchMail({
                    subject: '',
                    body: '',
                    sel: res?.selectedThread || 'new',
                  })
              )
            }
            onReplyMail={(incidentId, body) =>
              runAction(
                () => api.replyMail({ incidentId, body }),
                () => patchMail({ reply: '' })
              )
            }
            onOpenIncident={openIncident}
          />
        )}

        {view === 'logs' && (
          <LogsView
            state={data}
            ui={ui}
            onUiChange={patchUi}
            onOpenIncident={openIncident}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            state={data}
            ui={ui}
            busy={busy}
            onUiChange={patchUi}
            onUpdateSettings={(patch) => runAction(() => api.updateSettings(patch))}
            onTestConnection={() => runAction(() => api.testConnection())}
            onOutlookSubscribe={() => runAction(() => api.outlookSubscribe())}
            onOutlookSync={() => runAction(() => api.outlookSync())}
          />
        )}
      </main>

      <Toast message={toastMsg} />

      <ClockBar
        now={data.now}
        storageMode={storageMode}
        busy={busy}
        refreshing={refreshing}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
        onRefresh={() => refreshState({ showFeedback: true })}
        onAdvance={(hours) => runAction(() => api.advanceClock(hours))}
        onReset={() =>
          runAction(
            () => api.resetAll(),
            () => {
              setUi(INITIAL_UI);
              setMail(INITIAL_MAIL);
              setSelectedId(null);
              navigate('home');
            }
          )
        }
      />
    </>
  );
}
