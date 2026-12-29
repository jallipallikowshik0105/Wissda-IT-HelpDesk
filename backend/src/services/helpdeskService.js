import { H, D, ME, USER, TAX, TOP, newChat } from '../constants/taxonomy.js';
import { callGemini, jsonPayload, triageLocal } from './triageService.js';
import { store } from './incidentStore.js';
import { env, isGraphConfigured } from '../config/env.js';
import {
  buildAssignmentEmailHtml,
  buildOutboundEmailHtml,
  sendGraphEmail,
} from './graphService.js';
import { listUsers } from './authService.js';
import { buildTrackingUrl, verifyTrackingToken } from './trackingToken.js';

const isOpen = (x) => x.state !== 'Closed' && x.state !== 'Resolved';
const isMissed = (x, now) => Boolean(x.miss) || (isOpen(x) && Boolean(x.due) && x.due < now);
const noteText = (cfg) => cfg.note.replace(/\{days\}/g, cfg.days);

// Only the assigned technician or Admin may reply/note on an incident.
function resolveAuthorizedActor(x, requestedActor) {
  const actor = String(requestedActor || '').trim();
  if (actor === 'Admin') return 'Admin';
  if (x.tech) {
    if (!actor || actor === x.tech) return x.tech;
    const err = new Error(`Only the assigned technician (${x.tech}) or Admin can reply to this incident.`);
    err.status = 403;
    throw err;
  }
  // Unassigned incident: Admin acts as Admin; Technician claims it under their own name
  return actor || 'Admin';
}

function pickTech(cfg) {
  const active = Object.keys(cfg.techs).filter((t) => cfg.techs[t]);
  if (!active.length) return null;
  // Demo mode: always auto-assign to configured demo tech (default: "bhardwaj") if active
  if (env.demoAutoAssignTech) {
    const preferred = active.find((t) => t.toLowerCase().includes(env.demoAutoAssignTech));
    if (preferred) return preferred;
  }
  return active[Math.floor(Math.random() * active.length)];
}

async function notifyTechnicianAssigned(
  state,
  x,
  techName,
  { autoAssigned = false, assignedBy = 'Admin', excerpt = '' } = {}
) {
  if (!techName || !isGraphConfigured) return;
  try {
    const users = await listUsers();
    const target = users.find(
      (u) => u.active && String(u.name || '').trim().toLowerCase() === techName.trim().toLowerCase()
    );
    if (!target?.email) return;

    const subject = `${autoAssigned ? '[Auto-Assigned]' : '[Assigned]'} ${x.id}: ${x.subj}`;
    const ticketUrl = env.publicBaseUrl
      ? `${env.publicBaseUrl}/incidents/${encodeURIComponent(x.id)}`
      : '';
    const html = buildAssignmentEmailHtml({
      techName: target.name,
      incident: x,
      autoAssigned,
      assignedBy,
      excerpt: String(excerpt || '').slice(0, 600),
      appUrl: ticketUrl,
    });
    await sendGraphEmail({ to: target.email, subject, html });
    await addLog(state, 'out', {
      s: autoAssigned ? 'Auto-assigned notification' : 'Assigned notification',
      w: target.email,
      r: 'Sent (Outlook)',
      id: x.id,
    });
  } catch (err) {
    console.error('[Graph Assign Notify Error]', x.id, techName, err?.message || err);
  }
}

function resume(x, state) {
  if (x.state === 'On hold') {
    if (x.remain != null) x.due = state.now + x.remain;
    x.remain = null;
    x.left = x.closeAt != null ? Math.max(0, x.closeAt - state.now) : null;
    x.closeAt = null;
  } else if (!isOpen(x)) {
    x.due = state.now + state.cfg.sla[x.pri] * H;
    x.solved = null;
    x.by = null;
    x.how = null;
  }
}

function solve(x, st, by, how, state) {
  const was = isMissed(x, state.now);
  resume(x, state);
  if (how === 'timer') x.left = null;
  x.miss = was;
  x.state = st;
  x.solved = state.now;
  x.by = by;
  x.how = how || null;
  x.due = null;
  x.updated = state.now;
}

