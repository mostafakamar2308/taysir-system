# PROJECT_MAP — Academiyati (Quran Academy Management System)

> Living document, verified against the codebase on **Sep 29, 2026**; P0
> authorization/correctness/copy verification updated **Dec 26, 2026**.
> Every feature row in `[FEATURE_MAP]` maps to live code. When you add a
> feature, add a row there *and* to `[OPPORTUNITIES]` if it's not yet built.

> **Companion document:** [`FEATURES.md`](./FEATURES.md) is the code-verified
> **product inventory** — every screen, action, automation, and known bug, with
> file references. This document answers *why we charge for it*; `FEATURES.md`
> answers *what exists and does it work*. **Before making any customer-facing
> claim, check `FEATURES.md` §9** — it lists features that are built but broken
> or unreachable.

---

## [PRODUCT]

**One-liner:** Multi-tenant SaaS that lets online **Quran academies** run their
entire operation — students, groups, sessions, tutor quality, billing, and
WhatsApp-driven communication — from one Arabic RTL web app (PWA).

**Actors (roles / dashboards):**

| Actor | Role | Dashboard prefix | What they care about |
|---|---|---|---|
| SuperAdmin | 0 · Platform owner | `/dashboard/admin/*` | Academy signups (SaaS MRR), tier caps |
| Academy Admin | 1 · The customer | `/dashboard/*` | Everything: students, money in/out, tutor quality, ops |
| Supervisor | 2 · Academy staff | `/dashboard/supervisor/*` | Tutor/class quality, attendance, reports |
| Tutor | 3 · Contractor | `/dashboard/tutor/*` | Own schedule, students, homework, pay, zoom |
| Student | 4 · End user | `/dashboard/student/*` | Classes, homework, grades, recordings, chat |
| Lead | external · prospect | landing → whatsapp | Trial/apply |

---

## [SYSTEM_FLOW]

### Business domain
Multi-tenant academy management. A **SuperAdmin** manages Academies; each
Academy has an **Admin**, **Supervisors**, **Tutors** and **Students**. A
platform **SaaS plan** defines an academy's student/tutor caps (atomic
enforcement remains P0-B; the public offer is Management, Complete, Enterprise,
with White Label removed from public surfaces). Academies use **WhatsApp**
(Evolution API) for messaging/leads and **Zoom** for live sessions. Primary
language Arabic, RTL. No parent login/portal exists; guardian contacts and
monthly guardian reports remain P1-B.

### Financial model (current, Subscription-based — verified)
- **SaaS** — `SaasPlan` (name, Dollar/Egyptian price, `maxStudents`,
  `maxTutors`, `billingPeriod`) is attached to an `Academy` with start/end
  dates. This is the platform's MRR.
- **Products** — `Plan`: academy-level top-up products owned by the academy
  (`sessionCount`, `price`, `billingPeriod`, currency).
- **Billing agreements** — `Subscription` is per `GroupStudent` (one per
  enrollment line). A cycle has `price` (authoritative), `billingCycle`,
  `startDate/endDate/nextBillingDate`, `sessionCount` (fallback to plan),
  `status` (0 active, 1 cancelled, 2 expired, 3 pending). Renewals expire the
  old row and create a new one → pricing history preserved.
- **Income** — `Revenue`: student payments/invoices with `status` (pending/
  paid/failed/refunded), `method` (cash/card/bank/online), `dueDate`,
  `channel`, `invoiceUrl`, optional `planId`/`subscriptionId`. `Student.creditBalance`
  is a monetary float used for top-ups/refunds.
- **Outgo** — `Expense` linked to `CostCenter`, optional `Tutor` +
  `salaryMonth` → salaries tab. Reversal = new expense row, never delete.
- **Per-session pricing is frozen at scheduling** — `Session.tutorRate` from
  group's `tutorHourlyRate` (fallback tutor `baseHourlyRate`/`baseGroupHourlyRate`);
  each `SessionParticipant.price` from group `studentSessionPrice` or the
  membership's `customSessionPrice`. `paymentStatus` tracks payment per
  attendance.

