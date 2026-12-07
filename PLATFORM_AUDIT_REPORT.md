# Complete End-to-End Platform Audit Report
**Platform:** Shree Krishna Group Transportation (`shree-krishna-transportation-monorepo`)  
**Audit Date:** December 1, 2026  
**Audit Scope:** Full-stack codebase discovery, architecture, backend APIs, Supabase schema & RLS, frontend React/Vite code, UI/UX, WCAG 2.2 AA accessibility, security (OWASP Top 10), performance, SEO, dependencies, and Vercel/infrastructure configuration.  
**Codebase Modification Policy:** Read-only audit. No application source files or configurations were modified.

---

## 1. Executive Summary

### Production Readiness Verdict: **NOT READY FOR PRODUCTION**

While the frontend marketing site, route directory (130 route slugs across three data modules), and UI styling are visually cohesive and compile cleanly (`tsc -b && vite build` succeeds in `2.36s`), the **full-stack application has critical functional, architectural, and security failures** that break core authentication, lead persistence, anti-bot enforcement, and authorization boundaries:

1. **Broken Backend Supabase Initialization (Critical):** In `backend/src/server.ts`, ESM static imports (`import apiRouter from './routes/index.js'`) execute **before** `dotenv.config()` runs on line 11. As a result, `backend/src/lib/supabase.ts` evaluates `process.env.SUPABASE_URL` and `process.env.SUPABASE_SERVICE_ROLE_KEY` as empty strings at startup, leaving `supabaseAdmin = null`. Live testing confirmed `GET /api/account/me` returns `503 Authentication service is not configured on the server.` and `POST /api/bookings` returns `201 Created` without writing anything to PostgreSQL.
2. **Broken Client Fallback & RLS Privilege Bypass (High):** When `VITE_API_URL` is unavailable (e.g., on Vercel where `vercel.json` only deploys `frontend/dist` and does not deploy or proxy `/api/*`), `frontend/src/lib/AuthContext.tsx` falls back to calling `supabase.rpc('claim_guest_records')` directly from the browser—which `supabase/schema.sql` explicitly revoked from `anon` and `authenticated`. Simultaneously, `supabase/schema.sql` allows `Drivers can update own vehicles` without restricting columns, enabling a driver to self-approve `verification_status = 'verified'` via direct Supabase PostgREST calls, and allows `anon` inserts directly into `bookings`, `driver_vehicles`, and `enquiries` bypassing backend rate limits and `botCheck`.
3. **Fail-Open Bot Protection (High):** `TURNSTILE_SECRET_KEY` and `VITE_TURNSTILE_SITE_KEY` are empty in `.env`, `verifyTurnstileToken` fails open (`{ success: true }`) when unconfigured, and `evaluateBotSignals` skips the timing check whenever `_formStartedAt` is omitted. Live testing confirmed `POST /api/bookings` accepts bare payloads with zero anti-bot fields.
4. **Silent Data Loss & Broken Lead Flows (High):** `BookingForm.tsx`, `DriverForm.tsx`, and `EnquiryForm.tsx` ignore `syncResult.ok === false` and still display success confirmation screens. Furthermore, `RouteTemplatePage.tsx` (130 route pages) and `QuickRequirementPage.tsx` (`/requirment-request`) never persist leads to Supabase/backend at all, and `BookingForm.tsx` ignores `?from=`, `?to=`, and `?vehicle=` query parameters passed from the homepage `AboutUs` widget.
5. **Production CSP & Deployment Misconfiguration (High):** `vercel.json` sets `frame-src https://challenges.cloudflare.com`, which blocks the Google Maps `<iframe>` on `ContactPage.tsx`, and provides no backend deployment or `/api/*` rewrite while `frontend/.env` points `VITE_API_URL` to `http://localhost:5000`.
6. **Dependency & Quality Gaps:** `npm audit` reports **8 vulnerabilities** at root (5 High, 3 Moderate), **3 in backend** (1 Critical `proxy-addr`, 1 High `body-parser`, 1 Moderate `qs`), and **4 in frontend** (3 High: `react-router`, `vite`, `source-map-js`; 1 Moderate). `npm run lint --workspace=backend` fails (`oxlint` not installed).

### Audit Coverage & Constraints
- **Completed:** Static code review of all backend, database, infrastructure, and frontend files; `npm audit` across root, frontend, and backend; `oxlint` and `tsc`/Vite builds; dead-code and image-asset scans; live HTTP testing against the running Express server on port `5000`.
- **Could Not Be Tested:** Live interactive Chrome DevTools rendering, computed color-contrast sampling, automated browser form submissions, and k6 load testing. The Chrome DevTools MCP browser subagent aborted because Google Chrome remote debugging (`DevToolsActivePort`) is not enabled on this host, and `k6`/`lighthouse`/`zap` were not executed against the dev server. All affected UI/UX/performance observations below are grounded directly in source inspection and build artifacts, and any unverified runtime behaviors are explicitly marked.

---

## 2. Complete Architecture Overview

### System Topology & Monorepo Layout
The repository (`shree-krishna-transportation-monorepo`) uses npm workspaces with two packages plus Supabase SQL infrastructure and Vercel hosting config:

- **`frontend/` (React 19.2.8 + Vite 8.2.1 + TypeScript 6.0.2 + Tailwind CSS v4.3.3):** Single-Page Application (SPA) with React Router v7 (`BrowserRouter`), Framer Motion v13, EmailJS Browser SDK (`@emailjs/browser`), Supabase JS (`@supabase/supabase-js`), and Vercel Analytics (`@vercel/analytics`).
- **`backend/` (Node.js + Express 4.21.2 + TypeScript 5.7.2):** REST API service (`src/server.ts`) providing form submission endpoints (`/api/bookings`, `/api/drivers`, `/api/enquiries`), route catalog CRUD (`/api/routes`), Turnstile check (`/api/security/verify-turnstile`), and authenticated account/admin operations (`/api/account/*`) backed by `@supabase/supabase-js` service-role client and local `backend/data/routes.json`.
- **`supabase/schema.sql`:** PostgreSQL schema (`profiles`, `bookings`, `driver_vehicles`, `enquiries`), triggers (`handle_new_user`, `prevent_profile_role_escalation`), `claim_guest_records` RPC, Row Level Security (RLS) policies, and private `kyc-documents` Storage bucket.
- **`vercel.json`:** Static build output (`frontend/dist`), security headers, asset caching, and SPA rewrite `/(.*) -> /index.html`. **No backend runtime or `/api/*` proxy is configured.**

### Data Flow Diagram

```text
[User Browser (React SPA)]
   │
   ├── Auth (Google OAuth / Email / Phone OTP) ──► [Supabase Auth]
   │                                                     │ (JWT)
   ├── Profile Sync (/api/account/me) ─────────┐         │
   │                                           ▼         ▼
   ├── Forms (Booking / Driver / Enquiry) ──► [Express Backend :5000] (only if VITE_API_URL reachable)
   │     │                                     │  ├─ botCheck + validateInput
   │     │                                     │  └─ (BROKEN: supabaseAdmin === null due to ESM import order)
   │     │                                     ▼
   │     ├── Fallback (if !API_BASE_URL) ───► [Supabase PostgREST / Storage] (bypasses botCheck & rate limits)
   │     │
   │     └── Notification Dispatch ─────────► [EmailJS SDK] ─► [Web3Forms] ─► [FormSubmit.co] ─► Gmail
   │                                           (client-side; RouteTemplatePage & QuickRequirementPage ONLY use this)
   └── Route Directory & Calculator ────────► Static TS Modules (130 route slugs) + localStorage override
                                               (backend/data/routes.json has 53 routes and is unused by frontend)
```

---

## 3. Security Audit Report (OWASP Top 10)

### A. Authentication & Session Management
- **Backend Auth Breakdown (`backend/src/server.ts`, `backend/src/lib/supabase.ts`):** Because `dotenv.config()` runs after static ESM imports, `supabaseAdmin` is `null` when started normally (`node dist/server.js` or `tsx watch src/server.ts`). All `requireAuth` routes return `503` and `optionalAuth` silently downgrades every request to anonymous.
- **Missing Password Reset Flow (`frontend/src/pages/LoginPage.tsx`):** Email/password login has Sign In and Sign Up toggles, but no "Forgot Password" / `supabase.auth.resetPasswordForEmail` workflow.
- **Unverified Profile Phone Assignment (`backend/src/routes/account.routes.ts:85-92`, `frontend/src/lib/AuthContext.tsx:240`):** Users can set any phone number on `public.profiles` without OTP verification. (Note: `claim_guest_records` in `schema.sql` correctly reads only `phone_confirmed_at`/`email_confirmed_at` from `auth.users`, preventing guest-record hijacking via profile edits, though unverified `profiles.phone` still pollutes admin/dispatch contact data.)
- **Dead Hardcoded Admin Password (`frontend/src/pages/AdminRoutesPage.tsx:50`):** `import.meta.env.VITE_ADMIN_PASSWORD || 'sktadmin2026'` with `sessionStorage.setItem('skt_admin_auth', 'true')`. Although currently unrouted in `App.tsx`, its presence in `src/pages/` poses a high risk if ever imported or wired.