function hold(x, state) {
  x.state = 'On hold';
  x.sent = state.now;
  x.closeAt = state.now + state.cfg.days * D;
  x.left = null;
  if (state.cfg.pause) {
    x.remain = (x.due ?? state.now + state.cfg.sla[x.pri] * H) - state.now;
    x.due = null;
  } else {
    x.remain = null;
  }
}

function assign(x, t, rand = false) {
  if (t === x.tech) return '';
  x.tech = t || null;
  x.rand = Boolean(rand);
  return t || '';
}

function pushEv(x, newEvents, state, event, atOverride = null) {
  const eventAt = atOverride != null ? Math.round(atOverride) : state.now;
  const e = { at: eventAt, ...event };
  if (!x.ev) x.ev = [];
  x.ev.push(e);
  newEvents.push(e);
  x.updated = eventAt;
}

async function addLog(state, kind, entry) {
  const item = { at: state.now, ...entry };
  state.logs[kind].unshift(item);
  state.logs[kind].length = Math.min(state.logs[kind].length, 150);
  await store.addLog(kind, item);
}

async function mailOut(state, x, newEvents, e, label, atOverride = null) {
  const ev = { t: 'out', ...e };
  pushEv(x, newEvents, state, ev, atOverride);

  let result = 'Sent';
  // Send a real Outlook email via Microsoft Graph ONLY for incidents from real Outlook emails
  if (x.callerEmail && isGraphConfigured) {
    try {
      const subject = `RE: ${x.subj} [${x.id}]`;
      const trackingUrl = buildTrackingUrl(x.id);
      const html = buildOutboundEmailHtml({
        callerName: x.caller,
        incId: x.id,
        event: ev,
        fixHead: state.cfg.head,
        trackingUrl,
      });
      await sendGraphEmail({
        to: x.callerEmail,
        subject,
        html,
        replyToMessageId: x.lastGraphMsgId || null,
      });
      result = 'Sent (Outlook)';
    } catch (err) {
      console.error('[Graph Send Error]', x.id, err?.message || err);
      result = 'Failed (Outlook)';
    }
  }

  await addLog(state, 'out', { s: label, w: x.callerEmail || x.caller, r: result, id: x.id });
}

async function createIncident(
  state,
  { subj, body, caller, callerEmail = null, graphMessageId = null, ch, transcript, timestamp = null }
) {
  const at = timestamp != null ? Math.round(timestamp) : Date.now();
  state.now = Math.max(state.now, at);

  const x = {
    id: 'WSD-' + state.next++,
    subj,
    caller,
    callerEmail,
    lastGraphMsgId: graphMessageId,
    ch,
    state: 'New',
    created: at,
    updated: at,
    resp: 6e4,
    miss: false,
    err: false,
    rand: false,
    vpn: false,
    ev: [],
  };
  state.incs.push(x);
  const newEvents = [];

  const r = await callGemini(state.cfg, x, `${subj} ${body}`);
  x.due = at + state.cfg.sla[x.pri] * H;

  pushEv(
    x,
    newEvents,
    state,
    ch === 'Email' ? { t: 'in', who: caller, subject: subj, b: body } : { t: 'chat', who: caller, b: transcript },
    at
  );
  pushEv(
    x,
    newEvents,
    state,
    {
      t: 'sys',
      b: `${x.id} created from the ${ch === 'Email' ? 'email' : 'chat'}. State set to New.`,
    },
    at
  );

  const good = !r.err && x.conf >= state.cfg.th && x.steps.length > 0;
  const fix = good && ch === 'Email';

  pushEv(
    x,
    newEvents,
    state,
    r.err
      ? { t: 'ai', err: true, model: r.model }
      : {
          t: 'ai',
          sum: r.sum,
          conf: x.conf,
          pri: x.pri,
          cat: `${x.cat}, ${x.sub}`,
          model: r.model,
          sent: fix,
        },
    at
  );

  if (fix) {
    hold(x, state);
    await mailOut(
      state,
      x,
      newEvents,
      { kind: 'fix', steps: x.steps, b: state.cfg.open, note: noteText(state.cfg) },
      'Incident number and quick fix',
      at
    );
  } else {
    await mailOut(
      state,
      x,
      newEvents,
      { kind: 'ack', b: state.cfg.open },
      r.err ? 'Acknowledgement, AI error' : 'Acknowledgement, no quick fix',
      at
    );
    if (ch === 'Chat' && good) {
      const t = state.cfg.auto ? pickTech(state.cfg) : null;
      if (t) {
        assign(x, t, true);
        x.state = 'In progress';
        pushEv(
          x,
          newEvents,
          state,
          {
            t: 'sys',
            b: `The quick fix was already tried in chat. Moved to In progress and assigned to ${t}.`,
          },
          at
        );
        await notifyTechnicianAssigned(state, x, t, {
          autoAssigned: true,
          excerpt: body,
        });
      }
    }
  }

  await addLog(state, 'ai', {
    id: x.id,
    model: r.model,
    fb: r.fb,
    ms: r.ms,
    st: r.st,
    res: r.err
      ? 'AI error, left as New'
      : x.conf.toFixed(2) +
        (fix ? ', quick fix sent' : x.state === 'New' ? ', left as New' : ', sent to a technician'),
    json: r.err ? '{\n  "error": "Service unavailable"\n}' : jsonPayload(x),
  });

  await store.saveIncident(x, newEvents);
  await store.saveMeta(state);
  return x;
}

