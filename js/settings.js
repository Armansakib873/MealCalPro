// MealCal Pro — Personal settings: UI style, colour, mode, font, size, density, corners,
// motion, language + profile photo. Saved on the device at once (no flash on reload)
// and to the member's account (user_settings.prefs) so it follows them everywhere.
// (Classic script; shares global scope. Loaded after ui.js.)

const PREF_DEFAULTS = {
  mode: "system",      // system | light | dark
  ui: "neumorphism",   // neumorphism | clay | classic | minimal | glass | colourful
  accent: "orange",    // orange | emerald | ocean | rose | violet | teal | indigo | slate
  font: "inter",       // inter | hind | noto | baloo
  size: "md",          // sm | md | lg | xl
  density: "comfy",    // comfy | compact
  radius: "soft",      // soft | sharp | round
  motion: "full",      // full | reduce
  lang: "en",          // en | bn
  toured: false,       // first-time tour seen
  perf: "auto",        // auto | lite | full  (lite = no blur, light shadows, no animations)
};

const UI_STYLES = [
  { key: "neumorphism", cls: "st-neu", name: "Neumorphism", sub: "Soft, raised clay" },
  { key: "clay", cls: "st-clay", name: "Claymorphism", sub: "Puffy and playful" },
  { key: "classic", cls: "st-classic", name: "Classic", sub: "Clean white cards" },
  { key: "minimal", cls: "st-minimal", name: "Minimal", sub: "Flat, no shadows" },
  { key: "glass", cls: "st-glass", name: "Glass", sub: "Frosted panels" },
  { key: "colourful", cls: "st-colour", name: "Colourful", sub: "Soft pastel colours" },
];
const ACCENTS = [
  ["orange", "#f39c12", "Orange"], ["emerald", "#10b981", "Emerald"], ["ocean", "#0ea5e9", "Ocean"], ["rose", "#f43f5e", "Rose"],
  ["violet", "#8b5cf6", "Violet"], ["teal", "#14b8a6", "Teal"], ["indigo", "#6366f1", "Indigo"], ["slate", "#475569", "Slate"],
];
const FONTS = [
  { key: "inter", name: "Inter", sample: "Meal rate ৳68 · রাত দুপুর", css: null },
  { key: "hind", name: "Hind Siliguri", sample: "মিল রেট ৳৬৮ · রাত দুপুর", css: null },
  { key: "noto", name: "Noto Sans", sample: "মিল রেট ৳৬৮ · Meals", css: "Noto+Sans:wght@400;700&family=Noto+Sans+Bengali:wght@400;700" },
  { key: "baloo", name: "Baloo Da 2", sample: "মিল রেট ৳৬৮ · Meals", css: "Baloo+Da+2:wght@400;700" },
];

let _prefs = loadLocalPrefs();

function loadLocalPrefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem("mc_prefs") || "{}") || {}; } catch (_) {}
  // Older builds stored only the mode
  try { if (!p.mode && localStorage.getItem("mc_theme")) p.mode = localStorage.getItem("mc_theme"); } catch (_) {}
  return { ...PREF_DEFAULTS, ...p };
}
function getPrefs() { return { ..._prefs }; }
/** Low memory / few cores / data saver → "lite" look by default. */
function isSlowDevice() {
  const n = navigator;
  return !!((n.deviceMemory && n.deviceMemory <= 3) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4) || (n.connection && n.connection.saveData));
}

function _loadFont(key) {
  const f = FONTS.find((x) => x.key === key);
  if (!f || !f.css || document.getElementById("font-" + key)) return;
  const l = document.createElement("link");
  l.id = "font-" + key;
  l.rel = "stylesheet";
  l.href = `https://fonts.googleapis.com/css2?family=${f.css}&display=swap`;
  document.head.appendChild(l);
}

/** Put every preference on <html> (the CSS in design-system.css does the rest). */
function applyPrefs(p = _prefs) {
  const root = document.documentElement;
  root.setAttribute("data-ui", p.ui);
  root.setAttribute("data-accent", p.accent);
  root.setAttribute("data-font", p.font);
  root.setAttribute("data-size", p.size);
  root.setAttribute("data-density", p.density);
  root.setAttribute("data-radius", p.radius);
  root.setAttribute("data-motion", p.motion);
  root.setAttribute("lang", p.lang === "bn" ? "bn" : "en");
  root.setAttribute("data-perf", p.perf === "lite" || (p.perf !== "full" && isSlowDevice()) ? "lite" : "full");
  _loadFont(p.font);
  if (typeof applyTheme === "function") applyTheme(p.mode);
  if (typeof applyLanguage === "function") applyLanguage(p.lang);
}

