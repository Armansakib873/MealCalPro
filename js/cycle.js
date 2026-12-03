// MealCal Pro — Cycle closing + due settlement
// (Loaded as a classic script; shares global scope with the other js/*.js files. Load order is set in index.html.)

// ============================================
// CYCLE CLOSING & DUE MANAGEMENT
// ============================================
// ============================================
// REFINED CYCLE CLOSING LOGIC
// ============================================

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// 1. Open the Modal and Pre-fill
// document.getElementById('closeMonthBtn').addEventListener('click', () => {
//     const modal = document.getElementById('cycleCloseModal');
//     const monthSelect = document.getElementById('newCycleMonth');
//     const yearInput = document.getElementById('newCycleYear');

//     // Populate Month Dropdown
//     monthSelect.innerHTML = monthNames.map((m, i) => `<option value="${i}">${m}</option>`).join('');

//     // Auto-select based on Old Cycle end date + 1 day
//     const currentCycle = allCycles.find(c => c.id == currentCycleId);
//     let targetDate = new Date();
//     if (currentCycle) {
//         targetDate = parseLocalDate(currentCycle.end_date);
//         targetDate.setDate(targetDate.getDate() + 1);
//     }

//     monthSelect.value = targetDate.getMonth();
//     yearInput.value = targetDate.getFullYear();

//     updateCycleFields(); // Trigger first calculation
//     modal.classList.add('active');
// });

// ==========================================
// STRICT CYCLE CLOSING LOGIC
// ==========================================

// 1. Trigger the Check when button clicked
document.getElementById("closeMonthBtn").addEventListener("click", () => {
  const modal = document.getElementById("cycleCloseModal");
  modal.classList.add("active");

  // Reset UI
  document.getElementById("cycleValidationArea").style.display = "block";
  document.getElementById("cycleCloseForm").style.display = "none";
  document.getElementById("cycleCloseForm").style.opacity = "0";
  document.getElementById("cycleBlockedMsg").style.display = "none";

  runCycleDiagnostics();
});