### B. Authorization & Access Control
- **Self-Verification Bypass via Supabase RLS (`supabase/schema.sql:272-273`):** `"Drivers can update own vehicles"` allows `UPDATE` for `auth.uid() = user_id` without a `BEFORE UPDATE` trigger or column restriction. Any authenticated driver can call Supabase PostgREST directly with the public anon key + their JWT and set `verification_status = 'verified'` on their own vehicle, bypassing admin KYC review.
- **Anonymous Direct Table Inserts Bypassing Backend Controls (`supabase/schema.sql:259-260, 269-270, 279-280`):** Insert policies omit `TO authenticated` and allow `user_id is null` for `PUBLIC` (`anon` + `authenticated`). Attackers can insert unlimited rows directly into Supabase without passing `botCheck`, `validateInput`, or `express-rate-limit`.
- **Unauthenticated Draft Route Exposure (`backend/src/routes/routes.routes.ts:14`, `routes.controller.ts:63-102`):** `GET /api/routes` filters `status === 'published'` unless `includeDrafts=true` as admin, **but** `GET /api/routes/:slug` lacks `optionalAuth` and status filtering, leaking draft routes to anyone guessing a slug.
- **Unintended Role Switching (`backend/src/routes/account.routes.ts:103-105`):** `PATCH /api/account/me` permits `role` updates to `'customer'` or `'driver'` for any user, including admins (allowing accidental admin self-demotion) and allowing unverified customers to flip into driver roles.

### C. Injection, Mass Assignment & Path Handling
- **Mass Assignment in Route Upsert (`backend/src/controllers/routes.controller.ts:120-122`):** `upsertRoute` spreads raw `req.body` (`{ ...routes[index], ...routeData }`), allowing admins (or compromised admin tokens) to overwrite `createdAt` or inject arbitrary properties into `routes.json`.
- **Unsanitized Reference Query Parameter (`frontend/src/pages/QuickRequirementPage.tsx:114`):** `searchParams.get('ref')` is trusted verbatim in emails and WhatsApp links, enabling crafted phishing links with spoofed reference IDs (e.g., `?ref=URGENT-ADMIN-APPROVED`).
- **SQL Injection:** Parameterized Supabase queries are used; no raw string-concatenated SQL was found.
- **XSS:** No `dangerouslySetInnerHTML`, `innerHTML`, or `eval()` calls were found in `frontend/src/`.

### D. Web Security, CORS, CSP & Headers
- **CSP Blocks Google Maps Iframe (`vercel.json:39` vs `ContactPage.tsx:231`):** `vercel.json` sets `frame-src https://challenges.cloudflare.com;`, which blocks `https://maps.google.com/maps?...` embedded on `/contact`.
- **Weak CSP Directives (`vercel.json:39`):** `script-src` and `style-src` permit `'unsafe-inline'`; `img-src` allows any `https:` host; `connect-src` omits external backend API origins (only `'self'` and specific SaaS domains).
- **CORS Error Leaks Stack Trace & Returns 500 (`backend/src/server.ts:43`, `errorHandler.ts:13-24`):** Disallowed origins throw an untyped `Error`, producing HTTP `500` instead of `403`, and `backend/.env` has `NODE_ENV=development` which exposes full local filesystem paths in stack traces.
- **Backend Rate Limiting Gaps (`backend/src/server.ts:71-86`):** `formLimiter` (5/min) protects `/api/bookings`, `/api/drivers`, and `/api/enquiries`, but NOT `/api/security/verify-turnstile` or `/api/account/*`.

### E. File Upload Security (`AccountDashboardPage.tsx:159-209`, `schema.sql:282-304`)
- **Positive:** `kyc-documents` bucket is private (`public: false`), enforces `5242880` bytes (5 MB) and MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), and scopes storage object RLS to `(storage.foldername(name))[1] = auth.uid()::text`.
- **Gaps:**
  - Client checks `file.type` only (no magic-byte check; browser `accept="image/*,.pdf"` permits selecting SVG/GIF before rejection).
  - Replacing e.g. a `.jpg` with a `.pdf` leaves the old `.jpg` orphaned in storage (`${user.id}/${vehicleId}-rc_doc_url.jpg`) because `upsert: true` only overwrites matching extensions.
  - Drivers cannot generate signed URLs to view/verify their own uploaded documents on `/dashboard`.

### F. Secrets, PII & Data Protection
- **No Raw Secrets Printed in Report.** Verification of `.env` files (key presence/length check only) and `git log` showed:
  - `backend/.env` and `frontend/.env` are not tracked by git (`git ls-files "*env*"` returned only `.env.example` files).
  - `frontend/src/lib/whatsapp.ts:12-14` hardcodes fallback EmailJS credentials (`EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`) directly in client code, and exposes `deepesh3052@gmail.com` (`constants.ts:6`) to client-side `FormSubmit.co` / `EmailJS` calls, enabling third-party abuse of EmailJS quota and direct inbox spam.
  - Email inconsistencies: `constants.ts` uses `deepesh3052@gmail.com`, `backend/.env.example` comments reference `shreekrishnagrouptransportation@gmail.com`, and `supabase/schema.sql:307` contains a personal developer email (`parthkhowal222@gmail.com`) in an admin promotion comment.
  - `PrivacyPage.tsx` (dated August 2025) falsely states *"We do not maintain an publicly exposed online database of customer submissions on this website"* and fails to disclose Supabase Auth/PostgreSQL/Storage (DL/RC KYC documents), Google Analytics (`G-96149KJWM6`), Vercel Analytics, EmailJS, Web3Forms, FormSubmit.co, or Turnstile.

---

## 4. UX/UI Audit Report

### A. Visual Design & Consistency
- **Broken Footer Social SVG Styling (`Footer.tsx:83,96,109,122,135`):** All five inline social SVG icons use `fill-currentColor`, which is an invalid Tailwind utility class (`fill-current` is valid). As a result, SVG fill falls back to browser default (`black`) on a dark `#071F35` background instead of inheriting `text-[#D9E4EE]` / `hover:text-white`.
- **Broken `window.alert()` Dialogs (`RouteTemplatePage.tsx:62,68`, `AdminRoutesPage.tsx:117,246-251`):** Uses blocking native browser `alert()` instead of the app's `ToastProvider` or inline form error states.
- **Unstyled Placeholder Images / Heavy Uncompressed Assets:** `WhyChooseUsVisual.tsx` renders 730–922 KB JPEGs via inline CSS `backgroundImage`, bypassing `<img>` lazy-loading/alt-text and slowing render.
- **Floating Action Button Overlap Risk (`FloatingQuickEnquiry.tsx` vs `ToastProvider.tsx`):** Both `FloatingQuickEnquiry` (`fixed bottom-5 right-4 md:bottom-6 md:right-6 z-30`) and `ToastProvider` (`fixed bottom-4 right-4 z-50`) anchor to the exact same bottom-right corner, causing toast notifications to cover the floating enquiry button.

### B. User Experience & Broken User Journeys
- **Broken Quick Route Dispatch Handoff (`AboutUs.tsx:172` & `InstantQuoteWidget.tsx:196` → `BookingForm.tsx:125-161`):** `AboutUs.tsx` builds `/book-truck?from=Jaipur&to=New%20Delhi` when the user clicks "Get Quote / Book", **but `BookingForm.tsx` never reads `from`, `to`, or `vehicle` query params** (it only reads `type`/`service === 'parcel'`). Users lose their selected origin and destination.
- **Static Live Freight Estimator (`BookingForm.tsx:206`):** `calculateFreightEstimate(formData.pickup, formData.drop, 'truck-14ft')` hardcodes `'truck-14ft'` regardless of what the user chooses in the `Vehicle Preference` dropdown, displaying inaccurate price estimates for 32ft containers or trailers.
- **False Success Confirmation on Failure (`BookingForm.tsx:324-362`, `DriverForm.tsx:163-192`, `EnquiryForm.tsx:115-142`, `RouteTemplatePage.tsx:90-102`):** None of the main forms check `syncResult.ok`; if the backend or Supabase fails (or in `RouteTemplatePage` if `sendAutomatedForm` throws), the UI still switches to `submitted = true` / `formStatus = 'success'` with a fake reference ID.
- **Missing Account Recovery & OTP UX (`LoginPage.tsx`):** No "Forgot Password" flow, no password show/hide toggle, no password confirmation on Sign Up, no "Resend OTP" button or cooldown timer on Mobile OTP.
- **Broken / Misleading Route Typo & Disconnected Forms:** Canonical quick requirement route is misspelled `/requirment-request` (`App.tsx:62`), and submissions there or on `RouteTemplatePage.tsx` never sync to the database/admin console.
- **Unrouted / Dead Components:** 11 components/pages exist in `frontend/src/` without being mounted anywhere (`InstantQuoteWidget.tsx`, `Stats.tsx`, `Testimonials.tsx`, `LiveActivityFeed.tsx`, `MobileStickyBar.tsx`, `Navbar.tsx`, `TruckPreloader.tsx`, `VisualBreak.tsx`, `IndustryStrip.tsx`, `FloatingWhatsApp.tsx`, `AdminRoutesPage.tsx`), and `AccountDashboardPage.tsx` contains a dead `'admin'` tab (`lines 51, 601-638`) that cannot be opened via UI tabs.

