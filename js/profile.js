// MealCal Pro — Profile page
// (Loaded as a classic script; shares global scope with the other js/*.js files. Load order is set in index.html.)

// ============================================
// PROFILE PAGE
// ============================================

async function loadProfile() {
  if (!currentUser || !currentUser.member_id) return;
  if (!currentCycleId) return;

  try {
    const member = allMembers.find((m) => m.id === currentUser.member_id);
    if (member) {
      const avatarCircle = document.getElementById("profileAvatar");
      avatarCircle.onclick = changeProfilePicture;

      document.getElementById("profileName").textContent = member.name;
      document.getElementById("profileRoleDisplay").textContent =
        member.role || "Member";

      if (member.avatar_url && member.avatar_url.trim() !== "") {
        avatarCircle.innerHTML = `
                    <img src="${escapeHtml(member.avatar_url)}" alt="Profile photo" onerror="this.remove()">
                    <div class="profile-status-online"></div>
                `;
        avatarCircle.classList.add("has-image");
      } else {
        const initials = member.name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .substring(0, 2)
          .toUpperCase();
        avatarCircle.innerHTML = `${initials}<div class="profile-status-online"></div>`;
        avatarCircle.classList.remove("has-image");
      }
    }

    // Same money engine as every other page
    const bal = await fetchCycleBalances(currentCycleId);
    const mine = bal.byMember[currentUser.member_id] || { meals: 0, deposits: 0, balance: 0 };
    const totalUserMeals = mine.meals;
    const totalUserPaid = mine.deposits;
    const rate = bal.rate;
    const currentBalance = mine.balance;

    // --- UI UPDATES (FIXED) ---

    // 1. Fix Total Meals: Update the text content + Convert to Bengali
    const mealsEl = document.getElementById("profileTotalMeals");
    if (mealsEl) {
      // toBn converts "15" to "১৫"
      mealsEl.textContent = toBn(totalUserMeals);
    }

    // 2. Fix Total Paid: Convert to Bengali
    const depositEl = document.getElementById("profileTotalDeposit");
    if (depositEl) {
      depositEl.textContent = `৳${toBn(Math.round(totalUserPaid))}`;
    }

    // 3. Fix Main Wallet Balance: Use formatCurrency() for styling + Bengali
    const heroBal = document.getElementById("profileBalance");
    if (heroBal) {
      // Using innerHTML because formatCurrency returns <span> tags for styling
      heroBal.innerHTML = formatCurrency(currentBalance);
    }

    // 4. Update Color States (Positive/Negative)
    const heroCard = document.getElementById("profileBalanceCard");

    if (currentBalance < 0) {
      if (heroCard) {
        heroCard.classList.add("status-neg");
        heroCard.classList.remove("status-pos");
      }
    } else {
      if (heroCard) {
        heroCard.classList.add("status-pos");
        heroCard.classList.remove("status-neg");
      }
    }

    // Cycle Name
    const cycleObj = allCycles.find((c) => c.id == currentCycleId);
    document.getElementById("profileCycleName").textContent = cycleObj
      ? cycleObj.name
      : "Unknown";

    await loadProfileDepositHistory();
    pageLoaded.profile = true;
  } catch (err) {
    console.error("Error loading profile:", err);
  }
}

// Function to update the Avatar Link
/** Profile photo → upload to Supabase Storage (links are no longer used). */
async function changeProfilePicture() {
  const me = allMembers.find((m) => m.id === currentUser.member_id);
  if (me?.avatar_url) {
    const choice = await uiChoice({
      icon: "🖼️", title: t("Profile photo"),
      choices: [
        { key: "change", label: t("Change photo"), tone: "primary" },
        { key: "remove", label: t("Remove"), tone: "danger" },
      ],
    });
    if (choice === "change") pickAvatar();
    else if (choice === "remove") removeAvatar();
    return;
  }
  pickAvatar();
}

async function loadTodayMealStatus() {
  if (!currentUser.member_id) return;
  const today = toLocalISO(new Date());

  try {
    const { data } = await supabase
      .from("meals")
      .select("*")
      .eq("member_id", currentUser.member_id)
      .eq("meal_date", today)
      .maybeSingle();

    const dayCount = data?.day_count || 0;
    const nightCount = data?.night_count || 0;

    const dayToggle = document.getElementById("dayMealToggle");
    const nightToggle = document.getElementById("nightMealToggle");

    if (dayCount > 0) {
      dayToggle.classList.add("active");
      dayToggle.classList.remove("inactive");
      document.getElementById("dayMealStatus").textContent = "ON";
    } else {
      dayToggle.classList.add("inactive");
      dayToggle.classList.remove("active");
      document.getElementById("dayMealStatus").textContent = "OFF";
    }

    if (nightCount > 0) {
      nightToggle.classList.add("active");
      nightToggle.classList.remove("inactive");
      document.getElementById("nightMealStatus").textContent = "ON";
    } else {
      nightToggle.classList.add("inactive");
      nightToggle.classList.remove("active");
      document.getElementById("nightMealStatus").textContent = "OFF";
    }
  } catch (err) {
    console.error("Error loading meal status:", err);
  }
}

