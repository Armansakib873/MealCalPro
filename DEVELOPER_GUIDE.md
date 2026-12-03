# MealCal Pro — Developer & AI Guide

This document is designed to give human developers and AI coding assistants a complete, page-by-page understanding of the "MealCal Pro" application. It covers architecture, state management, complex database logic, and UI behaviors so that new features and upgrades can be implemented safely without breaking existing logic.

---

## 🏗 1. Core Architecture & Tech Stack

- **Frontend Engine**: Vanilla HTML5, CSS3, and JavaScript (`js/*.js`). No heavy frameworks (React/Vue).
- **Backend & Database**: Supabase (PostgreSQL).
- **Authentication**: Supabase Auth (Email/Password).
- **State Management**: The app maintains a mirrored local state in `js/core.js` (`currentUser`, `appState` and caching markers like `pageLoaded`) to minimize database reads and keep the UI lightning fast.
- **Routing**: Single Page Application (SPA). All logical "pages" are just `<div>` containers with the `.page-content` class. Navigation toggles the `.hidden` class on these containers via `navigateToPage()`.

### File layout

The JavaScript is split into **classic scripts** (not ES modules) that all share one global scope, so inline `onclick="fn()"` handlers in `index.html` keep working. **Load order in `index.html` matters**: `core.js` and `utils.js` must come first.

| File | Contents |
| --- | --- |
| `js/core.js` | Supabase client, `withTimeout`, `runSafeAction`, global state, session-date helpers |
| `js/utils.js` | `escapeHtml`, `escapeJsArg`, currency/date formatting, `debounce` |
| `js/auth.js` | Login, signup, logout, `handleUserSession` |
| `js/realtime.js` | Realtime channels, per-table handlers, visibility/online lifecycle |
| `js/app-shell.js` | `initializeApp`, splash, app config & lock times, header clock, navigation, sidebar |
| `js/notifications.js` | In-app notifications, browser push, `logActivity` |
| `js/dashboard.js` | Dashboard, badges, balance warning, today's meal-plan card |
| `js/dashboard-schedules.js` | Members' 7-day schedule + guest/day modals |
| `js/mascot.js` | Mr. Taka mascot |
| `js/scheduler.js` | Profile page 7-day scheduler |
| `js/profile.js` | Profile page |
| `js/tracker.js` | Master tracker, meal edit modal, weekly menu |
| `js/summary.js` | Summary page |
| `js/export.js` | JPG / Excel exports + `deliverFile()` / `ensureXLSX()` helpers (work on phones and PC) |
| `js/expenses.js` | Expense list (search, filters), approval |
| `js/deposits.js` | Deposit list (search, filters), approve / reject / revert via RPCs, member ledger |
| `js/entries.js` | **Quick Entry** sheet + shared `saveExpense()` / `submitDepositRequest()` / `undoRequest()` |
| `js/ui.js` | `uiConfirm` / `uiPrompt` / `uiAlert` dialogs, Undo toasts, theme (light / dark / system) |
| `js/features.js` | Signup approvals, meal shutdown/start, daily meal-count reports, `onPageLoaded()` hooks |
| `js/insights.js` | Reminders, budget alerts, charts, personal statement, cycle archive, audit log |
| `js/admin.js` | Admin panel, members, system status |
| `js/cycle.js` | Cycle closing + due settlement |
| `js/pwa.js` | Android back button, service-worker registration (auto-update), install prompt |

CSS lives in `css/*.css`, split by page/component. **Load order matters** (later files override earlier ones), so keep the `<link>` order in `index.html`. `css/theme.css` is loaded last: it holds the color tokens (`--surface`, `--ink-*`, `--line`, `--brand`…), the dark palette and all new components. Use those variables instead of hard-coded colors so dark mode keeps working.

### Database (Supabase) — the server is the source of truth

All database changes are versioned in `supabase/migrations/` (applied 2026-11-23). A full backup of the state before them lives in the private schema `mealcal_backup` (`*_20261123` tables: data, functions, policies).

