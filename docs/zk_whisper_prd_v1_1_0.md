# ZK-Whisper — Product Requirements Document (PRD)

| Field | Value |
| :--- | :--- |
| **Product Name** | ZK-Whisper — Anonymous Whistleblowing SaaS Platform |
| **Version** | v1.1.0 (Target: ~80% Complete FYP Milestone) |
| **Repository** | `HanzalaMalik543/zk-whisper` |
| **Live Production URL** | `https://zk-whisper-ten.vercel.app` |
| **Active Branch** | `develop` (v1.1.0 feature work) |
| **Companion Docs** | `docs/IMPLEMENTATION_PLAN.md` & `docs/ARCHITECTURE.md` |
| **Status** | Approved for Implementation & UI Generation (Google Stitch) |

---

## 1. Product Vision & Problem Statement

Employees in organizations frequently witness misconduct, fraud, harassment, or policy violations but stay silent due to fear of retaliation, identity leaks, or lack of trust in internal HR channels. Existing hotlines either require identifying accounts or provide no way for whistleblowers to verify progress or answer follow-up questions safely.

**ZK-Whisper** solves this by providing a **privacy-first, multi-tenant whistleblowing platform** where:
- **Organizations** onboard and manage anonymous reporting channels via Ethereum wallet authentication (MetaMask SIWE).
- **Employees** onboard via single-use invite codes, submit anonymous reports without connecting a wallet or creating an account, track full status timelines, and hold **two-way anonymous follow-up conversations** with their compliance team.
- **Super Admins** govern platform health and organization lifecycle without ever having access to sensitive report contents or chat messages.

---

## 2. Target Personas

### 2.1 Anonymous Employee (Whistleblower)
- **Auth:** None (zero login, zero wallet, zero email, zero IP tracking).
- **Devices:** Often uses a personal phone or shared browser/incognito window.
- **Core Needs:** Confidence that identity cannot be traced, simple submission flow, clear receipt backup, transparent status timeline, and safe two-way follow-up chat with compliance officers.

### 2.2 Company Admin (Compliance Officer)
- **Auth:** MetaMask SIWE wallet bound strictly to one `orgId`.
- **Core Needs:** Fast triage inbox with search/filters, ability to set severity and update status with optional public notes, two-way anonymous messaging with reporters, analytics dashboards, CSV exports for leadership, and org-scoped audit logs.

### 2.3 Super Admin (Platform Operator)
- **Auth:** MetaMask SIWE matching `SUPER_ADMIN_WALLET`.
- **Core Needs:** Register/pause/activate organizations, monitor aggregate platform health and report volume trends, export organization directories, and inspect platform-wide audit logs—**strictly without reading any report text or private messages**.

---

## 3. Scope Summary

### 3.1 Existing Baseline (v1.0.0 — Live on Vercel)
- Multi-tenant organization registration & lifecycle control (`/super-admin`).
- MetaMask SIWE authentication with server-side session cookies.
- Single-use invite code generation & management (`/company-admin`).
- Client-side Web Crypto employee onboarding with secret generation & JSON backup (`/onboard`).
- Anonymous report submission & UUID status lookup (`/submit-report`).
- Neon PostgreSQL persistence via Prisma 6.2 & Sepolia contract deployment baseline.

### 3.2 New Capabilities in v1.1.0 (~65% → ~80%)
1. **Two-Way Anonymous Follow-Up Chat** — Bidirectional messaging between reporter and Company Admin secured by a one-time 256-bit `replyToken` (hashed server-side).
2. **Report Status Timeline & Severity Tags** — Timestamped lifecycle history (`Submitted → Under Review → Investigating → Resolved / Dismissed`) with optional public admin notes and `LOW / MEDIUM / HIGH / CRITICAL` severity triage.
3. **Admin Analytics, Search/Filter & CSV Export** — KPI cards, breakdown charts, multi-facet filtering, sorting, pagination, and formula-injection-safe CSV exports for both Company Admin and Super Admin.
4. **Immutable Admin Audit Log** — Transactional logging of all privileged admin actions (`ORG_REGISTERED`, `ORG_STATUS_UPDATED`, `INVITE_CREATED`, `INVITE_REVOKED`, `REPORT_STATUS_UPDATED`, `REPORT_SEVERITY_UPDATED`, `REPORT_MESSAGE_SENT`, `REPORT_EXPORTED`, `ORG_EXPORTED`).

### 3.3 Deferred to v2.0 (Next Semester — Final ~20%)
- Browser-side Circom / `snarkjs` Groth16 proof generation & verification.
- On-chain Sepolia Merkle root updates & nullifier enforcement.
- Gasless relayer / meta-transactions.
- Client-side encrypted file/evidence attachments (S3 / IPFS) with metadata stripping.
- Formal benchmarks (proving time, gas cost) and final FYP thesis write-up.

---

## 4. Functional Requirements

### 4.1 Employee Submission & Receipt (`/submit-report` — Submit Tab)
- **FR-01:** Reporter submits category, subject, description, onboarding secret/proof, and an optional initial **Severity** (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, default `MEDIUM`).
- **FR-02:** On success, the system displays a one-time **Receipt Screen** containing:
  - **Reference ID** (UUID) with Copy button.
  - **Follow-Up Reply Key** (masked by default with reveal toggle + Copy button).
  - **Download Receipt Backup (`.json`)** bundling Reference ID, Reply Key, and timestamp.
