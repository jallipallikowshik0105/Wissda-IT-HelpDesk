import { H, D, T0, TOP, ALT, PEOPLE, newCfg, newChat } from '../constants/taxonomy.js';
import { jsonPayload } from './triageService.js';

export function buildSeedEvents(x, cfg) {
  const t = TOP.find((item) => item.k === x.k);
  const c = x.created;
  const note = cfg.note.replace(/\{days\}/g, cfg.days);

  if (x.vpn) {
    const a = +new Date(2026, 11, 22, 9, 12);
    return [
      {
        t: 'in',
        at: a,
        who: x.caller,
        subject: x.subj,
        b: 'Hi team, since this morning my VPN shows "connection failed" when I sign in from home. I have restarted the laptop once. I need the shared drive for a report today.',
      },
      { t: 'sys', at: a, b: 'INC0010054 created from the email. State set to New.' },
      {
        t: 'ai',
        at: a,
        sum: t.sum,
        conf: 0.95,
        pri: 'Moderate',
        cat: 'Network, VPN',
        model: 'gemini-3.5-flash-lite',
        sent: true,
      },
      { t: 'out', at: a + 6e4, kind: 'fix', steps: t.steps, b: 'We received your incident.', note },
      {
        t: 'in',
        at: a + D + 88 * 6e4,
        who: x.caller,
        b: 'I tried all three steps and it still says connection failed. The prompt never reaches my phone.',
        chip: 'Auto-close cancelled. Moved to In progress. Assigned to Priya Nair.',
      },
      {
        t: 'out',
        at: a + D + 113 * 6e4,
        kind: 'tech',
        who: 'Priya Nair',
        b: "The missing prompt is the clue. Your phone registration has expired. I've sent you a link to register it again. Reply here once it's done.",
      },
    ];
  }

  const hi = x.conf >= 0.7;
  const e = [];
  if (x.ch === 'Email') {
    e.push({
      t: 'in',
      at: c,
      who: x.caller,
      subject: x.subj,
      b: 'Hi team, ' + x.subj.charAt(0).toLowerCase() + x.subj.slice(1) + '. Can you help?',
    });
  } else {
    e.push({
      t: 'chat',
      at: c,
      who: x.caller,
      b:
        x.caller.split(' ')[0] +
        ': ' +
        x.subj +
        (hi
          ? '\nHelp desk: ' + t.steps.join(' ') + '\n' + x.caller.split(' ')[0] + ': Still not working'
          : ''),
    });
  }

  e.push(
    { t: 'sys', at: c, b: `${x.id} created from the ${x.ch === 'Email' ? 'email' : 'chat'}. State set to New.` },
    {
      t: 'ai',
      at: c,
      sum: t ? t.sum : '',
      conf: x.conf,
      pri: x.pri,
      cat: `${x.cat}, ${x.sub}`,
      model: 'gemini-3.5-flash-lite',
      sent: Boolean(hi && x.ch === 'Email'),
    },
    {
      t: 'out',
      at: c + 6e4,
      kind: hi && x.ch === 'Email' ? 'fix' : 'ack',
      steps: t ? t.steps : [],
      b: 'We received your incident.',
      note,
    }
  );

  if (x.tech) {
    e.push({
      t: 'sys',
      at: Math.min(c + 2 * H, x.updated),
      b: `Assigned to ${x.tech}. State set to In progress.`,
    });
  }

  if (x.how === 'timer') {
    e.push(
      { t: 'sys', at: x.solved, b: 'No reply for 2 days. Closed by the hourly job.' },
      { t: 'out', at: x.solved, kind: 'closed' }
    );
  } else if (x.how) {
    e.push({
      t: 'in',
      at: x.solved,
      who: x.caller,
      b: 'That worked, thank you.',
      chip: 'Caller confirmed the fix. Closed.',
    });
  } else if (x.solved) {
    e.push(
      {
        t: 'out',
        at: x.solved,
        kind: 'tech',
        who: x.tech,
        b: 'This is fixed now. Reply to this email if it comes back.',
      },
      { t: 'sys', at: x.solved, b: `State set to ${x.state}.` }
    );
  }

  return e;
}

