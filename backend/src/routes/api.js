import { Router } from 'express';
import {
  getState,
  chatAsk,
  chatYes,
  chatNo,
  chatCreate,
  chatReset,
  sendMail,
  replyMail,
  postIncidentMessage,
  setIncidentState,
  updateIncident,
  bulkUpdate,
  updateSettings,
  advanceClock,
  resetAll,
} from '../services/helpdeskService.js';
import { store } from '../services/incidentStore.js';
import { env } from '../config/env.js';

const router = Router();

const wrap = (fn) => async (req, res, next) => {
  try {
    const result = await fn(req, res);
    if (result !== undefined) res.json(result);
  } catch (err) {
    next(err);
  }
};

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    storage: store.getStorageMode(),
    geminiLive: Boolean(env.geminiApiKey),
  });
});

router.get('/state', wrap(() => getState()));

// Chat
router.post('/chat/ask', wrap((req) => chatAsk(req.body || {})));
router.post('/chat/yes', wrap(() => chatYes()));
router.post('/chat/no', wrap(() => chatNo()));
router.post('/chat/create', wrap((req) => chatCreate(req.body || {})));
router.post('/chat/reset', wrap(() => chatReset()));

// Employee mailbox
router.post('/mail/send', wrap((req) => sendMail(req.body || {})));
router.post('/mail/reply', wrap((req) => replyMail(req.body || {})));

// Incidents
router.post('/incidents/bulk', wrap((req) => bulkUpdate(req.body || {})));
router.patch('/incidents/:id', wrap((req) => updateIncident(req.params.id, req.body || {})));
router.post('/incidents/:id/state', wrap((req) => setIncidentState(req.params.id, req.body?.state)));
router.post('/incidents/:id/post', wrap((req) => postIncidentMessage(req.params.id, req.body || {})));

// Settings
router.patch('/settings', wrap((req) => updateSettings(req.body || {})));
router.post('/settings/test', (_req, res) => {
  res.json({ ok: true, toast: 'Connection works. This check is simulated.' });
});

// Prototype clock & reset
router.post('/clock/advance', wrap((req) => advanceClock(req.body?.hours)));
router.post('/reset', wrap(() => resetAll()));

export default router;