### C. Responsive Design (Static Inspection Across 320px–1920px)
- **Header Brand Truncation & Overlap Risk (`Header.tsx:115-136`):** At `320px`–`425px`, `"SHREE KRISHNA TRANSPORT NETWORK"` at `17px–18px` beside the logo and hamburger button leaves tight horizontal room. At `lg` (`1024px`), the center-aligned `lg:absolute lg:left-1/2` pill nav sits between the brand text on the left and `Sign In` + `Get Quote` on the right; at `1024px` exact width, the 6 links + "More" pill + left logo text + right CTA pills have minimal horizontal margin and risk collision.
- **Route/Blog Tables:** `BlogPostPage.tsx` wraps rate tables in `overflow-x-auto`, preventing page-level horizontal overflow, though mobile users must horizontally scroll multi-column tariff tables.
- **Note:** Live DOM `scrollWidth` measurements across `320px`, `375px`, `425px`, `768px`, `1024px`, `1440px`, and `1920px` could not be executed due to the Chrome DevTools MCP connection failure.

---

## 5. API & Backend Audit Report

| Endpoint | Method | Auth / Rate Limit | Key Findings |
|---|---|---|---|
| `/api/health` | `GET` | Public, global 100/min | Works (`200 OK`). Does not report DB connectivity status (`isSupabaseConfigured`). |
| `/api/bookings` | `POST` | `optionalAuth`, `formLimiter` (5/min), `botCheck`, `validateBookingInput` | **Critical:** `supabaseAdmin` is `null` -> returns `201` without DB persistence. **High:** `botCheck` bypassed when `_formStartedAt` omitted & Turnstile unset. **Medium:** No validation/length caps on `email`, `gstNumber`, `comments`, `estimatedPrice`. |
| `/api/drivers` | `POST` | `optionalAuth`, `formLimiter` (5/min), `botCheck`, `validateDriverInput` | **Critical:** `supabaseAdmin` is `null` -> returns `201` without DB persistence. **High:** `botCheck` bypassable. **Medium:** No RC regex for `vehicleNumber`; `dlNumber` optional in validator despite `NOT NULL` in DB schema. |
| `/api/enquiries` | `POST` | `optionalAuth`, `formLimiter` (5/min), `botCheck`, `validateEnquiryInput` | **Critical:** `supabaseAdmin` is `null` -> returns `201` without DB persistence. **Low:** Min message length `5` vs frontend `10`. |
| `/api/security/verify-turnstile` | `POST` | Public, global 100/min only | Unused by frontend. Lacks strict `formLimiter`. Fails open when `TURNSTILE_SECRET_KEY` empty or `_formStartedAt` omitted. |
| `/api/routes` | `GET` | `optionalAuth`, global 100/min | Reads `routes.json` synchronously on every call (`fs.readFileSync`). Contains only 53 routes vs 130 in frontend. Unused by frontend. |
| `/api/routes/:slug` | `GET` | None | **Medium:** Missing `optionalAuth` and `status === 'published'` check — exposes draft routes publicly. |
| `/api/routes` & `/:slug` | `POST`/`PUT`/`DELETE` | `requireAuth`, `requireRole('admin')` | **Critical:** Blocked (`503`) due to `supabaseAdmin === null`. **Medium:** `fs.writeFileSync` race condition, silent write failure returning `200`, mass assignment via `...req.body`, `PUT /:slug` ignores `req.params.slug`. |
| `/api/account/me` | `GET`/`PATCH` | `requireAuth` | **Critical:** Blocked (`503`) due to `supabaseAdmin === null`. **Medium:** `PATCH` allows role flipping (`customer`/`driver`), unverified `phone` updates, and no max-length checks on `full_name`/`company_name`. |
| `/api/account/bookings`, `/vehicles`, `/enquiries` | `GET` | `requireAuth` | **Critical:** Blocked (`503`). **Medium:** Hardcoded `.limit(100)` with no pagination; leaks raw `error.message` on DB failure. |
| `/api/account/admin/*` | `PATCH`/`GET` | `requireAuth`, `requireRole('admin')` | **Critical:** Blocked (`503`). **Low:** `/admin/kyc-url` path check only blocks `..` (should validate UUID/filename pattern and allow only `kyc-documents` user folders). |

Additional backend findings:
- **Inconsistent Response & Reference ID Formats:** Error responses vary between `{ success: false, message }` (`auth.ts`, `account.routes.ts`, `validateInput.ts`) and `{ success: false, error: { code, message } }` (`server.ts`, `botCheck.ts`). Reference ID prefixes differ (`SKG-*` on backend vs `SKT-*` on frontend).
- **Oversized Body Limit (`server.ts:50-51`):** `5mb` JSON/urlencoded limit on text-only form endpoints increases DoS/memory exposure.
- **Single-Hop Trust Proxy (`server.ts:17-19`):** `trust proxy: 1` may allow `X-Forwarded-For` IP spoofing against `express-rate-limit` if deployed behind multiple proxies (e.g., Cloudflare + PaaS load balancer) or fail completely if `NODE_ENV` is not `'production'`.
- **PII in Server Logs (`booking.controller.ts:89`, `driver.controller.ts:71`):** Logs full `vehicleNumber` and route details to stdout.

---

## 6. Database Audit Report (`supabase/schema.sql`)

- **Privilege Escalation on `driver_vehicles` (`schema.sql:272-273`):** `Drivers can update own vehicles` allows updating *any* column including `verification_status` and `reference_id`. Missing a `BEFORE UPDATE` trigger analogous to `prevent_profile_role_escalation`.
- **Unauthenticated Direct Inserts Allowed (`schema.sql:259, 269, 279`):** `with check (auth.uid() = user_id or user_id is null)` without `TO authenticated` grants `anon` write access directly to PostgREST, bypassing Turnstile, timing checks, rate limits, and input validation.
- **Broken Client RPC Fallback (`schema.sql:216-217` vs `AuthContext.tsx:110-115`):** `claim_guest_records` is restricted to `service_role`, yet the frontend invokes it via the `anon`/user client whenever the Express backend is unreachable—causing guaranteed runtime errors.
- **Dead Parameters in `claim_guest_records` (`schema.sql:150-154`):** Accepts `p_phone` and `p_email` parameters that are never read (good for security, misleading signature).
- **Missing Update Trigger on `auth.users` & `updated_at`:** `on_auth_user_created` fires only `after insert` (`schema.sql:145`). If an email user later verifies/links a phone number in Supabase Auth, `public.profiles.phone` is never synced. Additionally, `updated_at` columns rely on callers rather than a `BEFORE UPDATE` trigger, and `enquiries` lacks an `updated_at` column and an `idx_enquiries_phone` index (despite `claim_guest_records` scanning `enquiries` by normalized phone!).
- **Missing `idx_bookings_phone` Optimization:** `claim_guest_records` filters by `right(regexp_replace(phone, '\D', '', 'g'), 10)`, which cannot use the B-tree index `idx_bookings_phone` on raw `phone` (causes sequential scans as the table grows).
- **Schema vs Controller Mismatch:** `driver_vehicles.dl_number` is `text not null` (`schema.sql:57`), while `validateDriverInput` treats `dlNumber` as optional and substitutes `'PENDING'`.
- **Hardcoded Admin Email & Missing Backup/Migration Strategy:** No migration runner (`supabase/migrations/`), rollback scripts, or automated backup verification exist; `schema.sql` is a single manual SQL Editor script containing a personal email comment (`line 307`).

---

## 7. Networking, Infrastructure & DevOps Report