let _prefSaveTimer = null;
/** Change one or more preferences: applies now, saves on this device now, to the account shortly after. */
function setPref(patch) {
  _prefs = { ..._prefs, ...patch };
  try { localStorage.setItem("mc_prefs", JSON.stringify(_prefs)); localStorage.setItem("mc_theme", _prefs.mode); } catch (_) {}
  applyPrefs();
  if (document.getElementById("settingsRoot")) renderSettingsPage();
  clearTimeout(_prefSaveTimer);
  _prefSaveTimer = setTimeout(savePrefsToAccount, 700);
}
async function savePrefsToAccount() {
  if (!currentUser?.member_id) return;
  try {
    const { error } = await supabase.rpc("save_my_prefs", { p_prefs: _prefs });
    if (error) throw error;
  } catch (e) {
    console.warn("Could not save settings to account:", e);
  }
}
/** After sign-in: the account's saved look wins over this device's. */
async function loadPrefsFromAccount() {
  if (!currentUser?.member_id) return;
  try {
    const { data } = await supabase.from("user_settings").select("prefs").eq("user_id", currentUser.member_id).maybeSingle();
    if (data?.prefs && Object.keys(data.prefs).length) {
      _prefs = { ...PREF_DEFAULTS, ...data.prefs };
      try { localStorage.setItem("mc_prefs", JSON.stringify(_prefs)); localStorage.setItem("mc_theme", _prefs.mode); } catch (_) {}
      applyPrefs();
    }
  } catch (_) {}
}
function resetPrefs() {
  setPref({ ...PREF_DEFAULTS, lang: _prefs.lang, toured: _prefs.toured });
  showNotification(t("Look reset to default"), "success");
}

// Sidebar shortcut (the old dark-mode switch)
function toggleDarkMode() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  setPref({ mode: isDark ? "light" : "dark" });
}
function setThemePref(mode) { setPref({ mode }); }
function getThemePref() { return _prefs.mode || "system"; }

// ============================================
// SETTINGS PAGE
// ============================================
function _seg(name, value, options) {
  return `<div class="seg-pills" role="radiogroup">${options.map(([v, label]) =>
    `<button type="button" role="radio" aria-checked="${value === v}" class="${value === v ? "on" : ""}" onclick="setPref({${name}:'${v}'})">${escapeHtml(t(label))}</button>`).join("")}</div>`;
}

