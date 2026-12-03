// MealCal Pro — Phase 4: Mess Settings + branding, tracker bulk edit (keyboard + undo),
// monthly PDF report, first-time tour, swipe between sessions.
// (Classic script; shares global scope. Loaded after smart.js.)

// ============================================
// MESS SETTINGS (admin) + BRANDING (everyone)
// ============================================
function applyBranding() {
  const name = (appConfig?.mess_name || "").trim() || "MealCal Pro";
  const logo = (appConfig?.mess_logo || "").trim();
  const nameEl = document.querySelector(".app-header .app-logo");
  if (nameEl) nameEl.textContent = name;
  const img = document.querySelector(".app-header .header-logo-icon");
  if (img) img.src = /^https:\/\//.test(logo) ? logo : "Mealcal_logo.png";
  document.title = name === "MealCal Pro" ? "MealCal Pro" : `${name} · MealCal Pro`;
}

function renderMessSettings() {
  const box = document.getElementById("messSettingsCard");
  if (!box) return;
  if (!isAdminUser()) { box.innerHTML = ""; return; }
  const c = appConfig || {};
  const on = (v, d = true) => (v == null || v === "" ? d : String(v) === "true");
  const ret = parseInt(c.retention_months || "12", 10);
  box.innerHTML = `
    <div class="card mess-card">
      <div class="card-header"><h3 class="card-title">🏠 ${t("Mess settings")}</h3></div>
      <div class="ms-grid">
        <label class="ms-field"><span>${t("Mess name")}</span>
          <input type="text" id="msName" class="form-input" maxlength="40" value="${escapeHtml(c.mess_name || "")}" placeholder="MealCal Pro"></label>
        <div class="ms-field"><span>${t("Logo")}</span>
          <div class="set-photo">
            <img id="msLogoPrev" src="${escapeHtml(/^https:\/\//.test(c.mess_logo || "") ? c.mess_logo : "Mealcal_logo.png")}" alt="" width="44" height="44" style="border-radius:12px;object-fit:cover">
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="pickMessLogo()">${t("Upload logo")}</button>
            ${c.mess_logo ? `<button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="document.getElementById('msLogoPrev').src='Mealcal_logo.png';document.getElementById('msLogoPrev').dataset.url=''">${t("Remove")}</button>` : ""}
          </div></div>
        <label class="ms-field"><span>${t("Keep history")}</span>
          <select id="msRetention" class="form-input">${[3, 6, 9, 12, 18, 24, 36].map((n) => `<option value="${n}" ${n === ret ? "selected" : ""}>${n} ${t("months")}</option>`).join("")}</select>
          <small>${t("Older months are deleted when a new month is created.")}</small></label>
        <label class="ms-field"><span>${t("Small-change limit (৳)")}</span>
          <input type="number" id="msSmall" class="form-input" min="0" max="10" step="0.5" value="${escapeHtml(c.small_change_limit || "2")}">
          <small>${t("Balances under this are not carried to the next month.")}</small></label>
        <div class="ms-field"><span>${t("New members start with")}</span>
          <div class="ms-toggles">
            <label><input type="checkbox" id="msDefNight" ${on(c.default_night_on) ? "checked" : ""}> 🌙 রাত ${t("ON")}</label>
            <label><input type="checkbox" id="msDefDay" ${on(c.default_day_on) ? "checked" : ""}> ☀️ দুপুর ${t("ON")}</label>
          </div></div>
      </div>
      <div class="ms-foot">
        <small>${t("Lock time, auto-entry time and Ramadan mode are in System Settings.")}</small>
        <button type="button" class="ui-btn ui-btn-primary" id="msSaveBtn" onclick="saveMessSettings()">💾 ${t("Save")}</button>
      </div>
    </div>`;
}

async function pickMessLogo() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      showNotification(t("Uploading photo…"), "info");
      const blob = await _squareImage(f, 256);
      const path = `mess/logo-${Date.now()}.jpg`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
      if (error) throw error;
      const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      const prev = document.getElementById("msLogoPrev");
      if (prev) { prev.src = url; prev.dataset.url = url; }
      showNotification(t("Logo ready — tap Save"), "success");
    } catch (e) {
      showNotification(t("Could not upload photo") + ": " + niceError(e), "error");
    }
  };
  input.click();
}

