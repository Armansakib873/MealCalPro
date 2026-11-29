// MealCal Pro — Formatting + HTML-escaping helpers
// (Loaded as a classic script; shares global scope with the other js/*.js files. Load order is set in index.html.)

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Escape user-supplied text before putting it inside innerHTML / attributes.
 * Data is stored raw in the database; escaping happens only at render time.
 */
function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escape text used as a single-quoted JS string inside an inline onclick="" attribute. */
function escapeJsArg(value) {
  return escapeHtml(String(value ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'"));
}

/** Plain-text money: "৳1,250" / "৳1,250.50" / "−৳40". Safe for textContent, toasts and dialogs. */
function formatTk(amount) {
  const n = Number(amount || 0);
  const abs = Math.abs(n);
  const whole = Math.round(abs * 100) % 100 === 0;
  const s = abs.toLocaleString("en-IN", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return (n < 0 ? "−৳" : "৳") + s;
}

function formatCurrency(amount) {
  const isNegative = amount < 0;
  // We get absolute value for the numbers, but keep track of sign
  const val = Math.abs(parseFloat(amount || 0)).toFixed(2);
  const [integerPart, decimalPart] = val.split(".");

  // Add the negative sign if needed
  const signPrefix = isNegative ? "-" : "";

  return `${signPrefix}৳ <span class="amt-whole">${toBn(integerPart)}</span><span class="amt-decimal">.${toBn(decimalPart)}</span>`;
}

// This function handles both the name 'formatDate' and adds the Time
function formatDate(dateString) {
  if (!dateString) return "-";
  const date = new Date(dateString);

  // Formats to: 02 Jan • 10:30 AM
  return (
    date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) +
    " • " +
    date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
  );
}

// Utility: Prevents a function from running too many times in a short period
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Save only the given meal-card fields for one member + date.
 * Updates the existing card (only those columns), or creates the card if it doesn't exist yet,
 * filling the other meal from the member's defaults. Never re-sends values the user didn't change,
 * so a locked slot on the same card (e.g. the previous session's Day) can't block the save.
 * @param {number} memberId
 * @param {string} planDate  YYYY-MM-DD
 * @param {object} fields    e.g. { night_count: 1 } or { guest_day_count: 2 }
 */
async function saveMealPlanFields(memberId, planDate, fields) {
  const { data, error } = await supabase
    .from("meal_plans")
    .update(fields)
    .eq("member_id", memberId)
    .eq("plan_date", planDate)
    .select("id");
  if (error) throw error;
  if (data && data.length) return;

  const m = (allMembers || []).find((x) => x.id === memberId) || {};
  const running = !m.meal_shutdown_at;
  const row = {
    member_id: memberId,
    plan_date: planDate,
    day_count: m.default_day_on && running ? 1 : 0,
    night_count: m.default_night_on && running ? 1 : 0,
    guest_day_count: 0,
    guest_night_count: 0,
    ...fields,
  };
  const { error: insErr } = await supabase.from("meal_plans").insert(row);
  if (insErr) {
    // Someone (or the daily job) created the card in the meantime → update it instead
    if (/duplicate|unique/i.test(insErr.message)) {
      const { error: e2 } = await supabase.from("meal_plans").update(fields).eq("member_id", memberId).eq("plan_date", planDate);
      if (e2) throw e2;
      return;
    }
    throw insErr;
  }
}