- **Security (RLS on every table):** logged-out visitors see nothing; a new signup sees only its own row until approved; approved members can read; writes are limited by role. Only the approved-name list (`get_login_names`) and the name→email lookup (`get_login_email`) work before login.
- **Notifications are written only by the database** (triggers + RPCs) so they can't be skipped or faked. Each has `event_key` (e.g. `meal.on`, `deposit.reverted`), `tags`, `target_member_id` and `audience` (`all` / `staff`). The client never inserts notifications (`logActivity()` is a no-op).
- **Money and bulk changes are RPCs, one transaction each:** `approve_deposit` (with exact auto-settlement and row locks), `reject_deposit`, `revert_deposit` (undoes settlement via `deposits.cycle_due_id`), `cancel_request` (Undo), `set_meal_power` (shutdown/start), `approve_member`, `admin_create_user`, `handle_auto_meal_entry` (cron 21:05 Dhaka → `meals` + `meal_day_reports`).
- **Guards:** `meal_plans_guard` enforces the lock window and past sessions for normal users; `members_guard` stops users changing role / approval / archive fields. Every change is recorded in `audit_log`.
- **Silent mode:** server functions set `mealcal.silent = on` while they make bulk changes so only ONE clean notification is sent.

---

## 🗄 2. Database Schema (Supabase)

The app relies on several deeply linked tables:

- `cycles`: Represents a specific month/period (e.g., "Feb 2026"). Tracks total members, total meals, and total bazar cost.
- `members`: User profiles linked to Supabase Auth UUIDs. Has roles: `admin`, `manager`, `user`.
- `meal_plans`: The _future/intended_ schedule (Day/Night toggles).
- `meals`: The _actual/finalized_ historical consumption of meals.
- `expenses`: Bazar/Shopping costs input by users. Have `pending` and `approved` states.
- `deposits`: Cash payments made by members. Have `pending` and `approved` states. Includes pseudo-deposits like "Auto-Settlements".
- `cycle_dues`: Tracks debt carries between cycles. If a user ended January at -500 Tk, a record here carries that debt into February.
- `app_config`: Global settings like `lock_time_start` and `lock_time_end`.

---

## 🧠 3. Crucial System Logics (Must Read)

### A. The "Session" vs "Calendar Day" Concept

MealCal Pro does **not** map 1:1 with midnight-to-midnight calendar days. Because bazar shopping happens in the evening for the _next_ day, the system operates on a "Session" that shifts at a specific time (configurable by Admins, e.g., 19:00 / 7:00 PM).

- If it is 6:00 PM on Feb 2nd, the "Active Session" is Feb 2nd.
- If it is 8:00 PM on Feb 2nd, the "Active Session" is mathematically shifted to **Feb 3rd**.
- **The Function**: `getStrictSessionDate()` dynamically computes this. All UI components (Dashboard, Scheduler) strictly rely on this, _not_ `new Date()`.

### B. Auto-Settlement Engine

When a member with a negative balance from a previous cycle makes a new Deposit in the current cycle:

1. An admin/manager approves the pending request → `approve_deposit()` runs on the server in one transaction.
2. It creates "Auto-Settlement" pairs (negative for the debtor, positive for the creditor, oldest dues first), each linked to the original deposit (`parent_deposit_id`) and to the exact due row (`cycle_due_id`), and updates `cycle_dues` with 2-decimal precision.
3. **Revert (`revert_deposit()`)**: removes the deposit and its settlement lines and reopens exactly those dues (older settlements without `cycle_due_id` are matched by member + cycle). Everyone gets one notification with the amounts undone and the reason.

### C. Interval Safety

The app relies on `setInterval` for checking global balance warnings and automatic session switching (so the UI updates at exactly 7:00 PM without refreshing).

- Always use guarded intervals (e.g., `if (_sessionSwitchInterval) clearInterval(_sessionSwitchInterval);`) to prevent memory leaks during hot-reloads or re-logins.

### D. Meals Belong to the Cycle of Their Date