### Networking & HTTP Security Headers
- **HTTPS / Mixed Content Risk:** `frontend/.env` sets `VITE_API_URL=http://localhost:5000`. If built/deployed with a local or plain-HTTP `VITE_API_URL`, production HTTPS browsers will block API calls as mixed content or Private Network Access (PNA) violations.
- **Missing `Permissions-Policy` in `vercel.json`:** `backend/src/middleware/securityHeaders.ts` sets `Permissions-Policy: camera=(), microphone=(), geolocation=()` and `Cross-Origin-Opener-Policy: same-origin`, whereas `vercel.json` sets neither (while setting deprecated `X-XSS-Protection: 1; mode=block`).
- **Google Analytics CSP Gap (`vercel.json:39`):** Allows `https://www.google-analytics.com` in `connect-src`, omitting regional endpoints (`https://*.google-analytics.com`, `https://*.analytics.google.com`) and Google Maps iframe (`frame-src`).

### Deployment & DevOps
- **Un-deployed Backend (`vercel.json`):** `vercel.json` builds only `frontend/dist` and rewrites all paths (`/(.*)`) to `/index.html`. No Dockerfile, Render/Railway config, Vercel `api/` serverless adapter, CI/CD workflow (`.github/workflows/`), automated test suite, or uptime monitoring exists.
- **Broken Backend Lint Script (`backend/package.json:10`):** `"lint": "oxlint"` fails with exit code 1 because `oxlint` is not in `backend` or root dependencies.
- **Environment Drift:** `backend/.env` runs with `NODE_ENV=development` and empty `TURNSTILE_SECRET_KEY`. No staging environment separation is configured.

---

## 8. Frontend Code, Performance & SEO Report

### Frontend Code Quality
- **TypeScript & Lint:** `frontend` `tsc -b && vite build` passed (`0` TS errors); `oxlint` reported `0` errors and `1` warning (`AuthContext.tsx:299` `react(only-export-components)`).
- **11 Dead-Code Files:** `AdminRoutesPage.tsx`, `FloatingWhatsApp.tsx`, `IndustryStrip.tsx`, `InstantQuoteWidget.tsx`, `LiveActivityFeed.tsx`, `MobileStickyBar.tsx`, `Navbar.tsx`, `Stats.tsx`, `Testimonials.tsx`, `TruckPreloader.tsx`, and `VisualBreak.tsx` (which also references a missing image `/images/break-trucks.webp`).
- **Unused Dependencies:** `leaflet` (`^1.9.4`) and `@types/leaflet` (`^1.9.22`) in `frontend/package.json` (plus a `leaflet-vendor` chunk in `vite.config.ts`); `@supabase/ssr` (`^0.12.7`) in root `package.json`.

### Performance & Bundle Analysis (Observed Build Output)
- **Production Bundle (`vite build`):**
  - `react-vendor`: `221.01 kB` (gzip `70.73 kB`)
  - `routeRegistry`: `219.16 kB` (gzip `44.21 kB`)
  - `supabase-vendor`: `217.64 kB` (gzip `56.29 kB`)
  - `motion-vendor`: `134.82 kB` (gzip `44.24 kB`)
  - `index` JS: `90.84 kB` (gzip `26.33 kB`), CSS: `89.09 kB` (gzip `15.01 kB`)
  - Note: `routeRegistry` (`219.16 kB`) statically embeds all 130 routes in JS, and `HomePage` imports `framer-motion` eagerly.
- **Heavy / Unoptimized Image Assets (`frontend/public/images/`):**
  - `homefinalmobile.png`: **2,474.9 KB** (~2.47 MB) unused PNG left in `public/images/` alongside `homefinalmobile.webp` (266.2 KB).
  - `team_logistics.jpg` (**922.5 KB**), `warehouse_delivery.jpg` (**808.3 KB**), `smart_tracking.jpg` (**730.9 KB**) — **2.46 MB** of uncompressed JPEGs loaded on the homepage (`WhyChooseUsVisual.tsx` and `TextTickerMarquee.tsx`).
  - `new home.webp` (172.9 KB) contains a space in the filename and duplicates `hero-truck-1.webp` (172.9 KB).

### SEO & Public Web Quality
- **Stale & Incomplete `sitemap.xml`:** `frontend/public/sitemap.xml` contains **67** URLs dated `2026-09-21`. `frontend/scripts/generate-sitemap.cjs` only parses `routeRegistry.ts` and `blogData.ts`, missing all routes in `additionalRoutes.ts` and `extendedCorridorRoutes.ts` (codebase has **130** route slugs total), `/about`, and `/requirment-request`.
- **`robots.txt` Gaps (`frontend/public/robots.txt`):** Disallows `/admin/` and `/admin/*`, but not `/admin` (exact path without trailing slash), `/dashboard`, or `/login`. Also `App.tsx` catches any unknown single-segment path (`/:slug`) in `RouteTemplatePage`, which renders `NotFoundPage` client-side with HTTP `200 OK` (soft 404 on SPA static hosting).
- **Duplicate/Conflicting SEO Hooks:** Both `useMetaSEO.ts` and `usePageSEO.ts` exist, with `usePageSEO.ts` branding `"Shree Krishna Group Transportation"` while `index.html` and `useMetaSEO.ts` brand `"Shree Krishna Transport Network"`.

---

## 9. Accessibility Report (WCAG 2.2 AA)

1. **Missing Visible Focus Indicators (WCAG 2.4.7):** `focus:outline-none` appears **31 times** across `frontend/src/**/*.tsx` (including `Header.tsx`, `TwoPathSplit.tsx`, `AboutUs.tsx`, `HomeCTA.tsx`, `RoutesIndexPage.tsx`, `AdminRoutesPage.tsx`) without consistent `focus-visible:ring-*` replacements.
2. **Unassociated Form Labels (WCAG 1.3.1 / 4.1.2):** `<label>` elements in `LoginPage.tsx`, `AccountDashboardPage.tsx`, `AdminPage.tsx`, `InstantQuoteWidget.tsx`, and `AboutUs.tsx` omit `htmlFor`/`id` bindings.
3. **Modal/Drawer Keyboard Trap Missing (`Header.tsx:282-394`):** Mobile drawer uses `role="dialog" aria-modal="true"`, and supports `Escape`, **but** does not move focus into the drawer on open, does not trap `Tab` inside the drawer while open, and keeps links focusable in the DOM when `aria-hidden="true"` (closed) unless `inert` or conditional rendering is applied (`pointer-events-none` does not block keyboard `Tab`!).
4. **Heading Hierarchy Issues (WCAG 1.3.1):** `HowItWorks.tsx:94` skips from `<h2>` to `<h4>`; `HomeCTA.tsx:78,90` skips from `<h2>` to `<h4>`; `Header.tsx` mobile menu renders hidden/offscreen interactive links.
5. **Contrast & Background Images (WCAG 1.4.3 / 1.1.1):** Muted text classes (`text-neutral-400`, `text-neutral-500`, `text-[#6b786d]`, `text-[#cbe8d5]`) on `#ECE6DD` / `#FAF7F2` / `#0B3A66` risk falling below 4.5:1 contrast for small (`10px–11px`) uppercase labels. `WhyChooseUsVisual.tsx` uses CSS `backgroundImage` without `role="img"` / `aria-label`.
6. **Reduced Motion (Positive):** `index.css:350-362` includes `@media (prefers-reduced-motion: reduce)` and `App.tsx:94` sets `<MotionConfig reducedMotion="user">`.

---

## 10. Functional Testing & Dependency Vulnerability Report

### Executed Checks Summary
| Check | Scope | Result | Notes |
|---|---|---|---|
| `npm run lint --workspace=frontend` | 72 files (`oxlint`) | **Passed with 1 warning** | `AuthContext.tsx:299` `only-export-components` |
| `npm run build --workspace=frontend` | `tsc -b && vite build` | **Passed** | Built 2,324 modules in 2.36s |
| `npm run lint --workspace=backend` | `oxlint` | **FAILED (Exit 1)** | `'oxlint' is not recognized` |
| `npm run build --workspace=backend` | `tsc` | **Passed** | Emitted `backend/dist/` |
| Live API `GET /api/health` | Port 5000 | **Passed (200)** | Confirmed security headers present |
| Live API `GET /api/account/me` | Port 5000 | **FAILED (503)** | Proved `supabaseAdmin === null` |
| Live API `POST /api/bookings` (no bot fields) | Port 5000 | **BYPASSED (201)** | Proved `botCheck` bypass & no DB write |
| Live API `GET /api/health` (evil Origin) | Port 5000 | **500 + Stack Trace** | Proved CORS error leaks dev stack |
| Live Browser UI/Responsive/A11y | Chrome DevTools MCP | **NOT TESTED** | Chrome remote debugging unavailable |
| Controlled Load Testing (k6) | 10–250 VUs | **NOT TESTED** | Backend DB broken (`supabaseAdmin=null`) |

