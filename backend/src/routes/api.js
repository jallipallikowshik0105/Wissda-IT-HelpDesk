import { Router } from 'express';
import {
  getState,
  getPublicTicketView,
  syncTechnicianToConfig,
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
import {
  authenticate,
  createUser,
  deleteUser,
  listUsers,
  requireAuth,
  requireRole,
  updateUser,
} from '../services/authService.js';
import { store } from '../services/incidentStore.js';
import { env, isGraphConfigured } from '../config/env.js';
import {
  buildWelcomeUserEmailHtml,
  createOrRenewSubscription,
  listSubscriptions,
  sendGraphEmail,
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

function actorFromReq(req) {
  if (req.user?.role === 'Admin') return 'Admin';
  return req.user?.name || 'Admin';
}

// =============================================================================
// PUBLIC ENDPOINTS (No login required)
// =============================================================================

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    storage: store.getStorageMode(),
    geminiLive: Boolean(env.geminiApiKey),
    outlookConfigured: isGraphConfigured,
    mailbox: isGraphConfigured ? env.helpDeskMailbox : null,
  });
});

// Read-only signed caller tracking link (sent inside Outlook emails)
router.get(
  '/public/track/:id',
  wrap((req) => getPublicTicketView(req.params.id, req.query?.t))
);

// Login & Logout
router.post('/auth/login', wrap((req) => authenticate(req.body?.email, req.body?.password)));
router.post('/auth/logout', (_req, res) => res.json({ ok: true }));

// Real-time Microsoft Graph change-notification webhook (protected by clientState)
router.post('/outlook/webhook', async (req, res) => {
  const validationToken = req.query?.validationToken;
  if (validationToken) {
    res.setHeader('Content-Type', 'text/plain');
    return res.status(200).send(String(validationToken));
  }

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

// =============================================================================
// AUTHENTICATED ENDPOINTS (Login required)
// =============================================================================
router.use(requireAuth);

router.get('/auth/me', (req, res) => {
  res.json({ user: req.user });
});

router.get(
  '/state',
  wrap(async (req) => {
    const state = await getState();
    // Only Admin can view automation logs / AI payloads
    if (req.user?.role !== 'Admin') {
      return {
        ...state,
        logs: { in: [], ai: [], out: [], run: [] },
        ignored: [],
      };
    }
    return state;
  })
);

// Chat
router.post('/chat/ask', wrap((req) => chatAsk(req.body || {})));
router.post('/chat/yes', wrap(() => chatYes()));
router.post('/chat/no', wrap(() => chatNo()));
router.post('/chat/create', wrap((req) => chatCreate(req.body || {})));
router.post('/chat/reset', wrap(() => chatReset()));

// Employee mailbox (kept for backwards compatibility)
router.post('/mail/send', requireRole('Admin'), wrap((req) => sendMail(req.body || {})));
router.post('/mail/reply', requireRole('Admin'), wrap((req) => replyMail(req.body || {})));

// Incidents (Admin & Technician can modify; Viewer is read-only)
router.post(
  '/incidents/bulk',
  requireRole('Admin', 'Technician'),
  wrap((req) => bulkUpdate(req.body || {}))
);
router.patch(
  '/incidents/:id',
  requireRole('Admin', 'Technician'),
  wrap((req) => updateIncident(req.params.id, { ...(req.body || {}), actor: actorFromReq(req) }))
);
router.post(
  '/incidents/:id/state',
  requireRole('Admin', 'Technician'),
  wrap((req) =>
    setIncidentState(req.params.id, req.body?.state, {
      actor: actorFromReq(req),
      resolutionNotes: req.body?.resolutionNotes,
    })
  )
);
router.post(
  '/incidents/:id/post',
  requireRole('Admin', 'Technician'),
  wrap((req) =>
    postIncidentMessage(req.params.id, {
      ...(req.body || {}),
      actor: actorFromReq(req),
    })
  )
);

// Real Outlook / Microsoft Graph controls (Admin only)
router.get(
  '/outlook/status',
  requireRole('Admin'),
  wrap(async (req) => {
    const webhookUrl = resolveWebhookUrl(req);
    if (!isGraphConfigured) {
      return { configured: false, mailbox: null, webhookUrl, subscriptions: [] };
    }
    let subscriptions = [];
    let error = null;
    try {
      subscriptions = await listSubscriptions();
    } catch (err) {
      error = err?.message || 'Could not load subscriptions.';
    }
    return { configured: true, mailbox: env.helpDeskMailbox, webhookUrl, subscriptions, error };
  })
);

router.post(
  '/outlook/subscribe',
  requireRole('Admin'),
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

router.post('/outlook/sync', requireRole('Admin'), wrap(() => syncInboxNow(20)));

// Settings (Admin only)
router.patch('/settings', requireRole('Admin'), wrap((req) => updateSettings(req.body || {})));
router.post(
  '/settings/test',
  requireRole('Admin'),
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

// Users & Roles management (Admin only)
router.get('/users', requireRole('Admin'), wrap(async () => ({ users: await listUsers() })));

function resolveAppBaseUrl(req) {
  if (env.publicBaseUrl) return env.publicBaseUrl;
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .toString()
    .split(',')[0]
    .trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  return host ? `${proto}://${host}` : '';
}

router.post(
  '/users',
  requireRole('Admin'),
  wrap(async (req) => {
    const tempPassword = String(req.body?.password || '');
    const user = await createUser(req.body || {});
    if (user.role === 'Technician') {
      await syncTechnicianToConfig(user.name, user.active);
    }

    let emailSent = false;
    if (isGraphConfigured) {
      try {
        const appUrl = resolveAppBaseUrl(req);
        const html = buildWelcomeUserEmailHtml({
          name: user.name,
          email: user.email,
          role: user.role,
          password: tempPassword,
          appUrl,
        });
        await sendGraphEmail({
          to: user.email,
          subject: 'Welcome to Wissda IT Help Desk — Your Account Details',
          html,
        });
        emailSent = true;
      } catch (err) {
        console.error('[Graph Welcome Email Error]', user.email, err?.message || err);
      }
    }

    const users = await listUsers();
    return {
      user,
      users,
      emailSent,
      toast: emailSent
        ? `${user.name} (${user.role}) added and welcome email sent.`
        : `${user.name} (${user.role}) added.${isGraphConfigured ? ' (Welcome email failed to send — check Graph logs.)' : ''}`,
    };
  })
);

router.patch(
  '/users/:id',
  requireRole('Admin'),
  wrap(async (req) => {
    const user = await updateUser(req.params.id, req.body || {}, req.user.id);
    if (user.role === 'Technician') {
      await syncTechnicianToConfig(user.name, user.active);
    } else {
      await syncTechnicianToConfig(user.name, false);
    }
    const users = await listUsers();
    return { user, users, toast: `Updated ${user.name}.` };
  })
);

router.delete(
  '/users/:id',
  requireRole('Admin'),
  wrap(async (req) => {
    const before = (await listUsers()).find((u) => String(u.id) === String(req.params.id));
    await deleteUser(req.params.id, req.user.id);
    if (before && before.role === 'Technician') {
      await syncTechnicianToConfig(before.name, false);
    }
    const users = await listUsers();
    return { ok: true, users, toast: 'User removed.' };
  })
);

// Prototype clock & reset (Admin only)
router.post('/clock/advance', requireRole('Admin'), wrap((req) => advanceClock(req.body?.hours)));
router.post('/reset', requireRole('Admin'), wrap(() => resetAll()));

export default router;