async function loadProfileDepositHistory() {
  if (!currentUser.member_id) return;
  try {
    const { data, error } = await supabase
      .from("deposits")
      .select("*")
      .eq("member_id", currentUser.member_id)
      .eq("cycle_id", currentCycleId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const container = document.getElementById("profileDepositHistory");

    if (!data || data.length === 0) {
      container.innerHTML = '<div class="pf-empty">No deposits yet this cycle.</div>';
      return;
    }

    container.innerHTML = data
      .map(
        (deposit) => `
                <div class="pf-tx ${deposit.amount < 0 ? "is-out" : "is-in"}">
                    <span class="pf-tx-icon">${deposit.label === "Auto-Settlement" ? "🔄" : deposit.amount < 0 ? "🔻" : "💰"}</span>
                    <div class="pf-tx-main">
                        <div class="pf-tx-title">${escapeHtml(deposit.label === "Auto-Settlement" ? (deposit.notes || "Settlement") : (deposit.label || "Deposit"))}</div>
                        <div class="pf-tx-sub">${formatDateTime(deposit.created_at)}</div>
                    </div>
                    <div class="pf-tx-amt">${deposit.amount < 0 ? "−" : "+"}${formatTk(Math.abs(deposit.amount))}</div>
                </div>
            `,
      )
      .join("");
  } catch (err) {
    console.error("Error loading deposit history:", err);
  }
}

// Toggle meal status
// document.getElementById('dayMealToggle').addEventListener('click', async () => {
//     if (currentUser.member_id) await toggleMeal('day');
// });

// document.getElementById('nightMealToggle').addEventListener('click', async () => {
//     if (currentUser.member_id) await toggleMeal('night');
// });

async function toggleDefaultPreference(type, memberId = currentUser.member_id) {
  if (!memberId) return;
  const member = allMembers.find((m) => m.id === memberId);
  if (!member) return;

  const col = type === "day" ? "default_day_on" : "default_night_on";
  const turnOn = !member[col];
  const fmt = (iso) => parseLocalDate(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const addDays = (iso, n) => { const d = parseLocalDate(iso); d.setDate(d.getDate() + n); return toLocalISO(d); };

  // First card that can still change (tonight's session is skipped while bazar time is locked)
  const session = getStrictSessionDate();
  const nightFrom = !isStaff() && isMealLocked(session, "night") ? addDays(session, 1) : session;
  const firstDate = type === "day" ? addDays(nightFrom, 1) : nightFrom;
  const lastCard = addDays(session, 7);
  const afterLast = addDays(lastCard, 1);
  const self = memberId === currentUser.member_id;

  // Plain words, in the member's language
  const bn = typeof currentLang === "function" && currentLang() === "bn";
  const dBn = (iso) => parseLocalDate(iso).toLocaleDateString("bn-BD", { weekday: "short", day: "numeric", month: "long" });
  const dEn = (iso) => parseLocalDate(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const dm = typeof dayMealName === "function" ? dayMealName(firstDate) : { bn: "দুপুর", en: "Day" };
  const meal = bn ? (type === "day" ? (dm.bn === "সেহরি" ? "সেহরির মিল" : "দুপুরের মিল") : "রাতের মিল") : (type === "day" ? `${dm.en.toLowerCase()} meal` : "night meal");
  const who = bn ? (self ? "আপনার" : `${member.name}-এর`) : (self ? "your" : `${member.name}'s`);
  const act = bn ? (turnOn ? "চালু" : "বন্ধ") : (turnOn ? "Start" : "Stop");
  const txt = bn ? {
    title: `${who} ${meal} ${act} করবেন?`,
    message: `${dBn(lastCard)} পর্যন্ত মিল আগেই ঠিক করা আছে। কবে থেকে ${act} হবে?`,
    nowLabel: `এখন থেকেই ${act} (${dBn(firstDate)} থেকে)`,
    nowSub: `${dBn(firstDate)} থেকে ${who} সব ${meal} এখনই ${act} হবে। যে মিল লক হয়ে গেছে বা পার হয়ে গেছে, তা বদলাবে না।`,
    laterLabel: `${dBn(lastCard)}-এর পর থেকে ${act}`,
    laterSub: `সামনের ৭ দিন যেমন আছে তেমনই থাকবে। ${dBn(afterLast)} থেকে ${meal} ${act} থাকবে।`,
  } : {
    title: `${act} ${who} ${meal}?`,
    message: `Meals are already planned until ${dEn(lastCard)}. When should this start?`,
    nowLabel: `${act} from now (${dEn(firstDate)})`,
    nowSub: `All ${who} ${meal}s from ${dEn(firstDate)} ${turnOn ? "turn on" : "turn off"} right away. Locked or past meals don't change.`,
    laterLabel: `${act} after ${dEn(lastCard)}`,
    laterSub: `The next 7 days stay as they are. From ${dEn(afterLast)} the ${meal} is ${turnOn ? "on" : "off"}.`,
  };

  const choice = await uiChoice({
    icon: turnOn ? "✅" : "🔕",
    title: txt.title,
    message: txt.message,
    cancelText: bn ? "বাতিল" : "Cancel",
    choices: [
      { key: "all", tone: turnOn ? "primary" : "danger", label: txt.nowLabel, sub: txt.nowSub },
      { key: "future", tone: "ghost", label: txt.laterLabel, sub: txt.laterSub },
    ],
  });
  if (!choice) return;
  const applyNow = choice === "all";

  // Optimistic switch
  member[col] = turnOn;
  if (self) updateDefaultButtons(member);
  try {
    const { data, error } = await supabase.rpc("set_default_meal", {
      p_slot: type, p_on: turnOn, p_apply_existing: applyNow, p_member_id: memberId,
    });
    if (error && /set_default_meal|PGRST202|schema cache/i.test(error.message + (error.code || ""))) {
      // Server action not installed yet → do the same steps directly
      const { error: e1 } = await supabase.from("members").update({ [col]: turnOn }).eq("id", memberId);
      if (e1) throw e1;
      if (applyNow) {
        const field = type === "day" ? "day_count" : "night_count";
        const { error: e2 } = await supabase.from("meal_plans").update({ [field]: turnOn ? 1 : 0 })
          .eq("member_id", memberId).gte("plan_date", firstDate);
        if (e2) throw e2;
      }
    } else if (error) {
      throw error;
    }
    const changed = data?.cards;
    showNotification(
      bn
        ? (applyNow ? `${meal} ${act} হয়েছে · ${dBn(firstDate)} থেকে${changed != null ? ` · ${changed}টি দিন বদলেছে` : ""}` : `${meal} ${act} হবে ${dBn(afterLast)} থেকে`)
        : (applyNow ? `${meal[0].toUpperCase() + meal.slice(1)} ${turnOn ? "on" : "off"} from ${dEn(firstDate)}${changed != null ? ` · ${changed} day${changed === 1 ? "" : "s"} changed` : ""}` : `${meal[0].toUpperCase() + meal.slice(1)} will be ${turnOn ? "on" : "off"} from ${dEn(afterLast)}`),
      "success",
    );
    await loadMembers();
    if (self) updateDefaultButtons(allMembers.find((m) => m.id === memberId));
    if (applyNow && typeof loadScheduler === "function") loadScheduler();
    if (typeof loadDashboardMemberSchedules === "function") loadDashboardMemberSchedules();
  } catch (err) {
    member[col] = !turnOn;
    if (self) updateDefaultButtons(member);
    showNotification((bn ? "বদলানো যায়নি: " : "Could not change it: ") + niceError(err), "error");
  }
}

// Helper to update button colors
function updateDefaultButtons(member) {
  if (!member) return;
  const set = (id, on, icon, name) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.className = "def-btn" + (on ? " active" : "");
    btn.setAttribute("role", "switch");
    btn.setAttribute("aria-checked", String(on));
    btn.setAttribute("aria-label", "Default " + name + " meal " + (on ? "ON" : "OFF"));
    btn.innerHTML = '<span class="def-ico">' + icon + '</span><span class="def-name">' + name + '</span><span class="def-switch" aria-hidden="true"></span>';
  };
  set("defDayBtn", !!member.default_day_on, "☀️", "Day");
  set("defNightBtn", !!member.default_night_on, "🌙", "Night");
}

async function toggleMeal(mealType) {
  const today = toLocalISO(new Date());

  try {
    const { data: existing } = await supabase
      .from("meals")
      .select("*")
      .eq("member_id", currentUser.member_id)
      .eq("meal_date", today)
      .maybeSingle();

    let dayCount = existing?.day_count || 0;
    let nightCount = existing?.night_count || 0;

    if (mealType === "day") {
      dayCount = dayCount > 0 ? 0 : 1;
    } else {
      nightCount = nightCount > 0 ? 0 : 1;
    }

    if (existing) {
      await supabase
        .from("meals")
        .update({
          day_count: dayCount,
          night_count: nightCount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
    } else {
      await supabase.from("meals").insert({
        cycle_id: currentCycleId,
        member_id: currentUser.member_id,
        meal_date: today,
        day_count: dayCount,
        night_count: nightCount,
      });
    }

    // --- CRUCIAL UPDATE HERE ---
    // We get the name of the person performing the action
    const actorName = currentUser.members
      ? currentUser.members.name
      : currentUser.username;
    const actionType =
      mealType === "day"
        ? dayCount > 0
          ? "ON"
          : "OFF"
        : nightCount > 0
          ? "ON"
          : "OFF";

    await logActivity(
      `${actorName} turned ${mealType.toUpperCase()} meal ${actionType} for today`,
      "meal",
    );
    // ---------------------------

    await loadTodayMealStatus();
    showNotification("Meal status updated", "success");
  } catch (err) {
    console.error("Error toggling meal:", err);
    showNotification("Failed to update meal status", "error");
  }
}
