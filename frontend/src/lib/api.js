const API_BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'wissda-helpdesk-token';

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request(path, options = {}) {
  const token = options.public ? '' : getAuthToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    method: options.method,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !options.public && !options.skipAuthRedirect && onUnauthorized) {
      onUnauthorized();
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/health', { public: true }),
  publicTrack: (id, token) =>
    request(`/public/track/${encodeURIComponent(id)}?t=${encodeURIComponent(token || '')}`, {
      public: true,
    }),

  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: { email, password },
      public: true,
    }),
  me: () => request('/auth/me', { skipAuthRedirect: true }),
  logout: () => request('/auth/logout', { method: 'POST', public: true }),

  getState: () => request('/state'),

  chatAsk: (payload) => request('/chat/ask', { method: 'POST', body: payload }),
  chatYes: () => request('/chat/yes', { method: 'POST' }),
  chatNo: () => request('/chat/no', { method: 'POST' }),
  chatCreate: (subj) => request('/chat/create', { method: 'POST', body: { subj } }),
  chatReset: () => request('/chat/reset', { method: 'POST' }),

  updateIncident: (id, patch) =>
    request(`/incidents/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch }),
  setIncidentState: (id, state, extra = {}) =>
    request(`/incidents/${encodeURIComponent(id)}/state`, {
      method: 'POST',
      body: { state, ...extra },
    }),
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

  getUsers: () => request('/users'),
  createUser: (payload) => request('/users', { method: 'POST', body: payload }),
  updateUser: (id, patch) =>
    request(`/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch }),
  deleteUser: (id) =>
    request(`/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