Migration `20261203_08_meal_cycle_by_date.sql`: `meals.cycle_id` and `meal_day_reports.cycle_id` are set by BEFORE triggers from the row's date (`cycle_for_date()`), never from the active cycle, whoever writes the row. A date no cycle covers yet (new month, cycle not created) gets `cycle_id = NULL` = **held**: it counts nowhere, so the old cycle's totals stay clean. Creating a cycle (or changing its dates) runs `attach_rows_to_cycles()`, which files every held or misplaced row. The dashboard shows a "has ended — meals on hold" notice while today is past the active cycle's end. Never filter today's/tomorrow's row by `cycle_id` when looking it up — use `member_id + meal_date` (unique).

### E. One Money Engine (never calculate balances in the browser)

Migration `20261203_10_money_engine.sql`. `cycle_balances(cycle)` is the only place meal rate and balances are calculated: meals = Night of start..end + Day of start+1..end+1 (guests included), rate = approved expenses ÷ meals, balance = non-pending deposits − meals × rate. In JS always use `fetchCycleBalances(cycleId)` (js/core.js; 4-second cache, cleared on realtime events and page refresh) and read `rate`, `total_meals`, `total_expense`, `total_deposits`, `cash`, `round_off` and `members[] / byMember[id]`. Do not add new `adjustMealTotal` maths.

- **Closing a cycle** is one call: `close_cycle(name, start, end)`. It re-checks pending requests, unpaid carried dues and cash (must be within ৳2 of zero), then closes, opens the next cycle and carries dues in one transaction. There is no other way to create a cycle.
- **Small-change rule** (`small_change_limit()` = ৳2, `small_change()` in JS): dues are carried in whole taka; balances under ±৳2 are not carried; what rounding drops is stored in `cycles.round_off`. A due with under ৳1 left is marked settled automatically (trigger on `cycle_dues`).
- **Reminders**: pg_cron job `cycle-end-reminder` (10:00 AM Dhaka) tells staff on the last day and every day after it.
- **Data health**: `health_check()` lists problems; `health_repair(key)` fixes `attach`, `due_status` and `tiny_dues`. Shown on the Admin page.

### F. Look, Language and Photos (per member)

- **Preferences** live in `js/settings.js` (`getPrefs`, `setPref`, `applyPrefs`): mode, UI style, accent colour, font, text size, density, corners, motion, language. Saved instantly in `localStorage.mc_prefs` (the inline script in `<head>` applies them before first paint) and to the account via `save_my_prefs()` → `user_settings.prefs` (migration 11). The account copy wins after sign-in.
- **Design system**: `css/design-system.css` (loaded last) turns `<html data-ui / data-accent / data-font / data-size / data-density / data-radius / data-motion>` into tokens. Components should use `--nm-surface` (cards), `--nm-page` (page), `--nm-raised*`, `--nm-inset*`, `--nm-line`, `--nm-radius`, `--nm-accent*` and `--font-ui` — never hard-coded colours — so every UI style (Neumorphism, Claymorphism, Classic, Minimal, Glass) and colour applies automatically.
- **Language**: `js/i18n.js`. English is the source; with বাংলা selected, any visible text found in the `BN` dictionary is swapped in place (a MutationObserver covers text drawn later) and restored for English. Add new UI strings to `BN`; call `t("Text")` for text built in code. Mark untranslatable areas with `data-no-i18n`.
- **Photos**: uploaded to the public Storage bucket `avatars/<member_id>/…` (square, 320 px JPEG), saved with `set_member_avatar()` which only accepts this project's Storage URLs. Show a member's photo with `avatarHTML(member, size)` / `avatarFor(memberId, size)` — sizes `xs sm md lg xl`.
- **CSS hygiene**: rules whose classes appear nowhere in `index.html` or `js/` are dead. Release v41 removed 338 such rules (~2,150 lines).

### G. Smart Helpers (js/smart.js, migration 12)