### Session lifecycle
Schedule session → pick group (members = participants) → freeze tutor rate +
per-student prices → conflict check → create `Session` + `SessionParticipant[]`
→ tutor marks attendance + writes `SessionReport` (auto-marks tutor present) →
supervisor reviews separately (never overwritten) → cancel/delete refunds /
trial-promotes → WhatsApp reminders (every 30 min) → report/recording reminders
(nightly).

---

## [FEATURE_MAP]

> Legend — **Who** = actors who use it · **Benefit** = why *they* love it ·
> **Business value** = why *we* charge for it · **Refs** = where it lives.
> Based on a full audit: 59 pages, 38 Prisma models, 34 action files,
> cron/worker/wss/pwa/i18n. Screen-level detail lives in `FEATURES.md`.

### 1 · Platform & go-to-market (SuperAdmin layer)

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| Academy management + SaaS tiers (`SaasPlan`: caps, prices, billing period) | SuperAdmin | One console for all customers | Tier caps force upsells; MRR | `dashboard/admin/academies`, `actions/academy.ts` |
| Public landing + lead capture form | Prospect | Sales-assisted interest path | Defines the funnel | `components/landing/*`, `app/[locale]/page.tsx` |
| Lead scoring (A/B/C by teacher count, C auto-rejected) + instant WhatsApp to lead & academy + email to admin | SuperAdmin/Admin | Deals arrive on WhatsApp pre-qualified | No sales team needed to triage | `actions/lead.ts`, `worker/whatsapp.ts` |
| Platform currencies | SuperAdmin | Works across markets | Multi-country SaaS | `actions/currency.ts` |

### 2 · Academy setup & control

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| WhatsApp connect (Evolution API, QR, status, rate-limited queue) | Admin | Own business channel inside the app | WhatsApp = retention backbone | `settings/whatsapp`, `worker/whatsapp.ts`, `lib/queue/whatsappQueue.ts`, `lib/whatsappRateLimiter.ts` |
| Currency catalog + per-academy FX rates → default currency | Admin | One report currency (EGP) while billing Gulf customers (SAR/USD) | Replaces the FX spreadsheet | `settings/currencies`, `actions/currency.ts` |
| Permission toggles (tutors create sessions? edit session time?) + default currency | Admin | "Your rules, your way" | Controls tutor over-leverage | `actions/academySettings.ts` |

### 3 · Student lifecycle (the heart)

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| Add student w/ **username login, no email needed**, live availability check | Admin | Lock in a lead with zero friction | Fewer lost trials at capture | `addStudentDialog.tsx`, `createStudent`, `checkUsername` |
| Pipeline `lead→trial→subscribed→churned/paused` + status history + notes | Admin | Student list works like a CRM | Churn/pause visible → revenue clarity | `actions/student.ts`, `studentProfile/*` |
| Bulk actions (status change / tutor assign / notes) | Admin | 200 students in minutes | Saves the owner hours every month | `bulk*Dialog` + `actions/student.ts` |
| Tutor assignment = private group + direct chat room (swap closes old room) | Admin/Tutor/Student | 1:1 as a first-class product line | Premium tier without extra logic | `assignTutor`, `actions/groups.ts` |
| Billing date override per student | Admin | Aligns invoices to real paydays | Better collections | `actions/student.ts` |

### 4 · Teaching operations (groups + sessions)

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| Groups + membership with auto-created enrollment `Subscription` + price override + group chat | Admin | Class roster + billing in one place | Group = the billing unit | `groups/**`, `actions/groups.ts` |
| Weekly calendar scheduling, group/private mode, **conflict detection**, trial flags, frozen pricing | Admin/Tutor | Predictable timetable, no double-booking | Data for KPIs & pay | `sessions/**`, `actions/sessions.ts` |
| Session Zoom link + **recording link** per session (admin oversight, nightly reminder) | Admin/Tutor/Student | Students review past lessons | Retention + content value | `lib/groups.ts`, `groupSessionsTable.tsx`, cron |
| Attendance (tutor marks, supervisor reviews) | Tutor/Supervisor/Admin | Both sides accountable | Quality + pay data | `lib/session.ts` |
| **Time-extension requests** (tutor asks up to +240 min, admin approves) | Tutor/Admin | Fair handling of overtime | Overtime becomes billable/countable | `timeExtensionRequests/**` |

