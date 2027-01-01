# Tracey — personal finance PWA

## What this is
Full personal finance platform. Expense tracking, multi-bank account management,
loan tracking (including OSAP), reward points/cashback tracking,
net worth dashboard, calendar history, savings goals. Serious daily-use tool, not a demo.

## Core philosophy
- User controls privacy — share as much or little as they want
- App never connects to banks directly — CSV import only
- All estimates clearly labeled, user can override anything
- No AI: every number comes from deterministic math on the user's own data; nothing is sent to an AI service
- No social features, no budget envelopes, no investing — stay focused

## Brand
Name: "Tracey" (capital T in the logo and in all visible text; code identifiers, storage keys and URLs stay lowercase)
Version: v2.0
Primary: #22c55e (green — conveys positivity and growth)
Font: Nunito 400/600/700/800 for UI text; monospace (`.mono`) for money figures
Logo: the slip mark (green tear-off above a dark pay slip with two notches, a zigzag bottom edge and two rule lines) + "Tracey" in Space Grotesk Bold, one colour, no green letter. Both are vector outlines in `components/TraceyLogo.tsx` (no web font needed). The mark is a small picture of the Home screen.
Favicon: SVG at /public/favicon.svg — the slip mark on a pale grey (#f1f2ef) rounded square
PWA icons: /public/icons/icon-192.png, icon-512.png, apple-touch-icon.png
Mode: system default (light/dark follows OS)
Aesthetic: professional fintech — clean whites/near-blacks, no emojis in navigation

## Structure
tracey/
├── backend/   FastAPI, SQLite+SQLCipher, JWT auth — port 8000
├── frontend/  Next.js 14, Tailwind, Nunito, PWA — port 3000
└── deploy.sh  One-command backend deploy to Hetzner (rsync + env sync + pip + pm2 restart)

## Pages & Navigation

### Main navigation
Sidebar (desktop): Home, Accounts, Spending, Bills, Rewards, Goals, Calendar + Settings at bottom
Bottom nav (mobile): Home, Spending, [log button], Bills, Goals — the FAB is docked in the middle slot
Settings on mobile: icon in Home header (top right). Settings page starts with a mobile-only list linking Accounts, Loans, Rewards, Calendar

| Label     | Route        | File                        |
|-----------|--------------|------------------------------|
| Home      | /dashboard   | (app)/dashboard/page.tsx     |
| Accounts  | /accounts    | (app)/accounts/page.tsx      |
| Spending  | /overview    | (app)/overview/page.tsx      |
| Bills     | /recurring   | (app)/recurring/page.tsx     |
| Rewards   | /rewards     | (app)/rewards/page.tsx       |
| Goals     | /goals       | (app)/goals/page.tsx         |
| Calendar  | /calendar    | (app)/calendar/page.tsx      |
| Settings  | /settings    | (app)/settings/page.tsx      |

### Pages not in main nav (accessible via URL)
- `/log` — Transaction logging (expense/income), reached via FAB or direct link
- `/loans` — Loans & Debt view: filters accounts of type loan/line_of_credit, shows payoff estimates, OSAP notes

### Auth & public pages
- `/` — Landing page (marketing); redirects to /dashboard if logged in
- `/login` — Login (password tab + PIN tab; defaults to PIN if tracey_has_pin is set); show/hide password toggle
- `/register` — Registration with show/hide password; after success shows PIN setup step (optional, skip available)
- `/onboarding` — 4-step first-time setup (pay cycle → first account → first income → done)
- `/verify-email` — Email verification landing
- `/privacy`, `/terms` — Static pages

### Log button (FAB)
One tap opens /log?type=expense (no menu). Docked in the middle of the mobile bottom bar; bottom-right on desktop.
Income is the toggle at the top of the log screen. Statement import lives on the Accounts page.

## Key decisions — Backend
- SQLite with SQLCipher (encrypted at rest), check_same_thread=False on connection
- JWT auth: 15min access tokens, 7-day refresh tokens stored hashed in DB
- All route handlers are `def` (not `async def`) — avoids SQLCipher thread mismatch
- Import is CSV only, parsed in the browser (PapaParse) and saved via POST /expenses/batch. PDF import and all AI routes were removed (no OpenRouter/Anthropic calls anywhere).
- Daily number ("Yours to spend today") = (income − spent − upcoming_bills_this_cycle − set_aside) ÷ days remaining, where set_aside = goals plan total + manual savings_target. The UI label avoids "Safe to spend" (possible US trademark).
- Goals plan: GET /goals/plan?cycle_start&cycle_end. Per goal with a target_date: reserve = (target − amount at cycle start) ÷ pay cycles left; set_aside = max(reserve, added this cycle). Goals without a date only hold back what was actually added. `goal_contributions` table records every change to current_amount (written by PATCH /goals/{id}) so adding funds mid-cycle does not free the money again.
- Savings target: stored as `savings_target` key in settings table, returned by GET /income/settings, updated via PUT /income/settings/savings_target
- Streak tracking: GET /expenses/streak counts consecutive days using DATE(created_at) — NOT the expense date field, so CSV imports don't inflate the streak. POST /expenses/check-in keeps streak alive on zero-expense days.
- Reward tracking estimated from spend + known rates
- CORS: `ALLOWED_ORIGINS` env var + `allow_origin_regex` for all `*.vercel.app`

## Key decisions — Frontend
- Log page: built so a purchase fits on one phone screen without scrolling. Mobile order: type toggle, amount, "log again" buttons, category row, numpad, Save, then note/account (collapsed) and the day's entries. Desktop keeps two columns. Date navigation (← day →), tap date label to open native date picker (showPicker()).
  - "Log again" buttons: purchases with the same note + category at least twice in the last 100 expenses; tapping fills amount (the one paid most often), category and note.
  - Categories are ordered by how often the user uses them; mobile shows the top four (always including the selected one) with an "All categories" toggle.
  - Save clears the form at once and shows a "Saved · Undo" bar for 6 seconds (Undo deletes the entry). Enter saves on desktop. Last category and last account are remembered in localStorage.
- Amount input: monospace, inputMode="none" on mobile (prevents device keyboard), inputMode="decimal" on desktop; numpad handles mobile, keyboard handles desktop
- Home (dashboard) is "the pay slip": a `.slip` card whose top tear-off shows today's number, then a dashed tear line, then the sum (Paycheque, Spent so far, Bills still due, Set aside for goals → Left to spend ÷ days). Each line links to its page. Short state shows $0.00 in red and "Short by". Recent list below (beside it on desktop). No net worth, streak or check-in on Home. Saved cycle_start_date is rolled forward to the cycle containing today with `currentCycleStart()` (lib/utils.ts).
- Text colours: use `--primary-text` / `--danger-text` for green/red text (brand green fails contrast on white); `--primary` stays for fills.
- Design work follows `.claude/skills/design-first/SKILL.md`. Mockup of Home: https://claude.ai/artifact/LnmQkesP6vf2rfNGkqu6YW
- Import: CSV file stored in state (not ref) to survive re-renders. Dates normalized from MM/DD/YYYY → YYYY-MM-DD. Inline error messages (no alerts).
- Page first-time tips: useTip() hook (lib/tips.ts), localStorage key per page, dismissible × banner on Accounts, Spending, Bills, Rewards
- PIN login: tab switcher on login page; defaults to PIN tab if localStorage.tracey_has_pin is set
- Email banner: dismissible × (localStorage key tracey_email_dismissed)
- Modals: `.modal-overlay` + `.modal-sheet` CSS classes — mobile: slide-up sheet from bottom; desktop: centered dialog with fadeScaleIn, accounts for sidebar via `padding-left: var(--sidebar-width)` on overlay.
- Safe area: `--bottom-nav-height: calc(64px + env(safe-area-inset-bottom))` — accounts for iPhone home bar
- Auth context: exposes `refreshUser()` to re-fetch /auth/me after profile changes
- DateButton component (`components/DateButton.tsx`): custom styled date field used everywhere instead of raw `type="date"`. Full-size transparent input overlays the button so iOS Safari taps work without showPicker(). Used in: goals modal, settings pay cycle, recurring next date, onboarding, spending custom range.
- Spending page: cycle navigation arrows (← current cycle →) instead of raw date inputs. Starts from `currentCycleStart()` and steps with `prevCycleStart()`/`nextCycleStart()` (lib/utils.ts), the same cycle maths Home uses. "Custom" toggle reveals DateButton fields. Cycle offset tracked as integer (0 = current, -1 = previous, etc.).
- Goals page: card layout — name + pencil edit icon / progress bar (grey→amber→green) / amounts + Add button. Edit modal contains delete. Add funds modal is a large centered number input.

## Current backend routes
auth_routes: register, login, pin-login, refresh, logout, change-password, change-pin, change-email, change-username, resend-verification, verify-email, me, data (DELETE all)
accounts: CRUD (including DELETE /{id}), balance update, balance history, net-worth, net-worth/history
expenses: list, summary, create, batch, streak, check-in, /{id} CRUD
income: list, summary, create, sources, settings (pay_cycle/cycle_start_date/savings_target), /{id} CRUD
recurring: CRUD, upcoming (supports end_date param), summary, mark-paid
rewards: CRUD, estimate, summary
goals: list, plan, create, /{id} PATCH, /{id} DELETE

## Commands
Backend:  cd backend && source venv/bin/activate && uvicorn main:app --reload --port 8000
Frontend: cd frontend && npm run dev
Deploy:   ./deploy.sh  (syncs code + missing env keys, installs deps, restarts PM2)
Push frontend: git push origin main  (Vercel auto-deploys — do NOT run vercel CLI manually)

## Env vars
backend/.env:
  SECRET_KEY=          (JWT signing key)
  DATABASE_KEY=        (SQLCipher encryption key)
  DATABASE_PATH=       (defaults to tracey.db)
  ALLOWED_ORIGINS=     (comma-separated; also allow_origin_regex covers *.vercel.app)
  FRONTEND_URL=        (used in verification emails — set to production URL)
  RESEND_API_KEY=      (email verification)
  FROM_EMAIL=          (e.g. "tracey <noreply@yourdomain.com>")
  RATE_LIMIT_PER_MINUTE= (default 200)

frontend/.env.local:
  NEXT_PUBLIC_API_URL=http://localhost:8000  (production: https://api.amiribrahim3000.com)

## Deployment — LIVE
Frontend → Vercel → https://tracey.amiribrahim3000.com
  - Auto-deploys on git push to main
  - DO NOT run `vercel --prod` manually — it queues conflicting builds
  - Vercel project root dir is `frontend/`, so push from repo root triggers correct build
Backend  → Hetzner VPS (5.161.70.14), user: amir, PM2 process: tracey-api
           SSH: ssh -i ~/.ssh/id_ed25519 amir@5.161.70.14
           Code: /home/amir/backend
           Nginx proxy: api.amiribrahim3000.com → 127.0.0.1:8000 (HTTPS via Certbot)
           PM2 startup: configured for amir user (survives reboots)

## Phase status
- Phase 1 ✅ Backend: auth, accounts, expenses, income
- Phase 2 ✅ Backend: recurring, rewards, AI, net worth history, CSV/PDF import
- Phase 3 ✅ Frontend: all pages, PWA, dashboard, log, calendar, FAB, onboarding
- Phase 4 ✅ Deployment: Vercel (frontend) + Hetzner (backend), custom domain, HTTPS
- Phase 4b ✅ Polish: show/hide password, PIN setup after register, settings (change email/username), account delete, import fixes, mobile layout, safe area, PWA icons
- Phase 5 ✅ Smart safe-to-spend + goals system:
  - Layer 1: deduct upcoming recurring bills this cycle from safe-to-spend
  - Layer 2: savings target per cycle in Settings, deducted from safe-to-spend
  - Layer 3: full goals system (/goals page, CRUD, progress bars, add-funds, ETA)
  - Streak fix: use DATE(created_at) not expense date (CSV imports no longer inflate streak)
  - Rewards lookup fix: was using nonexistent DeepSeek model, now uses Gemini 2.5 Flash
  - AI JSON fix: robust regex extraction handles thinking-model preamble in all AI routes
  - DateButton component: replaces all raw type="date" inputs app-wide
  - Spending page: cycle navigation arrows replace OS date inputs
  - Landing footer: expanded 4-column layout
  - Version bumped to v2.0

- Phase 6 (in progress) Rework: simpler, algorithm-driven, no AI
  - Done: removed all AI features (insights, day-insight, chat, rewards lookup) and PDF import
  - Done: goals drive the daily number (GET /goals/plan), Home redesigned as the pay slip, mobile bottom bar cut to 4 tabs + log button
  - Done: new logo and name (Tracey), Spending page cycle fix, faster logging
  - Next: rule-based insights, category budgets (undecided)

## Known gaps / next ideas
- Streak and check-in routes still exist but nothing on Home uses them
- Rewards profiles: rates entered by hand (no lookup)
- `/loans` page is hidden (no nav link) — could surface from Accounts page
- Onboarding can't be re-triggered from settings
