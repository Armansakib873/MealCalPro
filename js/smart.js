// MealCal Pro — Phase 3 helpers: lock countdown ring, month-end forecast, settle-up and
// next-bazar suggestions, quick guest meals, meal heatmap, rate trend, Ramadan mode
// and the read-only preview for members waiting for approval.
// (Classic script; shares global scope. Loaded after features.js.)

// ============================================
// RAMADAN MODE — the day meal is shown as Sehri between the admin's dates
// ============================================
function isRamadanDate(iso) {
  const s = appConfig?.ramadan_start, e = appConfig?.ramadan_end;
  return !!(s && e && iso && iso >= s && iso <= e);
}
/** Name of the day meal on a date: { bn: "দুপুর" | "সেহরি", en: "Day" | "Sehri", icon } */
function dayMealName(iso) {
  return isRamadanDate(iso) ? { bn: "সেহরি", en: "Sehri", icon: "🌙" } : { bn: "দুপুর", en: "Day", icon: "☀️" };
}
/** Re-label the places that show the current session's day meal. */
function applyRamadanLabels() {
  const dayIso = window._dbSession?.day;
  const el = document.getElementById("dbDayMealBn");
  if (el) el.textContent = dayMealName(dayIso).bn;
  const on = isRamadanDate(dayIso) || isRamadanDate(window._dbSession?.night);
  document.documentElement.classList.toggle("ramadan", on);
}

// ============================================
// LOCK COUNTDOWN RING (dashboard) — time left to change tonight's meals
// ============================================
function _todayAt(hhmm, dayOffset = 0) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m || 0, 0, 0);
  return d;
}
function renderLockRing() {
  const box = document.getElementById("dbLockRing");
  if (!box || !appConfig?.lock_time_start || !appConfig?.lock_time_end) return;
  const now = new Date();
  let start = _todayAt(appConfig.lock_time_start), end = _todayAt(appConfig.lock_time_end);
  if (end <= start) end = _todayAt(appConfig.lock_time_end, 1);
  let locked, target, from;
  if (now >= start && now < end) {               // locked now → counting to unlock
    locked = true; target = end; from = start;
  } else {                                        // open → counting to the next lock
    locked = false;
    target = now < start ? start : _todayAt(appConfig.lock_time_start, 1);
    from = now < start ? _todayAt(appConfig.lock_time_end, -1) : end;
    if (from > now) from = new Date(now.getTime() - 60000);
  }
  const total = Math.max(1, target - from), left = Math.max(0, target - now);
  const pct = Math.max(0, Math.min(1, left / total));
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000);
  const txt = h > 0 ? `${h}h ${m}m` : `${m}m`;
  const R = 26, C = 2 * Math.PI * R;
  const urgent = !locked && left <= 30 * 60000;
  box.className = "db-lock-ring" + (locked ? " is-locked" : urgent ? " is-urgent" : "");
  box.title = locked ? `Meals locked — opens at ${convertTo12Hour(appConfig.lock_time_end)}` : `Change tonight's meals before ${convertTo12Hour(appConfig.lock_time_start)}`;
  box.innerHTML = `
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <circle cx="32" cy="32" r="${R}" class="lr-track"/>
      <circle cx="32" cy="32" r="${R}" class="lr-fill" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}" transform="rotate(-90 32 32)"/>
    </svg>
    <div class="lr-text"><b>${txt}</b><span>${t(locked ? "to open" : "to lock")}</span></div>`;
}
setInterval(() => { if (currentUser && !document.hidden && typeof getActivePage === "function" && getActivePage() === "dashboard") renderLockRing(); }, 30000);