async function applyCallerReply(state, x, b, { graphMessageId = null, senderEmail = null, timestamp = null } = {}) {
  const newEvents = [];
  if (timestamp != null) state.now = Math.max(state.now, Math.round(timestamp));
  if (graphMessageId) x.lastGraphMsgId = graphMessageId;
  if (senderEmail && !x.callerEmail) x.callerEmail = senderEmail;

  const yes =
    /\b(fixed|works|worked|working now|solved|thank)/i.test(b) &&
    !/\b(not|still|again|but|didn.?t|doesn.?t|isn.?t|won.?t|no)\b/i.test(b);

  let chip = '';
  if (state.cfg.thanks && yes && isOpen(x) && x.state !== 'New') {
    solve(x, 'Closed', x.state === 'On hold' || !x.tech ? 'AI' : x.tech, 'caller', state);
    chip = 'Caller confirmed the fix. Closed.';
  } else if (x.state === 'On hold' || (!isOpen(x) && !yes)) {
    const h = x.state === 'On hold';
    resume(x, state);
    x.miss = false;
    const t =
      x.tech && state.cfg.techs[x.tech]
        ? x.tech
        : state.cfg.auto
          ? pickTech(state.cfg)
          : null;
    const nw = t !== x.tech;
    assign(x, t, nw);
    x.state = t ? 'In progress' : 'New';
    chip =
      (h ? 'Auto-close cancelled. ' : 'Reopened. ') +
      (t ? `Moved to In progress. Assigned to ${t}.` : 'Waiting for someone to assign it.');
    if (t && nw) {
      await notifyTechnicianAssigned(state, x, t, {
        autoAssigned: true,
        excerpt: b,
      });
    }
  }

  pushEv(x, newEvents, state, { t: 'in', who: x.caller, b, chip });
  await addLog(state, 'in', {
    s: 'RE: ' + x.subj,
    w: senderEmail || x.callerEmail || x.caller,
    r: 'Linked as reply',
    id: x.id,
  });
  await store.saveIncident(x, newEvents);
  return chip;
}