// 2. Main Diagnostic Function
async function runCycleDiagnostics() {
  const listEl = document.getElementById("checklistItems");
  const hintEl = document.getElementById("balanceFixHint");
  listEl.innerHTML = '<div class="loading">Calculating financials...</div>';
  hintEl.style.display = "none";

  try {
    // --- STEP A: FETCH DATA ---
    const [pendDep, pendExp, bal, activeDues] = await Promise.all([
      // 1. Pending Deposits Count
      supabase
        .from("deposits")
        .select("*", { count: "exact", head: true })
        .eq("cycle_id", currentCycleId)
        .eq("status", "pending"),
      // 2. Pending Expenses Count
      supabase
        .from("expenses")
        .select("*", { count: "exact", head: true })
        .eq("cycle_id", currentCycleId)
        .eq("status", "pending"),
      // 3. Money engine (cash in hand = deposits − expenses)
      fetchCycleBalances(currentCycleId, { fresh: true }),
      // 5. Outstanding Dues (FETCH ACTUAL ROWS NOW INSTEAD OF COUNTING)
      supabase
        .from("cycle_dues")
        .select("due_amount, settled_amount")
        .eq("to_cycle_id", currentCycleId)
        .neq("status", "settled"),
    ]);

    // --- STEP B: CALCULATE ---
    const pendingDepositsCount = pendDep.count || 0;
    const pendingExpensesCount = pendExp.count || 0;

    // NEW: Filter out fractional un-settlements just like the frontend UI does
    const activeDuesList =
      activeDues.data?.filter((d) => {
        const remaining = Math.abs(d.due_amount) - Math.abs(d.settled_amount);
        return remaining >= 1; // Only flag as unsettled if they owe 1 Taka or more
      }) || [];

    // Count only the truly active dues
    const outstandingDuesCount = activeDuesList.length;

    // Net Cash in Hand (must be within the ৳2 small-change limit of zero)
    const netBalance = bal.cash;
    const isBalanceZero = Math.abs(netBalance) < small_change();

    // --- STEP C: RENDER CHECKLIST ---
    const checks = [
      {
        label: "Pending Deposits",
        val: pendingDepositsCount,
        pass: pendingDepositsCount === 0,
        text:
          pendingDepositsCount === 0
            ? "0 (Clean)"
            : `${pendingDepositsCount} Pending`,
      },
      {
        label: "Pending Expenses",
        val: pendingExpensesCount,
        pass: pendingExpensesCount === 0,
        text:
          pendingExpensesCount === 0
            ? "0 (Clean)"
            : `${pendingExpensesCount} Pending`,
      },
      {
        label: "Unsettled Past Dues",
        val: outstandingDuesCount,
        pass: outstandingDuesCount === 0,
        text:
          outstandingDuesCount === 0
            ? "All Settled"
            : `${outstandingDuesCount} Unpaid`,
      },
      {
        label: "Net Cash Balance",
        val: netBalance,
        pass: isBalanceZero,
        text: `৳${parseFloat(netBalance.toFixed(2))}`,
      },
    ];

    let allPassed = true;
    let html = "";

    checks.forEach((c) => {
      if (!c.pass) allPassed = false;
      html += `
                <div class="check-item">
                    <span class="check-label">${c.label}</span>
                    <span class="check-status ${c.pass ? "status-pass" : "status-fail"}">
                        ${c.pass ? "✔" : "✖"} ${c.text}
                    </span>
                </div>
            `;
    });

    listEl.innerHTML = html;

    // --- STEP D: HANDLE BALANCE FIX HINT ---
    if (!isBalanceZero) {
      hintEl.style.display = "block";
      if (netBalance > 0) {
        // Surplus: Need to carry forward or refund
        hintEl.innerHTML = `💡 <strong>Surplus Funds: ৳${netBalance.toFixed(2)}</strong><br>You have extra cash. Please add an Expense entry labeled "Carry Forward to Next Month" for exactly ৳${netBalance.toFixed(2)} to zero this out.`;
      } else {
        // Deficit: Manager spent from pocket
        hintEl.innerHTML = `💡 <strong>Deficit: ৳${Math.abs(netBalance).toFixed(2)}</strong><br>The mess owes money (Negative Balance). Please add a Deposit entry labeled "Manager Input" for ৳${Math.abs(netBalance).toFixed(2)} to balance the books.`;
      }
    }

    // --- STEP E: UNLOCK FORM OR BLOCK ---
    if (allPassed) {
      document.getElementById("cycleBlockedMsg").style.display = "none";
      initNextCycleForm(); // Pre-fill dates
    } else {
      document.getElementById("cycleBlockedMsg").style.display = "block";
    }
  } catch (err) {
    console.error("Diagnostic Error:", err);
    listEl.innerHTML =
      '<div style="color:red">Diagnostics failed. Check console.</div>';
  }
}

// 3. Helper to Show/Init the Form
function initNextCycleForm() {
  const form = document.getElementById("cycleCloseForm");
  form.style.display = "block";

  // Small delay for animation
  setTimeout(() => (form.style.opacity = "1"), 50);

  // Populate Date Pickers (Same as before)
  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const monthSelect = document.getElementById("newCycleMonth");
  const yearInput = document.getElementById("newCycleYear");

  // Fill Month Dropdown if empty
  if (monthSelect.options.length === 0) {
    monthSelect.innerHTML = monthNames
      .map((m, i) => `<option value="${i}">${m}</option>`)
      .join("");
  }

  // Auto-select based on Old Cycle end date + 1 day
  const currentCycle = allCycles.find((c) => c.id == currentCycleId);
  let targetDate = new Date();
  if (currentCycle) {
    targetDate = parseLocalDate(currentCycle.end_date);
    targetDate.setDate(targetDate.getDate() + 1);
  }

  monthSelect.value = targetDate.getMonth();
  yearInput.value = targetDate.getFullYear();

  updateCycleFields(); // Trigger date calculation
}

// 2. Helper to calculate dates when Month/Year changes
function updateCycleFields() {
  const month = parseInt(document.getElementById("newCycleMonth").value);
  const year = parseInt(document.getElementById("newCycleYear").value);

  // Calculate first and last day of selected month
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0); // Day 0 of next month is last day of this month

  // Format for inputs (YYYY-MM-DD)
  document.getElementById("newCycleStart").value = toLocalISO(firstDay);
  document.getElementById("newCycleEnd").value = toLocalISO(lastDay);
  document.getElementById("newCycleName").value =
    `${monthNames[month]} ${year}`;
}

