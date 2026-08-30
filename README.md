# Portfolio Manager

A mobile-first financial portfolio management system: track stocks, mutual funds,
cash, liabilities and goals; analyse allocation, risk and overlap; get
decision-support recommendations and an AI copilot — all grounded in your data.

> **Decision support, not financial advice.** Every recommendation separates
> facts, assumptions and recommendations, and carries a confidence level and risk
> warning.

## Launch it (easiest)

Install **Node.js 18.18+** once (LTS, from https://nodejs.org), then:

- **macOS** — double-click **`Portfolio Manager.app`**. First time only: right-click
  → Open to clear Gatekeeper. If it won't open (a `git clone`/ZIP from GitHub can
  drop the Unix executable bit), run this once in Terminal, then double-click:
  `chmod +x "Portfolio Manager.app/Contents/MacOS/PortfolioManager"`
- **Windows** — double-click **`launch.bat`**.
- **Any OS** — or run **`npm run launch`** in a terminal (always works).

The launcher installs everything on first run, sets up the database with demo +
test data, starts the server, and opens **http://localhost:3000** in your
browser automatically. Run it again anytime to reopen the app.

### Logins

| Email | Password | Profile |
|---|---|---|
| `demo@portfolio.app` | `demo1234` | Full demo portfolio |
| `alice@portfolio.app` | `test1234` | Growth investor |
| `bob@portfolio.app` | `test1234` | Conservative investor |
| `priya@portfolio.app` | `test1234` | Aggressive investor |

You can also register a fresh account from the login screen.

## Manual setup (Windows, macOS, Linux)

The same three commands work on every OS (Windows PowerShell/Command Prompt,
macOS/Linux Terminal):

```bash
npm install     # installs deps + generates Prisma client
npm run setup   # creates .env, builds the SQLite DB, loads demo + test data
npm run dev     # serves http://localhost:3000  (localhost only)
```

### Runs on localhost only

The app binds to `127.0.0.1`, so it is reachable **only from the same computer**
— it is not exposed to your network or the internet. Data lives in a local
SQLite file (`prisma/dev.db`). Nothing leaves your machine unless you set an
`ANTHROPIC_API_KEY` (optional, for the LLM copilot).

- No shell/bash needed — `setup` is a plain Node script; native modules are
  avoided (`bcryptjs`, pure-JS crypto) so there's nothing to compile.
- `.env` is created automatically on first run from `.env.example`.
- To keep it running like an installed app: `npm run build && npm start`
  (also localhost-only).

To enable the LLM-backed copilot, set `ANTHROPIC_API_KEY` in `.env`
(model defaults to `claude-fable-5`). Without a key, the copilot runs a
deterministic, data-grounded fallback so the feature still works offline.

## Open it on your phone (private URL)

The app is **login-gated** (JWT auth) — nobody sees your data without
credentials, so any shared URL is already private. To get a public link you can
open on a phone:

```bash
npm run share
```

This boots the server (installing deps + seeding on first run) and opens an
account-less **Cloudflare quick tunnel**, printing an `https://…trycloudflare.com`
URL. For an **extra password gate** in front of the app, use ngrok:

```bash
NGROK_AUTHTOKEN=<token> BASIC_AUTH="me:secret" npm run share
```

> Requires outbound network egress. Cloud sandboxes with a locked-down egress
> allowlist (only GitHub/npm) will block the tunnel — run it where general egress
> is allowed (a local machine, or a web session created with a permissive network
> policy). The script detects a blocked egress and tells you.

## Tech stack (and why)

| Layer | Choice | Why |
|---|---|---|
| Full-stack | **Next.js 14 (App Router) + TypeScript** | One codebase serves the mobile-responsive UI **and** the API. Fastest path to a deployable MVP; API routes are the natural home for future feed adapters and scheduled syncs. |
| UI | **Tailwind CSS + Recharts** | Mobile-first utility styling; charts with no heavy config. The layout is a phone-width column that also works on desktop browsers. |
| DB | **Prisma + SQLite** | Zero-config, file-based for the MVP. The schema is Postgres-portable — flip the datasource `provider` and `DATABASE_URL` for production. |
| Auth | **JWT (jose) + bcrypt, httpOnly cookie** | Secure, dependency-light session auth without an external identity provider. |
| AI | **Anthropic SDK** with a rules fallback | Grounded copilot with strict guardrails; degrades gracefully without a key. |
| Ingestion | **Adapter pattern** (`src/lib/ingestion`) | Manual / CSV / Excel today; broker, CAMS/KFintech, bank adapters drop into the same pipeline tomorrow. |

## What's built (MVP)

- Secure auth (register / login / session) and a mobile bottom-nav shell
- **Dashboard**: net worth, P&L, XIRR, asset allocation, top holdings, movers, −20% stress
- **Portfolio**: holdings, funds, sector/market-cap exposure, concentration, fund overlap + look-through stock exposure
- **Goals**: projection, Monte-Carlo success probability, progress tracking
- **Advisor**: prioritized recommendations with facts/assumptions/risks, confidence, and tax/exit-load/liquidity considerations; accept/dismiss → decision log
- **Liabilities**, **Risk profile**, **Import center** (CSV/Excel + history), **Feed connections**, **Decision log**, **Alerts & watchlist**
- **Analytics**: monthly revenue (dividends + interest), income vs expenses, invested per month
- **Expense Tracker**: category breakdown, recurring flag, feeds cash-runway
- **AI Copilot**: answers portfolio questions grounded in your data, citing the facts used

## Project structure

```
prisma/
  schema.prisma        # full data model (users -> holdings -> recs -> audit)
  seed.ts              # demo portfolio + test users
src/
  app/
    (app)/             # authenticated, bottom-nav screens
      dashboard, portfolio, goals, advisor, copilot, more,
      liabilities, risk, import, connections, decisions, alerts,
      analytics, expenses
    api/               # REST endpoints (auth, portfolio, holdings, goals, ...)
    login/             # public auth screen
  components/          # UI primitives, nav, header, charts
  lib/
    portfolio.ts       # core analytics (allocation, concentration, XIRR, overlap)
    analyticsMonthly.ts# monthly income / expenses aggregation
    finance.ts         # pure math (XIRR, CAGR, volatility, drawdown, goal prob)
    recommendations.ts # recommendation engine + downside scenarios
    copilot.ts         # AI copilot (LLM + grounded rules fallback)
    ingestion/         # adapter interface, CSV adapter, broker stubs, importer
    marketdata.ts      # pluggable market-data provider abstraction
    auth.ts, db.ts, api.ts, format.ts
```

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for the full product vision,
system architecture, data model, ingestion design, analytics & recommendation
logic, AI guardrails, UX spec, roadmap and phased implementation plan.
