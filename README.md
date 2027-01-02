# CodeOrbit — Visual Git Collaboration Hub

CodeOrbit is a real-time, visual collaboration hub for small dev teams (up to 7 members).
The lead types module names for the team (new teams start with **Database**, **UI/UX**, **API** and **Prototype**). Each member owns one module.
The team works on one GitHub repo. The canvas shows main at the center and the four
modules around it. Edges show the status of each module. Members write code in a
workspace and submit it. CodeOrbit opens a pull request. The AI integration agent
(a free Groq model, with Google Gemini as fallback) adapts the submitted code to fit main, pushes it to an
`integration/<module>-<id>` branch, opens an integration pull request, and GitHub
Actions validates it. The team lead compares the original and adapted code, then
merges or requests changes.

Stack: Next.js 14 (App Router) · TypeScript · Tailwind CSS · Supabase (Postgres, Auth,
Realtime Presence) · React Flow (`@xyflow/react`) · Monaco Editor · Octokit ·
Groq and Google Gemini (OpenAI-compatible APIs) · Vercel.

---

## 1. What you need (and where to get it)

| Requirement | Where | Used for |
| --- | --- | --- |
| Node.js 20 or newer | https://nodejs.org | Local development and build |
| Supabase project (URL + anon key) | https://supabase.com/dashboard → your project → **Project Settings → API** | Auth, database, realtime |
| Supabase SQL migrations | `supabase/migrations/0001_init.sql` to `0008_restrict_function_execute.sql` | Run all eight in **SQL Editor**, in order |
| GitHub OAuth App | https://github.com/settings/developers → **New OAuth App** | "Continue with GitHub" sign in and per-user GitHub access |
| Groq API key (free tier) | https://console.groq.com → **API Keys** | AI integration agent (first choice) |
| Google Gemini API key (free tier, optional) | https://aistudio.google.com/apikey | AI integration agent fallback when Groq fails |
| Validation workflow file | `templates/codeorbit-validate.yml` | Copy to `.github/workflows/` in the team repo |
| Vercel account (deploy only) | https://vercel.com | Hosting |

### GitHub OAuth App settings

- **Homepage URL**: `http://localhost:3000` (use your production URL later)
- **Authorization callback URL**: `https://<your-project-ref>.supabase.co/auth/v1/callback`
- In Supabase: **Authentication → Providers → GitHub** → enable, paste the GitHub
  Client ID and Client Secret.
- In Supabase: **Authentication → URL Configuration → Redirect URLs** → add
  `http://localhost:3000/auth/callback` (and later `https://<your-domain>/auth/callback`).

### GitHub access

Each user signs in with GitHub, and CodeOrbit saves that user's GitHub token on the
server. The token is encrypted in the database and is only readable through the
signed-in user's session. The repo picker lists that user's repositories. Commits,
pull requests, merges and checks run as that user. The login asks for the `repo` scope.

If a user's token is missing or rejected, the app asks them to sign in with GitHub
again. Signing out of CodeOrbit removes the saved token.

To sign in with a second GitHub account, use a private window or another browser.
The "Switch GitHub account" button on the login page signs out of CodeOrbit and opens
the GitHub sign out page.

The repo must have at least one commit on its default branch. CodeOrbit creates
`feature/database`, `feature/uiux`, `feature/api` or `feature/prototype` from the
default branch when needed.

### Validation workflow (GitHub Actions)

Copy `templates/codeorbit-validate.yml` to `.github/workflows/codeorbit-validate.yml`
in the team repo and commit it to the default branch. The workflow runs `npm install`,
then `build`, `typecheck` and `test` when those scripts exist in `package.json`.
CodeOrbit reads these check runs and shows their status in the review modal. Without
the workflow, the integration PR still opens, but the modal shows "No checks found".

---

## 2. Environment variables

Copy `.env.local.example` to `.env.local`:

```bash
cp .env.local.example .env.local
```

