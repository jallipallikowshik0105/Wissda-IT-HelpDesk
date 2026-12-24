import { supabase } from '../config/supabase.js';
import { isSupabaseConfigured } from '../config/env.js';
import { createSeedState } from './seedData.js';

const clone = (v) => structuredClone(v);

// Mapping helpers between app objects and Supabase snake_case rows
const incToRow = (x) => ({
  id: x.id,
  subj: x.subj,
  caller: x.caller,
  ch: x.ch,
  cat: x.cat || '',
  sub: x.sub || '',
  k: x.k || '',
  conf: Number(x.conf ?? 0),
  pri: x.pri || 'Moderate',
  state: x.state,
  tech: x.tech || null,
  solved_by: x.by || null,
  how: x.how || null,
  miss: Boolean(x.miss),
  err: Boolean(x.err),
  rand_assigned: Boolean(x.rand),
  vpn: Boolean(x.vpn),
  resp_ms: Math.round(x.resp ?? 60000),
  steps: x.steps ?? null,
  created_ms: Math.round(x.created),
  updated_ms: Math.round(x.updated),
  solved_ms: x.solved != null ? Math.round(x.solved) : null,
  due_ms: x.due != null ? Math.round(x.due) : null,
  sent_ms: x.sent != null ? Math.round(x.sent) : null,
  close_at_ms: x.closeAt != null ? Math.round(x.closeAt) : null,
  remain_ms: x.remain != null ? Math.round(x.remain) : null,
  left_ms: x.left != null ? Math.round(x.left) : null,
  caller_email: x.callerEmail || null,
  last_graph_msg_id: x.lastGraphMsgId || null,
});

const rowToInc = (r, ev = []) => ({
  id: r.id,
  subj: r.subj,
  caller: r.caller,
  ch: r.ch,
  cat: r.cat || '',
  sub: r.sub || '',
  k: r.k || '',
  conf: Number(r.conf ?? 0),
  pri: r.pri,
  state: r.state,
  tech: r.tech || null,
  by: r.solved_by || null,
  how: r.how || null,
  miss: Boolean(r.miss),
  err: Boolean(r.err),
  rand: Boolean(r.rand_assigned),
  vpn: Boolean(r.vpn),
  resp: Number(r.resp_ms ?? 60000),
  steps: r.steps ?? undefined,
  created: Number(r.created_ms),
  updated: Number(r.updated_ms),
  solved: r.solved_ms != null ? Number(r.solved_ms) : null,
  due: r.due_ms != null ? Number(r.due_ms) : null,
  sent: r.sent_ms != null ? Number(r.sent_ms) : null,
  closeAt: r.close_at_ms != null ? Number(r.close_at_ms) : null,
  remain: r.remain_ms != null ? Number(r.remain_ms) : null,
  left: r.left_ms != null ? Number(r.left_ms) : null,
  callerEmail: r.caller_email || null,
  lastGraphMsgId: r.last_graph_msg_id || null,
  ev,
});

const evToRow = (incidentId, seq, e) => ({
  incident_id: incidentId,
  seq,
  t: e.t,
  at_ms: Math.round(e.at),
  who: e.who ?? null,
  subject: e.subject ?? null,
  body: e.b ?? null,
  chip: e.chip ?? null,
  kind: e.kind ?? null,
  steps: e.steps ?? null,
  note: e.note ?? null,
  sum: e.sum ?? null,
  conf: e.conf != null ? Number(e.conf) : null,
  pri: e.pri ?? null,
  cat: e.cat ?? null,
  model: e.model ?? null,
  sent: e.sent != null ? Boolean(e.sent) : null,
  err: e.err != null ? Boolean(e.err) : null,
});

const rowToEv = (r) => {
  const e = { t: r.t, at: Number(r.at_ms) };
  if (r.who != null) e.who = r.who;
  if (r.subject != null) e.subject = r.subject;
  if (r.body != null) e.b = r.body;
  if (r.chip != null) e.chip = r.chip;
  if (r.kind != null) e.kind = r.kind;
  if (r.steps != null) e.steps = r.steps;
  if (r.note != null) e.note = r.note;
  if (r.sum != null) e.sum = r.sum;
  if (r.conf != null) e.conf = Number(r.conf);
  if (r.pri != null) e.pri = r.pri;
  if (r.cat != null) e.cat = r.cat;
  if (r.model != null) e.model = r.model;
  if (r.sent != null) e.sent = Boolean(r.sent);
  if (r.err != null) e.err = Boolean(r.err);
  return e;
};