### 5 · Quality & supervision

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| Tutor auto-attendance vs **supervisor review that is never overwritten** | Supervisor/Admin | Trustworthy conduct record | Quality control = the "why us" story | `tutorAttendance`, `supervisor/*` |
| Per-session reports (rating 1–5 + outcomes/strengths/weaknesses/next goals) | Tutor/Admin | Structure for every lesson | Reusable training data | `sessionReports.ts`, `SessionDetailPanel` |
| Weekly progress reports (+ optional PDF), notified via push + WhatsApp | Tutor/Student/Admin | Student progress is documented | Proof of value → renewals | `studentReports/**` |
| Homework: assignment + file, student solution, grading + feedback, notify on both | Tutor/Student | Full homework loop in-app | Less churn from "no follow-up" | `assignments.ts`, `homeworkSolution.ts` |

### 6 · Money (Finance)

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| Revenue invoices + payment status (pending/paid/failed/refunded), method, channel, invoice URL, **weekly WhatsApp summary** | Admin | Cash flow at a glance, on phone | Collections clarity | `finances/revenuesTab`, `actions/finances.ts` |
| Expenses + cost centers (rent/marketing/tools), pending/paid | Admin | True profit picture | The metric SaaS sells on | `finances/expensesTab` |
| **Tutor salaries** — expected vs paid, per month, reversals keep audit trail | Admin | Contractors paid on time | Lower contractor churn; auditors happy | `finances` salaries tab, `payTutor` |
| **Payments engine**: mark paid, monthly student invoice view, allocation across targets, `payStudentMonthly` | Admin | Concrete collection workflow | Directly improves cash in | `actions/finances.ts` |
| KPI suite — LTV, ARPS, quarterly LTGP/ARPPU/CAC/churn, cohort retention, per-plan/per-tutor/per-method revenue, profit per tutor, cost/session | Admin | Sees *which* tutors lose money, *which* plans work | The demo that sells the subscription | `analytics/**`, `actions/finances.ts` get*KPIs |

### 7 · Communication & retention automation

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| Real-time chat: tutor↔student + group, read/delivery, edits ≤15 min, online presence | Tutor/Student/Admin | Everything stays in-app | Keeps owner-tutor-student relationships captive | `components/dashboard/chat/**`, `server.ts` + `wss/handlers/{connection,messages}.ts` |
| Web push notifications (PWA, installable, AR/EN, RTL) — opt-in from settings, offline chat fallback, localized, runtime VAPID config | all | Miss nothing while away | Engagement → retention | `lib/notifications.ts`, `lib/push-config.ts`, `hooks/use-push-notifications.tsx`, `public/sw.js`, `app/manifest.ts`, `app/api/push/**` |
| WhatsApp: manual (individual/all, bulk by status), lead templates, **session reminders (30 min), report reminder (8 pm), recording reminder (10 pm), weekly financial summary** | Admin/Tutor/Student | Automated outreach without effort | The #1 reason academies stay subscribed | `lib/cronJobs.ts`, `worker/whatsapp.ts`, `wss` |
| **8 on-demand bulk-reminder audiences** on the admin command dashboard: at-risk, late payment, near plan-end, missing attendance (→tutors), absent today, missing reports (→tutors), absent students, missing recordings (→tutors) | Admin | A chase list, not a dashboard — every card ends in a WhatsApp button | Strongest single demo asset; turns "reporting" into "here is who to call today" | `components/dashboard/overview/viewer.tsx`, `SendBulkMessagesDialog` |
| **WhatsApp delivery log** — per-message status (pending/sent/delivered/read/failed) with timestamps, filterable and paginated | Admin/SuperAdmin | Proves the message actually arrived | Read receipts are the proof that automation works | `dashboard/wa-messages`, `actions/whatsapp/messages.ts`, webhook route |

### 8 · Platform: roles, exports, i18n