### Dependency Vulnerabilities (`npm audit`)
- **Backend (`npm audit --prefix backend` — 3 vulnerabilities: 1 Critical, 1 High, 1 Moderate):**
  - `proxy-addr` (`1.1.0 - 2.0.7`, **Critical**): IP spoofing via IPv4-mapped IPv6 trust subnet (`GHSA-jqcg-44mw-7w3h`).
  - `body-parser` (`<1.20.9`, **High**): DoS via trailing bytes after compressed request body (`GHSA-27r3-jxmh-p828`).
  - `qs` (`2.2.5 - 6.16.0`, **Moderate**): DoS / array-limit bypass (`GHSA-x5fp-wj9c-mxmx`, `GHSA-4mjr-xmp4-gh2g`, `GHSA-6pq8-jhm2-2vcw`).
- **Frontend (`npm audit --prefix frontend` — 4 vulnerabilities: 3 High, 1 Moderate):**
  - `react-router` / `react-router-dom` (`7.0.0 - 7.18.4`, **High**): SSR DoS (`GHSA-2rq8-3rm6-2w8f`), Prototype Pollution (`GHSA-qhgm-jj2j-75wj`), XSS (`GHSA-mjj8-rxh9-q8f5`).
  - `vite` (`8.2.0 - 8.2.2`, **High**): Dev server arbitrary command/file exposure (`GHSA-698v-4r3x-3vcv`, `GHSA-9jrq-w75r-8gcw`, `GHSA-vfpm-58rq-9qcg`, etc.).
  - `source-map-js` (`1.0.0 - 1.2.1`, **High**): Event-loop DoS (`GHSA-68fv-2mgg-jv7q`).
- **Root (`npm audit` — 8 vulnerabilities: 5 High, 3 Moderate):** Includes the above plus `sharp <0.35.5` (**High**, `GHSA-wq5f-xc86-pv6w`) and `ip-address <=10.7.3` (**Moderate**, `GHSA-rxp7-6hxx-x8q5`).

---

## 11. Complete Issue Register

