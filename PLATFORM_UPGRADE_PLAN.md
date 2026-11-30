# Shree Krishna Group Transportation — Platform Upgrade Plan

This document outlines the architecture and phased implementation plan to evolve the Shree Krishna Group Transportation web application from a lead-dispatch website into a full-stack logistics platform with **Bot Protection**, **User Accounts & Role Portals**, **Payment Gateway Integration**, and **Automated GST Invoicing**.

---

## Current Baseline
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 (`frontend/`), deployed to Vercel (`frontend/dist`).
- **Backend**: Express + TypeScript (`backend/src/server.ts`) with `express-rate-limit` and Indian mobile/input validation (`backend/src/middleware/validateInput.ts`).
- **Lead Dispatch**: Client-side EmailJS / Web3Forms / FormSubmit.co + WhatsApp redirection (`frontend/src/lib/whatsapp.ts`).
- **Gaps**: No persistent database, no user authentication/accounts, no bot/CAPTCHA verification, and no online payment gateway.

---

## Stage 1 — Bot Check & Security Hardening (Current)
**Goal**: Protect all public lead forms and API endpoints from spam bots, automated abuse, and misconfigured CORS/headers without hurting conversion rates.

### Deliverables
1. **Frontend Bot Protection (`BotCheck` Component + Hook)**:
   - **Cloudflare Turnstile** widget integration (privacy-friendly, frictionless verification) driven by `VITE_TURNSTILE_SITE_KEY`.
   - **Honeypot Field** (`_hp_website`): Hidden off-screen input that human users never fill; bots that auto-fill all inputs are silently blocked.
   - **Submission Timing Guard**: Records form mount timestamp and rejects automated instant submissions (`< 1.5s`).
   - Integrated across all public forms:
     - `BookingForm.tsx`
     - `DriverForm.tsx`
     - `EnquiryForm.tsx`
     - `QuickRequirementPage.tsx`
     - `RouteTemplatePage.tsx`
2. **Backend Security & Verification Middleware**:
   - `botCheck` middleware (`backend/src/middleware/botCheck.ts`): Validates honeypot, submission timing, and verifies Turnstile tokens server-side against `https://challenges.cloudflare.com/turnstile/v0/siteverify` using `TURNSTILE_SECRET_KEY`.
   - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `X-XSS-Protection`, `Strict-Transport-Security` in production).
   - Strict CORS allowlist in `backend/src/server.ts` (removes the permissive fallback in production).
   - Dedicated `POST /api/security/verify-turnstile` endpoint so even static/EmailJS form flows can verify Turnstile tokens before dispatching.
3. **Environment Configuration**:
   - Document `VITE_TURNSTILE_SITE_KEY`, `VITE_API_URL`, and `TURNSTILE_SECRET_KEY` in `.env.example` files.

---

## Stage 2 — Database & Account Setup (Auth, Roles & Portals)
**Goal**: Enable persistent data storage and role-based accounts for Customers, Drivers/Transporters, and Admins.

### 2.1 Infrastructure Prerequisite
- **Database**: PostgreSQL (Supabase / Neon / Railway) with **Prisma** or **Drizzle ORM**.
- **Object Storage**: Supabase Storage or Cloudflare R2 for KYC documents (RC, DL, Insurance, Permit) and Proof of Delivery (POD) photos.
- **Backend Hosting**: Deploy `backend/` to Railway/Render or expose via Vercel Serverless Functions.

### 2.2 Authentication & Onboarding
- **Phone + OTP Login** (primary for Indian drivers & fast B2C bookings via MSG91 / Twilio / Supabase Auth).
- **Email + Password & Google OAuth** (for B2B factory/procurement teams).
- **Guest-to-Account Linking**: Match past bookings/quotes by verified phone number or email.
- **OTP Abuse Controls**: Per-phone and per-IP cooldowns + Turnstile protection on OTP send.

### 2.3 Role-Based Portals
| Role | Core Capabilities |
| :--- | :--- |
| **Customer / Shipper** | Saved pickup/drop addresses, GSTIN & billing profile, active & past bookings, live trip status, downloadable GST invoices & Lorry Receipts (LR), 1-click rebooking. |
| **Driver / Fleet Owner** | Vehicle registration, KYC document uploads & expiry alerts (RC, DL, Insurance, Fitness, Permit), availability toggle, preferred routes, load history. |
| **Admin / Dispatcher** | Verify/approve drivers, assign trucks to bookings, confirm/override freight quotes, record offline/online payments, manage corridor rates. |

---

## Stage 3 — Payment Gateway & GST Invoicing
**Goal**: Accept online advance/full freight payments securely and automate GST-compliant billing.

### 3.1 Payment Gateway (India-Ready)
- **Primary**: **Razorpay** (UPI, Cards, NetBanking, Wallets, and RazorpayX Virtual Accounts for B2B NEFT/RTGS).
- **Alternative**: **Cashfree Payments** or **PhonePe PG**.

### 3.2 Transport Payment Flows
1. **Token / Advance Booking Payment**: Customer pays a booking advance (e.g., 10%–20% or fixed token) online to lock the vehicle; balance settled at loading/POD.
2. **Payment Links for Confirmed Quotes**: Dispatcher approves quote → system sends a Razorpay Payment Link via WhatsApp & Email.
3. **Offline / Cash / Direct UPI Ledger**: Admin can log cash or direct bank transfers against a booking so ledgers stay unified.

### 3.3 Backend Reliability & Compliance
- **Server-side Order Creation**: Calculate and lock amounts on the backend (`POST /api/payments/create-order`).
- **HMAC-SHA256 Signature Verification**: Verify `razorpay_signature` before marking any booking paid.
- **Webhook Handler (`POST /api/payments/webhook`)**: Idempotent processing of `payment.captured`, `payment.failed`, and `refund.processed` events.
- **Refund Automation**: Tie partial/full refund triggers to the policy in `RefundPage.tsx`.
- **Automated GST Invoicing & LR PDFs**: Generate PDF tax invoices (SAC `996511`, CGST/SGST or IGST, company & customer GSTIN) and Lorry Receipts.

---

## Stage 4 — Operational Notifications & Analytics
- **Automated WhatsApp / SMS / Email Triggers**: OTP → Booking Received → Payment Confirmed → Truck Assigned → In Transit → Delivered (POD uploaded).
- **Audit Logging**: Track auth events, quote overrides, and payment state transitions.
- **Funnel Metrics**: Visitors → Quotes → Verified Leads → Advance Paid → Completed Trips.
