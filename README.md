# Wissda IT Help Desk

Full-stack IT incident management and help desk application rebuilt from the prototype with:

- **Frontend:** React 18 + Vite (Wissda logo in header replacing "IT Help Desk")
- **Backend:** Node.js + Express REST API
- **Database:** Supabase (PostgreSQL) with automatic in-memory fallback when credentials are not configured yet

## Project Structure

```text
├── supabase/
│   ├── schema.sql          # Full PostgreSQL schema + indexes + RLS policies
│   └── seed.sql            # Note pointing to the deterministic Node.js seed script
├── backend/
│   ├── .env.example        # Environment variables template
│   └── src/
│       ├── index.js        # Express server entrypoint (port 4000)
│       ├── config/         # Env loader & Supabase client
│       ├── constants/      # Taxonomy, topics, SLA defaults
│       ├── routes/api.js   # REST API endpoints
│       ├── scripts/        # Supabase seed script
│       └── services/       # Triage engine, seed generator, store, business rules
└── frontend/
    ├── .env.example
    ├── public/
    │   └── wissda-logo.png # Header logo
    └── src/
        ├── App.jsx
        ├── styles/theme.css
        ├── lib/            # API client, constants, format helpers
        └── components/     # Header, ClockBar, HomeView, QueueView, DetailView, MailboxView, LogsView, SettingsView
```

## Deploy to Vercel (no local Node.js required)

This repository is pre-configured to deploy both the **React frontend** and the **Node.js Express API** (`api/index.js`) as a single Vercel project using `vercel.json`.

### 1. Set up Supabase
1. Create a Supabase project (or open your existing one) and go to **SQL Editor**.
2. Paste and run [`supabase/schema.sql`](./supabase/schema.sql).
3. In **Project Settings -> API**, copy:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`)

### 2. Push this folder to GitHub
Push the repository to a GitHub repo (make sure `.env` is ignored; `.gitignore` already excludes it).

### 3. Import into Vercel
1. Open [vercel.com](https://vercel.com) -> **Add New -> Project** and import your repo.
2. Leave the **Root Directory** as `./` (`vercel.json` handles install, Vite build to `frontend/dist`, and `/api/*` routing automatically).
3. Add **Environment Variables** in Vercel:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
   - `AZURE_TENANT_ID` *(for live Outlook)* = your Microsoft Entra ID Tenant ID
   - `AZURE_CLIENT_ID` *(for live Outlook)* = your App Registration Client ID
   - `AZURE_CLIENT_SECRET` *(for live Outlook)* = your App Registration Client Secret
   - `HELP_DESK_MAILBOX` *(for live Outlook)* = your dedicated M365 mailbox email (e.g., `helpdesk@wissda.com`)
   - `GEMINI_API_KEY` *(optional)* = leave unset to use the built-in triage stand-in
4. Click **Deploy**.

### 4. Enable real-time Outlook emails
1. Run the updated [`supabase/schema.sql`](./supabase/schema.sql) lines for `caller_email`, `last_graph_msg_id`, and `processed_graph_messages` in Supabase SQL Editor.
2. In your deployed app, open **Settings -> Outlook mailbox**.
3. Click **Test connection** to verify OAuth + Inbox access.
4. Click **Enable real-time webhook** — Microsoft Graph will now push every new email to `/api/outlook/webhook` instantly, create/link incidents, and send formatted HTML replies directly on the same Outlook thread.
   - `vercel.json` also schedules a daily cron at `/api/outlook/renew` (`0 6 * * *`) to auto-renew the Graph webhook subscription before its ~3-day expiry and catch up on any missed unread emails.
   - You can also click **Sync inbox now** anytime to pull existing unread Inbox emails immediately.

On the very first visit, `/api/state` automatically detects empty Supabase tables and seeds the full prototype dataset (~248 incidents, history timelines, and logs). No local `npm run seed` needed!

> **Important:** If you deploy without `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`, the API still starts in in-memory fallback mode, which resets on serverless cold starts.

---

## Local Setup (when Node.js is available)

### 1. Create Supabase tables
1. Open your Supabase project dashboard and go to **SQL Editor**.
2. Paste and run the contents of [`supabase/schema.sql`](./supabase/schema.sql).

### 2. Configure Backend
```bash
cd backend
cp .env.example .env
```
Fill in `backend/.env`:
```env
PORT=4000
CORS_ORIGIN=http://localhost:5173
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Optional: set to use live Gemini API instead of built-in triage stand-in
GEMINI_API_KEY=
```

> **Note:** If `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are left unset, the backend starts in **in-memory fallback mode** so you can explore the full UI right away. Add your Supabase keys and restart to persist everything in PostgreSQL.

### 3. Install dependencies & seed Supabase
From the project root:
```bash
npm run install:all
npm run seed
```
*(If Supabase is empty when the backend starts, it also auto-seeds automatically.)*

### 4. Run the application
Open two terminals (or run each command):
```bash
# Terminal 1 - Node.js API (http://localhost:4000)
npm run dev:backend

# Terminal 2 - React frontend (http://localhost:5173)
npm run dev:frontend
```

## Key API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server health, storage mode (`supabase` / `memory`), AI mode |
| `GET` | `/api/state` | Full app state (incidents, events, logs, chat, settings, clock) |
| `POST` | `/api/chat/ask` | Ask AI help desk or pick a quick topic |
| `POST` | `/api/chat/yes` / `/no` | Confirm quick fix worked or escalate to incident draft |
| `POST` | `/api/chat/create` | Create incident from chat transcript |
| `POST` | `/api/chat/reset` | Reset chat session |
| `POST` | `/api/mail/send` | Send employee email (ignore rules, reply linking, AI triage) |
| `POST` | `/api/mail/reply` | Reply on an existing employee email thread |
| `PATCH` | `/api/incidents/:id` | Update priority, assignee, category, or subcategory |
| `POST` | `/api/incidents/:id/state` | Transition incident state (`New`, `On hold`, `In progress`, `Resolved`, `Closed`) |
| `POST` | `/api/incidents/:id/post` | Send public reply or save internal work note |
| `POST` | `/api/incidents/bulk` | Bulk assign or state change |
| `PATCH` | `/api/settings` | Update AI threshold, SLA targets, technicians, email template |
| `POST` | `/api/settings/test` | Test mailbox connection (simulated) |
| `POST` | `/api/clock/advance` | Skip prototype clock ahead (`hours`) and run hourly auto-close jobs |
| `POST` | `/api/reset` | Reset database back to the deterministic sample dataset |