// ============================================
// FORECAST + NEXT BAZAR (dashboard money card)
// ============================================
async function renderDashForecast() {
  const box = document.getElementById("dbForecast");
  if (!box || !currentCycleId) return;
  try {
    const cycle = (allCycles || []).find((c) => c.id == currentCycleId);
    const [fc, next] = await Promise.all([
      cycle?.is_active ? supabase.rpc("cycle_forecast", { p_cycle: parseInt(currentCycleId, 10) }).then((r) => r.data) : null,
      suggestNextBazar(),
    ]);
    const parts = [];
    if (fc && fc.days_left > 0 && fc.projected_rate > 0) {
      const diff = fc.projected_rate - fc.rate_now;
      const trend = Math.abs(diff) < 0.5 ? "≈" : diff > 0 ? "↑" : "↓";
      parts.push(`<div class="fc-row"><span class="fc-ico">🔮</span><span class="fc-text">${t("Month-end meal rate")} <b>${trend} ${formatTk(fc.projected_rate)}</b><small>${t("at the last 7 days' pace")} · ${formatTk(fc.pace_expense_per_day)}/${t("day")} · ${fc.days_left} ${t("days left")}</small></span></div>`);
    }
    if (next) {
      parts.push(`<div class="fc-row"><span class="fc-ico">🛒</span><span class="fc-text">${t("Next bazar")}: ${avatarHTML(next.member, "xs")} <b>${escapeHtml(next.member.name.split(" ")[0])}</b><small>${escapeHtml(next.reason)}</small></span></div>`);
    }
    box.innerHTML = parts.length ? `<div class="db-forecast">${parts.join("")}</div>` : "";
  } catch (e) {
    box.innerHTML = "";
  }
}

/**
 * Who should shop next: active members whose meals are running, ranked by
 * (1) fewest bazar trips this cycle, (2) longest time since their last trip,
 * (3) highest balance (they have money in the mess).
 */
async function suggestNextBazar() {
  if (!currentCycleId) return null;
  const [bal, expRes] = await Promise.all([
    fetchCycleBalances(currentCycleId),
    supabase.from("expenses").select("member_id, expense_date").eq("cycle_id", currentCycleId).eq("status", "approved"),
  ]);
  const last = {};
  (expRes.data || []).forEach((e) => { if (!last[e.member_id] || e.expense_date > last[e.member_id]) last[e.member_id] = e.expense_date; });
  const today = toLocalISO(new Date());
  const cands = (allMembers || [])
    .filter((m) => !m.meal_shutdown_at && (!m.archived_from_cycle_id || parseInt(currentCycleId) < m.archived_from_cycle_id) && m.role !== "guest" && !/guest/i.test(m.name))
    .map((m) => {
      const b = bal.byMember[m.id] || { bazar_count: 0, balance: 0, meals: 0 };
      const days = last[m.id] ? Math.round((parseLocalDate(today) - parseLocalDate(last[m.id])) / 86400000) : 999;
      return { member: m, trips: b.bazar_count, days, balance: b.balance, meals: b.meals };
    })
    .filter((c) => c.meals > 0 || c.trips > 0);
  if (!cands.length) return null;
  cands.sort((a, b) => a.trips - b.trips || b.days - a.days || b.balance - a.balance);
  const c = cands[0];
  const reason = c.trips === 0 ? t("no bazar yet this month") : `${c.trips} ${t("trip(s)")} · ${t("last")} ${c.days} ${t("days ago")}`;
  return { ...c, reason };
}

// ============================================
// SUMMARY — settle-up suggestions + next bazar
// ============================================
/** Fewest payments that bring everyone to zero (greedy: biggest debtor pays biggest creditor). */
function settleUpPlan(members) {
  const lim = typeof small_change === "function" ? small_change() : 2;
  const debt = members.filter((m) => m.balance <= -lim).map((m) => ({ m, amt: -m.balance })).sort((a, b) => b.amt - a.amt);
  const cred = members.filter((m) => m.balance >= lim).map((m) => ({ m, amt: m.balance })).sort((a, b) => b.amt - a.amt);
  const out = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const pay = Math.min(debt[i].amt, cred[j].amt);
    if (pay >= lim) out.push({ from: debt[i].m, to: cred[j].m, amount: Math.round(pay) });
    debt[i].amt -= pay; cred[j].amt -= pay;
    if (debt[i].amt < lim) i++;
    if (cred[j].amt < lim) j++;
  }
  return out;
}