- **FR-03:** Display a prominent warning banner: *"Save your Reference ID and Follow-Up Reply Key — we cannot recover them."*
- **FR-04:** Never auto-persist `replyToken` in `localStorage`, `sessionStorage`, or cookies.

### 4.2 Status Timeline & Anonymous Chat (`/submit-report` — Track Tab)
- **FR-05:** Entering only the **Reference ID** loads the public-safe summary strip (status badge, severity badge, submitted date, last activity) and the **Status Timeline** with timestamps and optional admin `publicNote`.
- **FR-06:** To view or send follow-up messages, the reporter unlocks the **Chat Panel** by entering their **Follow-Up Reply Key** (sent via `X-Report-Token` header or POST body, never URL query params).
- **FR-07:** Reporter can send messages up to 2,000 characters while the report is open (`PENDING`, `UNDER_REVIEW`, `INVESTIGATING`). Replies are disabled when `RESOLVED` or `DISMISSED` unless reopened by an admin.
- **FR-08:** Legacy v1.0.0 reports (without `replyTokenHash`) show a clear, graceful message: *"Follow-up chat is unavailable for legacy reports submitted prior to v1.1.0."*
- **FR-09:** Manual **Refresh Messages** button is provided on both reporter and admin chat panels to keep database compute lean.

### 4.3 Company Admin Dashboard (`/company-admin`)
Organized into 4 tabs: **`Overview`** | **`Reports Inbox`** | **`Invites`** | **`Audit Logs`**.

- **FR-10 (Overview Analytics):** Range selector (`7d`, `30d`, `90d`, `All`), 6 KPI cards (`Total Reports`, `Pending/Open`, `Investigating`, `Resolved`, `High/Critical Open`, `Avg Resolution Time`), and 4 charts (`By Status`, `By Severity`, `By Category`, `Daily Trend`).
- **FR-11 (Reports Inbox):** Server-side search (Reference ID / keyword), filters (Status, Severity, Category, Date range), sort (`Newest`, `Severity`, `Last Activity`), pagination, and **Export CSV** button respecting active filters.
- **FR-12 (Report Detail Drawer):** Displays full report details, **Status Update** control with optional **Public Note**, **Severity Override** dropdown, Status Timeline, and **Two-Way Follow-Up Chat** thread with reply composer.
- **FR-13 (Invites):** Existing invite creation/revocation flow preserved and now recorded in `AuditLog`.
- **FR-14 (Org Audit Logs):** Read-only paginated table showing timestamp, action badge, truncated actor wallet, target type/ID, and structured metadata diff (e.g., `PENDING → INVESTIGATING`), filterable by action type and date range.

### 4.4 Super Admin Dashboard (`/super-admin`)
Organized into 3 tabs: **`Overview`** | **`Organizations`** | **`Audit Logs`**.

- **FR-15 (Platform Analytics):** Privacy banner explicitly stating aggregate metrics only. 5 KPI cards (`Total Orgs`, `Active vs Paused`, `Total Reports`, `Reports Last 30d`, `Active Invites`) and 2 trend charts (`Orgs Over Time`, `Platform Report Volume`).
- **FR-16 (Organizations):** Search by name, status filter, **Export CSV** button, Register Organization CTA, and Pause/Activate actions.
- **FR-17 (Platform Audit Logs):** Read-only paginated table filterable by organization, actor role (`SUPER_ADMIN` / `COMPANY_ADMIN`), action type, and date range—strictly excluding report text and chat contents.

---

## 5. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Security & Privacy** | Strict `session.orgId` tenant isolation; `replyToken` hashed via HMAC-SHA256 + `timingSafeEqual`; Super Admin blind to report/chat text; zero IP/User-Agent logging on employee actions. |
| **CSV Safety** | Neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`) and RFC-4180 quoting. |
| **Performance** | Parallelized Prisma aggregation queries (`Promise.all`); server-side pagination (`limit <= 50`); manual chat refresh. |
| **Accessibility & UX** | WCAG AA contrast; status/severity badges always use text + color (never color alone); full `Loading`, `Empty`, `Error`, and `Success` states on every view. |
| **Responsiveness** | Clean layout across Desktop (`1440px`) and Mobile (`390px`) with zero horizontal overflow. |
| **Design Language** | Calm, trustworthy, institutional privacy-first SaaS aesthetic suitable for Google Stitch generation. |

---

## 6. Success Metrics (v1.1.0 Exit Criteria)

- End-to-end report submission → receipt backup → timeline tracking → two-way chat verified on `https://zk-whisper-ten.vercel.app`.
- All privileged mutations produce accurate transactional `AuditLog` entries with zero plaintext secrets or report bodies.
- Cross-tenant Company Admin access and unauthorized Super Admin chat reads consistently return `403` / `404`.
- CSV exports open cleanly in Excel/Google Sheets with formula payloads neutralized.
- Zero TypeScript errors, zero ESLint errors, zero `console.log` statements, and zero build-time prerender `[ERROR]` logs on Vercel.