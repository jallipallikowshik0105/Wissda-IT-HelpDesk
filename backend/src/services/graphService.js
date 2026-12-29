import { env, isGraphConfigured } from '../config/env.js';

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const MAX_MAIL_SUB_MINUTES = 4200; // Graph max for mail resources is 4230 min (~2.9 days)

let cachedToken = null;
let tokenExpiresAt = 0;

function ensureConfigured() {
  if (!isGraphConfigured) {
    const missing = [
      !env.azureTenantId && 'AZURE_TENANT_ID',
      !env.azureClientId && 'AZURE_CLIENT_ID',
      !env.azureClientSecret && 'AZURE_CLIENT_SECRET',
      !env.helpDeskMailbox && 'HELP_DESK_MAILBOX',
    ].filter(Boolean);
    const err = new Error(`Microsoft Graph is not configured. Missing: ${missing.join(', ')}`);
    err.status = 400;
    throw err;
  }
}

export async function getAccessToken() {
  ensureConfigured();
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }

  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(env.azureTenantId)}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: env.azureClientId,
    client_secret: env.azureClientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = new Error(
      `Azure OAuth failed (${res.status}): ${data.error_description || data.error || 'Check Tenant ID, Client ID, and Client Secret.'}`
    );
    err.status = 502;
    throw err;
  }

  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  return cachedToken;
}

async function graphRequest(path, options = {}) {
  const token = await getAccessToken();
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Microsoft Graph error (${res.status})`;
    const err = new Error(msg);
    err.status = res.status >= 400 && res.status < 600 ? res.status : 502;
    throw err;
  }
  return data;
}

export function stripHtmlToText(html = '') {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function testGraphConnection() {
  ensureConfigured();
  const mailbox = encodeURIComponent(env.helpDeskMailbox);
  const inbox = await graphRequest(
    `/users/${mailbox}/mailFolders/Inbox?$select=displayName,totalItemCount,unreadItemCount`
  );
  const subs = await listSubscriptions().catch(() => []);
  return {
    ok: true,
    mailbox: env.helpDeskMailbox,
    folder: inbox?.displayName || 'Inbox',
    totalMessages: inbox?.totalItemCount ?? 0,
    unreadMessages: inbox?.unreadItemCount ?? 0,
    activeSubscriptions: subs.length,
    subscriptions: subs,
  };
}

export async function fetchMessage(messageId) {
  ensureConfigured();
  const mailbox = encodeURIComponent(env.helpDeskMailbox);
  const id = encodeURIComponent(messageId);
  return graphRequest(
    `/users/${mailbox}/messages/${id}?$select=id,subject,from,sender,body,bodyPreview,receivedDateTime,internetMessageId,isRead,isDraft,conversationId,toRecipients`
  );
}

export async function fetchRecentUnread(limit = 20) {
  ensureConfigured();
  const mailbox = encodeURIComponent(env.helpDeskMailbox);
  const data = await graphRequest(
    `/users/${mailbox}/mailFolders/Inbox/messages?$filter=isRead eq false&$top=${Math.min(50, limit)}&$orderby=receivedDateTime desc&$select=id,subject,from,receivedDateTime,isDraft`
  );
  return data?.value || [];
}

export async function markMessageRead(messageId) {
  ensureConfigured();
  const mailbox = encodeURIComponent(env.helpDeskMailbox);
  const id = encodeURIComponent(messageId);
  await graphRequest(`/users/${mailbox}/messages/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ isRead: true }),
  });
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