| Feature | Who | User benefit | Business value | Refs |
|---|---|---|---|---|
| 5 roles, JWT auth (username **or** email login), user management, password reset | all | Simple access control | Enterprise trust | `lib/auth.ts`, `actions/auth.ts`, `user-management.ts` |
| CSV exports (students/tutors) + **full 20-sheet Excel academy export** (`pnpm export:academy`) | Admin/Data handover | Full data ownership | Trust + easy onboarding/offboarding | `lib/export.ts`, `scripts/exportAcademyToExcel.ts` |
| History ledger (every mutation audited) | Admin | Full accountability | Audit & dispute resolution | `lib/history.ts` |
| **Recurring weekly schedules** — define a rule once, materialised nightly at 04:00 Cairo into real sessions | Admin/Tutor/Supervisor | "Set the timetable once" instead of retyping it weekly | The feature that makes the calendar feel automatic | `timetable`, `actions/recurringSchedule.ts`, `lib/recurringScheduling.ts` |
| **Product telemetry** — Mixpanel + GTM, plus in-app per-academy usage of 10 tracked features | SuperAdmin/Admin | Knows what is actually adopted | Powers expansion/upsell conversations | `lib/analytics.ts`, `lib/featureUsage.ts`, `dashboard/admin/usage` |

---

## [OPPORTUNITIES] — prioritized roadmap

> Priority = business value × reach ÷ effort. ✅ done · 🔲 to build · 🟠 partial.

| # | Opportunity | Value | Effort | Status |
|---|---|---|---|---|
| 1 | **Full Excel academy export** (`scripts/exportAcademyToExcel.ts`, 20 sheets) | Data ownership/trust on every new deal | done | ✅ Sep 9 2026 |
| 2 | **Zoom auto-meetings**: OAuth connect UI + auto `createZoomMeeting` on schedule + role-aware join/start links | **On hold by decision** — the direct Zoom integration was paused over contract issues with Zoom, so this is not currently being built. Today it is a paste-a-link form at `dashboard/tutor/zoom`. The landing-page claim was corrected to match the shipped behaviour | M | ⏸️ paused |
| 3 | **Student self-service**: buy top-up plans / pay invoice from student portal (`creditBalance` mostly read-side today) | Direct-to-student revenue, less admin chasing | M | 🔲 |
| 4 | **Automated collections**: overdue/invoice reminders via WhatsApp (only weekly summary + the 8 on-demand admin reminder audiences exist) | Faster payment, less churn | S–M | 🔲 |
| 5 | **Academy onboarding checklist** for SuperAdmin (whatsapp connect → first class → first salary) | Reduces time-to-value on signups | S | 🔲 |
| 6 | **Academy profit reports** (profit per method/cost center over time) | The headline number owners brag about | M | 🔲 |
| 7 | **Fix the 3 critical defects** in `FEATURES.md` §9 | The webhook fall-through was real and is fixed. The other two were misdiagnoses and are corrected in the docs; the genuine push defect (unprompted permission) is fixed with an explicit opt-in control | S | ✅ done Sep 29 2026 |
| 8 | **Complete the `en` locale** (dashboard, finances, plans, supervisors, session-management + all WhatsApp templates are hardcoded Arabic) | Removes a real demo risk for non-Arabic prospects; today an English demo shows Arabic | M | 🟠 partial |
| 9 | **Wire up the remaining orphaned server actions** — `deleteSolution`, `getTutorSessionsForMonth`, `updateRecurringSchedule`, `skipRecurringDate`, `unskipRecurringDate` | Some are genuinely useful capabilities (skipping a recurring week) that are built but unreachable | S–M | 🔲 backend done, no UI |

---

## [ARCHITECTURE]