// Attach change listeners
document
  .getElementById("newCycleMonth")
  .addEventListener("change", updateCycleFields);
document
  .getElementById("newCycleYear")
  .addEventListener("change", updateCycleFields);

// 3. Handle the Final Submission
document
  .getElementById("cycleCloseForm")
  .addEventListener("submit", async (e) => {
    e.preventDefault();

    // Retention rule (database): cycles that ended more than 12 months before the
    // new cycle starts are deleted automatically when it is created — show which.
    let purgeNote = "";
    try {
      const { data: old } = await supabase.rpc("cycles_due_for_purge", {
        p_new_start: document.getElementById("newCycleStart").value,
      });
      if (old && old.length) {
        purgeNote = `\n\n🧹 Data older than 12 months will be deleted permanently: ${old.map((c) => c.name).join(", ")} (meals, deposits, expenses, dues, reports). Download a Full Data Export first if you want a copy.`;
      }
    } catch (_) { /* preview is optional */ }

    if (
      !(await uiConfirm(
        "Close this cycle and start the new one?",
        "Final balances are calculated and dues are carried forward in whole taka (balances under ৳2 go to the round-off). Everyone moves to the new cycle. This cannot be undone." + purgeNote,
        { danger: true, confirmText: "Close cycle" },
      ))
    )
      return;

    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = "Processing Balances...";
    btn.disabled = true;

    try {
      const name = document.getElementById("newCycleName").value;
      const start = document.getElementById("newCycleStart").value;
      const end = document.getElementById("newCycleEnd").value;

      // One database step: checks, closes this cycle, opens the next one, carries dues
      // (whole taka; balances under ৳2 go to the round-off) and attaches held meals.
      const { data: res, error: closeErr } = await supabase.rpc("close_cycle", {
        p_name: name, p_start: start, p_end: end,
      });
      if (closeErr) throw closeErr;

      // Success Cleanup
      const actor = currentUser.members ? currentUser.members.name : "Admin";
      await logActivity(
        `📊 Monthly Cycle Settled: Cycle "${name}" (${start} to ${end}) finalized by ${actor}! All balances & carried dues calculated.`,
        "cycle",
        null
      );
      // Monthly PDF report for everyone (stored + notification). A failure here never blocks the close.
      if (res?.closed && typeof publishCycleReport === "function") {
        btn.textContent = "Making the monthly report…";
        try { await publishCycleReport(res.closed); } catch (repErr) { console.warn("Report not saved:", repErr); }
      }
      showNotification(`Cycle closed · ${res?.carried ?? 0} due(s) carried${Math.abs(res?.round_off || 0) >= 0.01 ? ` · round-off ৳${Number(res.round_off).toFixed(2)}` : ""}`, "success");
      location.reload(); // Hard refresh to reset all state
    } catch (err) {
      console.error(err);
      showNotification(niceError(err), "error");
      btn.textContent = "Confirm & Finalize";
      btn.disabled = false;
    }
  });

// Helper: Calculate member balances for current cycle
async function calculateMemberBalances(cycleId) {
  const bal = await fetchCycleBalances(cycleId, { fresh: true });
  return bal.members.map((m) => ({ member_id: m.member_id, member_name: m.name, balance: m.balance }));
}

// ============================================
// DUE SETTLEMENT UI
// ============================================

// ==========================================
// LOAD DUE SETTLEMENT (WITH THRESHOLD)
// ==========================================

