import crypto from 'crypto';
import { env } from '../config/env.js';

export function signTrackingToken(ticketId) {
  return crypto
    .createHmac('sha256', env.trackingSecret)
    .update(String(ticketId || '').toUpperCase())
    .digest('hex')
    .slice(0, 24);
}

export function verifyTrackingToken(ticketId, token) {
  if (!ticketId || !token || typeof token !== 'string') return false;
  const expected = signTrackingToken(ticketId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(token.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildTrackingUrl(ticketId, baseUrl = env.publicBaseUrl) {
  const token = signTrackingToken(ticketId);
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  const path = `/track/${encodeURIComponent(ticketId)}?t=${token}`;
  return cleanBase ? `${cleanBase}${path}` : path;
}