| Name | Secret? | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | Supabase anon public key |
| `GROQ_API_KEY` | **Yes** | Free Groq API key for the AI integration agent (first choice). Set this key or `GEMINI_API_KEY` (or both). |
| `AI_MODEL` | No | Optional Groq model override (default `openai/gpt-oss-120b`) |
| `GEMINI_API_KEY` | No | Free Google Gemini API key. Used as fallback when Groq fails. |
| `GEMINI_MODEL` | No | Optional Gemini model override (default `gemini-3.5-flash-lite`) |

Only `NEXT_PUBLIC_*` values reach the browser. GitHub tokens and AI keys stay on the
server and are never sent to the client.

If Supabase keys are missing, API routes return HTTP 503 with a clear JSON error
(`{ "error": "...", "code": "supabase_not_configured" }`). If a user has no GitHub
token, or GitHub rejects it, routes return 401 `github_reauth_required` and the user
must sign in with GitHub again. If no AI key is set,
`/api/ai/integrate` returns 503 `ai_not_configured`; submissions still open a pull
request and wait for the lead. Free tiers limit requests per minute, tokens per minute
and requests per day. The agent tries providers in this order: Groq first, then Google
Gemini. Gemini starts only when Groq fails (rate limit, timeout, key error, missing
model, empty answer or any other error). If no fallback key is set, or both providers
fail, the route returns an error (`ai_rate_limit` with HTTP 429 when all failures are
rate limits, otherwise `ai_all_failed`) and the lead can still review or retry.

The integration prompt is trimmed to about 16,000 characters of file content and asks
for at most 3,200 output tokens. Very large files are cut with a `(truncated)` note.

---

## 3. Database setup

Open the Supabase **SQL Editor** and run, in this order:

1. `supabase/migrations/0001_init.sql` — tables (`users`, `teams`, `team_members`,
   `tasks`, `submissions`, `ai_reports`, `activity_events`), indexes, row level
   security, triggers, RPCs `create_team` and `join_team_by_code`, realtime publication.
2. `supabase/migrations/0002_workflow.sql` — submission `files`, `diff` and
   `commit_message` columns, latest-report index, replica identity and realtime for
   `ai_reports`.
3. `supabase/migrations/0003_integration.sql` — `integration_runs` table (adapted
   files, summary, issues, PR link, GitHub Actions checks), row level security and
   realtime.
4. `supabase/migrations/0004_teams_modules.sql` — custom team modules (`team_modules`)
   and team settings.
5. `supabase/migrations/0005_delete_policies.sql` — delete policies for safe task,
   module and team removal.
6. `supabase/migrations/0006_github_tokens.sql` — per-user GitHub tokens
   (`github_tokens`) and the functions that save and read them.
7. `supabase/migrations/0007_encrypt_github_tokens.sql` — encrypts saved GitHub
   tokens at rest (pgcrypto, key in the private `app_secrets` table).
8. `supabase/migrations/0008_restrict_function_execute.sql` — removes the default
   anon execute grant from all public functions (least privilege).

All eight files are idempotent (safe to run again).

---

## 4. Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000.

Checks:

```bash
npm run typecheck
npm run build
```

### Test flow (two browsers or one normal + one private window)

1. User A signs in with GitHub, creates a team with a repo `owner/name`, and copies
   the invite code.
2. User B signs in, joins with the invite code.
3. User A opens **Team** and assigns one module to each member.
4. User A opens a module node → **Tasks** (or **Team → workspace**) and creates a task
   for that module. The task follows the module owner.
5. User B clicks their module node → **Workspace**, writes code, and clicks
   **Submit for review**. CodeOrbit commits to `feature/<module>`, opens a PR, and runs
   the AI integration agent. The edge flows while the AI integrates.
6. The agent compares the submitted files with main, adapts them, pushes them to
   `integration/<module>-<id>`, opens an integration PR and waits for the GitHub
   Actions check runs. If it can not adapt the code safely, it saves
   `needs_human_decision` and pushes nothing.
7. User A gets a toast + **Review** button (or uses the bell icon). The review modal
   shows the AI integration card: status, summary, analysis, validation checks (with
   a Refresh button), the integration PR link, and **AI-Adapted | Original** tabs.
8. **Approve & merge** squash-merges the integration PR into the default branch and
   closes the original PR: the module node turns green with confetti. **Request
   changes** closes both PRs, turns the module red, and the author can edit and
   submit again.