function renderSettingsPage() {
  const root = document.getElementById("settingsRoot");
  if (!root) return;
  const p = _prefs;
  const me = (allMembers || []).find((m) => m.id === currentUser?.member_id) || currentUser?.members || {};
  root.innerHTML = `
    <div class="settings-wrap">
      <section class="settings-card">
        <h3>👤 ${escapeHtml(t("Profile photo"))}</h3>
        <div class="set-sub">${escapeHtml(t("Shown next to your name across the app."))}</div>
        <div class="set-photo">
          ${avatarHTML(me, "xl")}
          <div class="set-actions">
            <button type="button" class="ui-btn ui-btn-primary ui-btn-sm" onclick="pickAvatar()">${escapeHtml(t(me.avatar_url ? "Change photo" : "Upload photo"))}</button>
            ${me.avatar_url ? `<button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="removeAvatar()">${escapeHtml(t("Remove"))}</button>` : ""}
          </div>
        </div>
      </section>

      <section class="settings-card">
        <h3>🌗 ${escapeHtml(t("Mode"))}</h3>
        <div class="set-sub">${escapeHtml(t("Light, dark, or follow this device."))}</div>
        ${_seg("mode", p.mode, [["system", "Device"], ["light", "Light"], ["dark", "Dark"]])}
      </section>

      <section class="settings-card">
        <h3>🧱 ${escapeHtml(t("UI style"))}</h3>
        <div class="set-sub">${escapeHtml(t("How cards, buttons and panels look. Works with any colour."))}</div>
        <div class="style-grid">
          ${UI_STYLES.map((s) => `
            <button type="button" class="style-tile ${s.cls} ${p.ui === s.key ? "on" : ""}" aria-pressed="${p.ui === s.key}" onclick="setPref({ui:'${s.key}'})">
              <div class="st-prev"><i></i><i></i></div>
              <b>${escapeHtml(t(s.name))}</b><span>${escapeHtml(t(s.sub))}</span>
            </button>`).join("")}
        </div>
      </section>

      <section class="settings-card">
        <h3>🎨 ${escapeHtml(t("Colour"))}</h3>
        <div class="set-sub">${escapeHtml(t("Main colour for buttons, highlights and charts."))}</div>
        <div class="swatches">
          ${ACCENTS.map(([k, hex, name]) => `<button type="button" class="swatch ${p.accent === k ? "on" : ""}" style="background:${hex}" title="${escapeHtml(t(name))}" aria-label="${escapeHtml(t(name))}" aria-pressed="${p.accent === k}" onclick="setPref({accent:'${k}'})"></button>`).join("")}
        </div>
      </section>

      <section class="settings-card">
        <h3>🔤 ${escapeHtml(t("Font"))}</h3>
        <div class="set-sub">${escapeHtml(t("All fonts support Bangla."))}</div>
        <div class="font-grid">
          ${FONTS.map((f) => `<button type="button" class="font-tile ${p.font === f.key ? "on" : ""}" aria-pressed="${p.font === f.key}" onclick="setPref({font:'${f.key}'})" onmouseenter="_loadFont('${f.key}')">
              <b style="font-family:'${f.name}', sans-serif">${escapeHtml(f.name)}</b><span style="font-family:'${f.name}', sans-serif">${escapeHtml(f.sample)}</span></button>`).join("")}
        </div>
      </section>

      <section class="settings-card">
        <h3>📐 ${escapeHtml(t("Layout"))}</h3>
        <div class="set-row"><div class="set-label">${escapeHtml(t("Text size"))}</div>${_seg("size", p.size, [["sm", "Small"], ["md", "Normal"], ["lg", "Large"], ["xl", "Extra large"]])}</div>
        <div class="set-row"><div class="set-label">${escapeHtml(t("Spacing"))}</div>${_seg("density", p.density, [["comfy", "Comfortable"], ["compact", "Compact"]])}</div>
        <div class="set-row"><div class="set-label">${escapeHtml(t("Corners"))}</div>${_seg("radius", p.radius, [["sharp", "Sharp"], ["soft", "Soft"], ["round", "Round"]])}</div>
        <div class="set-row">
          <div class="set-label">${escapeHtml(t("Speed"))}<small>${escapeHtml(t(isSlowDevice() ? "This phone looks slow — Auto uses Lite" : "Lite turns off blur, heavy shadows and animations"))}</small></div>
          ${_seg("perf", p.perf, [["auto", "Auto"], ["lite", "Lite"], ["full", "Full"]])}
        </div>
        <div class="set-row">
          <div class="set-label">${escapeHtml(t("Reduce motion"))}<small>${escapeHtml(t("Turn off animations"))}</small></div>
          <button type="button" class="set-switch" role="switch" aria-checked="${p.motion === "reduce"}" aria-label="${escapeHtml(t("Reduce motion"))}" onclick="setPref({motion:'${p.motion === "reduce" ? "full" : "reduce"}'})"></button>
        </div>
      </section>

      <section class="settings-card">
        <h3>🌐 ${escapeHtml(t("Language"))}</h3>
        <div class="set-sub">${escapeHtml(t("English keeps the Bangla meal words. বাংলা uses simple everyday Bangla."))}</div>
        ${_seg("lang", p.lang, [["en", "English"], ["bn", "বাংলা"]])}
      </section>

      <section class="settings-card">
        <div class="set-row">
          <div class="set-label">${escapeHtml(t("Reset look"))}<small>${escapeHtml(t("Back to the default style, colour and sizes"))}</small></div>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="resetPrefs()">${escapeHtml(t("Reset"))}</button>
        </div>
        <div class="set-row">
          <div class="set-label">${escapeHtml(t("App tour"))}<small>${escapeHtml(t("A quick walk through the dashboard"))}</small></div>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" onclick="navigateToPage('dashboard').then(() => setTimeout(startTour, 400))">${escapeHtml(t("Show tour"))}</button>
        </div>
        <div class="set-sub" style="margin:8px 0 0">${escapeHtml(t("Your choices are saved to your account and follow you to any phone or computer."))}</div>
      </section>
    </div>`;
}

