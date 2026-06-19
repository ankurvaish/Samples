# Portfolio Manager — Architecture & Design

This document is the design reference behind the implemented MVP. It covers the
architecture decision, product vision, scope, roadmap, data model, ingestion,
analytics, recommendation logic, AI guardrails, UX, and the phased build plan.

---

## 1. Architecture decision

**Next.js 14 (App Router, TypeScript) + Prisma/SQLite + Tailwind + JWT auth**,
deployable as a single app. Rationale:

- **One deployable unit** for UI + API → fastest path to something usable on a
  phone and a browser. No separate backend to provision for the MVP.
- **API routes** are where broker/RTA/bank adapters and scheduled syncs live
  later, with no architectural change.
- **Prisma/SQLite** gives a typed data layer with a real schema now and a
  one-line switch to Postgres for production (managed DB, connection pooling).
- **JWT + httpOnly cookie** is secure and self-contained; swap to Auth.js/OAuth
  or an IdP later without touching domain code.
- **Adapter + provider abstractions** isolate the two things most likely to
  change: data sources (feeds) and market data.

Deployment target: Vercel/Render/Fly for the app, managed Postgres, object
storage for raw statement files, a queue/cron for scheduled ingestion.

---

## 2. Product vision & user journeys

**Vision:** a single pane of glass for net worth that thinks like an elite,
risk-controlled active manager — surfacing alpha opportunities and risks as
*decision support*, never as guaranteed advice.

**Primary journeys**
1. **Onboard** → set risk appetite/horizon → import holdings (CSV/broker export)
   → see net worth and allocation in minutes.
2. **Monitor** → dashboard for value, P&L, XIRR, allocation, concentration,
   downside stress; alerts flag drift and risk.
3. **Decide** → Advisor lists prioritized, explained recommendations; accept or
   dismiss → logged to an auditable decision log.
4. **Plan** → goals with projection + success probability; see liability drag.
5. **Ask** → AI copilot answers natural-language questions grounded in the data.

---

## 3. MVP scope (built)

Auth · mobile shell · dashboard · manual + CSV/Excel import · stock & MF tracking
· liabilities · goals (projection + probability) · asset/sector/market-cap
allocation · concentration & overlap · XIRR/CAGR · downside scenario ·
recommendation engine with rationale/confidence/considerations · decision log ·
alerts & watchlist · AI copilot · feed-connection registry (adapter-ready).

Deferred from MVP: live broker APIs, benchmark price history ingestion,
push notifications, multi-currency consolidation, tax-lot accounting.

---

## 4. Future roadmap

- **Phase 2 — Live feeds:** Zerodha/Groww/Upstox/Angel One/ICICI Direct OAuth
  adapters; CAMS/KFintech statement parsing (PDF/CSV); bank-statement adapters;
  scheduled sync workers; email-statement ingestion.
- **Phase 3 — Market data:** real NSE/BSE quotes + AMFI NAV feed behind the
  provider abstraction; benchmark series (NIFTY 50/500) for true alpha/beta,
  rolling returns and drawdown.
- **Phase 4 — Advanced analytics:** factor exposure (value/momentum/quality),
  beta/Sharpe, tax-lot–aware harvesting, what-if rebalancer with trade tickets.
- **Phase 5 — Intelligence & ops:** push/email alerts, scenario library,
  multi-account households, Postgres + queues + object storage, RBAC, SOC2-style
  audit hardening.

---

## 5. System architecture

```
 Mobile / Web browser (responsive PWA-style UI)
        │  HTTPS
 ┌──────▼─────────────────────────────────────────────┐
 │ Next.js App (App Router)                            │
 │  • UI (Server + Client Components, Tailwind)        │
 │  • API routes  ──►  Domain libs                     │
 │       auth │ portfolio │ recommendations │ copilot  │
 │       holdings │ goals │ liabilities │ import       │
 └───┬───────────────┬──────────────┬──────────────────┘
     │               │              │
 ┌───▼───┐    ┌──────▼──────┐   ┌───▼────────────┐
 │ Auth  │    │ Ingestion   │   │ Market Data    │
 │ JWT   │    │ adapters    │   │ provider (abs) │
 └───────┘    │  CSV/manual │   │  mock → AMFI/  │
              │  broker stub│   │  vendor APIs   │
              │  importer   │   └────────────────┘
              └──────┬──────┘
                     │
              ┌──────▼──────┐     ┌──────────────┐
              │ Prisma ORM  │────►│ SQLite (dev) │
              └─────────────┘     │ Postgres(prod)│
                                  └──────────────┘
   AI/LLM layer: copilot.ts → Anthropic SDK (Claude) | rules fallback
   Background jobs (roadmap): scheduled sync, snapshot, alerts (cron/queue)
   Notifications (roadmap): in-app alerts now; push/email later
```

