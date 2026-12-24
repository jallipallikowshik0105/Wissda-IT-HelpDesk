import { TOP, TAX } from '../constants/taxonomy.js';
import { env } from '../config/env.js';

export function jsonPayload(x) {
  const t = TOP.find((item) => item.k === x.k);
  return JSON.stringify(
    {
      category: x.cat,
      subcategory: x.sub,
      priority: x.pri,
      confidence: x.conf,
      self_serve: x.conf >= 0.7,
      quick_fix: t && x.conf >= 0.7 ? t.steps : x.steps || [],
    },
    null,
    2
  );
}

export function triageLocal(text) {
  const s = String(text || '').toLowerCase();
  let best = null;
  let n = 0;
  for (const t of TOP) {
    const m = (s.match(t.re) || []).length;
    if (m > n || (m && m === n && t.conf < 0.7 && best && best.conf >= 0.7)) {
      best = t;
      n = m;
    }
  }
  const pri = /production|everyone|all users|whole (team|office|floor)/.test(s)
    ? 'Critical'
    : /urgent|asap|deadline|cannot work|can.?t work/.test(s)
      ? 'High'
      : best && best.conf < 0.7
        ? 'Moderate'
        : best
          ? 'Moderate'
          : 'Low';

  return best
    ? {
        k: best.k,
        cat: best.cat,
        sub: best.sub,
        conf: best.conf,
        sum: best.sum,
        steps: [...best.steps],
        pri,
      }
    : {
        k: '',
        cat: 'Inquiry / Help',
        sub: 'Internal Application',
        conf: 0.35,
        sum: 'The message does not match a known problem.',
        steps: [],
        pri,
      };
}

async function callRealGemini(model, text) {
  const prompt = `You are a senior L1/L2 IT service desk engineer. Analyze the employee's exact issue carefully and return ONLY valid JSON with these keys:
- category: one of ${JSON.stringify(Object.keys(TAX))}
- subcategory: valid subcategory for that category from ${JSON.stringify(TAX)}
- priority: one of ["Critical","High","Moderate","Low"]
- confidence: number between 0 and 1 (use >= 0.7 ONLY when the user can realistically fix it themselves without admin rights, hardware replacement, or backend access)
- summary: concise 1-sentence technical summary mentioning the key symptom
- steps: array of 4 to 5 thorough, practical, tailored troubleshooting steps (empty array if confidence < 0.7 or technician action is required).

Rules for writing "steps":
- Pay attention to every specific detail the user already mentioned (e.g., if they said the power light is off, built-in keyboard works, or they already restarted).
- Do NOT write lazy one-liners. Each step should be 1–2 clear, actionable sentences telling the user EXACTLY what to do, which menu/shortcut/setting to open (e.g., Windows + X -> Device Manager, Settings -> Bluetooth & devices, etc.), and what to check or expect.
- Order steps from quickest check to deeper fix, ending with a clear verification/escalation cue (e.g., what to include in a reply if still stuck, such as keyboard model or error message).

Issue:
${text}`;

  const started = Date.now();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 1024,
      },
    }),
  });
  const ms = Date.now() - started;
  if (!res.ok) {
    const error = new Error(`Gemini HTTP ${res.status}`);
    error.status = res.status;
    error.ms = ms;
    throw error;
  }
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(raw);
  const cat = TAX[parsed.category] ? parsed.category : 'Inquiry / Help';
  const subList = TAX[cat];
  const sub = subList.includes(parsed.subcategory) ? parsed.subcategory : subList[0];
  const pri = ['Critical', 'High', 'Moderate', 'Low'].includes(parsed.priority)
    ? parsed.priority
    : 'Moderate';
  const conf = Math.min(1, Math.max(0, Number(parsed.confidence) || 0.5));
  const steps = Array.isArray(parsed.steps)
    ? parsed.steps.slice(0, 6).map((s) => String(s).trim()).filter(Boolean)
    : [];

  return {
    k: '',
    cat,
    sub,
    pri,
    conf,
    sum: String(parsed.summary || 'Classified by Gemini.'),
    steps,
    ms,
  };
}

export async function callGemini(cfg, x, text) {
  const d = cfg.down || 'none';
  const err = d === 'both';

  // Use live Gemini API when configured and not simulating a full outage
  if (env.geminiApiKey && !err) {
    const models =
      d === 'primary'
        ? [env.geminiFallbackModel]
        : [env.geminiPrimaryModel, env.geminiFallbackModel];
    let lastErr = null;
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      try {
        const t = await callRealGemini(model, text);
        Object.assign(x, {
          cat: t.cat,
          sub: t.sub,
          k: t.k,
          conf: t.conf,
          pri: t.pri,
          steps: t.steps,
          err: false,
        });
        return {
          ...t,
          model,
          fb:
            d === 'primary'
              ? 'Yes, first was 503'
              : i === 0
                ? 'Not needed'
                : 'Yes, fallback used',
          st: 200,
          err: false,
        };
      } catch (e) {
        lastErr = e;
      }
    }
    // Both live calls failed
    Object.assign(x, { cat: '', sub: '', k: '', conf: 0, pri: 'Moderate', err: true, steps: [] });
    return {
      model: env.geminiFallbackModel,
      fb: 'Yes, both failed',
      ms: lastErr?.ms || 6000,
      st: lastErr?.status || 503,
      k: '',
      cat: '',
      sub: '',
      conf: 0,
      sum: '',
      steps: [],
      pri: 'Moderate',
      err: true,
    };
  }

  // Built-in stand-in matching the prototype exactly
  const t = triageLocal(text);
  const r = {
    model: d === 'none' ? env.geminiPrimaryModel : env.geminiFallbackModel,
    fb: d === 'none' ? 'Not needed' : err ? 'Yes, both failed' : 'Yes, first was 503',
    ms: d === 'none' ? 700 + Math.round(Math.random() * 500) : err ? 6300 : 1900,
    st: err ? 503 : 200,
  };
  Object.assign(
    x,
    err
      ? { cat: '', sub: '', k: '', conf: 0, pri: 'Moderate', err: true, steps: [] }
      : { cat: t.cat, sub: t.sub, k: t.k, conf: t.conf, pri: t.pri, steps: t.steps, err: false }
  );
  return { ...r, ...t, err };
}
