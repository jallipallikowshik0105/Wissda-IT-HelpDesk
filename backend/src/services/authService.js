import crypto from 'crypto';
import { env, isSupabaseConfigured } from '../config/env.js';
import { supabase } from '../config/supabase.js';

const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000; // 7 days
export const ROLES = ['Admin', 'Technician', 'Viewer'];

// ---------- Password Hashing (Node built-in scrypt) ----------

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.startsWith('scrypt:')) {
    return false;
  }
  const [, salt, hexHash] = stored.split(':');
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// ---------- Stateless Signed Session Token (HMAC-SHA256) ----------

function base64url(str) {
  return Buffer.from(str, 'utf8').toString('base64url');
}

function unbase64url(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

export function signSession(user) {
  const payload = base64url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      exp: Date.now() + TOKEN_TTL_MS,
    })
  );
  const sig = crypto
    .createHmac('sha256', env.authSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySession(token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto
    .createHmac('sha256', env.authSecret)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(unbase64url(payload));
    if (!data?.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

// ---------- User Store (Supabase app_users + memory fallback) ----------

let memUsers = null;
let memNextId = 1;

function ensureMemUsers() {
  if (!memUsers) {
    memUsers = [
      {
        id: memNextId++,
        name: env.adminName,
        email: env.adminEmail,
        role: 'Admin',
        password_hash: hashPassword(env.adminPassword),
        active: true,
        created_at: new Date().toISOString(),
      },
    ];
  }
  return memUsers;
}

const sanitizeUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  active: Boolean(u.active),
  createdAt: u.created_at,
});

function formatMissingTableError(error) {
  if (
    error?.code === '42P01' ||
    /app_users/i.test(error?.message || '') && /does not exist|schema cache/i.test(error?.message || '')
  ) {
    const err = new Error(
      'Table public.app_users is missing. Run the app_users SQL from supabase/schema.sql in Supabase SQL Editor.'
    );
    err.status = 500;
    return err;
  }
  return error;
}

const DEMO_USERS = [
  { name: 'Demo Admin', email: 'demo.admin@wissda.com', role: 'Admin', password: 'DemoAdmin@2026' },
  { name: 'Sofia Reyes', email: 'sofia.reyes@wissda.com', role: 'Technician', password: 'DemoTech@2026' },
  { name: 'Demo Viewer', email: 'demo.viewer@wissda.com', role: 'Viewer', password: 'DemoView@2026' },
];

export async function ensureBootstrapAdmin() {
  if (!isSupabaseConfigured) {
    const list = ensureMemUsers();
    for (const d of DEMO_USERS) {
      if (!list.some((u) => u.email.toLowerCase() === d.email)) {
        list.push({
          id: memNextId++,
          name: d.name,
          email: d.email,
          role: d.role,
          password_hash: hashPassword(d.password),
          active: true,
          created_at: new Date().toISOString(),
        });
      }
    }
    return;
  }
  const { data, error } = await supabase.from('app_users').select('email');
  if (error) throw formatMissingTableError(error);
  const existing = new Set((data || []).map((r) => String(r.email || '').toLowerCase()));

  if (!existing.has(env.adminEmail)) {
    const ins = await supabase.from('app_users').insert({
      name: env.adminName,
      email: env.adminEmail,
      role: 'Admin',
      password_hash: hashPassword(env.adminPassword),
      active: true,
    });
    if (ins.error && ins.error.code !== '23505') {
      throw formatMissingTableError(ins.error);
    }
  }

  // Seed demo accounts (Admin, Technician, Viewer) if not already present — never overwrites passwords
  for (const d of DEMO_USERS) {
    if (!existing.has(d.email)) {
      const ins = await supabase.from('app_users').insert({
        name: d.name,
        email: d.email,
        role: d.role,
        password_hash: hashPassword(d.password),
        active: true,
      });
      if (ins.error && ins.error.code !== '23505') {
        throw formatMissingTableError(ins.error);
      }
    }
  }
}

export async function findUserByEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return null;
  if (!isSupabaseConfigured) {
    return ensureMemUsers().find((u) => u.email.toLowerCase() === clean) || null;
  }
  const { data, error } = await supabase
    .from('app_users')
    .select('*')
    .eq('email', clean)
    .maybeSingle();
  if (error) throw formatMissingTableError(error);
  return data || null;
}

export async function findUserById(id) {
  if (id == null) return null;
  if (!isSupabaseConfigured) {
    return ensureMemUsers().find((u) => String(u.id) === String(id)) || null;
  }
  const { data, error } = await supabase
    .from('app_users')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw formatMissingTableError(error);
  return data || null;
}