Component map to code: **Frontend** `src/app`, `src/components`; **Backend**
`src/app/api`; **DB** `prisma/`, `src/lib/db.ts`; **Auth** `src/lib/auth.ts`;
**Ingestion/adapters** `src/lib/ingestion`; **Market data** `src/lib/marketdata.ts`;
**AI** `src/lib/copilot.ts`; **Analytics** `src/lib/portfolio.ts`, `finance.ts`;
**Recommendations** `src/lib/recommendations.ts`.

---

## 6. Database schema

Implemented in `prisma/schema.prisma`. Tables and roles:

| Table | Purpose |
|---|---|
| `User` | identity, base currency |
| `Account` | broker demat / MF folio house / bank / loan accounts |
| `DataSource` | a configured feed (adapter key, config, status, lastSync) |
| `FeedImportJob` | one ingestion run with counters + report |
| `ImportFile` | raw uploaded statement kept for audit/replay (checksum dedup) |
| `Instrument` | canonical master: equity/ETF/MF/bond/cash (ISIN, sector, cap, benchmark) |
| `Price` | NAV/price time series from the market-data provider |
| `MutualFund` | MF attributes 1:1 with instrument (AMC, category, exit load, underlying holdings) |
| `Holding` | a position (qty, avg cost, optional price override, liquid flag) |
| `Transaction` | signed cashflows for XIRR + history (dedup by externalId) |
| `Liability` | loans/EMIs/credit cards (outstanding, rate, EMI) |
| `Goal` | target, date, contribution, assumed return, priority |
| `RiskProfile` | appetite, horizon, target allocation, position/sector caps, liquidity need |
| `PortfolioSnapshot` | cached point-in-time valuation + analytics for history |
| `Recommendation` | engine output with structured rationale, score, confidence, considerations |
| `RebalanceAction` | concrete suggested trades tied to a recommendation |
| `Alert` | concentration/drawdown/goal/liquidity signals |
| `WatchlistItem` | tracked instruments + target price |
| `DecisionLog` | immutable trail of recommendations surfaced and actions taken |
| `AuditLog` | technical audit (auth, imports, mutations) |

SQLite notes: enum-like fields are strings (documented inline); list/JSON fields
(`targetAllocation`, `portfolioHoldings`, `rationale`, …) are JSON strings.

---

## 7. Data ingestion design

Pipeline (`src/lib/ingestion`): **input → adapter.parse() → ParseResult →
importer.runImport() → DB + FeedImportJob report**.

- **`FeedAdapter` interface** — every channel implements `parse(ctx) →
  { holdings, transactions, liabilities, errors, warnings }`.
- **Adapters today:** `GenericCsvAdapter` (flexible header aliasing, type
  inference, number cleaning), `ManualAdapter` (normalized JSON). Broker/RTA/bank
  adapters are registered stubs that accept the source's CSV export now and swap
  to live APIs later — same canonical output, no pipeline change.
- **Validation:** required columns, positive quantities, parse-error capture.
- **Instrument resolution:** match by ISIN → symbol+type → name; create/enrich
  master; upsert MF side-record.
- **Deduplication:** holdings unique per (user, instrument, account); transactions
  deduped by `externalId` (or a deterministic hash); identical file re-uploads
  detected via checksum.
- **Reconciliation:** `snapshot` mode mirrors the source (replace), `merge` mode
  blends quantity and recomputes weighted average cost.
- **Error handling:** per-row try/catch; job status `success | partial | failed`
  with a JSON report (created/updated/skipped/failed + warnings).
- **Scheduled-sync readiness:** `DataSource.adapter` + `supportsScheduledSync`
  let a future cron/queue call the same `runImport` with `trigger: 'SCHEDULED'`.

---

## 8. Analytics & calculations

Pure math in `src/lib/finance.ts`; portfolio composition in `src/lib/portfolio.ts`.

- **Asset allocation** — class buckets (Equity/Debt/Hybrid/Cash/Gold/Other),
  MF mapped by category.
- **Sector & market-cap exposure** — from instrument reference data; MF via
  category/look-through.
- **Concentration** — Herfindahl index + effective N, top-1 and top-5 weights.
- **MF overlap** — pairwise `Σ min(weightA, weightB)` over common holdings, plus
  look-through stock exposure across direct + fund holdings.
- **XIRR** — Newton-Raphson with bisection fallback over signed transaction
  cashflows + current value as terminal inflow.
- **CAGR** — invested vs current over elapsed years.
- **Volatility / max drawdown** — from a return/value series (wired for when
  price history is ingested).
- **Benchmark comparison** — `Instrument.benchmark` + `Price` series ready;
  benchmark ingestion is Phase 3.
