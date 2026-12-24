import app, { ensureInitialized } from './app.js';
import { env } from './config/env.js';
import { store } from './services/incidentStore.js';

async function start() {
  await ensureInitialized();
  app.listen(env.port, () => {
    const mode = store.getStorageMode();
    console.log(`Wissda IT Help Desk API running on http://localhost:${env.port}`);
    console.log(
      mode === 'supabase'
        ? 'Database: Connected to Supabase PostgreSQL'
        : 'Database: Running in IN-MEMORY fallback mode (set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in backend/.env to connect Supabase)'
    );
    console.log(
      env.geminiApiKey
        ? `AI Triage: Live Gemini API (${env.geminiPrimaryModel} -> ${env.geminiFallbackModel})`
        : 'AI Triage: Built-in simulated triage engine (set GEMINI_API_KEY for live Gemini)'
    );
  });
}

start().catch((err) => {
  console.error('Failed to start backend server:', err);
  process.exit(1);
});