async function renderSummarySmart() {
  const box = document.getElementById("summarySmart");
  if (!box || !currentCycleId) return;
  try {
    const bal = await fetchCycleBalances(currentCycleId);
    const plan = settleUpPlan(bal.members.filter((m) => m.active || Math.abs(m.balance) >= 2));
    const next = (allCycles || []).find((c) => c.id == currentCycleId)?.is_active ? await suggestNextBazar() : null;
    const byId = Object.fromEntries((allMembers || []).map((m) => [m.id, m]));
    box.innerHTML = `
      <section class="mc-card smart-card">
        <div class="mc-card-head"><h3 class="mc-card-title">🤝 ${t("Settle up")}</h3><span class="mc-card-sub">${t("Fewest payments to bring everyone to zero")}</span></div>
        ${plan.length ? `<div class="settle-list">${plan.map((p) => `
          <div class="settle-row">
            ${avatarHTML(byId[p.from.member_id] || { name: p.from.name }, "sm")}<b>${escapeHtml(p.from.name.split(" ")[0])}</b>
            <span class="settle-arrow">→ ${formatTk(p.amount)} →</span>
            ${avatarHTML(byId[p.to.member_id] || { name: p.to.name }, "sm")}<b>${escapeHtml(p.to.name.split(" ")[0])}</b>
          </div>`).join("")}</div>
          <div class="chart-note">${t("Or pay the manager and let the app settle it automatically.")}</div>`
        : `<div class="mc-empty">✅ ${t("Everyone is even — nothing to settle.")}</div>`}
        ${next ? `<div class="settle-next">🛒 ${t("Next bazar")}: ${avatarHTML(next.member, "xs")} <b>${escapeHtml(next.member.name)}</b> <small>(${escapeHtml(next.reason)})</small></div>` : ""}
      </section>`;
  } catch (e) {
    box.innerHTML = "";
  }
}

// ============================================
// QUICK GUESTS (dashboard) — no approval; follows the normal lock times
// ============================================
async function dashGuest(slot) {
  const s = window._dbSession, me = currentUser?.member_id;
  if (!s || !me) return;
  const date = slot === "night" ? s.night : s.day;
  if (!isStaff() && isMealLocked(date, slot)) {
    showNotification("⛔ " + t("Locked until") + " " + convertTo12Hour(appConfig.lock_time_end), "error");
    return;
  }
  const key = slot === "night" ? "gNight" : "gDay";
  const name = slot === "night" ? "রাত" : dayMealName(date).bn;
  const val = await uiPrompt(`${t("Guests for")} ${name}`, `${_dLabel(date)} · ${t("How many guests eat with you? 0 removes them.")}`,
    { type: "number", value: String(s[key] || 0), icon: "👥", confirmText: t("Save") });
  if (val === null) return;
  const n = Math.max(0, Math.min(20, parseInt(val, 10) || 0));
  if (n === s[key]) return;
  const prev = s[key];
  s[key] = n;
  renderMySlot(slot === "night" ? "dbMyNight" : "dbMyDay", slot === "night" ? s.myNight : s.myDay, n);
  try {
    await saveMealPlanFields(me, date, slot === "night" ? { guest_night_count: n } : { guest_day_count: n });
    updateDashboardMealPlan();
    pageLoaded.profile = false;
    showNotification(n ? `${t("Guests saved")}: ${n}` : t("Guests removed"), "success");
  } catch (err) {
    s[key] = prev;
    renderMySlot(slot === "night" ? "dbMyNight" : "dbMyDay", slot === "night" ? s.myNight : s.myDay, prev);
    showNotification(niceError(err), "error");
  }
}