async function applySetState(state, x, st, { actor = null, resolutionNotes = '' } = {}) {
  if (st === x.state) return;
  const who = actor === 'Admin' ? 'Admin' : x.tech || actor || USER;
  const newEvents = [];
  if (st === 'Resolved' || st === 'Closed') {
    if (isOpen(x)) solve(x, st, x.tech || who, null, state);
    else x.state = st;
    if (!x.tech && x.by === who && who !== 'Admin') x.tech = who;

    const notes = String(resolutionNotes || '').trim();
    await mailOut(
      state,
      x,
      newEvents,
      {
        kind: 'closed',
        who,
        b:
          st === 'Resolved'
            ? `Your incident ${x.id} has been resolved.`
            : `Your incident ${x.id} has been closed.`,
        ...(notes ? { note: notes } : {}),
      },
      st === 'Resolved' ? 'Resolved' : 'Closed'
    );

    const sysParts = [`${who} set the state to ${st}.`];
    if (notes) sysParts.push(`Resolution notes: ${notes}`);
    pushEv(x, newEvents, state, { t: 'sys', b: sysParts.join(' ') });
  } else {
    resume(x, state);
    if (!x.due) x.due = state.now + state.cfg.sla[x.pri] * H;
    if (st === 'On hold') hold(x, state);
    else x.state = st;
    pushEv(x, newEvents, state, { t: 'sys', b: `${who} set the state to ${st}.` });
  }
  await store.saveIncident(x, newEvents);
}

async function runAutoCloseJob(state) {
  const onHold = state.incs.filter((x) => x.state === 'On hold');
  const due = onHold.filter((x) => x.closeAt <= state.now);

  for (const x of due) {
    const newEvents = [];
    const by = x.tech || 'AI';
    solve(x, 'Closed', by, 'timer', state);
    pushEv(x, newEvents, state, {
      t: 'sys',
      b: `No reply for ${state.cfg.days} days. Closed by the hourly job.`,
    });
    await mailOut(state, x, newEvents, { kind: 'closed' }, `Closed after ${state.cfg.days} days`);
    await store.saveIncident(x, newEvents);
  }

  await addLog(state, 'run', {
    n: onHold.length,
    c: due.length,
    ids: due.map((x) => x.id).join(', '),
  });
  return due.length;
}

// ---------- Public Service Operations ----------

export async function getState() {
  const state = await store.loadState();
  // Attach signed tracking URL to each incident for the technician Copy link button
  state.incs = state.incs.map((x) => ({
    ...x,
    trackingPath: buildTrackingUrl(x.id, ''),
  }));
  return state;
}

export async function getPublicTicketView(ticketId, token) {
  const id = String(ticketId || '').trim().toUpperCase();
  if (!verifyTrackingToken(id, token)) {
    const err = new Error('This tracking link is invalid or has expired.');
    err.status = 403;
    throw err;
  }
  const state = await store.loadState();
  const x = state.incs.find((item) => item.id.toUpperCase() === id);
  if (!x) {
    const err = new Error('Ticket not found.');
    err.status = 404;
    throw err;
  }

  // Strictly public timeline only — NO internal work notes ('note') and NO AI internal triage ('ai')
  const publicEvents = (x.ev || [])
    .filter((e) => e.t === 'in' || e.t === 'chat' || e.t === 'out')
    .map((e) => ({
      t: e.t,
      at: e.at,
      who: e.who || null,
      subject: e.subject || null,
      b: e.b || '',
      kind: e.kind || null,
      steps: e.steps || null,
      note: e.note || null,
      chip: e.t === 'in' && e.chip ? e.chip : null,
    }));

  return {
    id: x.id,
    subj: x.subj,
    caller: x.caller,
    ch: x.ch,
    state: x.state,
    tech: x.tech || null,
    created: x.created,
    updated: x.updated,
    solved: x.solved || null,
    sent: x.sent || null,
    closeAt: x.closeAt || null,
    days: state.cfg.days,
    fixHead: state.cfg.head,
    events: publicEvents,
  };
}

export async function syncTechnicianToConfig(name, active) {
  const state = await store.loadState();
  state.cfg.techs = { ...state.cfg.techs, [name]: Boolean(active) };
  await store.saveConfig(state.cfg);
}