- **Lock ring** (dashboard): minutes until tonight's meals lock, or until they open again.
- **Forecast**: `cycle_forecast(cycle)` projects the month-end meal rate from the last 7 days' pace of spending and meals.
- **Next bazar**: fewest trips this cycle → longest since last trip → highest balance (active, running members only).
- **Settle up** (Summary): greedy fewest-payments plan from the engine's balances; amounts under ৳2 are ignored.
- **Guests**: members add guests to their own meals from the dashboard (`＋ Guest`), no approval; normal lock times apply.
- **Heatmap** (Profile) and **Months** rate trend (`rate_trend()`) in Summary → Insights.
- **Due reminders**: pg_cron `due-reminders` (11:00 AM Dhaka). A member at −৳2 or lower for 3 days gets a notice, then every 3 days; tracked in `member_due_streak`.
- **Ramadan mode**: admin dates in `app_config` (`ramadan_start`, `ramadan_end`). Use `dayMealName(iso)` → `{bn, en, icon}` wherever the day meal is labelled.
- **Pending members** (signed up, not approved) see the **whole app read-only** — admin's decision (migration 14: every SELECT policy uses `is_member_reader()`; writes still need approval). The app adds `html.read-only`, a banner with the guide (`pendingGuideHTML()`), hides write controls and blocks write actions with a friendly notice. When approved, the page reloads with full access. Anonymous visitors still see nothing.

### H. Mess Settings, Bulk Edit, Reports, Tour (js/manage.js, migration 13)

- **Mess Settings** (admin): name and logo (shown in the header for everyone), months of history to keep (`cycle_retention_months()` reads `app_config.retention_months`, 3–36), small-change limit (`small_change_limit()` reads `app_config.small_change_limit`, ৳0–10; JS `small_change()` mirrors it) and default meals for new members (column defaults on `members`). Saved with `save_mess_settings()`.
- **Tracker bulk edit** (staff): "Bulk edit" toggles selection mode — tap cells, a date (whole row) or a name (whole column), then রাত/দুপুর ON/OFF. One call to `tracker_bulk_set()` (atomic, one notification) returns the previous values; "Undo" / Ctrl+Z sends them back. Arrow keys move between cells, Enter opens, Space selects.
- **Monthly PDF report**: built in the browser with jsPDF (loaded on demand). After a successful Close Cycle the staff device uploads it to the private `reports` bucket (`cycle-<id>/…pdf`) and `set_cycle_report()` notifies everyone; the notification and the archive's "📄 PDF" button open it. PDF fonts have no Bangla, so the report uses English text and "Tk".
- **Tour**: six coach marks on first dashboard visit (`prefs.toured`); Settings → "Show tour" replays it.
- **Polish**: shimmer `.loading` placeholders, friendlier `.mc-empty` states, swipe left/right on the daily meal counts card to change session.

### I. Data Retention (12 months)

Migration `20261129_07_old_cycle_retention.sql` adds a database rule: when a new cycle is inserted, the trigger `trg_cycles_zz_retention` calls `purge_old_cycles()`, which permanently deletes every non-active cycle that **ended more than 12 months before the new cycle starts**, with its meals, deposits, expenses, dues (FK cascade), daily reports, plus schedule cards, notifications and audit rows older than the cutoff.

- The length is set in one place: `cycle_retention_months()` (returns 12).
- `cycles_due_for_purge(date)` previews what would go; the Close Cycle confirmation shows that list so the admin can take a Full Data Export first.
- Dues carried into a kept cycle survive (`from_cycle_id` becomes NULL; the UI shows "an older cycle"). Archived members whose archive cycle is purged are moved to the oldest kept cycle, so they stay hidden.
- The purge is silent row-by-row and posts one staff-only `cycle.purged` notification with the counts.

---

## 📱 4. Page-by-Page Breakdown

### 🏠 Dashboard (`#dashboardPage`)

- **Purpose**: A quick overview for the user.
- **Features**:
  - Shows their current Balance, total deposited, and current meal rate.
  - An "Active Session" card that allows them to quickly toggle their Day/Night meals for the _immediate_ upcoming cutoff.
  - A mini-feed of recent notifications.

### 📅 Profile & Scheduler (`#profilePage`)

- **Purpose**: Where users manage their 7-day upcoming meal schedule.
- **Features**:
  - **The 8-Card System**: It generates an array of dates starting from `-1` (Yesterday/Last Session) up to `+6` (Next week).
  - The first card (Last Session) is mathematically locked, dimmed (`opacity: 0.6`), and unclickable.
  - The second card is the "Active Session" (urgent).
  - If a user tries to toggle a meal _after_ the admin's globally configured `lock_time_start`, the button shakes, turns red, and rejects the click unless they are an Admin.

