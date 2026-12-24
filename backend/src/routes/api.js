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
import { env, isGraphConfigured } from '../config/env.js';
import {
  createOrRenewSubscription,
  listSubscriptions,
  testGraphConnection,
} from '../services/graphService.js';
import { processGraphMessage, syncInboxNow } from '../services/emailSyncService.js';

const router = Router();

const wrap = (fn) => async (req, res, next) => {
  try {
    const result = await fn(req, res);
    if (result !== undefined) res.json(result);
  } catch (err) {
    next(err);
  }
};

function resolveWebhookUrl(req) {
  if (env.publicBaseUrl) {
    return `${env.publicBaseUrl}/api/outlook/webhook`;
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .toString()
    .split(',')[0]
    .trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  return host ? `${proto}://${host}/api/outlook/webhook` : '';
}

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    storage: store.getStorageMode(),
    geminiLive: Boolean(env.geminiApiKey),
    outlookConfigured: isGraphConfigured,
    mailbox: isGraphConfigured ? env.helpDeskMailbox : null,
  });
});

router.get('/state', wrap(() => getState()));

// Chat
router.post('/chat/ask', wrap((req) => chatAsk(req.body || {})));
router.post('/chat/yes', wrap(() => chatYes()));
router.post('/chat/no', wrap(() => chatNo()));
router.post('/chat/create', wrap((req) => chatCreate(req.body || {})));
router.post('/chat/reset', wrap(() => chatReset()));

// Employee mailbox (simulated UI)
router.post('/mail/send', wrap((req) => sendMail(req.body || {})));
router.post('/mail/reply', wrap((req) => replyMail(req.body || {})));

// Real Outlook / Microsoft Graph integration
router.get(
  '/outlook/status',
  wrap(async (req) => {
    const webhookUrl = resolveWebhookUrl(req);
    if (!isGraphConfigured) {
      return {
        configured: false,
        mailbox: null,
        webhookUrl,
        subscriptions: [],
      };
    }
    let subscriptions = [];
    let error = null;
    try {
      subscriptions = await listSubscriptions();
    } catch (err) {
      error = err?.message || 'Could not load subscriptions.';
    }
    return {
      configured: true,
      mailbox: env.helpDeskMailbox,
      webhookUrl,
      subscriptions,
      error,
    };
  })
);

// Real-time Microsoft Graph change-notification webhook
router.post('/outlook/webhook', async (req, res) => {
  // 1. Validation handshake when creating a Graph subscription
  const validationToken = req.query?.validationToken;
  if (validationToken) {
    res.setHeader('Content-Type', 'text/plain');
    return res.status(200).send(String(validationToken));
  }

  // 2. Process incoming notifications synchronously before responding
  //    (Vercel freezes serverless containers once the response finishes)
  try {
    const items = Array.isArray(req.body?.value) ? req.body.value : [];
    for (const n of items) {
      if (n.clientState && n.clientState !== env.graphClientState) {
        console.warn('[Graph Webhook] Ignored notification with invalid clientState');
        continue;
      }
      const messageId = n.resourceData?.id;
      if (messageId) {
        await processGraphMessage(messageId);
      }
    }
  } catch (err) {
    console.error('[Graph Webhook Error]', err?.message || err);
  }

  return res.status(202).json({ ok: true });
});

router.post(
  '/outlook/subscribe',
  wrap(async (req) => {
    const webhookUrl = req.body?.webhookUrl || resolveWebhookUrl(req);
    const result = await createOrRenewSubscription(webhookUrl);
    return {
      ...result,
      webhookUrl,
      toast:
        result.action === 'renewed'
          ? 'Real-time Outlook webhook renewed.'
          : 'Real-time Outlook webhook enabled! New emails will arrive automatically.',
    };
  })
);

router.post('/outlook/sync', wrap(() => syncInboxNow(20)));

// Daily Vercel Cron: renew Graph webhook subscription + catch-up unread sync
router.get(
  '/outlook/renew',
  wrap(async (req, res) => {
    if (env.cronSecret) {
      const auth = req.headers.authorization || '';
      if (auth !== `Bearer ${env.cronSecret}`) {
        res.status(401).json({ error: 'Unauthorized' });
        return undefined;
      }
    }
    if (!isGraphConfigured) {
      return { ok: true, skipped: true, reason: 'graph_not_configured' };
    }
    const webhookUrl = resolveWebhookUrl(req);
    const sub = await createOrRenewSubscription(webhookUrl);
    const sync = await syncInboxNow(20);
    return { ok: true, subscription: sub, sync: sync.summary };
  })
);

// Incidents
router.post('/incidents/bulk', wrap((req) => bulkUpdate(req.body || {})));
router.patch('/incidents/:id', wrap((req) => updateIncident(req.params.id, req.body || {})));
router.post('/incidents/:id/state', wrap((req) => setIncidentState(req.params.id, req.body?.state)));
router.post('/incidents/:id/post', wrap((req) => postIncidentMessage(req.params.id, req.body || {})));

// Settings
router.patch('/settings', wrap((req) => updateSettings(req.body || {})));
router.post(
  '/settings/test',
  wrap(async () => {
    if (!isGraphConfigured) {
      return {
        ok: true,
        live: false,
        toast:
          'Simulated check passed. Add AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, and HELP_DESK_MAILBOX in Vercel to connect live Outlook.',
      };
    }
    const info = await testGraphConnection();
    return {
      ...info,
      live: true,
      toast: `Connected to ${info.mailbox}! (${info.unreadMessages} unread, ${info.activeSubscriptions} active webhook${info.activeSubscriptions === 1 ? '' : 's'})`,
    };
  })
);

// Prototype clock & reset
router.post('/clock/advance', wrap((req) => advanceClock(req.body?.hours)));
router.post('/reset', wrap(() => resetAll()));

export default router;