| Issue ID | Category | Issue | Location | Severity | Evidence | Impact | Reproduction | Recommendation | Verification |
|---|---|---|---|---|---|---|---|---|---|
| **AUD-001** | Backend / Auth | ESM import order initializes `supabaseAdmin` as `null` | `backend/src/server.ts:5-11`, `backend/src/lib/supabase.ts:3-15` | **Critical** | `GET /api/account/me` returned HTTP `503` even with `SUPABASE_*` keys present in `backend/.env` | All `/api/account/*` & admin APIs fail with `503`; bookings/drivers/enquiries never persist to PostgreSQL | Start `node backend/dist/server.js`; call `GET /api/account/me` | Replace `dotenv.config()` with `import 'dotenv/config'` as line 1 of `server.ts`, or lazy-init `getSupabaseAdmin()` | Call `GET /api/account/me` -> returns `401` (not `503`); `POST /api/bookings` inserts DB row |
| **AUD-002** | Database / AuthZ | Drivers can self-verify their own vehicles via RLS | `supabase/schema.sql:272-273` | **High** | `Drivers can update own vehicles` has no column guard on `verification_status` or `reference_id` | Any signed-in driver can call Supabase PostgREST directly to set `verification_status = 'verified'` | Authenticate as driver; send Supabase `update({ verification_status: 'verified' })` on own row | Add `BEFORE UPDATE` trigger on `driver_vehicles` blocking non-admin/non-service changes to `verification_status`, `reference_id`, `user_id` | Verify driver PostgREST update of `verification_status` throws permission error while `is_available`/docs succeed |
| **AUD-003** | Security / Anti-Bot | Fail-open Turnstile & bypassable timing check | `backend/src/middleware/botCheck.ts:29-32,81-95`, `backend/.env` | **High** | `POST /api/bookings` with no `_formStartedAt`, `_hp_website`, or `turnstileToken` returned `201 Created` | Automated bots can flood bookings/drivers/enquiries endpoints | `POST /api/bookings` with `{name, phone, pickup, drop}` only | Require `_formStartedAt` when `botCheck` runs; fail closed when `NODE_ENV=production` and `TURNSTILE_SECRET_KEY` is missing; configure Turnstile keys | Send `POST /api/bookings` without `_formStartedAt` -> returns `400`; in prod without Turnstile -> `403`/`503` |
| **AUD-004** | Database / Security | Anonymous direct PostgREST inserts bypass backend | `supabase/schema.sql:259-260,269-270,279-280` | **High** | RLS `INSERT` policies apply to `PUBLIC` (`anon`) with `user_id is null` | Attackers can spam database directly using public `VITE_SUPABASE_ANON_KEY`, bypassing Turnstile & rate limits | Call Supabase REST `/rest/v1/bookings` with anon key | Restrict direct `INSERT` to `authenticated` (`auth.uid() = user_id`) or route all public inserts through the Express API (`service_role`) | Verify `anon` direct `POST /rest/v1/bookings` returns `401/403` RLS violation |
| **AUD-005** | Deployment / Infra | Backend not deployed in `vercel.json` & local URL in `.env` | `vercel.json`, `frontend/.env` | **High** | `vercel.json` only builds `frontend/dist` and rewrites `/(.*) -> /index.html`; `frontend/.env` has `VITE_API_URL=http://localhost:5000` | Production Vercel site either tries calling `localhost:5000` or falls back to broken client-only flows | Inspect `vercel.json` and `frontend/.env` | Deploy `backend/` (Vercel Serverless `/api` or dedicated Node host), set production `VITE_API_URL` and update `vercel.json` CSP `connect-src` | Verify `/api/health` responds `200` in staging/prod and `/dashboard` & `/admin` load via API |
| **AUD-006** | Frontend / Auth | Client fallback calls revoked `claim_guest_records` RPC | `frontend/src/lib/AuthContext.tsx:110-115`, `supabase/schema.sql:216-217` | **High** | `schema.sql` revokes `claim_guest_records` from `anon`/`authenticated`; `AuthContext` calls it directly when API fails | Past guest bookings/vehicles fail to link when backend API is unreachable | Sign in with `API_BASE_URL` unset; observe `rpc/claim_guest_records` 403/401 network failure | Remove direct `supabase.rpc('claim_guest_records')` fallback or expose via Edge Function / fixed backend `/api/account/me` | Sign in after guest booking -> `bookingsClaimed > 0` without RPC errors |
| **AUD-007** | Security / CSP | `vercel.json` CSP blocks Google Maps iframe on `/contact` | `vercel.json:39`, `frontend/src/pages/ContactPage.tsx:231` | **High** | `frame-src https://challenges.cloudflare.com;` omits `https://maps.google.com` | Embedded office map on `/contact` is blocked in production Vercel deployment | Deploy/serve with `vercel.json` headers and open `/contact` | Add `https://maps.google.com https://www.google.com` to `frame-src` (and `https://*.google-analytics.com https://*.analytics.google.com` to `connect-src`) | Load `/contact` with CSP active -> map iframe loads without CSP console errors |
| **AUD-008** | Security / Secrets | Dead admin route with hardcoded password `'sktadmin2026'` | `frontend/src/pages/AdminRoutesPage.tsx:50` | **High** | Hardcoded fallback string `'sktadmin2026'` and client `sessionStorage` auth check | Client-side auth bypass / credential exposure if ever routed or imported | Inspect `AdminRoutesPage.tsx:48-58` | Delete `AdminRoutesPage.tsx` (since `/admin` uses Supabase RBAC) or migrate route editing to `/admin` backed by `requireRole('admin')` | Confirm file removed and `sktadmin` absent from codebase and bundle |
| **AUD-009** | Dependencies | Critical & High CVEs in backend, frontend, and root packages | `backend/package-lock.json`, `frontend/package-lock.json`, `package-lock.json` | **High** | `npm audit` found `proxy-addr` (Critical), `body-parser`, `react-router`, `vite`, `source-map-js`, `sharp` (High) | Potential IP spoofing in rate-limiter (`proxy-addr`), DoS, and XSS/prototype pollution in dependencies | Run `npm audit` in root, `backend/`, and `frontend/` | Upgrade `express`/`proxy-addr`/`body-parser`, `react-router-dom`, `vite`, and `sharp` via `npm update` / `npm audit fix` | Re-run `npm audit` across all 3 directories -> 0 Critical/High |
| **AUD-010** | Functional / Data | Forms ignore DB sync failure & show false confirmation | `BookingForm.tsx:324-362`, `DriverForm.tsx:163-192`, `EnquiryForm.tsx:115-142`, `RouteTemplatePage.tsx:90-102` | **High** | `syncResult.ok` is never checked; `RouteTemplatePage` sets `success` even in `catch` | Users receive fake Booking/Driver Reference IDs when backend/DB fails | Stop backend or return 500; submit `BookingForm` -> success card still renders | Surface error state/toast if both DB sync and email dispatch fail; clearly separate DB confirmation from WhatsApp fallback | Simulate 500 on `/api/bookings` -> UI displays error and does not show fake confirmation |
| **AUD-011** | Functional / Data | `RouteTemplatePage` & `QuickRequirementPage` never persist leads | `RouteTemplatePage.tsx:91`, `QuickRequirementPage.tsx:132` | **High** | Neither page calls `saveBookingToAccount` or `saveEnquiryToAccount` | Leads from all 130 route pages and `/requirment-request` are missing from `/dashboard` and `/admin` | Submit quote on `/jaipur-to-delhi-transport` -> check Supabase `bookings` table (0 rows) | Wire both pages to `saveBookingToAccount` (or `/api/bookings`) with `botSignals` | Submit quote on `/jaipur-to-delhi-transport` -> row appears in `/admin` Bookings tab |
| **AUD-012** | Security / Anti-Spam | Hardcoded EmailJS keys & exposed personal email in client | `frontend/src/lib/whatsapp.ts:12-14`, `constants.ts:6` | **Medium** | Fallback EmailJS IDs/key in JS bundle + unauthenticated `FormSubmit.co` calls to personal Gmail | Anyone can replay EmailJS/FormSubmit calls to exhaust quota or spam owner's Gmail | Inspect `whatsapp.ts:11-159` | Move email/WhatsApp dispatch server-side inside `booking/driver/enquiry` controllers behind `botCheck` + rate limiting | Verify EmailJS/Web3Forms keys are absent from client JS bundle |
| **AUD-013** | Backend / API | `GET /api/routes/:slug` exposes draft routes publicly | `backend/src/routes/routes.routes.ts:14`, `routes.controller.ts:63-102` | **Medium** | `getRouteBySlug` does not check `status === 'published'` or admin role | Draft/unpublished corridor pages and pricing can be read anonymously | Request `GET /api/routes/<draft-slug>` without auth | Add `optionalAuth` and filter `r.status === 'published'` unless `req.user?.role === 'admin'` | Request draft slug anonymously -> returns `404` |
| **AUD-014** | Backend / Storage | `routes.controller.ts` uses sync `fs`, swallows errors & allows mass assignment | `backend/src/controllers/routes.controller.ts:11-35,104-138` | **Medium** | `fs.readFileSync`/`writeFileSync` per request; `saveRoutesToFile` catches errors silently; spreads `...req.body`; `PUT /:slug` ignores `:slug` | Event-loop blocking, concurrent write data loss, silent save failures, and `routes.json` (53) out of sync with frontend (130) | Concurrent `PUT /api/routes/:slug` or read-only filesystem | Migrate routes to a Supabase `routes` table (or validate fields with allowlist and async atomic writes) | Concurrent updates preserve both edits; invalid fields rejected with `422` |
| **AUD-015** | Backend / Validation | Missing validation & length caps; `dlNumber` mismatch | `backend/src/middleware/validateInput.ts`, `booking.controller.ts`, `driver.controller.ts` | **Medium** | No max length on strings; `email`/`gstNumber` unchecked in booking; `vehicleNumber` unchecked by RC regex; `dlNumber` optional vs `NOT NULL` | Oversized payloads/garbage data stored in DB; `estimatedPrice` trusted from client | `POST /api/bookings` with 1MB `comments` string and fake `estimatedPrice` | Add strict schema validation (e.g., `zod`) with max lengths, GSTIN/email/RC/DL checks, and server-side price estimation | Send oversized/invalid fields -> `422` error |
| **AUD-016** | Backend / Error | CORS rejection returns `500` with dev stack trace | `backend/src/server.ts:43`, `errorHandler.ts:13-24`, `backend/.env` | **Medium** | Live test with `Origin: https://evil.example.com` returned `500` + Windows file path stack trace | Internal path disclosure and misleading `500` alerts for normal CORS blocks | Send request with disallowed `Origin` header | Create `AppError` with `statusCode: 403` for CORS rejection; set `NODE_ENV=production` in prod | Disallowed `Origin` returns `403` with no `stack` field |
| **AUD-017** | Backend / Pagination | Hard `limit(100)` without pagination & raw DB error leakage | `backend/src/routes/account.routes.ts:146,154,175,183,204,212` | **Medium** | Queries capped at 100 rows with no `page`/`limit`; returns `error.message` directly | Admin cannot view >100 bookings/vehicles/enquiries; DB errors leak schema details | Create >100 bookings; inspect `/api/account/bookings` | Implement cursor/offset pagination (`limit`, `offset`, `total`) and sanitize error responses | Request `?page=2&limit=50` -> returns page 2 & total count |
| **AUD-018** | Backend / Security | Missing rate limits on Turnstile & account routes; 5MB JSON limit | `backend/src/server.ts:50-51,71-86` | **Medium** | Only `/api/bookings`, `/drivers`, `/enquiries` have `formLimiter`; `express.json` accepts `5mb` | Memory pressure from 5MB JSON payloads; brute-force/abuse of Turnstile or account endpoints | Send 4MB JSON payload or rapid requests to `/api/security/verify-turnstile` | Lower `express.json` limit to `100kb` and add rate limiting to `/api/security/*` and `/api/account/*` | 200KB payload rejected with `413`; rapid Turnstile calls return `429` |
| **AUD-019** | UX / Functional | `BookingForm` drops `?from=`, `?to=`, `?vehicle=` params & hardcodes `'truck-14ft'` | `frontend/src/components/BookingForm.tsx:125-161,206`, `AboutUs.tsx:172` | **Medium** | `BookingForm` never reads `from`/`to`/`vehicle` from `searchParams`; `liveEstimate` always passes `'truck-14ft'` | Homepage "Quick Route Dispatch" loses user's cities; live price never changes for 32ft/trailer trucks | Click "Get Quote" on homepage `AboutUs` card -> `/book-truck` opens with blank Pickup/Drop | Initialize `pickup`, `drop`, `truck` from `searchParams` and map selected `truck` to `VEHICLE_OPTIONS` id in `liveEstimate` | Navigate to `/book-truck?from=Jaipur&to=Delhi` -> fields pre-populate and price updates on truck change |
| **AUD-020** | UX / Auth | Missing Forgot Password flow & `LoginPage` OTP resend | `frontend/src/pages/LoginPage.tsx` | **Medium** | No `resetPasswordForEmail` UI, no password toggle, no OTP resend/timer | Users who forget email passwords are locked out of their accounts | Visit `/login` -> inspect Email & Mobile OTP tabs | Add Forgot Password modal/flow (`resetPasswordForEmail` + `/reset-password` route), password toggle, and 30s OTP resend | Click "Forgot Password", enter email -> reset email sent |
| **AUD-021** | UX / Security | `QuickRequirementPage` trusts `?ref=` param & URL typo | `frontend/src/pages/QuickRequirementPage.tsx:114`, `App.tsx:62` | **Medium** | `searchParams.get('ref')` used directly as Reference ID; canonical URL is `/requirment-request` | Spoofed reference IDs in dispatch emails; misspelled canonical URL | Visit `/requirment-request?ref=FAKE-999` | Always generate server/client `SKT-REQ-*` ID ignoring arbitrary `ref` query param; make `/requirement-request` canonical | Visit with `?ref=FAKE` -> generated ID ignores query param |
| **AUD-022** | Privacy / Legal | `PrivacyPage` contradicts Supabase DB, KYC uploads & analytics | `frontend/src/pages/PrivacyPage.tsx:40,61,76` | **Medium** | Claims *"We do not maintain an publicly exposed online database"* (Aug 2025); omits Supabase Auth/DB/Storage, GA4, Vercel Analytics, EmailJS, Turnstile | Legal/privacy non-compliance (DPDP Act / IT Rules) regarding DL/RC KYC document storage & third-party processors | Read `/privacy-policy` vs `schema.sql` & `index.html` | Update `PrivacyPage.tsx` to accurately disclose Supabase storage, KYC retention/deletion, analytics, and email relays | Review updated `/privacy-policy` against active integrations |
| **AUD-023** | UI / Visual | Invalid Tailwind class `fill-currentColor` breaks footer social SVGs | `frontend/src/components/Footer.tsx:83,96,109,122,135` | **Medium** | `fill-currentColor` is not a valid Tailwind class (`fill-current` is) | Social media icons render with black fill on `#071F35` dark navy background | Inspect social icon SVGs in `Footer.tsx` | Replace `fill-currentColor` with `fill-current` | Inspect footer icons -> render in `#D9E4EE` / `#FFFFFF` |
| **AUD-024** | Accessibility | 31 `focus:outline-none` removals, unlabeled inputs, drawer focus trap | `Header.tsx`, `LoginPage.tsx`, `AccountDashboardPage.tsx`, `TwoPathSplit.tsx`, `HowItWorks.tsx` | **Medium** | 31 `focus:outline-none` hits; `Header.tsx` closed drawer only uses `pointer-events-none` (keyboard Tab still reaches links); skipped `h2->h4` headings | Keyboard-only and screen-reader users lose focus visibility, hit hidden drawer links, and lack form labels | Tab through `/` at `375px` and `/login`; grep `focus:outline-none` | Replace `focus:outline-none` with `focus-visible:ring-2 focus-visible:ring-[#0B3A66]`; add `inert`/conditional render to closed mobile drawer; add `htmlFor`/`id` to all inputs; fix `h4`->`h3` | Run axe-core / keyboard-only navigation pass -> 0 critical/serious A11y issues |
| **AUD-025** | SEO | `sitemap.xml` stale (67 URLs vs 130 routes); `robots.txt` incomplete | `frontend/public/sitemap.xml`, `frontend/scripts/generate-sitemap.cjs`, `frontend/public/robots.txt` | **Medium** | `sitemap.xml` dated `2026-09-21` has 67 `<loc>` entries; `generate-sitemap.cjs` ignores `additionalRoutes.ts` and `extendedCorridorRoutes.ts` | 60+ corridor pages are missing from `sitemap.xml`; `/admin`, `/dashboard`, `/login` can be indexed | Compare `<loc>` count (67) vs route slug count (130) | Update `generate-sitemap.cjs` to parse all 3 route files + `/about` and regenerate; add `Disallow: /admin`, `/dashboard`, `/login` to `robots.txt` | Run `node frontend/scripts/generate-sitemap.cjs` -> URL count matches published routes + static pages |
| **AUD-026** | Performance | 4.9 MB of unoptimized/redundant images on disk & homepage | `frontend/public/images/` (`homefinalmobile.png` 2.47MB, `*.jpg` 2.46MB) | **Medium** | `homefinalmobile.png` (2,474.9 KB) unused; 3 homepage JPEGs total 2,461.7 KB | Slow LCP/bandwith waste on mobile networks | Inspect `frontend/public/images` sizes | Delete unused `homefinalmobile.png` and duplicate `new home.webp`; convert `team_logistics.jpg`, `warehouse_delivery.jpg`, `smart_tracking.jpg` to compressed `.webp` | Total `public/images/` size reduced >60%; `WhyChooseUsVisual` loads WebP |
| **AUD-027** | DevOps / Tooling | Backend `npm run lint` fails (`oxlint` missing) | `backend/package.json:10` | **Low** | Running `npm run lint --workspace=backend` exited with code 1 (`'oxlint' is not recognized`) | CI or developer lint checks fail on backend | Run `npm run lint --workspace=backend` | Install `oxlint` in root or `backend/devDependencies` | `npm run lint --workspace=backend` exits `0` |
| **AUD-028** | Code Quality / Cleanup | 11 dead-code files, unused deps (`leaflet`, `@supabase/ssr`), dead dashboard tab | `frontend/src/components/*`, `AccountDashboardPage.tsx:51,601-638`, `package.json`, `VisualBreak.tsx` | **Low** | 11 unreferenced TSX files; `VisualBreak.tsx` references missing `/images/break-trucks.webp`; `leaflet` in `package.json` & `vite.config.ts`; `AccountDashboardPage` dead `'admin'` tab | Increased maintenance burden, misleading `vite.config.ts` manualChunks, dead code confusion | Run recursive import scan + check `AccountDashboardPage.tsx` | Remove unused components, `leaflet`, `@types/leaflet`, `@supabase/ssr`, and dead `'admin'` tab in `AccountDashboardPage` | `npm run build` & `npm run lint` pass cleanly with zero dead references |
| **AUD-029** | Database / Perf | Phone index unusable by `regexp_replace` & missing `auth.users` update sync | `supabase/schema.sql:48,75,93,145` | **Low** | `claim_guest_records` uses `right(regexp_replace(phone, '\D', '', 'g'), 10)`, bypassing `idx_bookings_phone`; `enquiries` has no phone index; `handle_new_user` ignores updates | Sequential table scans during guest record claiming at scale; phone linked post-signup not synced to `profiles` | Inspect `schema.sql` lines 47-195 | Add functional index on normalized 10-digit phone for `bookings`, `driver_vehicles`, `enquiries`; add `AFTER UPDATE` trigger on `auth.users` | `EXPLAIN` on `claim_guest_records` shows index scan |
| **AUD-030** | Storage / UX | KYC doc replacement leaves orphaned files & drivers can't preview docs | `frontend/src/pages/AccountDashboardPage.tsx:159-209` | **Low** | Changing `.jpg` to `.pdf` uploads a new path without deleting old extension; no signed-URL preview button for driver | Orphaned files consume storage quota; drivers cannot verify what they uploaded | Upload `.jpg` then replace with `.pdf` in `/dashboard` | Use extension-agnostic path or delete previous object via backend API; add signed-URL preview button on driver dashboard | Replace `.jpg` with `.pdf` -> old object removed; driver can preview doc |
| **AUD-031** | UX / UI | Native `alert()` on `RouteTemplatePage` & toast/FAB overlap | `RouteTemplatePage.tsx:62,68`, `FloatingQuickEnquiry.tsx`, `ToastProvider.tsx` | **Low** | Both `ToastProvider` and `FloatingQuickEnquiry` fixed at `bottom-4 right-4` | Toasts obscure FAB; `alert()` breaks visual design consistency | Trigger validation on `/jaipur-to-delhi-transport` | Replace `alert()` with `useToast()`; position toasts `top-20 right-4` or offset above FAB | Trigger validation -> styled toast appears cleanly without covering FAB |
| **AUD-032** | Architectural / Brand | Inconsistent naming, emails, and ref prefixes across layers | `constants.ts`, `usePageSEO.ts`, `booking.controller.ts`, `schema.sql` | **Informational** | `"Shree Krishna Transport Network"` vs `"Shree Krishna Group Transportation"`; 3 different admin/contact emails; `SKT-*` vs `SKG-*` prefixes | Brand and operational confusion in emails, schemas, and customer support | Compare `constants.ts`, `usePageSEO.ts`, `backend/.env.example`, `schema.sql` | Standardize brand name, official support email, and `SKT-*` reference ID format across frontend, backend, and SEO schemas | Consistent brand, email, and ID format verified across all pages |