async function loadDueSettlement() {
  dlog("🔍 Loading due settlement for cycle:", currentCycleId);

  if (!currentCycleId) {
    // Hide card if no cycle
    const card = document.getElementById("dueSettlementCard");
    if (card) card.style.display = "none";
    return;
  }

  try {
    // Fetch dues for current cycle
    const { data: dues, error } = await supabase
      .from("cycle_dues")
      .select(
        "*, members(name), from_cycle:cycles!cycle_dues_from_cycle_id_fkey(name)",
      )
      .eq("to_cycle_id", currentCycleId)
      .order("due_amount", { ascending: true });

    if (error) throw error;

    const card = document.getElementById("dueSettlementCard");
    if (!card) return;

    // --- FILTER LOGIC (THE FIX) ---
    const activeDues =
      dues?.filter((d) => {
        // 1. Ignore if explicitly marked 'settled'
        if (d.status === "settled") return false;

        // 2. Calculate Real Remaining Amount
        // (Using absolute values handles both Debtors[-] and Creditors[+])
        const remaining = Math.abs(d.due_amount) - Math.abs(d.settled_amount);

        // 3. THRESHOLD CHECK:
        // If remaining amount is less than 1 Taka, hide it (treat as settled)
        if (remaining < 1) return false;

        return true;
      }) || [];

    // --- SHOW/HIDE CARD ---
    if (activeDues.length === 0) {
      card.style.display = "none";
      return;
    }

    card.style.display = "block";

    // Split Data
    const debtors = activeDues.filter((d) => d.due_amount < 0);
    const creditors = activeDues.filter((d) => d.due_amount > 0);

    // Render Debtors (People who owe money)
    const debtorsList = document.getElementById("debtorsList");
    if (debtors.length === 0) {
      debtorsList.innerHTML =
        '<div style="text-align:center; padding:15px; font-size:11px; color:var(--text-secondary);">No significant debts</div>';
    } else {
      debtorsList.innerHTML = debtors
        .map((d) => renderDueItem(d, "debtor"))
        .join("");
    }

    // Render Creditors (People owed money)
    const creditorsList = document.getElementById("creditorsList");
    if (creditors.length === 0) {
      creditorsList.innerHTML =
        '<div style="text-align:center; padding:15px; font-size:11px; color:var(--text-secondary);">No pending credits</div>';
    } else {
      creditorsList.innerHTML = creditors
        .map((d) => renderDueItem(d, "creditor"))
        .join("");
    }
  } catch (err) {
    console.error("Due settlement error:", err);
  }
}

function renderDueItem(due, type) {
  const absAmount = Math.abs(due.due_amount);
  const settled = Math.abs(due.settled_amount);
  const remaining = absAmount - settled;
  const progress = (settled / absAmount) * 100;

  const statusClass =
    due.status === "pending"
      ? "due-status-pending"
      : due.status === "settling"
        ? "due-status-settling"
        : "due-status-settled";

  return `
    <div class="due-item ${type}">
        <div class="due-item-header">
            <div class="due-item-name">${escapeHtml(due.members.name)}</div>
            <div class="due-item-amount ${type === "debtor" ? "balance-negative" : "balance-positive"}">
                ${formatCurrency(remaining)}
            </div>
        </div>
        <div style="font-size: 11px; color: var(--text-secondary); margin-bottom: 5px;">
            From: ${escapeHtml(due.from_cycle?.name || "an older cycle")} 
            <span class="due-status-badge ${statusClass}">${due.status}</span>
        </div>
        <div class="due-progress-bar">
            <div class="due-progress-fill" style="width: ${progress}%"></div>
        </div>
        <div style="font-size: 10px; color: var(--text-secondary); margin-top: 4px;">
            Settled: ${formatCurrency(settled)} / ${formatCurrency(absAmount)} (${progress.toFixed(0)}%)
        </div>
    </div>
    `;
}

// [REMOVED] loadSummary override — loadDueSettlement is already called inside loadSummary directly.