export async function chatAsk({ q, topic }) {
  const state = await store.loadState();
  const baseChat = topic ? newChat() : state.chat;
  const t = topic ? TOP.find((item) => item.k === topic) : null;
  const question = t ? t.subj : String(q || '').trim();
  if (!question) throw new Error('Describe the problem first.');

  const r = t ? { ...t } : triageLocal(question);
  const ok = state.cfg.down !== 'both' && r.conf >= state.cfg.th && r.steps.length > 0;
  baseChat.q = question;
  baseChat.topic = topic || null;
  baseChat.msgs.push(
    { u: true, t: question },
    {
      t: ok
        ? 'Try these in order:\n' + r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')
        : "I don't have a safe fix for this one. A technician should look at it.",
    }
  );
  baseChat.step = ok ? 'ask' : 'draft';
  state.chat = baseChat;
  await store.saveChat(state.chat);
  return { state };
}

export async function chatYes() {
  const state = await store.loadState();
  state.chat.msgs.push({ u: true, t: 'That fixed it' }, { t: 'Good to hear. No incident was needed.' });
  state.chat.step = 'idle';
  state.chatSolved += 1;
  await store.saveChat(state.chat);
  await store.saveMeta(state);
  return { state, toast: 'Glad that worked. No incident was needed.' };
}

export async function chatNo() {
  const state = await store.loadState();
  state.chat.msgs.push({ u: true, t: 'Still not working' }, { t: "Let's get a technician on it." });
  state.chat.step = 'draft';
  await store.saveChat(state.chat);
  return { state };
}

export async function chatCreate({ subj }) {
  const state = await store.loadState();
  const c = state.chat;
  const shortSubj = (String(subj || '').trim() || c.q || 'Help request').slice(0, 120);
  const transcript = c.msgs
    .slice(1)
    .map((m) => `${m.u ? ME.split(' ')[0] : 'Help desk'}: ${m.t}`)
    .join('\n');

  const x = await createIncident(state, {
    subj: shortSubj,
    body: c.q || shortSubj,
    caller: ME,
    ch: 'Chat',
    transcript,
  });

  c.id = x.id;
  c.after = x.tech ? `${x.tech} is on it.` : 'The IT team will assign someone.';
  c.step = 'done';
  await store.saveChat(state.chat);
  return { state, incidentId: x.id, toast: `${x.id} created.` };
}

export async function chatReset() {
  const state = await store.loadState();
  state.chat = newChat();
  await store.saveChat(state.chat);
  return { state };
}

export async function sendMail({
  subject,
  body,
  caller = ME,
  callerEmail = null,
  graphMessageId = null,
  timestamp = null,
  allowAnyCallerLink = false,
}) {
  const state = await store.loadState();
  const s = String(subject || '').trim();
  const b = String(body || '').trim();
  const c = state.cfg;
  const at = timestamp != null ? Math.round(timestamp) : state.now;
  if (!s && !b) throw new Error('Write a subject or a message first.');

  const isNoReplySender =
    callerEmail && /(^|[^a-z])(no-?reply|mailer-daemon|postmaster)([^a-z]|$)/i.test(callerEmail);

  if (
    (c.igAuto && /^(automatic reply|auto(matic)?[- ]?reply|out of office)/i.test(s)) ||
    (c.igNo && (/^undeliverable/i.test(s) || isNoReplySender))
  ) {
    const ign = { s: s || '(no subject)', at };
    state.ignored.unshift(ign);
    await store.addIgnored(ign);
    await addLog(state, 'in', {
      s: s || '(no subject)',
      w: callerEmail || caller,
      r: isNoReplySender ? 'Ignored, no-reply' : 'Ignored, auto-reply',
      id: '',
    });
    return {
      state,
      ignored: true,
      incidentId: '',
      selectedThread: 'new',
      toast: 'Ignored. No incident was created and no reply was sent.',
    };
  }

  const matched = (s.match(/\b(?:WSD-\d{5,7}|INC\d{7})\b/i) || [])[0];
  const old = c.link && matched && state.incs.find((x) => x.id === matched.toUpperCase());
  const canLink =
    old &&
    (allowAnyCallerLink
      ? !old.callerEmail ||
        !callerEmail ||
        old.callerEmail.toLowerCase() === callerEmail.toLowerCase()
      : old.caller === caller);

  if (canLink) {
    await applyCallerReply(state, old, b, {
      graphMessageId,
      senderEmail: callerEmail,
      timestamp,
    });
    return {
      state,
      linked: true,
      incidentId: old.id,
      selectedThread: old.ch === 'Email' ? old.id : 'new',
      toast: `Added to ${old.id}. No second incident was created.`,
    };
  }

  const x = await createIncident(state, {
    subj: s || b.slice(0, 60),
    body: b,
    caller,
    callerEmail,
    graphMessageId,
    ch: 'Email',
    timestamp,
  });
  await addLog(state, 'in', {
    s: x.subj,
    w: callerEmail || caller,
    r: graphMessageId ? 'Received (Outlook)' : 'Received',
    id: x.id,
  });

  return {
    state,
    incidentId: x.id,
    selectedThread: x.id,
    toast:
      x.state === 'On hold'
        ? `${x.id} created. The AI replied with a quick fix.`
        : `${x.id} created. It needs a person, so the reply has no quick fix.`,
  };
}