---

## 12. Risk Assessment Matrix

| Likelihood \ Impact | Critical | High | Medium | Low |
|---|---|---|---|---|
| **Almost Certain** | **AUD-001** (Backend Supabase always `null` on start) | **AUD-003** (Bot check bypassed), **AUD-005** (Vercel missing backend), **AUD-006** (Revoked RPC fallback), **AUD-007** (CSP blocks map), **AUD-010** (False success UI), **AUD-011** (Route/Quick forms not saved) | **AUD-019** (Query params dropped & fixed 14ft rate), **AUD-023** (Broken footer SVG fill), **AUD-025** (Incomplete sitemap), **AUD-026** (4.9 MB unoptimized images) | **AUD-027** (Backend lint broken), **AUD-028** (Dead code/unused deps), **AUD-031** (`alert()` & toast overlap) |
| **Likely** | — | **AUD-002** (Driver self-verification via RLS), **AUD-004** (Anon direct DB inserts), **AUD-009** (Critical/High npm CVEs) | **AUD-012** (Client EmailJS abuse), **AUD-013** (Draft route leak), **AUD-016** (CORS 500 + stack leak), **AUD-017** (100-row cap, no pagination), **AUD-020** (No password reset), **AUD-022** (Inaccurate Privacy Policy), **AUD-024** (A11y focus/labels/drawer) | **AUD-029** (Unindexed phone regex), **AUD-030** (Orphaned KYC files) |
| **Possible** | — | **AUD-008** (Hardcoded password in dead `AdminRoutesPage`) | **AUD-014** (File-based `routes.json` races), **AUD-015** (Missing input bounds), **AUD-018** (5MB body limit / missing rate limits), **AUD-021** (Spoofable `?ref=`) | **AUD-032** (Brand/ID inconsistencies) |

---

## 13. Prioritized Remediation Roadmap