---

## 5. Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel: **New Project** → import the repo.
3. Add the environment variables from section 2 (Production and Preview).
4. Deploy, then copy the production URL into:
   - Supabase **Authentication → URL Configuration** (Site URL + Redirect URL
     `https://<domain>/auth/callback`)
   - GitHub OAuth App **Homepage URL** and **Authorization callback URL**
     (Supabase callback URL stays the same).
5. The AI integration route sets `maxDuration = 60`. Make sure your Vercel plan allows a
   long enough function duration (Hobby: Fluid Compute on; Pro: default is fine).
   The lead can approve or request changes even if an AI run times out.

---

## 6. API routes

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| POST | `/api/teams` | User | Create a team + lead membership |
| POST | `/api/teams/join` | User | Join a team with invite code |
| POST | `/api/tasks` | Lead | Create a task for a module |
| PATCH | `/api/tasks/[id]` | Lead or module owner | Update task status / details |
| POST | `/api/submissions` | Module owner | Commit files to `feature/<module>`, open PR, record submission |
| POST | `/api/ai/integrate` | Author or lead | Run the AI integration agent: adapt code, push integration branch, open PR, poll checks |
| POST | `/api/integrations/[id]/checks` | Team member | Refresh GitHub Actions check runs for an integration PR |
| GET | `/api/submissions/[id]` | Team member | Submission detail, latest AI report, diff |
| POST | `/api/submissions/[id]/approve` | Lead | Merge PR, mark task approved, log activity |
| POST | `/api/submissions/[id]/reject` | Lead | Request changes, close PR, log activity |
| GET | `/api/activity/[teamId]` | Team member | Recent team activity |

All routes return JSON errors `{ error, code?, hint?, field? }` with proper HTTP status
codes. Row level security applies to every query (the server uses the signed-in user's
session).

---

## 7. Realtime

- One Supabase presence channel per team: `team:{teamId}`.
- Presence payload: `user_id`, `username`, `avatar_url`, `module`, `status`
  (`online` | `idle` | `working`), `current_task`, `current_task_id`.
- Broadcast events on the same channel: `submission`, `review`, `merge`.
- Postgres changes subscription on `tasks`, `submissions`, `activity_events` filtered by
  `team_id` refreshes the canvas, activity feed and notifications.
- Presence turns `working` while a workspace is open, `idle` after 90 seconds without
  activity or when the tab is hidden.

---

## 8. Project structure

```
src/
  app/
    page.tsx                 Landing
    login/                   GitHub sign in
    onboarding/              Create or join a team
    dashboard/               Visual canvas (React Flow)
    auth/callback, signout/  OAuth callback, sign out
    api/
      teams/, teams/join/    Team management
      tasks/, tasks/[id]/    Tasks
      submissions/           Submit (GitHub) + detail
      submissions/[id]/approve, reject
      ai/integrate/          AI integration agent
      integrations/[id]/checks/  Refresh GitHub Actions checks
      activity/[teamId]/     Activity feed
  components/
    dashboard/               Canvas, nodes, edges, top bar, feed, detail bar, team modal
    workspace/               Workspace modal + Monaco editor
    review/                  Review modal, diff viewer, AI report
    ui/                      Modal, toasts, confetti
  hooks/useTeamRealtime.ts   Presence + broadcast + postgres changes
  lib/
    api.ts                   Route helpers (config checks, auth, JSON errors)
    github.ts                Octokit: branch, commit, PR, diff, merge
    ai.ts                    Provider layer (Groq → Gemini fallback) + integration agent
    integration.ts           Run parsing + check status helpers
    canvas.ts                Node status and edge rules
    realtime.ts              Channel name, presence types
    review.ts                Diff + AI issue parsing
    workspace.ts             Draft paths, languages, validators
supabase/migrations/         0001 to 0008 SQL migrations
templates/                  codeorbit-validate.yml (copy to team repo)
```

Phase checklist: Foundation ✅ · Canvas ✅ · Realtime presence ✅ · Tasks & workspace ✅ ·
Git integration ✅ · AI agent ✅ · Review & merge ✅ · Polish & deploy ✅.