async function saveMessSettings() {
  const btn = document.getElementById("msSaveBtn");
  const prev = document.getElementById("msLogoPrev");
  const logo = prev?.dataset.url !== undefined ? prev.dataset.url : (appConfig.mess_logo || "");
  const payload = {
    mess_name: document.getElementById("msName").value.trim(),
    mess_logo: logo,
    retention_months: parseInt(document.getElementById("msRetention").value, 10),
    small_change_limit: Number(document.getElementById("msSmall").value || 2),
    default_night_on: document.getElementById("msDefNight").checked,
    default_day_on: document.getElementById("msDefDay").checked,
  };
  if (btn) btn.disabled = true;
  try {
    const { error } = await supabase.rpc("save_mess_settings", { p: payload });
    if (error) throw error;
    Object.assign(appConfig, Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, String(v)])));
    applyBranding();
    renderMessSettings();
    showNotification(t("Mess settings saved"), "success");
  } catch (e) {
    showNotification(niceError(e), "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ============================================
// TRACKER BULK EDIT — select cells / rows / columns, set রাত or দুপুর ON/OFF, undo.
// Keyboard: arrows move, Enter opens (or selects in bulk mode), Space selects, Ctrl+Z undo.
// ============================================
let _bulkOn = false;
const _bulkSel = new Set();      // "memberId|sessionDate"
const _bulkUndo = [];            // stack of previous-value lists

function setupTrackerBulk(table) {
  if (!table) return;
  const staff = isStaff();
  let bar = document.getElementById("trackerBulkBar");
  const wrap = table.closest(".matrix-premium-wrapper") || table.parentElement;
  if (!bar && staff) {
    bar = document.createElement("div");
    bar.id = "trackerBulkBar";
    bar.className = "bulk-bar";
    wrap.parentElement.insertBefore(bar, wrap);
  }
  if (bar) renderBulkBar();
  _bulkSel.forEach((k) => {
    const [m, d] = k.split("|");
    table.querySelector(`.cell-split-premium[data-m="${m}"][data-d="${d}"]`)?.classList.add("bulk-sel");
  });
  table.classList.toggle("bulk-mode", _bulkOn);
  if (table._bulkBound) return;
  table._bulkBound = true;

  // In bulk mode a tap selects instead of opening the edit box
  table.addEventListener("click", (e) => {
    if (!_bulkOn) return;
    const cell = e.target.closest(".cell-split-premium");
    const row = e.target.closest("td[data-row]");
    const col = e.target.closest("th[data-col]");
    if (!cell && !row && !col) return;
    e.preventDefault(); e.stopPropagation();
    if (cell) toggleBulkCell(cell);
    else if (row) selectBulkLine(table, `.cell-split-premium[data-d="${row.dataset.row}"]`);
    else selectBulkLine(table, `.cell-split-premium[data-m="${col.dataset.col}"]`);
  }, true);

  table.addEventListener("keydown", (e) => {
    const cell = e.target.closest?.(".cell-split-premium");
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && staff) { e.preventDefault(); undoBulk(); return; }
    if (!cell) return;
    const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (moves[e.key]) {
      e.preventDefault();
      const td = cell.closest("td"), tr = td.parentElement;
      const ci = [...tr.children].indexOf(td), rows = [...tr.parentElement.children], ri = rows.indexOf(tr);
      const [dr, dc] = moves[e.key];
      const target = rows[ri + dr]?.children[ci + dc]?.querySelector(".cell-split-premium");
      if (target) { target.focus(); if (e.shiftKey && _bulkOn) target.classList.contains("bulk-sel") || toggleBulkCell(target); }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (_bulkOn) toggleBulkCell(cell); else cell.click();
    } else if (e.key === " " && _bulkOn) {
      e.preventDefault(); toggleBulkCell(cell);
    }
  });
}

function toggleBulkCell(cell) {
  const k = `${cell.dataset.m}|${cell.dataset.d}`;
  if (_bulkSel.has(k)) { _bulkSel.delete(k); cell.classList.remove("bulk-sel"); }
  else { _bulkSel.add(k); cell.classList.add("bulk-sel"); }
  renderBulkBar();
}
function selectBulkLine(table, selector) {
  const cells = [...table.querySelectorAll(selector)];
  const allOn = cells.every((c) => _bulkSel.has(`${c.dataset.m}|${c.dataset.d}`));
  cells.forEach((c) => {
    const k = `${c.dataset.m}|${c.dataset.d}`;
    if (allOn) { _bulkSel.delete(k); c.classList.remove("bulk-sel"); } else { _bulkSel.add(k); c.classList.add("bulk-sel"); }
  });
  renderBulkBar();
}
function clearBulk() {
  _bulkSel.clear();
  document.querySelectorAll(".bulk-sel").forEach((c) => c.classList.remove("bulk-sel"));
  renderBulkBar();
}
function toggleBulkMode() {
  _bulkOn = !_bulkOn;
  if (!_bulkOn) clearBulk();
  document.getElementById("masterMatrixTable")?.classList.toggle("bulk-mode", _bulkOn);
  renderBulkBar();
}
function renderBulkBar() {
  const bar = document.getElementById("trackerBulkBar");
  if (!bar) return;
  const n = _bulkSel.size;
  bar.innerHTML = `
    <button type="button" class="ui-btn ${_bulkOn ? "ui-btn-primary" : "ui-btn-ghost"} ui-btn-sm" onclick="toggleBulkMode()" aria-pressed="${_bulkOn}">☑️ ${t(_bulkOn ? "Done" : "Bulk edit")}</button>
    ${_bulkOn ? `
      <span class="bulk-count">${n} ${t("selected")}</span>
      <span class="bulk-hint">${t("Tap cells, a date or a name")}</span>
      <div class="bulk-actions">
        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" ${n ? "" : "disabled"} onclick="applyBulk('night',1)">🌙 ${t("ON")}</button>
        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" ${n ? "" : "disabled"} onclick="applyBulk('night',0)">🌙 ${t("OFF")}</button>
        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" ${n ? "" : "disabled"} onclick="applyBulk('day',1)">☀️ ${t("ON")}</button>
        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" ${n ? "" : "disabled"} onclick="applyBulk('day',0)">☀️ ${t("OFF")}</button>
        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" ${n ? "" : "disabled"} onclick="clearBulk()">${t("Clear")}</button>
      </div>` : ""}
    <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm bulk-undo" ${_bulkUndo.length ? "" : "disabled"} onclick="undoBulk()" title="Ctrl+Z">↶ ${t("Undo")}</button>`;
}
async function applyBulk(slot, value) {
  if (!_bulkSel.size) return;
  const items = [..._bulkSel].map((k) => { const [m, d] = k.split("|"); return { member_id: parseInt(m, 10), session_date: d, [slot]: value }; });
  const label = `${slot === "night" ? "Night" : "Day"} ${value ? "ON" : "OFF"}`;
  if (items.length > 20 && !(await uiConfirm(t("Change many cells?"), `${items.length} ${t("cells")} → ${label}`, { confirmText: t("Apply") }))) return;
  try {
    const { data, error } = await supabase.rpc("tracker_bulk_set", { p_items: items, p_label: label });
    if (error) throw error;
    _bulkUndo.push({ prev: data.previous, label });
    if (_bulkUndo.length > 20) _bulkUndo.shift();
    showNotification(`${data.cells} ${t("cells")} · ${label}`, "success");
    clearBulk();
    if (typeof invalidateCycleBalances === "function") invalidateCycleBalances();
    await loadMasterTracker();
  } catch (e) {
    showNotification(niceError(e), "error");
  }
}
async function undoBulk() {
  const last = _bulkUndo.pop();
  if (!last) return;
  try {
    const { error } = await supabase.rpc("tracker_bulk_set", { p_items: last.prev, p_label: "Undo " + last.label });
    if (error) throw error;
    showNotification(t("Undone"), "success");
    if (typeof invalidateCycleBalances === "function") invalidateCycleBalances();
    await loadMasterTracker();
  } catch (e) {
    _bulkUndo.push(last);
    showNotification(niceError(e), "error");
  }
  renderBulkBar();
}

// ============================================
// MONTHLY PDF REPORT
// ============================================
let _pdfLoading = null;
function ensurePDF() {
  if (window.jspdf?.jsPDF?.API?.autoTable) return Promise.resolve();
  if (_pdfLoading) return _pdfLoading;
  const load = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load the PDF library — check your internet.")); document.head.appendChild(s); });
  _pdfLoading = load("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js")
    .then(() => load("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js"))
    .catch((e) => { _pdfLoading = null; throw e; });
  return _pdfLoading;
}
// PDF core fonts have no Bangla / ৳ — keep text readable
const _pdfText = (s) => String(s ?? "").replace(/৳/g, "Tk ").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();
const _tk = (n) => "Tk " + (Math.round(Number(n || 0) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

async function buildCycleReportPDF(cycleId) {
  await ensurePDF();
  const d = await getCycleData(cycleId);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const mess = _pdfText((appConfig?.mess_name || "").trim() || "MealCal Pro");
  const c = d.cycle || {};
  const W = doc.internal.pageSize.getWidth();
  const accent = [243, 156, 18];

  doc.setFillColor(...accent); doc.rect(0, 0, W, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(30, 41, 59);
  doc.text(mess, 40, 48);
  doc.setFontSize(12); doc.setFont("helvetica", "normal"); doc.setTextColor(100, 116, 139);
  doc.text(`Monthly report · ${_pdfText(c.name)} · ${c.start_date || ""} to ${c.end_date || ""}`, 40, 66);
  doc.text(`Generated ${new Date().toLocaleString("en-GB")}`, 40, 81);

  const stats = [
    ["Meal rate", _tk(d.rate)], ["Total meals", String(Math.round(d.totalMeals * 10) / 10)],
    ["Total bazar", _tk(d.totalExpense)], ["Total deposits", _tk(d.deposits.reduce((s, x) => s + Number(x.amount || 0), 0))],
    ["Round-off", _tk(d.roundOff || 0)], ["Members", String(d.members.length)],
  ];
  doc.autoTable({ startY: 96, theme: "plain", body: [stats.slice(0, 3).flat(), stats.slice(3).flat()],
    styles: { fontSize: 10, cellPadding: 6 }, columnStyles: { 0: { fontStyle: "bold" }, 2: { fontStyle: "bold" }, 4: { fontStyle: "bold" } } });

  const head = { fillColor: accent, textColor: 255, fontStyle: "bold" };
  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(30, 41, 59);
  doc.text("Member balances", 40, doc.lastAutoTable.finalY + 26);
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 34, headStyles: head, styles: { fontSize: 9 },
    head: [["Member", "Night", "Day", "Guests", "Meals", "Cost", "Paid", "Balance"]],
    body: d.members.slice().sort((a, b) => a.name.localeCompare(b.name)).map((m) => [
      _pdfText(m.name), m.night, m.day, m.guest, Math.round(m.meals * 10) / 10, _tk(m.cost), _tk(m.deposits), _tk(m.balance)]),
    didParseCell: (h) => { if (h.section === "body" && h.column.index === 7) h.cell.styles.textColor = String(h.cell.raw).includes("-") ? [220, 38, 38] : [5, 150, 105]; },
  });

  const nameOf = Object.fromEntries((allMembers || []).map((m) => [m.id, m.name]));
  doc.text("Expenses", 40, doc.lastAutoTable.finalY + 26);
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 34, headStyles: head, styles: { fontSize: 8.5 },
    head: [["Date", "Shopper", "Category", "Items", "Amount"]],
    body: d.expenses.slice().sort((a, b) => String(a.expense_date).localeCompare(b.expense_date)).map((e) => [
      e.expense_date, _pdfText(nameOf[e.member_id] || ""), _pdfText(e.category || "Bazar"), _pdfText(e.description) || "-", _tk(e.amount)]),
  });
  doc.text("Deposits", 40, doc.lastAutoTable.finalY + 26);
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 34, headStyles: head, styles: { fontSize: 8.5 },
    head: [["Date", "Member", "Type", "Amount"]],
    body: d.deposits.slice().sort((a, b) => String(a.created_at).localeCompare(b.created_at)).map((x) => [
      new Date(x.created_at).toLocaleDateString("en-GB"), _pdfText(nameOf[x.member_id] || ""), _pdfText(x.label) || "Deposit", _tk(x.amount)]),
  });

  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(148, 163, 184);
    doc.text(`${mess} · ${_pdfText(c.name)} · page ${i} of ${pages}`, 40, doc.internal.pageSize.getHeight() - 20);
  }
  return { blob: doc.output("blob"), fileName: `MealCal_${String(c.name || "cycle").replace(/[^a-z0-9]/gi, "_")}_report.pdf` };
}