```
app/[locale]/dashboard/
  admin/            SuperAdmin: dashboard, academies, subscriptions, saas plans,
                    currencies, leads, usage, wa-messages
  page.tsx          Admin home (command dashboard)
  students/         Students list + profile [id]
  student/          Student's own view (dashboard, groups, groups/[id])
  tutors/           Tutors list + profile [id]
  supervisor(s)/    Supervisor home, sessions, timetable, groups, reports
                    + Admin-facing supervisor management at `supervisors/`
  groups/           Groups list + group detail [id]
  sessions/         Admin weekly calendar
  session-management/  Session analytics + time-extension-requests/
  timetable/        Recurring weekly schedules (Admin-gated)
  tutor/            Tutor's own area (dashboard, sessions, groups, timetable,
                    finances, zoom)
  finances/         Finances (Dashboard / Revenues / Expenses / Salaries)
  analytics/        Analytics (global, per student [id], per tutor [id])
  plans/            Plan products + detail [id]
  chat/             Chat rooms
  wa-messages/      WhatsApp delivery log
  settings/         personal, security, users, currencies, whatsapp
app/[locale]/       landing, login, register, support, zoom, privacy, terms
app/api/            12 routes: auth (3), file streaming, students typeahead,
                    whatsapp instance (4) + send-bulk + webhook, zoom oauth
                    callback (1, vestigial — no start route)
actions/            Server actions (34 files, grouped by domain, "use server",
                    zod + Arabic errors)
components/dashboard/  Feature-based client components
types/              Shared TS types (mirror Prisma payloads)
lib/                db, auth, history, session, cron, zoom, whatsapp, evolution-api,
                    encryption, featureUsage, studentFinances, recurringScheduling
worker/whatsapp.ts  BullMQ consumer (rate-limited WhatsApp sends)
server.ts + wss/    Socket.IO server (port 3001) + handlers (chat, presence)
public/sw.js        PWA service worker (push, notification click, subscription renewal)
scripts/            exportAcademyToExcel, resetAcademy, backfillUsernames,
                    demoSeed, testRecurringScheduling, deploy/restore/ssl
```

**Patterns (reference implementations)**
- Groups list `dashboard/groups/page.tsx` + `actions/groups.ts`
- Students list `dashboard/students/page.tsx` (groupMemberships, creditBalance, `_count.members`)
- Sessions pages + `actions/sessions.ts`
- Finances salaries `finances/page.tsx` + `salariesTab.tsx` + `payTutor`
- Admin command dashboard `dashboard/page.tsx` + `components/dashboard/overview/viewer.tsx`
  (the 8 bulk-reminder audiences)
- Server action convention: authenticated `user()` → zod parse → `db.$transaction` → `lib/history.ts` → `revalidatePath("/ar/dashboard/**")`. ⚠️ revalidation paths are hardcoded to `/ar`, so the `en` locale can serve stale pages
- New-fields pattern (username): nullable `@unique`, server-side `checkUsername` + debounced client availability, P2002 handled via `lib/prisma-error.ts`

---

## [TECH_STACK]

| Layer | Choice | Locked |
|---|---|---|
| Framework | Next.js (App Router, Turbopack) | · |
| Language | TypeScript (strict, no `any`) | · |
| ORM | Prisma (`prisma-client`, output `generated/prisma`) | · |
| Database | PostgreSQL | · |
| Styling | Tailwind CSS + shadcn/ui (radix) | · |
| Validation | zod | · |
| Dates | dayjs | · |
| Charts | recharts | · |
| i18n | next-intl (+ i18next) — Arabic primary, RTL | · |
| Real-time | socket.io + socket.io-client (custom WSS `server.ts`) | · |
| Queue | BullMQ + ioredis (WhatsApp queue) | · |
| Cron | node-cron (`lib/cronJobs.ts`) | · |
| Push | web-push (`PushSubscription`) — runtime VAPID config, client opt-in, service-worker renewal | ✅ |
| Scripts/Excel | tsx + exceljs (`export:academy`) | · |
| Other | bcrypt, jsonwebtoken, nodemailer, axios, uuid, framer-motion, lucide-react, sonner, react-hook-form | · |

---

## [ORPHANS & PENDING]

> Status legend: ❌ broken · ⚠️ partial · 🔲 built but unreachable · ✅ done.
> **Full defect list: `FEATURES.md` §9** (22 items, verified 29 Sep 2026). Only the
> items that affect roadmap decisions are repeated here.

- ✅ **WhatsApp webhook `switch` fall-through — fixed.** `MESSAGES_UPDATE` used to
  fall through into `CONNECTION_UPDATE`, marking the academy **disconnected** on
  every delivery/read ack. The missing `break` was added, cases were braced,
  payloads guarded, `MESSAGES_UPSERT` made retry-safe, and a missing
  `messageTimestamp` no longer produces an `Invalid Date` that Prisma would
  reject. Opportunity #7.