export async function replyMail({ incidentId, body }) {
  const state = await store.loadState();
  const x = state.incs.find((item) => item.id === incidentId);
  if (!x) throw new Error('Incident not found.');
  const b = String(body || '').trim();
  if (!b) throw new Error('Write a reply first.');

  const chip = await applyCallerReply(state, x, b);
  return { state, toast: chip || `Reply added to ${x.id}.` };
}

export async function postIncidentMessage(id, { mode, body, actor }) {
  const state = await store.loadState();
  const x = state.incs.find((item) => item.id === id);
  if (!x) throw new Error('Incident not found.');
  const b = String(body || '').trim();
  if (!b) throw new Error('Write a message first.');

  const who = resolveAuthorizedActor(x, actor);
  const newEvents = [];
  if (mode === 'note') {
    pushEv(x, newEvents, state, { t: 'note', who, b });
  } else {
    if (x.state === 'New') {
      if (who !== 'Admin') {
        assign(x, x.tech || who);
      }
      x.state = 'In progress';
      pushEv(x, newEvents, state, {
        t: 'sys',
        b: x.tech
          ? `Assigned to ${x.tech}. State set to In progress.`
          : 'Admin started working on this. State set to In progress.',
      });
    }
    await mailOut(state, x, newEvents, { kind: 'tech', who, b }, who === 'Admin' ? 'Admin reply' : `${who} reply`);
  }
  await store.saveIncident(x, newEvents);
  return { state, toast: mode === 'note' ? 'Note saved.' : `Reply sent to ${x.caller} as ${who}.` };
}

export async function setIncidentState(id, newState, { actor, resolutionNotes } = {}) {
  const state = await store.loadState();
  const x = state.incs.find((item) => item.id === id);
  if (!x) throw new Error('Incident not found.');

  if (newState === 'Resolved' && isOpen(x)) {
    const notes = String(resolutionNotes || '').trim();
    if (!notes) {
      const err = new Error('Please enter resolution notes before resolving.');
      err.status = 400;
      throw err;
    }
  }

  const who = actor === 'Admin' ? 'Admin' : x.tech || actor || 'Admin';
  if (newState === 'In progress' && !x.tech && who !== 'Admin') x.tech = who;
  await applySetState(state, x, newState, {
    actor: who,
    resolutionNotes,
  });
  return {
    state,
    toast:
      newState === 'Resolved'
        ? `${x.id} resolved and resolution email sent to ${x.caller}.`
        : `${x.id} is now ${newState}.`,
  };
}

