# ZK-Whisper — Implementation Plan (v1.0.0 MVP → v1.1.0)

| Field | Value |
| :--- | :--- |
| **Project** | ZK-Whisper — Anonymous Whistleblowing SaaS Platform (FYP) |
| **Repository** | `HanzalaMalik543/zk-whisper` |
| **Active Working Branch** | `develop` (feature branches cut from `develop`; `main` stays untouched until v1.1.0 release) |
| **Production URL** | `https://zk-whisper-ten.vercel.app` |
| **Milestone Target** | v1.1.0 (~80% complete — production-grade Web2.5 workflow + full admin governance) |
| **Core Stack** | Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS, Prisma 6.2, Neon PostgreSQL, Solidity/Hardhat (Sepolia), MetaMask SIWE, Web Crypto API |
| **Companion Docs** | `PRD.md` (personas, requirements, UX copy) & `ARCHITECTURE.md` (system boundaries, ER/sequence diagrams, threat model) |

---

## 1. Objective & Scope Boundary

### 1.1 In-Scope for v1.1.0 (~65% → ~80%)
Four high-impact features built strictly on the existing **Next.js + Prisma + Neon PostgreSQL** stack (zero extra cloud billing, zero gas fees for users):

1. **Two-Way Anonymous Follow-Up Chat** — Private, bidirectional message thread between an anonymous reporter and their organization's Company Admin without revealing reporter identity.
2. **Report Status Timeline + Severity Tags** — Full timestamped lifecycle trail (`Submitted → Under Review → Investigating → Resolved / Dismissed`) paired with triage severity (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`).
3. **Admin Analytics, Search/Filter & CSV Export** — KPI summary cards, breakdown charts, multi-facet search/filter/pagination, and injection-safe CSV export for both Company Admin and Super Admin.
4. **Immutable Admin Audit Log** — Transactional log recording privileged Super Admin and Company Admin mutations for accountability, exposed via read-only Audit Log tabs.

Bonus hygiene included in v1.1.0:
- Suppress the two harmless build-time prerender `[ERROR]` log outputs emitted by `GET /api/company-admin/org` and `GET /api/company-admin/reports` when Next.js probes cookies during static generation.
- Update `README.md` with the live production URL and v1.1.0 feature overview.

### 1.2 Out-of-Scope (Deferred to Next Semester — v2.0 / Final ~20%)
- Browser-side Circom / `snarkjs` Groth16 proof generation and verification using `circuits/` and `public/` artifacts.
- On-chain Sepolia Merkle root sync and nullifier verification.
- Gasless relayer / meta-transaction submission service.
- Client-side encrypted file/evidence attachments with metadata stripping (S3 / IPFS).
- Formal benchmarks (proving time, gas costs, load testing) and final thesis chapters.

---

## 2. Engineering & Repo Standards

All code changes across Phases 10–14 must follow these rules:

- **Zero `console.log` statements** in committed application code (use the project's existing structured logger only where needed).
- **Zero inline comments** in TypeScript, TSX, CSS, and Prisma deliverables.
- **Strict TypeScript** (`no any`, explicit request/response interfaces, Zod validation on every API boundary).
- **Next.js 16 Cache Components Compatibility**: Do not blindly add `export const dynamic = "force-dynamic"` to routes; follow the existing dynamic-route convention in `/api/auth/me` and `/api/company-admin/invites`.
- **Strict Tenant Isolation**: Every Company Admin query/mutation derives `orgId` strictly from the verified server session cookie — never from request body or query params.
- **Strict Super Admin Privacy Boundary**: Super Admin may view aggregate counts and org metadata only — never report bodies, follow-up message contents, or employee secrets/tokens.
- **Anonymous Reporter Privacy**: Never store reporter IP addresses, user-agent strings, or MetaMask wallets on report submissions, status history, or employee chat replies. Never log anonymous employee actions in `AuditLog`.
- **Vercel Build Command**: Preserve `npx prisma generate && npx hardhat compile && npm run build`.
- **Environment Variable Hygiene**: Keep `NEXT_PUBLIC_APP_URL` configured as `Config` (not `Secret`) on Vercel (`https://zk-whisper-ten.vercel.app`) and `http://localhost:3000` in local `.env`.

---

## 3. Phase Overview

| Phase | Name | Focus Area | Primary Output |
| :--- | :--- | :--- | :--- |
| **Phase 10** | Baseline Audit & Schema Migration | Prisma models, enums, indexes, Neon sync, prerender log cleanup | Migrated schema + clean build baseline |
| **Phase 11** | Core Workflow APIs | Status history, severity triage, transactional audit logs, two-way chat auth & APIs | Tested backend endpoints + unit tests |
| **Phase 12** | Analytics, Search & CSV Export APIs | Aggregations, server-side filters, pagination, CSV formula-safe streaming | Tested analytics & export endpoints |
| **Phase 13** | UI Implementation (Google Stitch → App) | Stitch-designed screens built into `/submit-report`, `/company-admin`, `/super-admin` | Responsive UI with all states |
| **Phase 14** | Hardening, QA & v1.1.0 Release | Security checks, automated tests, live Vercel smoke test, release docs | Deployed v1.1.0 on Vercel |

---

## 4. Database Schema Plan (`prisma/schema.prisma`)

Before editing, inspect `prisma/schema.prisma` to verify exact existing model names, enum names (`ReportStatus` values such as `PENDING`, `INVESTIGATING`, `RESOLVED`), ID types (`String @default(uuid())` vs `cuid()`), and foreign key conventions. Adapt relation names to match existing models rather than duplicating tables.

### 4.1 Proposed Enums

```prisma
enum ReportSeverity {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}

enum MessageSenderRole {
  REPORTER
  COMPANY_ADMIN
}

enum AuditActorRole {
  SUPER_ADMIN
  COMPANY_ADMIN
}

enum AuditTargetType {
  ORGANIZATION
  INVITE
  REPORT
  MESSAGE
  EXPORT
}

enum AuditAction {
  ORG_REGISTERED
  ORG_STATUS_UPDATED
  INVITE_CREATED
  INVITE_REVOKED
  REPORT_STATUS_UPDATED
  REPORT_SEVERITY_UPDATED
  REPORT_MESSAGE_SENT
  REPORT_EXPORTED
  ORG_EXPORTED
}
```

Status enum guidance:
- Keep existing `ReportStatus` values intact so production rows on Neon never break.
- Add missing lifecycle states only if absent (target sequence: `PENDING` / `SUBMITTED`, `UNDER_REVIEW`, `INVESTIGATING`, `RESOLVED`, `DISMISSED`).

### 4.2 Fields to Add on Existing `Report` Model

- `severity`: `ReportSeverity @default(MEDIUM)`
- `replyTokenHash`: `String?` (nullable for legacy v1.0.0 reports created before v1.1.0)
- `lastActivityAt`: `DateTime @default(now())` (updated on every status change, severity update, or chat message for efficient sorting)
- Relations:
  - `statusHistory ReportStatusHistory[]`
  - `messages ReportMessage[]`
- Indexes to add/verify:
  - `@@index([orgId, status, severity, createdAt])`
  - `@@index([orgId, lastActivityAt])`

### 4.3 New Models

```prisma
model ReportStatusHistory {
  id            String   @id @default(uuid())
  reportId      String
  fromStatus    String?
  toStatus      String
  changedByRole String
  publicNote    String?
  createdAt     DateTime @default(now())

  report        Report   @relation(fields: [reportId], references: [id], onDelete: Cascade)

  @@index([reportId, createdAt])
}

model ReportMessage {
  id         String            @id @default(uuid())
  reportId   String
  senderRole MessageSenderRole
  body       String
  createdAt  DateTime          @default(now())

  report     Report            @relation(fields: [reportId], references: [id], onDelete: Cascade)

  @@index([reportId, createdAt])
}

model AuditLog {
  id          String          @id @default(uuid())
  orgId       String?
  actorWallet String
  actorRole   AuditActorRole
  action      AuditAction
  targetType  AuditTargetType
  targetId    String
  metadata    Json?
  createdAt   DateTime        @default(now())

  @@index([orgId, createdAt])
  @@index([actorRole, action, createdAt])
  @@index([targetType, targetId])
}
```

Design notes:
- `replyTokenHash` stores a **SHA-256 or HMAC-SHA256 hash** (using existing server pepper env var) of a 256-bit random token generated on submission. Plaintext `replyToken` is returned **once** at submission time (and bundled into the reporter's downloadable backup JSON / receipt) and never persisted.
- `ReportStatusHistory.publicNote` is strictly optional short text visible to the anonymous reporter (e.g., "Assigned to compliance committee").
- `AuditLog.actorWallet` is always lowercased before insert.
- `AuditLog.metadata` stores strictly non-PII structured diffs (e.g., `{ fromStatus, toStatus }`, `{ fromSeverity, toSeverity }`, `{ filterCount, rowCount }`). Never store report bodies, chat messages, or secrets in `AuditLog`.
- `orgId` on `AuditLog` is nullable to accommodate platform-level Super Admin actions such as `ORG_EXPORTED`.
- Backfill strategy for legacy v1.0.0 reports: create an initial `ReportStatusHistory` entry using each report's `createdAt` and current status; leave `replyTokenHash` as `null` and show a clear "Follow-up chat unavailable for legacy reports submitted prior to v1.1.0" state in the UI.

---

## 5. API Endpoint Specification

### 5.1 Reporter Endpoints (No Wallet / No Session Cookie)

| Method & Path | Purpose | Auth Mechanism | Validation & Notes |
| :--- | :--- | :--- | :--- |
| `POST /api/reports` *(update existing)* | Create report, accept optional initial `severity`, insert initial `ReportStatusHistory`, generate & return one-time `replyToken` | Existing onboarding secret/proof check | Body limit enforced; return `{ reportId, referenceId, status, severity, replyToken, createdAt }` |
| `GET /api/reports/[refId]/timeline` | Fetch public-safe status + timestamped timeline | Reference ID lookup | Returns `{ referenceId, status, severity, createdAt, lastActivityAt, chatEnabled, timeline[] }`; never returns `orgId` internal IDs or admin wallet addresses |
| `POST /api/reports/[refId]/messages/read` | Fetch two-way follow-up chat thread for reporter | `X-Report-Token` header (preferred) or POST body `replyToken` (never query param) | Timing-safe hash comparison against `replyTokenHash`; returns `403` on invalid token, `409` if legacy report has no `replyTokenHash` |
| `POST /api/reports/[refId]/messages` | Append a reporter reply | `X-Report-Token` header or body `replyToken` | Max length 2,000 chars, reject empty/whitespace, rate-limit per report, block replies if report is `RESOLVED`/`DISMISSED` unless admin reopens; updates `lastActivityAt` |

Why `POST .../messages/read` (or `GET` with `X-Report-Token` header)? Keeping `replyToken` strictly inside headers/body prevents tokens from leaking into Vercel HTTP access logs, browser history, or referrer headers.

### 5.2 Company Admin Endpoints (MetaMask SIWE Session Required, Scoped to `session.orgId`)

| Method & Path | Purpose | Query / Body Params | Audit Log Action |
| :--- | :--- | :--- | :--- |
| `GET /api/company-admin/reports` *(update existing)* | Paginated report inbox with search & filters | `search`, `status`, `severity`, `category`, `from`, `to`, `sort` (`newest` \| `severity` \| `activity`), `page`, `limit` (max 50) | None (read-only) |
| `PATCH /api/company-admin/reports/[id]` *(update/create)* | Update `status`, `severity`, optional `publicNote`; append `ReportStatusHistory` | `{ status?, severity?, publicNote? }` | `REPORT_STATUS_UPDATED` / `REPORT_SEVERITY_UPDATED` (same DB transaction) |
| `GET /api/company-admin/reports/[id]/messages` | Fetch full anonymous chat thread + status timeline | Path `id` verified against `session.orgId` | None |
| `POST /api/company-admin/reports/[id]/messages` | Send admin follow-up reply | `{ body }` (1–2,000 chars) | `REPORT_MESSAGE_SENT` (body excluded from `metadata`) |
| `GET /api/company-admin/analytics` | Org KPIs & chart series | `range` (`7d` \| `30d` \| `90d` \| `all`) | None |
| `GET /api/company-admin/reports/export` | Stream filtered CSV export | Same filter params as inbox | `REPORT_EXPORTED` (`rowCount`, active filters) |
| `GET /api/company-admin/audit-logs` | Paginated org audit log | `action`, `actorWallet`, `from`, `to`, `page`, `limit` | None |

Existing Company Admin mutations (`POST /api/company-admin/invites`, invite revoke/delete) must also be wrapped in `prisma.$transaction` to record `INVITE_CREATED` and `INVITE_REVOKED`.  ### 5.3 Super Admin Endpoints (MetaMask SIWE Super Admin Session Required)  \vert{} Method & Path \vert{} Purpose \vert{} Query / Body Params \vert{} Audit Log Action \vert{} \vert{} :--- \vert{} :--- \vert{} :--- \vert{} :--- \vert{} \vert{} `GET /api/super-admin/analytics` \vert{} Platform KPIs & aggregate charts (NO report text) \vert{} `range` (`7d` \Vert{} `30d` \Vert{} `90d` \Vert{} `all`) \vert{} None \vert{} \vert{} `GET /api/super-admin/orgs/export` \vert{} Stream org directory + aggregate report counts CSV \vert{} `search`, `status` \vert{} `ORG_EXPORTED` (`rowCount`) \vert{} \vert{} `GET /api/super-admin/audit-logs` \vert{} Platform-wide audit log (metadata only, no report content) \vert{} `orgId`, `actorRole`, `action`, `from`, `to`, `page`, `limit` \vert{} None \vert{}  Existing Super Admin mutations (register org, pause/activate org) must be updated to write `ORG_REGISTERED` and `ORG_STATUS_UPDATED` inside `prisma.$transaction`.

### 5.4 CSV Formula Injection Rule (Mandatory)
Every cell written into CSV export must pass through a sanitizer:
- Convert null/undefined to empty string.
- If the trimmed or raw string starts with `=`, `+`, `-`, `@`, `\t`, or `\r`, prefix it with a single quote `'`.
- Properly escape double quotes (`"` → `""`) and wrap values containing commas, quotes, or newlines in double quotes.
- Return headers:
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="zk-whisper-...-YYYY-MM-DD.csv"`
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`

---

## 6. Detailed Phase Execution Guide

### Phase 10 — Baseline Audit & Schema Migration
**Branch:** `git checkout develop && git pull origin develop && git checkout -b feat/phase-10-v11-schema`

**Tasks:**
1. Inspect existing `prisma/schema.prisma`, `src/app/api/reports/**`, `src/app/api/company-admin/**`, `src/app/api/super-admin/**`, and shared logger utilities.
2. Add enums, `Report` columns/indexes, `ReportStatusHistory`, `ReportMessage`, and `AuditLog`.
3. Create and apply migration against Neon using `DIRECT_URL` (`npx prisma migrate dev --name v1_1_chat_timeline_audit`).
4. Run one-time idempotent backfill script (`scripts/backfill-v11-history.ts`) to seed initial `ReportStatusHistory` entries for legacy reports.
5. Update `GET /api/company-admin/org` and `GET /api/company-admin/reports` catch blocks to avoid logging Next.js prerender dynamic-usage signals as `[ERROR]` (matching the behavior of `/api/auth/me` and `/api/company-admin/invites`).
6. Run `npx prisma generate`, TypeScript check, ESLint, and `npm run build`.

**Exit Criteria:**
- Neon schema synced cleanly with zero data loss on existing orgs/reports/invites.
- Existing v1.0.0 flows still work identically.
- Build log emits zero `[ERROR]` lines during static page probing.

---

### Phase 11 — Core Workflow APIs (Chat, Timeline, Severity, Audit Logs)
**Branch:** `feat/phase-11-chat-timeline-audit-api` (branched from `develop` after Phase 10 merges)

**Tasks:**
1. Add shared server helpers under `src/lib/`:
   - `reply-token.ts`: `generateReplyToken()`, `hashReplyToken(token)`, `verifyReplyToken(token, hash)` using `crypto.randomBytes`, `crypto.createHmac`, and `crypto.timingSafeEqual`.
   - `audit.ts`: typed `writeAuditLog(tx, input)` enforcing lowercased wallet addresses and non-PII metadata schemas.
   - `validators/v11.ts`: Zod schemas for severity, status transitions, public notes, chat messages, and pagination.
2. Enforce explicit status transition rules (allow forward progression, reopening `RESOLVED`/`DISMISSED` → `INVESTIGATING`, reject no-op transitions cleanly).
3. Update `POST /api/reports` to accept optional `severity`, hash `replyToken`, insert initial `ReportStatusHistory` inside `$transaction`, and return one-time `replyToken`.
4. Implement reporter timeline & message endpoints (`/api/reports/[refId]/timeline`, `/api/reports/[refId]/messages/read`, `/api/reports/[refId]/messages`).
5. Implement Company Admin report patch & chat endpoints with `session.orgId` authorization and transactional `AuditLog` writes.
6. Instrument existing org/invite admin mutations with `writeAuditLog`.
7. Add audit log listing APIs for Company Admin and Super Admin.
8. Add automated tests covering:
   - Invalid/missing `replyToken` rejection (`401`/`403`) and legacy report handling (`409`).
   - Cross-tenant Company Admin access blocked (`403`/`404`).
   - Super Admin cannot access report chat routes (`403`).
   - `AuditLog` written transactionally and contains zero plaintext secrets/report bodies.

**Exit Criteria:**
- All Phase 11 routes pass validation/auth/tenant-isolation tests.
- Zero `console.log` and zero inline comments in new/edited files.

---

### Phase 12 — Analytics, Search/Filter & CSV Export APIs
**Branch:** `feat/phase-12-analytics-export-api`

**Tasks:**
1. Add shared helper `src/lib/csv.ts` implementing formula-injection neutralization and RFC-4180 quoting.
2. Upgrade `GET /api/company-admin/reports` with parameterized Prisma `where` clauses (reference ID partial/exact match, status, severity, category, date range), deterministic sort mapping, and pagination metadata (`{ items, total, page, limit, totalPages }`).
3. Implement `GET /api/company-admin/analytics` returning:
   - KPIs: `totalReports`, `openReports`, `investigatingReports`, `resolvedReports`, `criticalHighOpen`, `avgResolutionHours`.
   - Series: `byStatus[]`, `bySeverity[]`, `byCategory[]`, `dailyTrend[]` (zero-filled for requested range).
4. Implement `GET /api/super-admin/analytics` returning platform-wide aggregates only:
   - KPIs: `totalOrgs`, `activeOrgs`, `pausedOrgs`, `totalReports`, `reportsLast30d`, `activeInvites`.
   - Series: `orgsTrend[]`, `platformReportTrend[]` (counts only).
5. Implement `GET /api/company-admin/reports/export` (with max row safety cap, e.g. 5,000 rows, writing `REPORT_EXPORTED` audit entry) and `GET /api/super-admin/orgs/export` (writing `ORG_EXPORTED` audit entry).
6. Add unit tests for `csv.ts` formula payloads (`=cmd|'/C calc'`, `+SUM(1,1)`, `@HYPERLINK(...)`, quotes/newlines) and date-range zero-filling.

**Exit Criteria:**
- Analytics queries execute accurately on empty orgs (no `NaN` / division-by-zero) and populated orgs.
- CSV opens cleanly in Excel/Sheets without executing formulas.

---

### Phase 13 — UI Implementation (Google Stitch Designs → Next.js App)
**Branch:** `feat/phase-13-v11-ui`

Use this plan alongside `PRD.md` and `ARCHITECTURE.md` to generate UI layouts in **Google Stitch**, then implement them cleanly with Tailwind CSS reusing existing design tokens, RainbowKit/Wagmi wallet states, and Next.js App Router patterns.

Build every screen inventory item listed in **Section 7** with mobile responsiveness and full `Loading` / `Empty` / `Error` / `Success` states.

Key client-side requirements:
- Store `replyToken` only in the receipt screen + downloadable JSON backup (never save to `localStorage` automatically unless user explicitly copies/downloads it, to preserve shared-device anonymity).
- Add a clear warning banner on `/submit-report` receipt: **"Save your Reference ID and Follow-Up Reply Key — we cannot recover them."**
- Provide an inline **Refresh Messages** button (and optional manual polling while tab is visible, paused when hidden) on both reporter and admin chat panels so Neon free-tier compute isn't wasted by aggressive polling.
- Respect dark/light contrast, accessible status+severity badges (color + text label, never color alone), and keyboard-navigable dialogs.
- Use a lightweight charting library (e.g., `recharts`) or clean SVG/CSS bar charts for analytics.

**Exit Criteria:**
- All 4 new features usable end-to-end across desktop (1440px) and mobile (390px) viewports.
- Zero hydration warnings, zero console errors, zero horizontal overflow.

---

### Phase 14 — Hardening, End-to-End QA & v1.1.0 Release
**Branch:** `chore/phase-14-v11-release`

**Tasks:**
1. Run full local verification suite:
   - `npx prisma generate`
   - `npx hardhat compile`
   - `npm run lint`
   - TypeScript check (`npx tsc --noEmit`)
   - Automated tests
   - `npm run build`
2. Complete manual QA matrix (Section 9) locally against Neon.
3. Update `README.md` with:
   - Live demo link (`https://zk-whisper-ten.vercel.app`)
   - v1.1.0 feature list & updated architecture summary
   - Updated environment variable docs (no real secrets)
4. Merge feature branch PR into `develop`, verify Vercel Preview/Production deployment, and apply Prisma migration to production Neon DB before promoting live traffic.
5. Run full production smoke test on `https://zk-whisper-ten.vercel.app` using two isolated browser profiles (Admin + Incognito Employee).
6. When ready to finalize v1.1.0: open PR `base: main ← compare: develop`, merge, keep `develop` branch intact, and optionally tag `v1.1.0`.

---

## 7. UI Screen & Component Inventory (For Google Stitch)

Use this exact screen matrix when prompting **Google Stitch** for layout generation. Keep visual language calm, trustworthy, privacy-first, and high-contrast (minimal institutional SaaS aesthetic).

### Screen 1 — `/submit-report` (Employee: Submit Tab + Receipt State)
- **Header:** App brand, concise privacy reassurance pill ("No wallet or login required").
- **Submit Form Additions:**
  - Existing onboarding secret / JSON upload input.
  - Category selector, subject/body fields.
  - **New:** Optional **Severity Selector** (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL` pill cards with short guidance hints).
- **Receipt Confirmation State (Critical Screen):**
  - Prominent Reference ID card with Copy button.
  - **New:** **Follow-Up Reply Key** card (masked toggle + Copy button).
  - **New:** **Download Receipt Backup (`.json`)** button bundling Reference ID + Reply Key + submitted timestamp.
  - Amber security warning notice explaining neither key can be recovered if lost.
  - Primary CTA: "Track This Report".

### Screen 2 — `/submit-report` (Employee: Track Status + Anonymous Follow-Up Chat Tab)
- **Lookup Bar:** Reference ID input + Check Status button.
- **Summary Strip:** Current Status badge, Severity badge, Submitted Date, Last Activity timestamp.
- **Status Timeline Component:** Vertical or horizontal stepper showing completed, active, and upcoming stages (`Submitted`, `Under Review`, `Investigating`, `Resolved` / `Dismissed`) with timestamps and optional admin `publicNote`.
- **Anonymous Follow-Up Chat Panel:**
  - Unlock prompt requiring **Follow-Up Reply Key** (password-style input + "Unlock Conversation" button; handles legacy report notice cleanly).
  - Message bubbles distinguishing **You (Anonymous Reporter)** vs **Organization Compliance Team**, with timestamps.
  - Reply composer (character counter `0 / 2000`, Send button, Refresh button, disabled state if report is closed).
- **States:** Not found, Invalid reply key, Legacy report (chat unavailable), Loading skeleton, Closed thread.

### Screen 3 — `/company-admin` (Dashboard Tabs Layout)
Top bar: Connected wallet pill, Org name + status badge, Sepolia indicator, Disconnect button.
Tab navigation: **`Overview`** | **`Reports Inbox`** | **`Invites`** | **`Audit Logs`**

- **Tab 1: Overview (Analytics)**
  - Time range selector (`7d`, `30d`, `90d`, `All`).
  - 6 KPI Cards: Total Reports, Pending/Open, Investigating, Resolved, High/Critical Open, Avg Resolution Time.
  - Charts Grid (2×2 on desktop, stacked on mobile):
    - Reports by Status (bar/donut)
    - Reports by Severity (horizontal bar with semantic colors)
    - Reports by Category (bar chart)
    - Daily Submission Trend (line/area chart)
- **Tab 2: Reports Inbox**
  - Filter Toolbar: Search input (Ref ID / keyword), Status dropdown, Severity dropdown, Category dropdown, Date range picker, Sort dropdown, Reset Filters button, **Export CSV** button.
  - Data Table (desktop) / Card List (mobile): Reference ID, Category, Severity badge, Status badge, Last Activity, Unread/Message count pill, View Action.
  - Pagination Footer: Showing X–Y of Z, Prev / Next buttons.
- **Slide-Over Drawer / Detail View (Clicking a Report):**
  - Left/Top Column: Full report details, **Status Update** control + optional **Public Note** input, **Severity Override** dropdown, Save Changes button.
  - Right/Bottom Column: Status Timeline + **Anonymous Follow-Up Chat Thread** with Reply composer & Refresh button.
- **Tab 3: Invites (Existing — polished consistently)**
  - Generate invite controls, active/used/revoked table, revoke action (now audit-logged).
- **Tab 4: Audit Logs**
  - Filter bar: Action type dropdown, Date range, Reset.
  - Read-only Table: Timestamp, Action badge, Actor Wallet (truncated + copy), Target Type/ID, Metadata summary chip (formatted human-readable diff like `PENDING → INVESTIGATING`).
  - Pagination Footer.

### Screen 4 — `/super-admin` (Platform Governance Tabs Layout)
Top bar: Connected Super Admin wallet, Network pill, Disconnect button.
Tab navigation: **`Overview`** | **`Organizations`** | **`Audit Logs`**

- **Tab 1: Overview (Platform Analytics)**
  - Privacy note banner: "Aggregate metrics only — report contents are never accessible to Super Admin."
  - 5 KPI Cards: Total Organizations, Active vs Paused Orgs, Platform Reports (Total), Reports (Last 30d), Active Invites.
  - 2 Charts: Organizations Registered Over Time, Platform Report Volume Trend.
- **Tab 2: Organizations**
  - Filter Toolbar: Search by org name, Status filter, **Export CSV** button, Register Organization CTA button.
  - Table: Org Name, Admin Wallet (truncated), Status badge, Report Count, Created Date, Pause/Activate action.
- **Tab 3: Audit Logs**
  - Filter bar: Organization selector, Actor Role (`SUPER_ADMIN` / `COMPANY_ADMIN`), Action type, Date range.
  - Read-only Table: Timestamp, Actor Role badge, Actor Wallet, Organization, Action badge, Metadata summary (zero report text).
  - Pagination Footer.

---

## 8. Security & Privacy Threat Checklist

| Threat | Mitigation |
| :--- | :--- |
| Unauthorized reading/hijacking of reporter chat via guessed UUID | Require 256-bit `replyToken` hashed with HMAC-SHA256 + timing-safe comparison; send in header/body, never URL query string |
| Tenant data leak (Company Admin A accessing Org B reports/chat/audit) | Always scope Prisma `where` clauses to `session.orgId` derived server-side from verified SIWE session |
| Super Admin inspecting sensitive whistleblowing text | Exclude report body/messages from all `/api/super-admin/*` queries and `AuditLog.metadata` |
| CSV formula injection when admin opens export in Excel | Prefix cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` with `'` and quote per RFC-4180 |
| Identity correlation via Audit Logs | Never record anonymous employee actions, IP addresses, or user-agents in `AuditLog` |
| Lost/drifted audit records on partial failures | Write mutation + `AuditLog` inside a single `prisma.$transaction` |
| Reply spam / DoS on anonymous message endpoint | Character limit (2,000), basic per-report rate limit, disable replies on closed reports |
| Accidental `replyToken` exposure on shared laptop | Do not auto-persist `replyToken` in `localStorage` or cookies; let reporter copy/download JSON backup |
| Secret leakage via Vercel build or frontend bundle | Keep `NEXT_PUBLIC_APP_URL` as `Config`, keep pepper/DB/JWT vars server-only |

---

## 9. QA & Verification Matrix

- [ ] Legacy v1.0.0 reports appear properly in inbox with backfilled timeline and graceful "legacy report" chat notice.
- [ ] Submitting a new report returns one-time `replyToken` and JSON receipt backup containing Reference ID + Reply Key.
- [ ] Tracking a report with only Reference ID shows status timeline without exposing private messages.
- [ ] Wrong `replyToken` returns `403` and reveals no messages.
- [ ] Valid `replyToken` allows reporter ↔ Company Admin back-and-forth replies; timestamps and `lastActivityAt` update on both sides.
- [ ] Status transitions append timestamped `ReportStatusHistory` entries with optional `publicNote` visible to reporter.
- [ ] Severity override by Company Admin updates badge, analytics chart, and creates `REPORT_SEVERITY_UPDATED` audit log.
- [ ] Company Admin inbox search, status/severity/category/date filters, sorting, and pagination match DB counts accurately.
- [ ] Exporting CSV respects active filters, neutralizes `=1+1` test payload, and logs `REPORT_EXPORTED`.
- [ ] Company Admin A receives `403`/`404` when attempting to hit Org B's report ID, messages, or audit entries.
- [ ] Super Admin dashboard and Audit Logs show aggregate counts and metadata only (no report bodies or chat text).
- [ ] All Admin mutations (org register/toggle, invite create/revoke, report status/severity, reply, export) appear in `AuditLog`.
- [ ] Production build passes with zero `TypeScript` errors, zero `ESLint` errors, and zero prerender `[ERROR]` log lines.
- [ ] Mobile (390px) and Desktop (1440px) layouts render cleanly with zero horizontal scroll.

---

## 10. Risks & Rollback Strategy

| Risk | Likelihood | Mitigation / Rollback |
| :--- | :--- | :--- |
| Prisma enum alteration breaks existing Neon rows | Medium | Additive enum values only; never drop/rename existing `ReportStatus` values; test migration on a Neon branch first |
| Build fails on Vercel due to missing `typechain-types` | Low | Keep existing Vercel build command `npx prisma generate && npx hardhat compile && npm run build` |
| Slow cold starts on Neon free tier affecting analytics | Medium | Parallelize Prisma count/groupBy queries with `Promise.all`; keep manual refresh rather than tight auto-polling |
| Bad UI merge causes regression on core MVP routes | Low | Build phases on separate branches from `develop`, merge via PR only after local `build` + smoke test pass |
| Rollback required post-deploy | Low | Redeploy previous green Vercel deployment ID (`HjxrHhoic` / latest v1.0.0) while additive DB columns remain backward compatible |