export function buildOutboundEmailHtml({ callerName, incId, event, fixHead, trackingUrl }) {
  const greetingName = escapeHtml((callerName || 'there').trim());
  const safeId = escapeHtml(incId);
  const isAdmin = event.who === 'Admin';
  const signOff =
    event.kind === 'tech' || (event.kind === 'closed' && event.who)
      ? isAdmin
        ? 'Admin · Wissda IT Help Desk'
        : `${escapeHtml(event.who)} · Wissda IT Help Desk`
      : 'Wissda IT Help Desk';

  let bodyHtml = '';
  if (event.kind === 'fix') {
    const stepsHtml = (event.steps || [])
      .map((s) => `<li style="margin:8px 0;line-height:1.55;">${escapeHtml(s)}</li>`)
      .join('');
    bodyHtml = `
      <p style="margin:0 0 14px;">${escapeHtml(event.b || '')} Your number is <strong>${safeId}</strong>.</p>
      <p style="margin:0 0 8px;"><strong>${escapeHtml(fixHead || 'Suggested quick fix')}</strong></p>
      <ol style="margin:0 0 18px;padding-left:22px;">${stepsHtml}</ol>
      <div style="background:#FFEFC7;color:#5A3800;border-radius:10px;padding:12px 16px;white-space:pre-line;line-height:1.5;margin:0 0 16px;">${escapeHtml(event.note || '')}</div>
    `;
  } else if (event.kind === 'ack') {
    bodyHtml = `
      <p style="margin:0 0 14px;">${escapeHtml(event.b || '')} Your number is <strong>${safeId}</strong>. A technician will look at this and reply to you here.</p>
    `;
  } else if (event.kind === 'closed') {
    const resolutionHtml = event.note
      ? `
        <div style="background:#D7F5E8;color:#084D39;border-radius:10px;padding:12px 16px;margin:0 0 16px;line-height:1.55;">
          <p style="margin:0;white-space:pre-line;"><strong>Resolution notes:</strong> ${escapeHtml(event.note)}</p>
        </div>
      `
      : '';
    bodyHtml = `
      <p style="margin:0 0 14px;">${escapeHtml(event.b || `We closed ${incId}.`)}</p>
      ${resolutionHtml}
      <p style="margin:0 0 14px;">Reply to this email if the problem comes back and we'll reopen it.</p>
    `;
  } else {
    bodyHtml = `<p style="margin:0 0 14px;white-space:pre-line;line-height:1.55;">${escapeHtml(event.b || '')}</p>`;
  }

  const trackBtnHtml = trackingUrl
    ? `
      <p style="margin:18px 0 6px;">
        <a href="${escapeHtml(trackingUrl)}" target="_blank" rel="noopener noreferrer"
           style="display:inline-block;background:#FF8200;color:#0B0D10;text-decoration:none;font-weight:700;padding:11px 22px;border-radius:999px;">
          View live ticket status &rarr;
        </a>
      </p>
      <p style="margin:0 0 14px;font-size:13px;color:#5B616E;">Use this private link anytime to see updates on ${safeId} (view only).</p>
    `
    : '';

  return `
    <div style="font-family:'Segoe UI',Arial,sans-serif;font-size:15px;line-height:1.55;color:#111318;max-width:640px;">
      <p style="margin:0 0 14px;">Hi ${greetingName},</p>
      ${bodyHtml}
      ${trackBtnHtml}
      <p style="margin:14px 0 0;color:#5B616E;">${signOff}<br/><small>Reference: [${safeId}]</small></p>
    </div>
  `.trim();
}

export async function sendGraphEmail({ to, subject, html, replyToMessageId }) {
  ensureConfigured();
  const mailbox = encodeURIComponent(env.helpDeskMailbox);

  if (replyToMessageId) {
    const id = encodeURIComponent(replyToMessageId);
    // createReply -> PATCH HTML body -> send so HTML renders cleanly on the same Outlook thread
    const draft = await graphRequest(`/users/${mailbox}/messages/${id}/createReply`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (draft?.id) {
      const draftId = encodeURIComponent(draft.id);
      const replySubject = subject || draft.subject || undefined;
      await graphRequest(`/users/${mailbox}/messages/${draftId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(replySubject ? { subject: replySubject } : {}),
          body: {
            contentType: 'HTML',
            content: html,
          },
          toRecipients: [{ emailAddress: { address: to } }],
        }),
      });
      await graphRequest(`/users/${mailbox}/messages/${draftId}/send`, {
        method: 'POST',
      });
      return { method: 'reply', to, subject: replySubject };
    }
  }

  await graphRequest(`/users/${mailbox}/sendMail`, {
    method: 'POST',
    body: JSON.stringify({
      message: {
        subject,
        body: {
          contentType: 'HTML',
          content: html,
        },
        toRecipients: [{ emailAddress: { address: to } }],
      },
      saveToSentItems: true,
    }),
  });
  return { method: 'sendMail', to, subject };
}

export async function listSubscriptions() {
  ensureConfigured();
  const resource = `users/${env.helpDeskMailbox}/mailFolders('Inbox')/messages`.toLowerCase();
  const data = await graphRequest('/subscriptions');
  return (data?.value || []).filter(
    (s) => String(s.resource || '').toLowerCase() === resource
  );
}

export async function createOrRenewSubscription(notificationUrl) {
  ensureConfigured();
  const url = String(notificationUrl || '').trim();
  if (!url || !url.startsWith('https://')) {
    const err = new Error('A public HTTPS webhook URL is required (e.g. https://your-app.vercel.app/api/outlook/webhook).');
    err.status = 400;
    throw err;
  }

  const expirationDateTime = new Date(
    Date.now() + MAX_MAIL_SUB_MINUTES * 60_000
  ).toISOString();
  const resource = `users/${env.helpDeskMailbox}/mailFolders('Inbox')/messages`;

  const existing = await listSubscriptions();
  const matching = existing.filter((s) => s.notificationUrl === url);

  // Clean up any duplicate subscriptions pointing to the exact same webhook URL
  if (matching.length > 1) {
    for (const extra of matching.slice(1)) {
      await graphRequest(`/subscriptions/${encodeURIComponent(extra.id)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  }

  if (matching.length >= 1) {
    const renewed = await graphRequest(`/subscriptions/${encodeURIComponent(matching[0].id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ expirationDateTime }),
    });
    return { action: 'renewed', subscription: renewed };
  }

  const created = await graphRequest('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      changeType: 'created',
      notificationUrl: url,
      resource,
      expirationDateTime,
      clientState: env.graphClientState,
    }),
  });
  return { action: 'created', subscription: created };
}