const cfgToRow = (c) => ({
  id: 1,
  th: Number(c.th),
  days: Number(c.days),
  auto_assign: Boolean(c.auto),
  pause_sla: Boolean(c.pause),
  thanks_close: Boolean(c.thanks),
  ig_auto: Boolean(c.igAuto),
  ig_no: Boolean(c.igNo),
  link_replies: Boolean(c.link),
  down_mode: c.down || 'none',
  sla: c.sla,
  techs: c.techs,
  open_line: c.open,
  fix_head: c.head,
  close_note: c.note,
  updated_at: new Date().toISOString(),
});

const rowToCfg = (r) => ({
  th: Number(r.th),
  days: Number(r.days),
  auto: Boolean(r.auto_assign),
  pause: Boolean(r.pause_sla),
  thanks: Boolean(r.thanks_close),
  igAuto: Boolean(r.ig_auto),
  igNo: Boolean(r.ig_no),
  link: Boolean(r.link_replies),
  down: r.down_mode,
  sla: r.sla,
  techs: r.techs,
  open: r.open_line,
  head: r.fix_head,
  note: r.close_note,
});

const chunk = (arr, size = 200) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

class HelpdeskStore {
  constructor() {
    this.mode = isSupabaseConfigured ? 'supabase' : 'memory';
    this.mem = null;
  }

  getStorageMode() {
    return this.mode;
  }

  async init() {
    if (this.mode === 'supabase') {
      const { data, error } = await supabase.from('app_meta').select('id').eq('id', 1).maybeSingle();
      if (error) throw error;
      if (!data) {
        console.log('Supabase tables are empty — seeding initial prototype data...');
        await this.resetToSeed();
      }
      return;
    }
    if (!this.mem) {
      this.mem = createSeedState();
    }
  }

  async loadState() {
    if (this.mode === 'memory') {
      if (!this.mem) this.mem = createSeedState();
      return clone(this.mem);
    }

    const [metaRes, cfgRes, chatRes, incRes, ignRes, inRes, aiRes, outRes, runRes] =
      await Promise.all([
        supabase.from('app_meta').select('*').eq('id', 1).single(),
        supabase.from('app_config').select('*').eq('id', 1).single(),
        supabase.from('chat_state').select('*').eq('id', 1).single(),
        supabase.from('incidents').select('*').order('created_ms', { ascending: true }).range(0, 4999),
        supabase.from('ignored_emails').select('*').order('at_ms', { ascending: false }).limit(100),
        supabase.from('logs_inbound').select('*').order('at_ms', { ascending: false }).limit(150),
        supabase.from('logs_ai').select('*').order('at_ms', { ascending: false }).limit(150),
        supabase.from('logs_outbound').select('*').order('at_ms', { ascending: false }).limit(150),
        supabase.from('logs_runs').select('*').order('at_ms', { ascending: false }).limit(150),
      ]);

    for (const res of [metaRes, cfgRes, chatRes, incRes, ignRes, inRes, aiRes, outRes, runRes]) {
      if (res.error) throw res.error;
    }

    // Fetch all incident_events in pages of 1000 (PostgREST default row cap)
    const evRows = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from('incident_events')
        .select('*')
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      evRows.push(...data);
      if (data.length < pageSize) break;
    }
    evRows.sort((a, b) => a.seq - b.seq);

    const evMap = new Map();
    for (const r of evRows) {
      const list = evMap.get(r.incident_id) || [];
      list.push(rowToEv(r));
      evMap.set(r.incident_id, list);
    }