### P0 – Immediate (Blockers to Production Launch)
1. **Fix Backend ESM Env Loading (`AUD-001`)**
   - *Action:* Load `import 'dotenv/config'` as the very first import in `backend/src/server.ts` (before `./routes/index.js`) and fail-fast on startup in production if `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing.
   - *Complexity:* Low | *Effort:* 0.5 hr | *Dependencies:* None | *Risk:* Very Low.
   - *Verification:* Start `node backend/dist/server.js`, verify `/api/account/me` returns `401` (not `503`) and `POST /api/bookings` persists a row in Supabase.
2. **Harden Supabase RLS & Trigger Guards (`AUD-002`, `AUD-004`, `AUD-006`)**
   - *Action:* Add a `BEFORE UPDATE` trigger on `driver_vehicles` preventing non-admins from changing `verification_status`, `reference_id`, or `user_id`; remove `anon` direct `INSERT` permissions on `bookings`, `driver_vehicles`, and `enquiries` (route guest submissions strictly through the Express backend); remove the broken client-side `supabase.rpc('claim_guest_records')` call in `AuthContext.tsx`.
   - *Complexity:* Medium | *Effort:* 2–3 hrs | *Dependencies:* `AUD-001`, `AUD-005` | *Risk:* Medium (ensure guest forms have live backend API before revoking anon PostgREST insert).
   - *Verification:* Test direct PostgREST `INSERT` as `anon` (must fail `401/403`) and `UPDATE verification_status` as `driver` (must fail); test guest booking via Express API succeeds.
3. **Enforce Fail-Closed Anti-Bot Protection (`AUD-003`)**
   - *Action:* Configure real Cloudflare Turnstile site/secret keys in environments; make `_formStartedAt` mandatory on `botCheck` routes; fail closed when `NODE_ENV=production` and `TURNSTILE_SECRET_KEY` is unset.
   - *Complexity:* Low | *Effort:* 1 hr | *Dependencies:* Cloudflare Turnstile keys | *Risk:* Low.
   - *Verification:* Submit `POST /api/bookings` without `_formStartedAt` or `turnstileToken` -> rejected with `400`/`403`.
4. **Deploy Backend & Fix Vercel Configuration (`AUD-005`, `AUD-007`)**
   - *Action:* Deploy `backend/` (either as Vercel Serverless Functions under `/api/*` or dedicated HTTPS Node service), set production `VITE_API_URL`, add backend domain + `https://*.google-analytics.com` + `https://*.analytics.google.com` to `connect-src`, and add `https://maps.google.com https://www.google.com` to `frame-src` in `vercel.json`. Set `NODE_ENV=production` on backend.
   - *Complexity:* Medium | *Effort:* 3–4 hrs | *Dependencies:* Hosting choice | *Risk:* Medium.
   - *Verification:* Confirm `/api/health`, `/contact` Google Map iframe, and `/dashboard` API calls succeed on deployed preview URL with zero CSP console errors.
5. **Remove Dead Hardcoded-Password Page & Upgrade Vulnerable Packages (`AUD-008`, `AUD-009`)**
   - *Action:* Delete `frontend/src/pages/AdminRoutesPage.tsx`, run `npm audit fix` / upgrade `express` (`proxy-addr`, `body-parser`), `react-router-dom`, `vite`, and `sharp`.
   - *Complexity:* Low–Medium | *Effort:* 1–2 hrs | *Dependencies:* Regression test after router/vite bump | *Risk:* Low–Medium.
   - *Verification:* `npm audit` shows 0 Critical/High; `npm run build` succeeds across both workspaces.

### P1 – High Priority (Security, Data Integrity & Core User Flows)
6. **Fix Form Error Handling & Connect Missing Lead Flows (`AUD-010`, `AUD-011`, `AUD-021`)**
   - *Action:* Check `syncResult.ok` in `BookingForm`, `DriverForm`, `EnquiryForm`, and show real errors on failure; connect `RouteTemplatePage` and `QuickRequirementPage` to `saveBookingToAccount`; ignore untrusted `?ref=` query param; rename canonical `/requirment-request` to `/requirement-request` (keep `/requirment-request` as redirect).
   - *Complexity:* Medium | *Effort:* 3 hrs | *Dependencies:* `AUD-001`, `AUD-005` | *Risk:* Low.
   - *Verification:* Submit each form with backend stopped -> user sees error; submit with backend up -> record appears in `/admin`.
7. **Fix Backend Validation, CORS Status, Pagination, Rate Limits & Draft Route Leak (`AUD-013`, `AUD-015`, `AUD-016`, `AUD-017`, `AUD-018`)**
   - *Action:* Add `optionalAuth` + `status === 'published'` filter to `GET /api/routes/:slug`; add schema validation (`zod`) with string length caps and Indian RC/DL/GSTIN checks; return `403` for CORS errors; add pagination to `/api/account/*` endpoints; reduce JSON body limit to `100kb`; add rate limits to `/api/security/*` and `/api/account/*`; sanitize DB error messages.
   - *Complexity:* Medium | *Effort:* 4–5 hrs | *Dependencies:* None | *Risk:* Low.
   - *Verification:* Unit/integration test every endpoint for `403` CORS, `404` draft route, `413` large payload, `422` invalid input, and paginated responses.
8. **Move Email/WhatsApp Dispatch Server-Side & Migrate `routes.json` to DB (`AUD-012`, `AUD-014`)**
   - *Action:* Move email notifications (via server-side SMTP/Resend/EmailJS REST with private key) into backend controllers so client forms cannot abuse email quotas; move route CRUD from `backend/data/routes.json` to a Supabase `routes` table (syncing all 130 routes).
   - *Complexity:* High | *Effort:* 6–8 hrs | *Dependencies:* `AUD-001` | *Risk:* Medium.
   - *Verification:* Client JS bundle contains no EmailJS keys; concurrent route updates persist cleanly in PostgreSQL.

### P2 – Medium Priority (UX, Accessibility, Performance & Compliance)
9. **Fix Booking Pre-Fill, Dynamic Price Calculator & Forgot Password (`AUD-019`, `AUD-020`)**
   - *Action:* Parse `from`, `to`, `vehicle` query params in `BookingForm.tsx` and compute `liveEstimate` using the user's selected vehicle; add Forgot Password (`resetPasswordForEmail`) and OTP resend timer to `LoginPage.tsx`.
   - *Complexity:* Low–Medium | *Effort:* 3 hrs | *Dependencies:* None | *Risk:* Low.
   - *Verification:* End-to-end test homepage Quick Route Dispatch -> `/book-truck` pre-fill and password reset email flow.
10. **Update Privacy Policy & Fix Visual/A11y Issues (`AUD-022`, `AUD-023`, `AUD-024`, `AUD-031`)**
    - *Action:* Rewrite `PrivacyPage.tsx` to reflect Supabase DB/Auth/KYC storage, analytics, and Turnstile; change `fill-currentColor` -> `fill-current` in `Footer.tsx`; replace 31 `focus:outline-none` classes with `focus-visible:ring-*`; associate `<label htmlFor>` on all inputs; manage focus/inert on closed mobile drawer; fix `h2->h4` heading skips; replace `window.alert()` with `useToast()` and reposition toast viewport.
    - *Complexity:* Medium | *Effort:* 4–5 hrs | *Dependencies:* None | *Risk:* Low.
    - *Verification:* Run axe-core + keyboard-only navigation audit across all pages and inspect footer SVG colors.
11. **Optimize Images & Regenerate Sitemap/Robots (`AUD-025`, `AUD-026`)**
    - *Action:* Remove `homefinalmobile.png` and `new home.webp`; convert remaining homepage JPEGs to WebP via `sharp`; update `generate-sitemap.cjs` to include all 130+ routes from all data files and update `robots.txt`.
    - *Complexity:* Low | *Effort:* 1.5 hrs | *Dependencies:* None | *Risk:* Very Low.
    - *Verification:* Check `public/images/` sizes and verify `sitemap.xml` URL count matches published routes.

### P3 – Low Priority (Cleanup, Tooling & Optimization)
12. **Clean Up Dead Code, Fix Backend Lint, Optimize DB Indexes & KYC UX (`AUD-027`, `AUD-028`, `AUD-029`, `AUD-030`, `AUD-032`)**
    - *Action:* Add `oxlint` to backend/root devDependencies; delete 11 unused TSX files and uninstall `leaflet`, `@types/leaflet`, `@supabase/ssr`; add functional normalized-phone indexes and `auth.users` update trigger in `schema.sql`; clean up old KYC files on replacement and add driver preview; unify brand name (`SKT-*`) and contact email constants.
    - *Complexity:* Low–Medium | *Effort:* 3–4 hrs | *Dependencies:* None | *Risk:* Low.
    - *Verification:* `npm run lint` and `npm run build` succeed in both workspaces; zero unused files or mismatched IDs remain.