// ============================================
// NEW MONTH WITHOUT A NEW CYCLE — meals are on hold
// The database files every meal row by its date (migration 08). Dates after the
// active cycle's end belong to no cycle yet, so they are held and do not count
// anywhere; creating the next cycle attaches them automatically.
// ============================================
function renderCycleNotice() {
  const box = document.getElementById("dashCycleNotice");
  if (!box) return;
  const cycle = (allCycles || []).find((c) => c.id == currentCycleId);
  const today = toLocalISO(new Date());
  if (!cycle || !cycle.end_date || today < cycle.end_date) { box.innerHTML = ""; return; }
  if (today === cycle.end_date) {
    // Last day: staff get a heads-up to settle money before tonight
    if (!isStaff()) { box.innerHTML = ""; return; }
    box.innerHTML = `
      <div class="cycle-hold-notice" role="status">
        <div class="chn-ico">⏳</div>
        <div class="chn-body">
          <strong>${escapeHtml(cycle.name)} ends tonight</strong>
          <span>Settle pending deposits, expenses and dues, then close it and create the next cycle. Meals after tonight wait for the new cycle.</span>
        </div>
      </div>`;
    return;
  }
  const fmt = (iso) => parseLocalDate(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const from = parseLocalDate(cycle.end_date);
  from.setDate(from.getDate() + 1);
  const staff = isStaff();
  box.innerHTML = `
    <div class="cycle-hold-notice" role="status">
      <div class="chn-ico">⏸️</div>
      <div class="chn-body">
        <strong>${escapeHtml(cycle.name)} has ended</strong>
        <span>Meals from ${fmt(toLocalISO(from))} are saved and on hold. They count in the new cycle once ${staff ? "you create it" : "an admin creates it"}.</span>
      </div>
      ${staff ? `<button type="button" class="chn-btn" onclick="document.getElementById('closeMonthBtn')?.click()">Close &amp; start new</button>` : ""}
    </div>`;
}

// ============================================
// VIEWING A PAST CYCLE — clear bar with a way back to the current one
// ============================================
function renderPastCycleBar() {
  const main = document.getElementById("mainContent");
  if (!main) return;
  let bar = document.getElementById("pastCycleBar");
  const active = (allCycles || []).find((c) => c.is_active);
  const viewing = (allCycles || []).find((c) => c.id == currentCycleId);
  if (!active || !viewing || viewing.id == active.id) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "pastCycleBar";
    bar.className = "past-cycle-bar";
    bar.setAttribute("role", "status");
    main.prepend(bar);
  }
  bar.innerHTML = `
    <span class="pcb-text">📁 Viewing <strong>${escapeHtml(viewing.name)}</strong> · closed cycle</span>
    <button type="button" class="pcb-btn" onclick="backToCurrentCycle()">Back to ${escapeHtml(active.name)}</button>`;
}
function backToCurrentCycle() {
  const active = (allCycles || []).find((c) => c.is_active);
  const sel = document.getElementById("cycleSelect");
  if (!active || !sel) return;
  sel.value = String(active.id);
  sel.dispatchEvent(new Event("change"));
}

// ============================================
// DATA HEALTH — database checks (health_check) with one-tap repairs (health_repair)
// ============================================
const HEALTH_FIX_LABEL = { attach: "Move to the right cycle", due_status: "Fix statuses", tiny_dues: "Clear into round-off" };
async function runHealthCheck() {
  const box = document.getElementById("healthResults");
  const btn = document.getElementById("healthRunBtn");
  if (!box) return;
  box.innerHTML = '<div class="loading">Checking…</div>';
  if (btn) btn.disabled = true;
  try {
    const { data, error } = await supabase.rpc("health_check");
    if (error) throw error;
    const issues = data?.issues || [];
    if (!issues.length) {
      box.innerHTML = `<div class="health-ok">✅ Everything looks right.</div>`;
      return;
    }
    const icon = { error: "⛔", warn: "⚠️", info: "ℹ️" };
    box.innerHTML = issues.map((i) => `
      <div class="health-item lvl-${escapeHtml(i.level)}">
        <div class="hi-ico">${icon[i.level] || "•"}</div>
        <div class="hi-body"><strong>${escapeHtml(i.title)}</strong><span>${escapeHtml(i.detail || "")}</span></div>
        ${i.fix ? `<button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="repairHealth('${escapeJsArg(i.fix)}', this)">${escapeHtml(HEALTH_FIX_LABEL[i.fix] || "Fix")}</button>` : ""}
      </div>`).join("");
  } catch (e) {
    box.innerHTML = `<div class="mc-empty">${escapeHtml(niceError(e))}</div>`;
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function repairHealth(key, btn) {
  if (key === "tiny_dues" && !(await uiConfirm("Clear tiny dues?",
    "Dues with less than ৳2 left are marked settled. The leftover goes to that cycle's round-off.", { confirmText: "Clear" }))) return;
  if (btn) { btn.disabled = true; btn.textContent = "Fixing…"; }
  try {
    const { data, error } = await supabase.rpc("health_repair", { p_key: key });
    if (error) throw error;
    showNotification(`Fixed ${data?.rows ?? 0} row(s)`, "success");
    if (typeof invalidateCycleBalances === "function") invalidateCycleBalances();
  } catch (e) {
    showNotification("Repair failed: " + niceError(e), "error");
  }
  runHealthCheck();
}