- ✅ **Push notification delivery — working: client opt-in, offline-only chat fallback, runtime VAPID config.**
  `PushManager.subscribe()` is reached via `hooks/use-push-notifications.tsx` →
  `components/providers/socketAuth.tsx` → the dashboard layout. Permission is
  requested only from the explicit control in
  `components/dashboard/settings/notifications-card.tsx`; existing subscriptions
  re-sync silently. Chat pushes are sent only to offline recipients, localized
  from `preferredLanguage`, and prune dead endpoints (404/410) in
  `lib/notifications.ts`. The public VAPID key is read at server runtime via
  `app/api/push/config` (never baked into the client build), invalid/missing
  config disables push instead of crashing the server, and
  `pushsubscriptionchange` renews subscriptions through `app/api/push/subscribe`.
  Opportunity #7.
- ✅ **`assertWhatsappReady` — was a misdiagnosis.** It aborted correctly, because
  `fail()` throws. The misleading `asserts` signature was replaced with an explicit
  `isWhatsappReady` guard. Opportunity #7.
- ⚠️ **P0-B entitlements/trial lifecycle/capacity enforcement is not implemented.**
  Public copy now describes Management/Complete/Enterprise, 7-day assisted trials,
  and read-only expiry terms, and `createAcademy` uses a fixed 7-day trial end date.
  What remains open: persisted entitlement/trial state, feature gating, expired-trial
  read-only enforcement, owner expiry reminders, and atomic student/tutor capacity
  checks. Do not market those behaviors as shipped until P0-B lands.
- 🔲 **Zoom is a manual link by decision, not a gap.** The direct Zoom integration
  (OAuth + automatic meeting creation) was paused over contract issues with Zoom.
  Sessions use a pasted per-tutor or per-session link. Landing copy was corrected and
  the public `/zoom` lead claim was softened; the guide still documents the old OAuth
  steps and `lib/zoom.ts` + the OAuth callback route remain dead code.
- 🔲 **Remaining orphaned server actions with no verified UI caller:**
  `deleteSolution` (`actions/homeworkSolution.ts`), `getTutorSessionsForMonth`
  (`actions/tutor.ts`), `updateRecurringSchedule`, `skipRecurringDate`,
  `unskipRecurringDate` (`actions/recurringSchedule.ts`). `subscribeToPush` /
  `unsubscribeFromPush` should be rechecked against the route-based opt-in flow.
- 🔲 **Tutor bulk actions unreachable** — the `BulkActionsBar` in
  `components/dashboard/tutors/viewer.tsx:255-261` is commented out, so the wired
  selection state does nothing. Do not claim tutor bulk operations.
- ✅ **`/dashboard/supervisors` role/tenant gate fixed in P0-A** — now requires
  `Role.Admin` with `academyId` and scopes supervisor/tutor queries to that academy.
- ⚠️ **Zoom is a manual link by decision** — see `[OPPORTUNITIES]` #2. The public
  `/zoom` page still describes an OAuth flow the app does not implement.
- ✅ **Duplicate action implementations resolved in P0-C:** `actions/expense.ts` was
  removed in favor of `actions/finances.ts`; `renewSubscription` now lives only in
  `actions/studentFinances.ts`; `gradeSolution` now has one canonical implementation
  in `actions/assignments.ts`; student portal aggregation uses all active group
  subscriptions (`lib/studentPortal.ts`) rather than `groupMemberships[0]`.
- ⚠️ **English locale only partially translated** — the `Dashboard` namespace is
  translated, but `/dashboard/finances`, `/plans`, `/supervisors`,
  `/session-management` and all WhatsApp templates are hardcoded Arabic. Actions
  also `revalidatePath("/ar/…")` only, so `en` can serve stale pages.
  Opportunity #8.
- ✅ Core subscription/finance actions are migrated to the Subscription model,
  including the `actions/finances.ts` family used by the current dialogs.
- ⚠️ `creditBalance` top-up is read/refund-side only; direct "add credit" +
  student self-service purchase not built (opportunity #3).
- 🟠 Cron reminders reference `zoomUrl` (renamed field) — uses `Session.recordingLink`
  for recording reminder; verify `lib/cronJobs.ts` after any schema change.
- ✅ `scripts/exportAcademyToExcel.ts` is live (rebuilt Sep 9 2026), 20 sheets; old
  artifact header layout reproduced with `[object Object]` name-resolution bug fixed.