// ============================================
// MEAL HEATMAP (profile) — one square per date of this cycle
// ============================================
async function renderMealHeatmap(memberId = currentUser?.member_id) {
  const box = document.getElementById("pfHeatmap");
  const cycle = (allCycles || []).find((c) => c.id == currentCycleId);
  if (!box || !cycle || !memberId) return;
  try {
    const { data } = await supabase.from("meals")
      .select("meal_date, day_count, night_count, guest_day_count, guest_night_count")
      .eq("member_id", memberId).gte("meal_date", cycle.start_date).lte("meal_date", cycle.end_date);
    const byDate = Object.fromEntries((data || []).map((r) => [r.meal_date, r]));
    const start = parseLocalDate(cycle.start_date), end = parseLocalDate(cycle.end_date);
    const today = toLocalISO(new Date());
    const lead = (start.getDay() + 6) % 7; // weeks start on Monday
    let cells = "";
    for (let i = 0; i < lead; i++) cells += `<span class="hm-cell hm-pad"></span>`;
    let total = 0, daysEaten = 0;
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const iso = toLocalISO(d);
      const r = byDate[iso];
      const own = r ? Number(r.night_count || 0) + Number(r.day_count || 0) : 0;
      const guests = r ? Number(r.guest_night_count || 0) + Number(r.guest_day_count || 0) : 0;
      const lvl = iso > today ? "f" : Math.min(3, own + (guests > 0 ? 1 : 0));
      total += own + guests; if (own > 0) daysEaten++;
      const tip = `${_dLabel(iso)}: ${iso > today ? t("upcoming") : `রাত ${r?.night_count ? "✓" : "–"} · ${dayMealName(iso).bn} ${r?.day_count ? "✓" : "–"}${guests ? ` · +${guests} ${t("guest")}` : ""}`}`;
      cells += `<span class="hm-cell hm-${lvl}${iso === today ? " hm-today" : ""}${isRamadanDate(iso) ? " hm-ramadan" : ""}" title="${escapeHtml(tip)}">${d.getDate()}</span>`;
    }
    box.innerHTML = `
      <div class="pf-sub-head"><span>${t("Meal calendar")}</span><span class="pf-hint">${daysEaten} ${t("days")} · ${fmtNum(total)} ${t("meals incl. guests")}</span></div>
      <div class="hm-grid" role="img" aria-label="${escapeHtml(t("Meal calendar"))}">
        ${["M", "T", "W", "T", "F", "S", "S"].map((x) => `<span class="hm-head">${x}</span>`).join("")}${cells}
      </div>
      <div class="hm-legend"><span class="hm-cell hm-0"></span>${t("none")}<span class="hm-cell hm-1"></span>1<span class="hm-cell hm-2"></span>2<span class="hm-cell hm-3"></span>2+${t("guest")}</div>`;
  } catch (e) {
    box.innerHTML = "";
  }
}

// ============================================
// RATE TREND across cycles (Summary → Insights → Months)
// ============================================
async function rateTrendChart() {
  const { data, error } = await supabase.rpc("rate_trend");
  if (error) throw error;
  const pts = (data || []).filter((c) => Number(c.rate) > 0).map((c) => ({
    label: String(c.name).slice(0, 3), title: `${c.name}: ${formatTk(c.rate)} · ${fmtNum(Number(c.meals))} ${t("meals")}`, value: Number(c.rate),
  }));
  if (pts.length < 2) return emptyChart(t("Not enough months yet."));
  const avg = pts.reduce((s, p) => s + p.value, 0) / pts.length;
  return lineChartSVG(pts) + `<div class="chart-note">${t("Average")} ${formatTk(avg)} · ${t("lowest")} ${formatTk(Math.min(...pts.map((p) => p.value)))} · ${t("highest")} ${formatTk(Math.max(...pts.map((p) => p.value)))}</div>`;
}

