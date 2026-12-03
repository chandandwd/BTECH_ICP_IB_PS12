# PROMPTS.md — Engineering & Architecture Log

1. **Database & Integer Paise Ledger Schema (`server/config/db.ts`, `server/utils/money.ts`)**
   - Prompt focus: Design relational tables for users, properties, investments, append-only transactions, payouts, rental distributions, secondary listings, withdrawals, enquiries, notifications, audit logs, and settings with strict integer-paise constraints and BigInt payout remainder assignment.
   - Outcome: ACID SQLite schema + pure `calculatePayoutDistribution()` utility verified against the PS12 ₹1.4 Cr / 2% fee / ₹2,74,400 payout example.

2. **Atomic Investment & Concurrency Service (`server/services/investment.service.ts`)**
   - Prompt focus: Execute unit purchase inside `BEGIN IMMEDIATE` transaction with conditional `UPDATE ... WHERE status = 'LIVE' AND unitsSold <= totalUnits - ?`, idempotency key deduplication, KYC & per-investor cap checks, wallet debit, and auto-`FUNDED` + broker commission credit.
   - Outcome: Prevents overselling under simultaneous race conditions, returning `409 INSUFFICIENT_UNITS` cleanly.

3. **Property Lifecycle State Machine & Refunds (`server/services/property.service.ts`, `server/services/payout.service.ts`)**
   - Prompt focus: Enforce legal transitions (`DRAFT -> PENDING_APPROVAL -> LIVE -> FUNDED -> HOLDING -> SOLD`, plus `REJECTED` and `LIVE -> CANCELLED` 100% refunds) and idempotent `executePayout()` guarding against duplicate `ALREADY_SOLD` requests.
   - Outcome: Full server-side state machine and audit trail.

4. **Auth, RBAC & Security Middleware (`server/middlewares/auth.ts`, `server/routes/auth.routes.ts`)**
   - Prompt focus: Implement `bcryptjs` hashing, strong password Zod validation, `isActive` check on every authenticated route, `requireRole` + broker ownership checks, rate limiting, and `httpOnly` refresh token rotation paired with in-memory Bearer access tokens.
   - Outcome: Complete server-enforced RBAC across all three roles.

5. **Role-Specific Portals & FinTech UI (`src/pages/public/*`, `src/pages/investor/*`, `src/pages/broker/*`, `src/pages/admin/*`)**
   - Prompt focus: Build distinct portals for Public Marketplace, Investor (Dashboard, Portfolio, Invest Checkout, Wallet & Test Gateway, KYC, Enquiries), Broker (Dashboard, Properties, 5-step Wizard, Analytics), and Admin (Dashboard, Lifecycle Control, Payout Preview & Sale, Users, KYC Queue, Withdrawals, Audit & Settings) using `en-IN` tabular currency formatting.
   - Outcome: Production-grade, responsive light/dark multi-role web application.