// ============================================
// AVATARS — one helper used everywhere
// ============================================
/** Round photo (or initial) for a member. size: xs | sm | md | lg | xl */
function avatarHTML(member, size = "sm", { off = false } = {}) {
  const m = member || {};
  const initial = escapeHtml(((m.name || "?").trim()[0] || "?").toUpperCase());
  const url = m.avatar_url && /^https:\/\//.test(m.avatar_url) ? m.avatar_url : "";
  return `<span class="av av-${size}${off ? " off" : ""}" aria-hidden="true">${initial}${url ? `<img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}</span>`;
}
function avatarFor(memberId, size = "sm", opts) {
  return avatarHTML((allMembers || []).find((m) => m.id === memberId) || { name: "?" }, size, opts);
}

/** Crop to a centred square, resize to 320 px, JPEG ~0.85 → small upload. */
function _squareImage(file, sizePx = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
      const c = document.createElement("canvas");
      c.width = c.height = sizePx;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, side, side, 0, 0, sizePx, sizePx);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the image"))), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file is not a photo")); };
    img.src = url;
  });
}

function pickAvatar(memberId = currentUser?.member_id) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = () => { if (input.files?.[0]) uploadAvatar(input.files[0], memberId); };
  input.click();
}

async function uploadAvatar(file, memberId = currentUser?.member_id) {
  if (!memberId) return;
  if (file.size > 15 * 1024 * 1024) { showNotification(t("Photo is too large (max 15 MB)"), "error"); return; }
  showNotification(t("Uploading photo…"), "info");
  try {
    const blob = await _squareImage(file);
    const path = `${memberId}/avatar-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    const old = (allMembers || []).find((m) => m.id === memberId)?.avatar_url || "";
    const { error } = await supabase.rpc("set_member_avatar", { p_member_id: memberId, p_url: pub.publicUrl });
    if (error) throw error;
    // Remove the previous uploaded photo (keeps storage small)
    const oldPath = old.split("/object/public/avatars/")[1];
    if (oldPath) supabase.storage.from("avatars").remove([decodeURIComponent(oldPath)]).catch(() => {});
    await loadMembers();
    refreshAvatarsEverywhere();
    showNotification(t("Photo updated"), "success");
  } catch (e) {
    showNotification(t("Could not upload photo") + ": " + niceError(e), "error");
  }
}

async function removeAvatar(memberId = currentUser?.member_id) {
  if (!(await uiConfirm(t("Remove your photo?"), t("Your initial will show instead."), { confirmText: t("Remove") }))) return;
  try {
    const old = (allMembers || []).find((m) => m.id === memberId)?.avatar_url || "";
    const { error } = await supabase.rpc("set_member_avatar", { p_member_id: memberId, p_url: null });
    if (error) throw error;
    const oldPath = old.split("/object/public/avatars/")[1];
    if (oldPath) supabase.storage.from("avatars").remove([decodeURIComponent(oldPath)]).catch(() => {});
    await loadMembers();
    refreshAvatarsEverywhere();
    showNotification(t("Photo removed"), "success");
  } catch (e) {
    showNotification(niceError(e), "error");
  }
}

/** Re-draw the places that show photos after a change. */
function refreshAvatarsEverywhere() {
  renderHeaderAvatar();
  if (document.getElementById("settingsRoot")) renderSettingsPage();
  if (typeof loadProfile === "function" && !document.getElementById("profilePage")?.classList.contains("hidden")) loadProfile();
  if (typeof loadDashboardMemberSchedules === "function") loadDashboardMemberSchedules();
}

/** Small photo next to the name in the header and the sidebar. */
function renderHeaderAvatar() {
  const me = (allMembers || []).find((m) => m.id === currentUser?.member_id) || currentUser?.members;
  if (!me) return;
  const name = document.getElementById("headerUserName");
  if (name) {
    let slot = document.getElementById("headerAvatar");
    if (!slot) {
      slot = document.createElement("span");
      slot.id = "headerAvatar";
      slot.className = "header-avatar";
      slot.title = t("Settings");
      slot.onclick = () => navigateToPage("settings");
      name.parentNode.insertBefore(slot, name);
    }
    slot.innerHTML = avatarHTML(me, "md");
  }
  const side = document.getElementById("sidebarMe");
  if (side) side.innerHTML = `${avatarHTML(me, "lg")}<div class="sm-text"><b>${escapeHtml(me.name || "")}</b><span>${escapeHtml(t(currentUser?.role === "admin" ? "Admin" : currentUser?.role === "manager" ? "Manager" : "Member"))}</span></div>`;
}

// Apply right away (the inline script in <head> already set the attributes to avoid a flash)
applyPrefs();