export async function listUsers() {
  await ensureBootstrapAdmin();
  if (!isSupabaseConfigured) {
    return ensureMemUsers().map(sanitizeUser);
  }
  const { data, error } = await supabase
    .from('app_users')
    .select('id,name,email,role,active,created_at')
    .order('created_at', { ascending: true });
  if (error) throw formatMissingTableError(error);
  return (data || []).map(sanitizeUser);
}

export async function createUser({ name, email, role, password }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanRole = String(role || '').trim();
  const cleanPwd = String(password || '');

  if (!cleanName) throw Object.assign(new Error('Full name is required.'), { status: 400 });
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw Object.assign(new Error('A valid email address is required.'), { status: 400 });
  }
  if (!ROLES.includes(cleanRole)) {
    throw Object.assign(new Error(`Role must be one of: ${ROLES.join(', ')}.`), { status: 400 });
  }
  if (cleanPwd.length < 6) {
    throw Object.assign(new Error('Password must be at least 6 characters.'), { status: 400 });
  }

  const hash = hashPassword(cleanPwd);
  if (!isSupabaseConfigured) {
    const list = ensureMemUsers();
    if (list.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw Object.assign(new Error('A user with this email already exists.'), { status: 409 });
    }
    const created = {
      id: memNextId++,
      name: cleanName,
      email: cleanEmail,
      role: cleanRole,
      password_hash: hash,
      active: true,
      created_at: new Date().toISOString(),
    };
    list.push(created);
    return sanitizeUser(created);
  }

  const { data, error } = await supabase
    .from('app_users')
    .insert({
      name: cleanName,
      email: cleanEmail,
      role: cleanRole,
      password_hash: hash,
      active: true,
    })
    .select('id,name,email,role,active,created_at')
    .single();
  if (error) {
    if (error.code === '23505') {
      throw Object.assign(new Error('A user with this email already exists.'), { status: 409 });
    }
    throw formatMissingTableError(error);
  }
  return sanitizeUser(data);
}

export async function updateUser(id, patch, currentUserId) {
  const updates = {};
  if ('name' in patch) {
    const clean = String(patch.name || '').trim();
    if (!clean) throw Object.assign(new Error('Name cannot be empty.'), { status: 400 });
    updates.name = clean;
  }
  if ('role' in patch) {
    if (!ROLES.includes(patch.role)) {
      throw Object.assign(new Error(`Role must be one of: ${ROLES.join(', ')}.`), { status: 400 });
    }
    if (String(id) === String(currentUserId) && patch.role !== 'Admin') {
      throw Object.assign(new Error('You cannot remove your own Admin role.'), { status: 400 });
    }
    updates.role = patch.role;
  }
  if ('active' in patch) {
    if (String(id) === String(currentUserId) && !patch.active) {
      throw Object.assign(new Error('You cannot deactivate your own account.'), { status: 400 });
    }
    updates.active = Boolean(patch.active);
  }
  if (patch.password) {
    if (String(patch.password).length < 6) {
      throw Object.assign(new Error('Password must be at least 6 characters.'), { status: 400 });
    }
    updates.password_hash = hashPassword(patch.password);
  }

  if (!isSupabaseConfigured) {
    const list = ensureMemUsers();
    const u = list.find((item) => String(item.id) === String(id));
    if (!u) throw Object.assign(new Error('User not found.'), { status: 404 });
    Object.assign(u, updates);
    return sanitizeUser(u);
  }

  const { data, error } = await supabase
    .from('app_users')
    .update(updates)
    .eq('id', id)
    .select('id,name,email,role,active,created_at')
    .single();
  if (error) throw formatMissingTableError(error);
  return sanitizeUser(data);
}

export async function deleteUser(id, currentUserId) {
  if (String(id) === String(currentUserId)) {
    throw Object.assign(new Error('You cannot delete your own account.'), { status: 400 });
  }
  if (!isSupabaseConfigured) {
    const list = ensureMemUsers();
    const idx = list.findIndex((item) => String(item.id) === String(id));
    if (idx < 0) throw Object.assign(new Error('User not found.'), { status: 404 });
    list.splice(idx, 1);
    return { ok: true };
  }
  const { error } = await supabase.from('app_users').delete().eq('id', id);
  if (error) throw formatMissingTableError(error);
  return { ok: true };
}

export async function authenticate(email, password) {
  await ensureBootstrapAdmin();
  const user = await findUserByEmail(email);
  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    const err = new Error('Invalid email or password.');
    err.status = 401;
    throw err;
  }
  const safe = sanitizeUser(user);
  const token = signSession(safe);
  return { token, user: safe };
}

// ---------- Express Middleware ----------

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const payload = verifySession(token);
  if (!payload) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  try {
    const user = await findUserById(payload.sub);
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Session is no longer active. Please sign in again.' });
    }
    req.user = sanitizeUser(user);
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowed) {
  return (req, res, next) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action.' });
    }
    return next();
  };
}