// ============================================
// PENDING MEMBER — read-only preview + a short guide (only they see it)
// ============================================
async function renderPendingPreview() {
  const box = document.getElementById("pendingPreview");
  if (!box) return;
  try {
    const { data: p, error } = await supabase.rpc("pending_preview");
    if (error) throw error;
    const cfg = p.config || {};
    const menu = p.menu || {};
    const lockS = cfg.lock_time_start ? convertTo12Hour(cfg.lock_time_start) : "";
    const lockE = cfg.lock_time_end ? convertTo12Hour(cfg.lock_time_end) : "";
    box.innerHTML = `
      <section class="pp-card">
        <h2>👀 ${t("A look inside your mess")}</h2>
        <p class="pp-sub">${t("Read-only preview. Your own meals and money appear after approval.")}</p>
        ${p.cycle ? `<div class="pp-stats">
          <div><small>${t("This month")}</small><b>${escapeHtml(p.cycle.name)}</b></div>
          <div><small>${t("Meal rate")}</small><b>${formatTk(p.rate)}</b></div>
          <div><small>${t("Meals so far")}</small><b>${fmtNum(Number(p.total_meals))}</b></div>
          <div><small>${t("Bazar so far")}</small><b>${formatTk(p.total_expense)}</b></div>
        </div>` : ""}
        ${(p.members || []).length ? `<div class="pp-members"><small>${t("Members")} (${p.members.length})</small><div>${p.members.map((m) => `<span class="pp-chip">${escapeHtml(m.name)}${m.role === "admin" ? " · 👑" : m.role === "manager" ? " · 🧑‍🍳" : ""}</span>`).join("")}</div></div>` : ""}
        ${menu.night_menu || menu.day_menu ? `<div class="pp-menu"><small>${t("Today's menu")}</small><div>🌙 ${escapeHtml(menu.night_menu || "—")}</div><div>☀️ ${escapeHtml(menu.day_menu || "—")}</div></div>` : ""}
      </section>
      <section class="pp-card">${pendingGuideHTML(cfg)}</section>`;
  } catch (e) {
    box.innerHTML = "";
  }
}

/** "How the mess works" — used on the waiting screen and in the read-only banner. */
function pendingGuideHTML(cfg = appConfig || {}) {
  const lockS = cfg.lock_time_start ? convertTo12Hour(cfg.lock_time_start) : "";
  const lockE = cfg.lock_time_end ? convertTo12Hour(cfg.lock_time_end) : "";
  return `
    <h2 class="pp-guide-title">📘 ${t("How the mess works")}</h2>
    <ol class="pp-guide">
      <li><b>${t("One session = tonight's রাত + tomorrow's দুপুর.")}</b> ${t("Your meals are ON by default; switch any meal off in Profile.")}</li>
      ${lockS ? `<li><b>${t("Lock time")} ${lockS} – ${lockE}.</b> ${t("During this time tonight's meals can't be changed (bazar is being done).")}</li>` : ""}
      <li><b>${t("Meal rate = total bazar ÷ total meals.")}</b> ${t("Your cost = your meals (and guests) × meal rate.")}</li>
      <li><b>${t("Add money with Add deposit.")}</b> ${t("It counts once an admin or manager approves it.")}</li>
      <li><b>${t("Bought something for the mess? Add expense.")}</b> ${t("Approved expenses go into the meal rate.")}</li>
      <li><b>${t("Month end:")}</b> ${t("the admin closes the month; what you owe or are owed moves to the next month in whole taka.")}</li>
    </ol>`;
}

// Waiting members browse read-only: writing actions explain instead of failing
function blockIfReadOnly() {
  if (!currentUser?.pending) return false;
  showNotification("⏳ " + t("Changes unlock once an admin approves you."), "info");
  return true;
}
document.addEventListener("DOMContentLoaded", () => {
  ["openBottomSheet", "dashToggleMyMeal", "dashGuest", "toggleDefaultPreference", "toggleSchedulerPlan", "updateGuestPlan", "toggleMealPower"].forEach((fn) => {
    const orig = window[fn];
    if (typeof orig !== "function") return;
    window[fn] = function (...args) { if (blockIfReadOnly()) return; return orig.apply(this, args); };
  });
});

// ============================================
// Hooks into existing pages
// ============================================
let _tourChecked = false;
function afterDashboardLoad() {
  if (!_tourChecked && typeof maybeStartTour === "function") { _tourChecked = true; maybeStartTour(); }
  renderLockRing();
  applyRamadanLabels();
  renderDashForecast();
}