export function createSeedState() {
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const rep = (o) => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k));
  const pull = (pool, ok = () => true) => {
    const c = pool.map((_, i) => i).filter((i) => ok(pool[i]));
    const i = c[Math.floor(rnd() * c.length)] ?? 0;
    return pool.splice(i, 1)[0];
  };

  const cfg = newCfg();
  const done = rep({ Software: 38, Network: 31, 'Inquiry / Help': 31, Hardware: 22, 'Password Reset': 27, Database: 7 });
  const open = rep({ Software: 20, Network: 21, 'Inquiry / Help': 15, Hardware: 19, 'Password Reset': 9, Database: 8 });
  const prio = rep({ Critical: 5, High: 30, Moderate: 109, Low: 85 });
  const missDone = rep({ High: 3, Moderate: 8, Low: 4 });
  const missOpen = ['Critical', 'High', 'Moderate', 'Low'];
  const chat = [...Array(77).fill('Chat'), ...Array(38).fill('Email')];
  const out = [];

  const topic = (cat, hi) => {
    const c = TOP.filter((t) => t.cat === cat && (hi === undefined || (t.conf >= 0.7) === hi));
    return c[Math.floor(rnd() * c.length)];
  };

  const add = (o, cat, hi, top) => {
    const t = top || topic(cat, hi);
    const v = [t.subj, ...ALT[t.k]];
    out.push({
      subj: top ? t.subj : v[Math.floor(rnd() * v.length)],
      cat: t.cat,
      sub: t.sub,
      k: t.k,
      conf: t.conf,
      caller: PEOPLE[Math.floor(rnd() * PEOPLE.length)],
      resp: Math.round((1 + rnd() * 6.4) * 6e4),
      miss: false,
      err: false,
      rand: false,
      vpn: false,
      ...o,
    });
  };

  const wk = (a) => a.flatMap((n, i) => Array.from({ length: n }, () => +new Date(2026, 11, 1 + 7 * i) + rnd() * (i === 3 ? 2.85 : 6.9) * D));
  const techDone = rep({ 'Priya Nair': 17, 'Arjun Mehta': 14, 'Daniel Okafor': 12, 'Sofia Reyes': 10, 'Kavya Iyer': 7 });
  const techOpen = rep({ 'Priya Nair': 11, 'Arjun Mehta': 9, 'Daniel Okafor': 8, 'Sofia Reyes': 7, 'Kavya Iyer': 6 });
  const tw = wk([20, 17, 14, 9]);
  const aw = wk([18, 26, 31, 21]);

  techDone.forEach((tech, i) => {
    const s = tw[i];
    const m = missDone[i - 20];
    add(
      {
        state: tw.length - i <= 18 ? 'Resolved' : 'Closed',
        tech,
        by: tech,
        pri: m || pull(prio),
        miss: Boolean(m),
        ch: pull(chat),
        solved: s,
        created: s - (4 + rnd() * 30) * H,
        updated: s,
      },
      pull(done, (c) => i > 6 || c === 'Database')
    );
  });

  aw.forEach((s, i) => {
    const tm = i % 96 < 71;
    add(
      {
        state: 'Closed',
        by: 'AI',
        how: tm ? 'timer' : 'caller',
        pri: pull(prio),
        ch: 'Email',
        solved: s,
        created: s - (tm ? 2 * D : rnd() * 9 * H + H),
        updated: s,
      },
      pull(done),
      true
    );
  });

  for (let i = 0; i < 14; i++) {
    const p = pull(prio, (x) => x !== 'Critical');
    const T = cfg.sla[p] * H;
    const due = T0 + T - (0.2 + rnd() * Math.min(7, cfg.sla[p] - 1)) * H;
    add(
      { state: 'New', pri: p, ch: pull(chat), due, created: due - T, updated: due - T },
      pull(open, (c) => (i < 3 ? c === 'Database' : c !== 'Password Reset' && c !== 'Database')),
      false
    );
  }

  techOpen.forEach((tech, i) => {
    const m = i > 0 && i < 5 ? missOpen[i - 1] : 0;
    const p = m || pull(prio, (x) => i || x === 'Moderate');
    const T = cfg.sla[p] * H;
    const due = m ? T0 - (1 + rnd() * 9) * H : T0 + (0.1 + rnd() * 0.7) * T;
    const v = i === 0;
    add(
      {
        state: 'In progress',
        tech,
        pri: p,
        miss: Boolean(m),
        ch: v ? 'Email' : pull(chat),
        due: v ? T0 + 13 * H + 4 * 6e4 : due,
        created: v ? +new Date(2026, 11, 22, 9, 12) : due - T,
        updated: v ? +new Date(2026, 11, 23, 11, 5) : T0 - rnd() * Math.min(T0 - due + T, D),
        ...(v ? { caller: 'Karan Mehta', vpn: true, left: 22 * H + 33 * 6e4 } : {}),
      },
      pull(open, (c) => (v ? c === 'Network' : i > 5 || c === 'Database')),
      undefined,
      v ? TOP[0] : null
    );
  });

  for (let i = 0; i < 37; i++) {
    const p = pull(prio);
    const s = T0 - (0.6 + rnd() * 46) * H;
    add(
      {
        state: 'On hold',
        pri: p,
        ch: 'Email',
        sent: s,
        closeAt: s + 2 * D,
        remain: cfg.sla[p] * H - 6e4,
        created: s - 6e4,
        updated: s,
      },
      pull(open),
      true
    );
  }

  out.sort((a, b) => a.created - b.created).forEach((x, i) => {
    x.id = 'INC00' + (9832 + i + 1e5 + '').slice(1);
  });
  const a = out.find((x) => x.vpn);
  const b = out.find((x) => x.id === 'INC0010054');
  if (a && b && a !== b) {
    b.id = a.id;
    a.id = 'INC0010054';
  }

  // Materialize timeline events for all incidents
  out.forEach((x) => {
    x.ev = buildSeedEvents(x, cfg);
  });

  const rec = out
    .filter((x) => x.ch === 'Email')
    .sort((x, y) => y.created - x.created)
    .slice(0, 7);

  const logs = { in: [], ai: [], out: [], run: [] };
  rec.forEach((x) => {
    logs.in.push({ at: x.created, s: x.subj, w: x.caller, r: 'Received', id: x.id });
    logs.ai.push({
      at: x.created,
      id: x.id,
      model: 'gemini-3.5-flash-lite',
      fb: 'Not needed',
      ms: 700 + Math.round(rnd() * 500),
      st: 200,
      res: x.conf.toFixed(2) + (x.conf >= 0.7 ? ', quick fix sent' : ', left as New'),
      json: jsonPayload(x),
    });
    logs.out.push({
      at: x.created + 6e4,
      s: x.conf >= 0.7 ? 'Incident number and quick fix' : 'Acknowledgement, no quick fix',
      w: x.caller,
      r: 'Sent',
      id: x.id,
    });
  });

  if (logs.in[2]) {
    logs.in.splice(2, 0, {
      at: logs.in[2].at + 3e5,
      s: 'Automatic reply: On leave until 4 January',
      w: 'Hannah Cole',
      r: 'Ignored, auto-reply',
      id: '',
    });
  }

  for (let i = 0; i < 4; i++) {
    logs.run.push({ at: +new Date(2026, 11, 24, 21 - i), n: 37, c: 0, ids: '' });
  }

  return {
    now: T0,
    next: 10080,
    incs: out,
    logs,
    ignored: [],
    chat: newChat(),
    chatSolved: 64,
    cfg,
  };
}
