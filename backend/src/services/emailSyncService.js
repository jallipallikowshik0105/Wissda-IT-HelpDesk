import { env, isGraphConfigured } from '../config/env.js';
import { store } from './incidentStore.js';
import { sendMail } from './helpdeskService.js';
import {
  fetchMessage,
  fetchRecentUnread,
  markMessageRead,
  stripHtmlToText,
} from './graphService.js';

export async function processGraphMessage(messageId) {
  if (!isGraphConfigured || !messageId) {
    return { skipped: true, reason: 'not_configured_or_no_id' };
  }

  // ATOMIC claim BEFORE any async Graph fetch, AI triage, incident creation, or email reply.
  // Prevents Microsoft Graph duplicate/retry webhooks from ever running twice in parallel.
  const claimed = await store.tryClaimGraphMessage(messageId);
  if (!claimed) {
    return { skipped: true, reason: 'already_claimed_or_processed', messageId };
  }

  let sideEffectStarted = false;
  try {
    const msg = await fetchMessage(messageId);
    if (!msg) {
      await store.markGraphMessageProcessed({ messageId, incidentId: '' });
      return { skipped: true, reason: 'not_found', messageId };
    }
    if (msg.isDraft) {
      await store.releaseGraphMessageClaim(messageId);
      return { skipped: true, reason: 'draft', messageId };
    }

    // Secondary dedupe guard in case Graph assigned a new internal ID to the same RFC Message-ID
    if (msg.internetMessageId) {
      const seenInternetId = await store.hasProcessedInternetMessageId(msg.internetMessageId);
      if (seenInternetId) {
        await store.markGraphMessageProcessed({
          messageId,
          internetMessageId: null,
          incidentId: 'duplicate',
        });
        return { skipped: true, reason: 'duplicate_internet_message_id', messageId };
      }
    }

    const senderAddr = (
      msg.from?.emailAddress?.address ||
      msg.sender?.emailAddress?.address ||
      ''
    )
      .trim()
      .toLowerCase();
    const senderName = (
      msg.from?.emailAddress?.name ||
      msg.sender?.emailAddress?.name ||
      senderAddr ||
      'Employee'
    ).trim();

    // Never process our own outbound emails (loop guard)
    if (senderAddr && senderAddr === env.helpDeskMailbox) {
      await store.markGraphMessageProcessed({
        messageId,
        internetMessageId: msg.internetMessageId,
        incidentId: 'self',
      });
      return { skipped: true, reason: 'self_sender', messageId };
    }

    const subject = String(msg.subject || '').trim();
    const rawBody =
      msg.body?.contentType === 'html'
        ? stripHtmlToText(msg.body?.content || '')
        : String(msg.body?.content || msg.bodyPreview || '').trim();

    // Trim quoted reply thread noise so AI triage focuses on the newest message
    const cleanedBody = rawBody
      .split(/\n\s*From:\s|\n\s*On .+ wrote:\s|\n_{5,}|\n-{5,}Original Message-{5,}/i)[0]
      .trim();

    const receivedAt = msg.receivedDateTime
      ? Date.parse(msg.receivedDateTime)
      : Date.now();

    sideEffectStarted = true;
    const result = await sendMail({
      subject: subject || '(No subject)',
      body: cleanedBody || rawBody || msg.bodyPreview || '(Empty message)',
      caller: senderName,
      callerEmail: senderAddr || null,
      graphMessageId: messageId,
      timestamp: Number.isFinite(receivedAt) ? receivedAt : Date.now(),
      allowAnyCallerLink: true,
    });

    await store.markGraphMessageProcessed({
      messageId,
      internetMessageId: msg.internetMessageId,
      incidentId: result.incidentId || '',
    });

    // Mark as read in Outlook so catch-up syncs won't re-pull it
    await markMessageRead(messageId).catch((err) =>
      console.warn('[Graph] Could not mark message read:', messageId, err?.message)
    );

    return {
      processed: true,
      messageId,
      incidentId: result.incidentId || '',
      ignored: Boolean(result.ignored),
      linked: Boolean(result.linked),
      state: result.state,
    };
  } catch (err) {
    // Only release the lock if we failed BEFORE creating an incident / sending an email
    if (!sideEffectStarted) {
      await store.releaseGraphMessageClaim(messageId).catch(() => {});
    }
    throw err;
  }
}

export async function syncInboxNow(limit = 20) {
  if (!isGraphConfigured) {
    const err = new Error('Microsoft Graph is not configured yet.');
    err.status = 400;
    throw err;
  }

  const unread = await fetchRecentUnread(limit);
  const results = [];
  let created = 0;
  let linked = 0;
  let ignored = 0;

  // Process oldest-first so threads create before replies link
  const ordered = [...unread].reverse();
  for (const item of ordered) {
    if (item.isDraft) continue;
    const r = await processGraphMessage(item.id);
    if (r.processed) {
      if (r.ignored) ignored++;
      else if (r.linked) linked++;
      else created++;
    }
    results.push({ id: item.id, subject: item.subject, ...r });
  }

  const state = await store.loadState();
  return {
    state,
    summary: { checked: unread.length, created, linked, ignored },
    results,
    toast:
      created + linked + ignored === 0
        ? 'Inbox synced. No new unread emails.'
        : `Inbox synced: ${created} new, ${linked} linked replies, ${ignored} ignored.`,
  };
}
