# PropSlice — PS 12 | Fractional Real Estate Investment Portal

> One property. Many owners. Own a slice of real estate starting at ₹10,000, track ownership in real time, and receive exact exit payouts through an append-only paise ledger.

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, Lucide Icons
- **Backend**: Node.js 22, Express 4, Zod validation, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `multer`
- **Database**: Embedded ACID SQLite (`node:sqlite` `DatabaseSync` with WAL mode & `BEGIN IMMEDIATE` transactions)

## Features
- [x] **AUTH-1 / AUTH-2 / AUTH-3 / AUTH-4**: Role-based signup (`INVESTOR`, `BROKER`), login, logout, rotated `httpOnly` refresh tokens + in-memory JWT Bearer auth, forgot/reset password, server-side RBAC + `isActive` enforcement
- [x] **PROP-1 / PROP-2 / PROP-3 / PROP-4 / PROP-5**: 5-step property wizard with exact whole-rupee unit divisibility check, full property lifecycle state machine (`DRAFT → PENDING_APPROVAL → LIVE → FUNDED → HOLDING → SOLD` + `REJECTED` + `CANCELLED` with 100% refunds), marketplace filters/search/sort/pagination, image gallery, OpenStreetMap embed, and Return Calculator
- [x] **INV-1 / INV-2 / INV-3 / INV-4**: Atomic over-funding prevention (`WHERE status = 'LIVE' AND unitsSold <= totalUnits - units`), idempotency key, KYC & max-ownership cap enforcement, auto-`FUNDED` transition with automatic broker commission credit
- [x] **WAL-1 / WAL-2**: Append-only ledger (`balance = SUM(CREDIT) - SUM(DEBIT)`), Razorpay test-mode top-up order + HMAC signature verification + replay protection, withdrawal requests with Admin approval
- [x] **PORT-1 / PAY-1 / PAY-2**: Investor portfolio with allocation donut chart, exact BigInt integer-paise payout preview & execution (remainder assigned to largest holder), negative ROI support, and monthly rental yield distribution (`HOLDING`)
- [x] **KYC-1 / ENQ-1 / NOTIF-1 / SEC-1 / AUD-1**: Dummy KYC verification queue, Investor-Broker enquiry threads, in-app notifications, Secondary Market peer-to-peer unit transfers, Admin Audit Log, and Light/Dark mode

## Architecture
The unified Express server (`server.ts`) serves all REST endpoints under `/api/v1/*` and mounts Vite in development (or `dist/` static assets in production) on port `3000`. All financial values are stored exclusively as integer paise (`₹1 = 100 paise`). Money movements flow strictly through `ledger.service.ts`, and concurrent unit purchases run inside `BEGIN IMMEDIATE` transactions with conditional atomic SQL updates.

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment configuration:
   ```bash
   cp .env.example .env
   ```
3. Seed realistic demo data (9 properties across all statuses, 9 users, investments, ledger & payouts):
   ```bash
   npm run seed -- --reset
   ```
4. Start the full-stack server:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` in your browser.

## Test Credentials
| Role | Email | Password | Notes |
|------|-------|----------|-------|
| **Admin** | `admin@demo.com` | `Admin@123` | Approves properties, brokers, KYC, withdrawals & records sales |
| **Broker (Approved)** | `rohit@demo.com` | `Broker@123` | Owns seeded properties across all statuses |
| **Broker (Pending)** | `meera@demo.com` | `Broker@123` | Awaiting Admin approval |
| **Investor (KYC OK)** | `aman@demo.com` | `Investor@123` | ₹34.44 L wallet balance; can buy remaining Noida/Goa units immediately |
| **Investor (KYC Pending)** | `neha@demo.com` | `Investor@123` | Blocked from investing until Admin approves KYC |

## API Documentation
- Interactive REST API reference & one-click Postman export is built directly into `/api-docs`.
- Exported Postman collection file: `postman_collection.json`.

## Academic Disclaimer
This is an academic project. No real money or securities are involved.