- **Goal probability** — deterministic Monte-Carlo on normal annual returns;
  plus closed-form `projectGoal` future value.
- **Liability-adjusted net worth** — assets − outstanding liabilities.
- **Cash runway** — liquid assets ÷ monthly outflow (EMIs; extensible to
  expenses).
- **Rebalancing triggers** — drift vs target, position/sector cap breaches,
  liquidity shortfall (see §9).

---

## 9. Recommendation engine

`src/lib/recommendations.ts`. Generates prioritized, explained recommendations.

- **Buy/sell/hold & rebalance:** allocation drift ≥ 7pp vs target → BUY/SELL;
  single-position > cap → TRIM; sector > cap → TRIM; under-diversified slots →
  ADD.
- **Alpha + risk control:** flags weak holdings (material weight **and**
  sustained loss) as *screening signals*, not conviction calls.
- **Tax-aware:** prefers new contributions over selling; flags STCG/LTCG and
  tax-loss-harvesting opportunities.
- **Exit-load-aware:** reads `MutualFund.exitLoadRules` and warns before switches.
- **Liquidity-aware:** emergency-runway shortfall → ADD; high-rate debt (≥12%) →
  prioritise prepayment over marginal equity.
- **Risk-adjusted scoring:** 0–100 priority from breach severity; HIGH/MEDIUM/LOW
  confidence.
- **Avoids overtrading:** caps churny (SELL/TRIM) actions to 3, requires
  meaningful thresholds, sorts by score.
- **Every recommendation** carries `{ facts, assumptions, recommendation, risks }`,
  considerations (tax/exit-load/liquidity), and a risk disclosure.
- **Downside scenarios:** `downsideScenario()` applies an equity shock to show
  portfolio and net-worth impact.

---

## 10. AI copilot

`src/lib/copilot.ts`. Answers: how is my portfolio doing? on track for goals?
where overexposed? what to rebalance? which holdings are risky? which trades?
what if the market falls 20%? how do liabilities affect goals?

**Guardrails**
- Context is a **fact sheet built only from the user's data** — the model never
  sees free web data and is instructed to use only what's provided.
- System prompt enforces: no invented numbers; say so if data is missing;
  structure as answer → facts used → assumptions → considerations.
- **Cites the portfolio facts** used in every answer (`citedFacts`).
- **Separates facts / assumptions / recommendations**; recommendations are never
  presented as guaranteed advice; a **risk disclosure** is always attached.
- **Graceful fallback:** without `ANTHROPIC_API_KEY`, a deterministic intent
  engine answers from the same fact sheet, so behaviour stays grounded offline.

---

## 11. UI/UX

Mobile-first column (max-width, centered on desktop), bottom tab bar
(Home · Portfolio · Goals · Advisor · More) + floating AI button.

Screens: **Dashboard** (net-worth hero, metrics, allocation donut, top holdings,
movers, stress) · **Portfolio** (holdings/funds/exposure/overlap tabs, add/delete)
· **Goals** (progress + projection + probability, add) · **Advisor** (expandable
recommendations with rationale, accept/dismiss) · **Copilot** (chat with
suggestions + cited facts) · **Liabilities** · **Risk profile** (appetite,
horizon, caps, target allocation) · **Import center** (upload, template, history)
· **Connections** (adapters) · **Decision log** · **Alerts & watchlist** ·
**More/Settings** (sign out). Consistent disclosure footer reinforces
"decision support, not advice."

---

## 12. Implementation plan (phases & acceptance)

- **Phase 0 — Foundation (done):** Next.js + Prisma + Tailwind + auth.
  *Accept:* register/login works; protected routes redirect; schema migrates.
- **Phase 1 — Data & dashboard (done):** holdings/liabilities/goals CRUD, CSV
  import, analytics, dashboard. *Accept:* demo import renders correct net worth,
  allocation and XIRR.
- **Phase 2 — Intelligence (done):** recommendation engine, decision log,
  copilot, scenarios. *Accept:* recommendations show facts/assumptions/risks +
  confidence; copilot answers cite data.
- **Phase 3 — Live feeds (next):** broker OAuth + CAMS/KFintech parsers +
  scheduled sync. *Accept:* a connected source pulls holdings on a schedule and
  reconciles without duplicates.
- **Phase 4 — Market data & benchmarks:** real quotes/NAV + benchmark series.
  *Accept:* dashboard shows live prices and benchmark-relative return.
- **Phase 5 — Advanced analytics & ops:** factor/risk metrics, tax-lot
  harvesting, push/email alerts, Postgres + queues. *Accept:* alerts delivered;
  rebalancer emits trade tickets with tax/exit-load checks.