### 🎛 Master Tracker (`#trackerPage`)

- **Purpose**: Admin view of everyone's historical/actual consumption.
- **Features**:
  - Displays a massive grid of Members vs Dates.
  - Only Admins and Managers can click the cells to forcefully override a user's Day/Night meal count.
  - Edits here directly affect the `meals` table (final data), not just `meal_plans`.

### 📊 Summary (`#summaryPage`)

- **Purpose**: The live financial heartbeat of the cycle.
- **Features**:
  - **The Math**: Calculates the `Total Bazar Cost` / `Total Meals Consumed` to generate the exact `Meal Rate` per floating decimal.
  - Multiplies the `Meal Rate` by each member's specific consumed meals, subtracts their specific Bazar expenses, compares it to their assigned Deposits + carryover cycle dues, and outputs their live Net Balance (Green = Good, Red = Debt).
  - Admins can export this exact view to a `.jpg` downloaded image using the html2canvas plugin.

### 🛒 Expenses (`#expensesPage`)

- **Purpose**: Tracking who bought the Bazar.
- **Features**:
  - Anyone can submit an Expense.
  - All expenses default to `status: "pending"` (even if an Admin submits it).
  - Admins must explicitly click "Approve" to move the expense money into the active math total.
  - **Mobile UI**: Because the desktop table is too wide, mobile users interact with a sleek "Bottom Sheet" (`#sheetOverlay`) that slides up for creating and editing expenses.

### 💵 Deposits (`#depositsPage`)

- **Purpose**: Tracking cash inflow to the meal manager.
- **Features**:
  - Users submit requests (`pending`).
  - Admins click "Approve" which finalizes the money and triggers the Complex Auto-Settlement Engine if they owed past debt.
  - Includes a history log with smart badging (Money Icon for pure deposits, Red Arrow for reductions, Refresh Icon for auto-settlements).
  - Admins have a specialized `↩ Revert Transaction` button here.

### ⚙️ Admin Panel (`#adminPage`)

- **Purpose**: Application lifecycle management.
- **Features**:
  - Ability to change users passwords and roles.
  - Dynamic configuration of the locking times (e.g., 07:00 to 19:00).
  - The "Finalize Cycle" button: Closes the current month, calculates all exact final debts, generates `cycle_dues` rows for the next month, creates a fresh Cycle, and migrates the app forward effortlessly.

---

## 🛠 5. Developer Rules & Best Practices

1. **Never Duplicate Functions**: Because of how `app.js` is hoisted in the browser, defining a function twice will silently overwrite the first one and cause catastrophic UI freezing. Keep files clean.
2. **Clear UI State Before Data Fetching**: When loading a page, always show a loading skeleton or string (`<div class="loading">...</div>`) inside the container before executing the `supabase.from(...)` await.
3. **Buttons Must Unlock (`finally`)**: Any function attached to a button click _must_ wrap its logic in a `try...catch...finally` block where `btn.disabled = false;` is inside the `finally`. If a Supabase network error occurs, the button must not permanently freeze.
4. **Mobile First**: Always test modals in the Mobile View context. If a desktop modal (`<dialog>`) breaks mobile UX, utilize the Bottom Sheet architecture (`sheetOverlay`).
5. **Escape user text**: Anything typed by a user (names, descriptions, labels, notes, menus, notification messages) must go through `escapeHtml()` before being put into `innerHTML` or an attribute, and through `escapeJsArg()` inside inline `onclick='...'` strings. Store raw text in the database and escape only when rendering.
6. **One submit path**: Expenses and deposits are created and edited only through `saveExpense()` / `submitDepositRequest()` in `js/entries.js`. The desktop forms and the mobile sheet both call them, so don't add a third copy.
7. **Rejected deposits are deleted, not marked**: balance queries use `.neq("status", "pending")`, so a row with status `rejected` would still count as money.
8. **Releases**: bump `CACHE_NAME` in `sw.js` **and** the `?v=NN` tag on every `css/` and `js/` link in `index.html` (one find-and-replace), and add any new js/css file to the service worker's asset lists. Otherwise browsers and installed PWAs keep running old files.