/** Make the report and store it for everyone (staff), then notify. Used right after closing a month. */
async function publishCycleReport(cycleId) {
  const { blob, fileName } = await buildCycleReportPDF(cycleId);
  const path = `cycle-${cycleId}/${fileName}`;
  const { error } = await supabase.storage.from("reports").upload(path, blob, { contentType: "application/pdf", upsert: true });
  if (error) throw error;
  const { error: e2 } = await supabase.rpc("set_cycle_report", { p_cycle: cycleId, p_path: path });
  if (e2) throw e2;
  return path;
}

/** Open a month's report: the stored one if it exists, otherwise build it now. */
async function openCycleReport(cycleId) {
  cycleId = parseInt(cycleId, 10);
  try {
    showNotification(t("Preparing report…"), "info");
    let cyc = (allCycles || []).find((c) => c.id === cycleId);
    if (cyc && !cyc.report_path) {
      const { data } = await supabase.from("cycles").select("report_path").eq("id", cycleId).maybeSingle();
      if (data?.report_path) cyc.report_path = data.report_path;
    }
    if (cyc?.report_path) {
      const { data, error } = await supabase.storage.from("reports").download(cyc.report_path);
      if (!error && data) { await deliverFile(new Blob([data], { type: "application/pdf" }), cyc.report_path.split("/").pop()); return; }
    }
    const { blob, fileName } = await buildCycleReportPDF(cycleId);
    await deliverFile(blob, fileName);
    if (isStaff() && cyc && !cyc.is_active) publishCycleReport(cycleId).then((p) => { cyc.report_path = p; }).catch(() => {});
  } catch (e) {
    showNotification(t("Could not make the report") + ": " + niceError(e), "error");
  }
}