    return {
      now: Number(metaRes.data.sim_now),
      next: Number(metaRes.data.next_inc_num),
      chatSolved: Number(metaRes.data.chat_solved),
      cfg: rowToCfg(cfgRes.data),
      chat: {
        msgs: chatRes.data.msgs || [],
        step: chatRes.data.step,
        q: chatRes.data.q || '',
        topic: chatRes.data.topic || null,
        id: chatRes.data.created_inc_id || null,
        after: chatRes.data.after_text || null,
      },
      incs: (incRes.data || []).map((r) => rowToInc(r, evMap.get(r.id) || [])),
      ignored: (ignRes.data || []).map((r) => ({ s: r.s, at: Number(r.at_ms) })),
      logs: {
        in: (inRes.data || []).map((r) => ({ at: Number(r.at_ms), s: r.s, w: r.w, r: r.r, id: r.incident_id || '' })),
        ai: (aiRes.data || []).map((r) => ({
          at: Number(r.at_ms),
          id: r.incident_id || '',
          model: r.model,
          fb: r.fb,
          ms: Number(r.ms),
          st: Number(r.st),
          res: r.res,
          json: r.json_text,
        })),
        out: (outRes.data || []).map((r) => ({ at: Number(r.at_ms), s: r.s, w: r.w, r: r.r, id: r.incident_id || '' })),
        run: (runRes.data || []).map((r) => ({
          at: Number(r.at_ms),
          n: Number(r.n),
          c: Number(r.c),
          ids: r.ids || '',
        })),
      },
    };
  }

  async resetToSeed() {
    const seed = createSeedState();
    if (this.mode === 'memory') {
      this.mem = clone(seed);
      return clone(this.mem);
    }

    // Clear existing records cleanly (children before parents)
    const tables = [
      'incident_events',
      'incidents',
      'ignored_emails',
      'logs_inbound',
      'logs_ai',
      'logs_outbound',
      'logs_runs',
    ];
    for (const tbl of tables) {
      const del = await supabase
        .from(tbl)
        .delete()
        .neq('id', tbl === 'incidents' ? '__never__' : -1);
      if (del.error) throw del.error;
    }

    // Upsert config & chat singletons (app_meta goes last as the "seeded" marker)
    const s1 = await supabase.from('app_config').upsert(cfgToRow(seed.cfg));
    const s3 = await supabase.from('chat_state').upsert({
      id: 1,
      msgs: seed.chat.msgs,
      step: seed.chat.step,
      q: seed.chat.q,
      topic: seed.chat.topic,
      created_inc_id: seed.chat.id,
      after_text: seed.chat.after,
      updated_at: new Date().toISOString(),
    });
    for (const res of [s1, s3]) if (res.error) throw res.error;

    // Insert incidents in chunks
    const incRows = seed.incs.map(incToRow);
    for (const part of chunk(incRows, 100)) {
      const res = await supabase.from('incidents').insert(part);
      if (res.error) throw res.error;
    }

    // Insert events in chunks
    const evRows = [];
    for (const x of seed.incs) {
      (x.ev || []).forEach((e, idx) => evRows.push(evToRow(x.id, idx, e)));
    }
    for (const part of chunk(evRows, 250)) {
      const res = await supabase.from('incident_events').insert(part);
      if (res.error) throw res.error;
    }

    // Insert logs (round timestamps & integers for PostgreSQL BIGINT/INTEGER columns)
    if (seed.logs.in.length) {
      const res = await supabase.from('logs_inbound').insert(
        seed.logs.in.map((r) => ({
          at_ms: Math.round(r.at),
          s: r.s,
          w: r.w,
          r: r.r,
          incident_id: r.id || '',
        }))
      );
      if (res.error) throw res.error;
    }
    if (seed.logs.ai.length) {
      const res = await supabase.from('logs_ai').insert(
        seed.logs.ai.map((r) => ({
          at_ms: Math.round(r.at),
          incident_id: r.id || '',
          model: r.model,
          fb: r.fb,
          ms: Math.round(r.ms),
          st: Math.round(r.st),
          res: r.res,
          json_text: r.json,
        }))
      );
      if (res.error) throw res.error;
    }
    if (seed.logs.out.length) {
      const res = await supabase.from('logs_outbound').insert(
        seed.logs.out.map((r) => ({
          at_ms: Math.round(r.at),
          s: r.s,
          w: r.w,
          r: r.r,
          incident_id: r.id || '',
        }))
      );
      if (res.error) throw res.error;
    }
    if (seed.logs.run.length) {
      const res = await supabase.from('logs_runs').insert(
        seed.logs.run.map((r) => ({
          at_ms: Math.round(r.at),
          n: Math.round(r.n),
          c: Math.round(r.c),
          ids: r.ids || '',
        }))
      );
      if (res.error) throw res.error;
    }

    // Mark database as fully seeded only after all rows succeed
    const s2 = await supabase.from('app_meta').upsert({
      id: 1,
      sim_now: Math.round(seed.now),
      next_inc_num: seed.next,
      chat_solved: seed.chatSolved,
      updated_at: new Date().toISOString(),
    });
    if (s2.error) throw s2.error;

    return clone(seed);
  }

  // Write helpers
  async saveMeta(state) {
    if (this.mode === 'memory') {
      this.mem.now = state.now;
      this.mem.next = state.next;
      this.mem.chatSolved = state.chatSolved;
      return;
    }
    const { error } = await supabase.from('app_meta').upsert({
      id: 1,
      sim_now: Math.round(state.now),
      next_inc_num: state.next,
      chat_solved: state.chatSolved,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  }

  async saveConfig(cfg) {
    if (this.mode === 'memory') {
      this.mem.cfg = clone(cfg);
      return;
    }
    const { error } = await supabase.from('app_config').upsert(cfgToRow(cfg));
    if (error) throw error;
  }

  async saveChat(chat) {
    if (this.mode === 'memory') {
      this.mem.chat = clone(chat);
      return;
    }
    const { error } = await supabase.from('chat_state').upsert({
      id: 1,
      msgs: chat.msgs,
      step: chat.step,
      q: chat.q || '',
      topic: chat.topic || null,
      created_inc_id: chat.id || null,
      after_text: chat.after || null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  }

  async saveIncident(x, newEvents = null) {
    if (this.mode === 'memory') {
      const idx = this.mem.incs.findIndex((item) => item.id === x.id);
      if (idx >= 0) this.mem.incs[idx] = clone(x);
      else this.mem.incs.push(clone(x));
      return;
    }

    const { error } = await supabase.from('incidents').upsert(incToRow(x));
    if (error) throw error;

    if (Array.isArray(newEvents) && newEvents.length) {
      const startSeq = Math.max(0, (x.ev?.length || 0) - newEvents.length);
      const rows = newEvents.map((e, i) => evToRow(x.id, startSeq + i, e));
      const evErr = await supabase.from('incident_events').insert(rows);
      if (evErr.error) throw evErr.error;
    }
  }

  async addIgnored(entry) {
    if (this.mode === 'memory') {
      this.mem.ignored.unshift(clone(entry));
      return;
    }
    const { error } = await supabase.from('ignored_emails').insert({
      s: entry.s,
      at_ms: Math.round(entry.at),
    });
    if (error) throw error;
  }

  async addLog(kind, entry) {
    if (this.mode === 'memory') {
      this.mem.logs[kind].unshift(clone(entry));
      this.mem.logs[kind].length = Math.min(this.mem.logs[kind].length, 150);
      return;
    }

    const tableMap = {
      in: 'logs_inbound',
      ai: 'logs_ai',
      out: 'logs_outbound',
      run: 'logs_runs',
    };
    const rowMap = {
      in: { at_ms: Math.round(entry.at), s: entry.s, w: entry.w, r: entry.r, incident_id: entry.id || '' },
      ai: {
        at_ms: Math.round(entry.at),
        incident_id: entry.id || '',
        model: entry.model,
        fb: entry.fb,
        ms: Math.round(entry.ms),
        st: Math.round(entry.st),
        res: entry.res,
        json_text: entry.json,
      },
      out: { at_ms: Math.round(entry.at), s: entry.s, w: entry.w, r: entry.r, incident_id: entry.id || '' },
      run: { at_ms: Math.round(entry.at), n: Math.round(entry.n), c: Math.round(entry.c), ids: entry.ids || '' },
    };

    const { error } = await supabase.from(tableMap[kind]).insert(rowMap[kind]);
    if (error) throw error;
  }

  async tryClaimGraphMessage(messageId) {
    if (!messageId) return false;
    if (this.mode === 'memory') {
      if (!this.processedIds) this.processedIds = new Set();
      if (this.processedIds.has(messageId)) return false;
      this.processedIds.add(messageId);
      return true;
    }
    // Atomic INSERT guarded by PRIMARY KEY (message_id).
    // Only ONE concurrent webhook/sync invocation can succeed; duplicates get error 23505.
    const { error } = await supabase.from('processed_graph_messages').insert({
      message_id: messageId,
      internet_message_id: null,
      incident_id: 'processing',
      processed_at: new Date().toISOString(),
    });
    if (error) {
      if (error.code === '23505') return false;
      throw error;
    }
    return true;
  }

  async hasProcessedInternetMessageId(internetMessageId) {
    if (!internetMessageId || this.mode === 'memory') return false;
    const { data, error } = await supabase
      .from('processed_graph_messages')
      .select('message_id')
      .eq('internet_message_id', internetMessageId)
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }

  async releaseGraphMessageClaim(messageId) {
    if (!messageId) return;
    if (this.mode === 'memory') {
      this.processedIds?.delete(messageId);
      return;
    }
    await supabase
      .from('processed_graph_messages')
      .delete()
      .eq('message_id', messageId)
      .eq('incident_id', 'processing');
  }

  async markGraphMessageProcessed({ messageId, internetMessageId = null, incidentId = '' }) {
    if (!messageId) return;
    if (this.mode === 'memory') {
      if (!this.processedIds) this.processedIds = new Set();
      this.processedIds.add(messageId);
      return;
    }
    const { error } = await supabase.from('processed_graph_messages').upsert({
      message_id: messageId,
      internet_message_id: internetMessageId || null,
      incident_id: incidentId || '',
      processed_at: new Date().toISOString(),
    });
    if (error) throw error;
  }
}

export const store = new HelpdeskStore();
