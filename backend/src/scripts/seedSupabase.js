import { isSupabaseConfigured } from '../config/env.js';
import { store } from '../services/incidentStore.js';

async function main() {
  if (!isSupabaseConfigured) {
    console.error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend/.env.\n' +
        'Copy backend/.env.example to backend/.env, fill in your Supabase credentials, ' +
        'run supabase/schema.sql in the Supabase SQL Editor, then re-run npm run seed.'
    );
    process.exit(1);
  }
  const state = await store.resetToSeed();
  console.log(
    `Seeded Supabase successfully: ${state.incs.length} incidents, ` +
      `${state.logs.in.length} inbound logs, ${state.logs.ai.length} AI logs, ` +
      `${state.logs.out.length} outbound logs, ${state.logs.run.length} run logs.`
  );
}

main().catch((err) => {
  console.error('Seed failed:', err.message || err);
  process.exit(1);
});