// ============================================
// FIRST-TIME TOUR (once per member; "Show tour again" in Settings)
// ============================================
const TOUR_STEPS = [
  { sel: "#dbLockRing, .db-session", title: "Meal lock timer", text: "Shows how long you can still change tonight's meals." },
  { sel: "#dbMyNight", title: "Your meal switch", text: "Green = you eat. Tap to switch a meal off or on. ＋ Guest adds guests." },
  { sel: "#dbMyBalance", title: "Your balance", text: "What you have left (or owe) at today's meal rate." },
  { sel: "#globalAddBtn, .db-actions", title: "Add money or bazar", text: "Add a deposit or an expense in 3 taps. An admin approves it." },
  { sel: "#notifBellBtn", title: "Notifications", text: "Every change in the mess shows up here." },
  { sel: "#sidebarMe, [data-page='settings']", title: "Make it yours", text: "Settings: photo, style, colour, font and বাংলা." },
];
let _tourI = 0;
function maybeStartTour() {
  try { if (getPrefs().toured) return; } catch (_) { return; }
  setTimeout(() => { if (getActivePage?.() === "dashboard" && !document.querySelector(".ui-dialog-backdrop.open")) startTour(); }, 1500);
}
function startTour() { _tourI = 0; _tourStep(); }
function _tourVisible(sel) {
  for (const s of sel.split(",")) {
    const el = document.querySelector(s.trim());
    if (el && el.offsetParent !== null && el.getBoundingClientRect().width > 0) return el;
  }
  return null;
}
function _tourStep() {
  document.getElementById("tourLayer")?.remove();
  while (_tourI < TOUR_STEPS.length && !_tourVisible(TOUR_STEPS[_tourI].sel)) _tourI++;
  if (_tourI >= TOUR_STEPS.length) return endTour();
  const step = TOUR_STEPS[_tourI], el = _tourVisible(step.sel);
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  setTimeout(() => {
    const r = el.getBoundingClientRect(), pad = 8;
    const layer = document.createElement("div");
    layer.id = "tourLayer";
    layer.className = "tour-layer";
    const below = r.bottom + 180 < window.innerHeight;
    layer.innerHTML = `
      <div class="tour-hole" style="top:${r.top - pad}px;left:${r.left - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div>
      <div class="tour-tip" role="dialog" aria-live="polite" style="${below ? `top:${r.bottom + 14}px` : `bottom:${window.innerHeight - r.top + 14}px`};left:${Math.max(12, Math.min(window.innerWidth - 312, r.left))}px">
        <b>${escapeHtml(t(step.title))}</b><p>${escapeHtml(t(step.text))}</p>
        <div class="tour-foot"><span>${_tourI + 1}/${TOUR_STEPS.length}</span>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="endTour()">${t("Skip")}</button>
          <button type="button" class="ui-btn ui-btn-primary ui-btn-sm" onclick="_tourI++;_tourStep()">${t(_tourI === TOUR_STEPS.length - 1 ? "Done" : "Next")}</button></div>
      </div>`;
    document.body.appendChild(layer);
  }, 350);
}
function endTour() {
  document.getElementById("tourLayer")?.remove();
  try { setPref({ toured: true }); } catch (_) {}
}
window.addEventListener("resize", () => { if (document.getElementById("tourLayer")) _tourStep(); });

// ============================================
// SWIPE between bazar sessions (daily meal counts card)
// ============================================
(function bindReportSwipe() {
  let x0 = null, y0 = null;
  document.addEventListener("touchstart", (e) => {
    if (!e.target.closest("#trackerMealReports")) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
    if (typeof stepMealReport === "function") stepMealReport(dx > 0 ? 1 : -1);   // right = older, left = newer
  }, { passive: true });
})();