export async function updateIncident(id, patch) {
  const state = await store.loadState();
  const x = state.incs.find((item) => item.id === id);
  if (!x) throw new Error('Incident not found.');
  const who = patch.actor === 'Admin' ? 'Admin' : x.tech || patch.actor || 'Admin';
  const newEvents = [];

  if ('tech' in patch) {
    const v = patch.tech || '';
    const changed = Boolean(assign(x, v));
    if (v && x.state === 'New') x.state = 'In progress';
    pushEv(x, newEvents, state, {
      t: 'sys',
      b: v ? `${who} assigned this to ${v}.` : `${who} removed the assignment.`,
    });
    if (changed) {
      await notifyTechnicianAssigned(state, x, v, {
        autoAssigned: false,
        assignedBy: who,
        excerpt: x.subj,
      });
    }
  }
  if ('pri' in patch && patch.pri !== x.pri) {
    const v = patch.pri;
    const diff = (state.cfg.sla[v] - state.cfg.sla[x.pri]) * H;
    if (x.due != null) x.due += diff;
    if (x.remain != null) x.remain += diff;
    x.pri = v;
    pushEv(x, newEvents, state, { t: 'sys', b: `${who} changed the priority to ${v}.` });
  }
  if ('cat' in patch && TAX[patch.cat]) {
    x.cat = patch.cat;
    x.sub = TAX[patch.cat][0];
    pushEv(x, newEvents, state, {
      t: 'sys',
      b: `${who} changed the category to ${x.cat}, ${x.sub}.`,
    });
  } else if ('sub' in patch) {
    x.sub = patch.sub;
    pushEv(x, newEvents, state, {
      t: 'sys',
      b: `${who} changed the category to ${x.cat}, ${x.sub}.`,
    });
  }

  await store.saveIncident(x, newEvents);
  return { state };
}

export async function bulkUpdate({ ids, action, value }) {
  const state = await store.loadState();
  const list = Array.isArray(ids) ? ids : [];
  let count = 0;

  for (const id of list) {
    const x = state.incs.find((item) => item.id === id);
    if (!x) continue;
    count++;
    if (action === 'assign') {
      const newEvents = [];
      assign(x, value);
      if (x.state === 'New') x.state = 'In progress';
      pushEv(x, newEvents, state, { t: 'sys', b: `${USER} assigned this to ${value}.` });
      await store.saveIncident(x, newEvents);
    } else if (action === 'state') {
      if (value === 'In progress' && !x.tech) x.tech = USER;
      await applySetState(state, x, value);
    }
  }

  return {
    state,
    toast:
      action === 'assign'
        ? `${count} assigned to ${value}.`
        : `${count} changed to ${value}.`,
  };
}

export async function updateSettings(patch) {
  const state = await store.loadState();
  const c = state.cfg;

  if ('th' in patch) c.th = Math.min(0.95, Math.max(0.5, Number(patch.th)));
  if ('days' in patch) c.days = Math.min(14, Math.max(1, Math.round(Number(patch.days)) || 2));
  for (const k of ['auto', 'pause', 'thanks', 'igAuto', 'igNo', 'link']) {
    if (k in patch) c[k] = Boolean(patch[k]);
  }
  for (const k of ['down', 'open', 'head', 'note']) {
    if (k in patch) c[k] = String(patch[k]);
  }
  if (patch.sla && typeof patch.sla === 'object') {
    for (const p of ['Critical', 'High', 'Moderate', 'Low']) {
      if (p in patch.sla) c.sla[p] = Math.max(1, Math.round(Number(patch.sla[p])) || 1);
    }
  }
  let warning = null;
  if (patch.techs && typeof patch.techs === 'object') {
    const nextTechs = { ...c.techs, ...patch.techs };
    if (!Object.values(nextTechs).some(Boolean)) {
      warning = 'Keep at least one technician active.';
    } else {
      c.techs = nextTechs;
    }
  }

  await store.saveConfig(c);
  return { state, toast: warning };
}

export async function advanceClock(hours) {
  const state = await store.loadState();
  const ms = Number(hours || 1) * H;
  const end = state.now + ms;
  let closed = 0;

  const d = new Date(state.now);
  d.setMinutes(60, 0, 0);
  let t = +d;
  for (; t <= end; t += H) {
    state.now = t;
    closed += await runAutoCloseJob(state);
  }
  state.now = end;
  if (t - H < end) {
    closed += await runAutoCloseJob(state);
  }

  await store.saveMeta(state);
  return {
    state,
    closed,
    toast: closed
      ? `${closed} incident${closed === 1 ? '' : 's'} closed after ${state.cfg.days} days with no reply.`
      : 'Clock moved. No incidents were due to close.',
  };
}

export async function resetAll() {
  const state = await store.resetToSeed();
  return { state, toast: 'Prototype reset to its starting data.' };
}
