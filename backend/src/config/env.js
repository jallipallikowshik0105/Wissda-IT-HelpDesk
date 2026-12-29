import dotenv from 'dotenv';
import crypto from 'crypto';
dotenv.config();

const azureTenantId = (process.env.AZURE_TENANT_ID || '').trim();
const azureClientId = (process.env.AZURE_CLIENT_ID || '').trim();
const azureClientSecret = (process.env.AZURE_CLIENT_SECRET || '').trim();
const helpDeskMailbox = (process.env.HELP_DESK_MAILBOX || '').trim().toLowerCase();

const derivedClientState = azureClientSecret
  ? crypto.createHash('sha256').update(`wissda-graph:${azureClientSecret}`).digest('hex').slice(0, 32)
  : 'wissda-helpdesk-webhook';

const publicBaseUrl = (
  process.env.PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : '') ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
)
  .trim()
  .replace(/\/+$/, '');

const authSecret = (
  process.env.AUTH_SECRET ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  azureClientSecret ||
  'wissda-dev-secret-change-in-production'
).trim();

const trackingSecret = (
  process.env.TRACKING_SECRET ||
  crypto.createHash('sha256').update(`wissda-track:${authSecret}`).digest('hex')
).trim();

export const env = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiPrimaryModel: process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.5-flash-lite',
  geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash',
  azureTenantId,
  azureClientId,
  azureClientSecret,
  helpDeskMailbox,
  graphClientState: (process.env.GRAPH_WEBHOOK_CLIENT_STATE || derivedClientState).trim(),
  publicBaseUrl,
  cronSecret: (process.env.CRON_SECRET || '').trim(),
  authSecret,
  trackingSecret,
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@wissda.com').trim().toLowerCase(),
  adminName: (process.env.ADMIN_NAME || 'System Admin').trim(),
  adminPassword: (process.env.ADMIN_PASSWORD || 'Admin@2026').trim(),
  demoAutoAssignTech: (process.env.DEMO_AUTO_ASSIGN_TECH || 'bhardwaj').trim().toLowerCase(),
};

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl &&
  env.supabaseKey &&
  !env.supabaseUrl.includes('your-project-ref') &&
  !env.supabaseKey.includes('your-service-role-key')
);

export const isGraphConfigured = Boolean(
  env.azureTenantId &&
  env.azureClientId &&
  env.azureClientSecret &&
  env.helpDeskMailbox
);
