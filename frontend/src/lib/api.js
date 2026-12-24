const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  getState: () => request('/state'),

  chatAsk: (payload) => request('/chat/ask', { method: 'POST', body: payload }),
  chatYes: () => request('/chat/yes', { method: 'POST' }),
  chatNo: () => request('/chat/no', { method: 'POST' }),
  chatCreate: (subj) => request('/chat/create', { method: 'POST', body: { subj } }),
  chatReset: () => request('/chat/reset', { method: 'POST' }),

  sendMail: (payload) => request('/mail/send', { method: 'POST', body: payload }),
  replyMail: (payload) => request('/mail/reply', { method: 'POST', body: payload }),

  updateIncident: (id, patch) =>
    request(`/incidents/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch }),
  setIncidentState: (id, state) =>
    request(`/incidents/${encodeURIComponent(id)}/state`, { method: 'POST', body: { state } }),
  postMessage: (id, payload) =>
    request(`/incidents/${encodeURIComponent(id)}/post`, { method: 'POST', body: payload }),
  bulkUpdate: (payload) =>
    request('/incidents/bulk', { method: 'POST', body: payload }),

  updateSettings: (patch) =>
    request('/settings', { method: 'PATCH', body: patch }),
  testConnection: () =>
    request('/settings/test', { method: 'POST' }),

  outlookStatus: () => request('/outlook/status'),
  outlookSubscribe: (webhookUrl) =>
    request('/outlook/subscribe', { method: 'POST', body: webhookUrl ? { webhookUrl } : {} }),
  outlookSync: () => request('/outlook/sync', { method: 'POST' }),

  advanceClock: (hours) =>
    request('/clock/advance', { method: 'POST', body: { hours } }),
  resetAll: () =>
    request('/reset', { method: 'POST' }),
};
