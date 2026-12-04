// MealCal Pro — বাংলা / English
// English is the source. With বাংলা selected, every visible text that has a
// translation is swapped in place (static HTML and anything drawn later), and
// switched back when English is chosen again. Emoji / arrows around a phrase
// are kept: "🌙 Night" → "🌙 রাত".  Code can also call t("Text") directly.
// (Classic script; shares global scope. Loaded before settings.js.)

const BN = {
  // Navigation & pages
  "Dashboard": "ড্যাশবোর্ড", "Profile": "প্রোফাইল", "Meal Tracker": "মিল হিসাব", "Summary": "সারাংশ",
  "Expenses": "খরচ", "Deposits": "জমা", "Admin Panel": "অ্যাডমিন প্যানেল", "Admin": "অ্যাডমিন", "Settings": "সেটিংস",
  "Logout": "লগ আউট", "Log out": "লগ আউট", "Log out?": "লগ আউট করবেন?", "Install App": "অ্যাপ ইনস্টল করুন",
  "Dark mode": "ডার্ক মোড", "Home": "হোম", "Money": "টাকা", "Track": "হিসাব", "Notifications": "নোটিফিকেশন",
  "Theme": "থিম", "Menu": "মেনু", "Wallet": "ওয়ালেট", "Statement": "স্টেটমেন্ট", "Export": "এক্সপোর্ট",
  "Past cycles": "আগের মাসগুলো", "Audit log": "পরিবর্তনের খাতা", "Data health": "ডেটা চেক",
  "Quick actions": "দ্রুত কাজ", "Summary tools": "সারাংশ টুল", "Profile actions": "প্রোফাইল কাজ",

  // Meals
  "Night": "রাত", "Day": "দুপুর", "Night Meal": "রাতের মিল", "Day Meal": "দুপুরের মিল", "Meals": "মিল", "meals": "মিল",
  "My meals": "আমার মিল", "My meal": "আমার মিল", "My night meal": "আমার রাতের মিল", "My day meal": "আমার দুপুরের মিল",
  "Night: OFF": "রাত: বন্ধ", "Day: OFF": "দুপুর: বন্ধ", "Guest Meals": "অতিথির মিল", "Guests": "অতিথি",
  "Guest Day Meals": "অতিথির দুপুরের মিল", "Guest Night Meals": "অতিথির রাতের মিল", "Night Guests": "রাতের অতিথি",
  "Day Guests": "দুপুরের অতিথি", "both meals": "দুই বেলা", "Total meals": "মোট মিল", "Total Meals": "মোট মিল",
  "Meal Rate": "মিল রেট", "Meal rate": "মিল রেট", "Meal rate now": "এখনকার মিল রেট", "Who's eating": "কে খাবে",
  "Default meals": "সাধারণ মিল", "Default Meals": "সাধারণ মিল", "New schedule cards follow these": "নতুন দিনের কার্ড এভাবে শুরু হবে",
  "Next 7 sessions": "পরের ৭ দিন", "Change my meals": "আমার মিল বদলান", "All meals OFF": "সব মিল বন্ধ",
  "Start meals": "মিল চালু করুন", "Meal count for the current session": "আজকের বাজারের মিলের সংখ্যা",
  "Members' 7-Day Meal Schedules": "সবার ৭ দিনের মিল", "Schedule & Guests": "মিল ও অতিথি", "Personal Meal Status": "নিজের মিল",
  "Meal status updated": "মিল আপডেট হয়েছে", "Schedule updated successfully": "মিল আপডেট হয়েছে",
  "Nobody had a meal this session.": "এই বেলায় কেউ খায়নি।", "Send meal count to the tracker now?": "এখনই মিলের হিসাব পাঠাবেন?",
  "Bazar Session": "বাজারের দিন", "Bazar session": "বাজারের দিন", "Session updated": "দিন আপডেট হয়েছে",
  "Standard Weekly Menu": "সাপ্তাহিক মেনু", "Refresh Schedules": "মিল রিফ্রেশ",

  // Money
  "Balance": "ব্যালান্স", "My balance": "আমার ব্যালান্স", "Wallet balance": "ওয়ালেট ব্যালান্স", "Current Balance": "বর্তমান ব্যালান্স",
  "Final Balance": "শেষ ব্যালান্স", "Net Balance": "মোট ব্যালান্স", "Deposit": "জমা", "deposit": "জমা", "Expense": "খরচ",
  "Add deposit": "জমা দিন", "Add expense": "খরচ যোগ করুন", "Add Expense": "খরচ যোগ করুন", "New Expense": "নতুন খরচ",
  "Add cash": "টাকা যোগ করুন", "Add expense or deposit": "খরচ বা জমা যোগ করুন", "Send expense": "খরচ পাঠান",
  "Send deposit": "জমা পাঠান", "Mess money": "মেসের টাকা", "Cash in hand": "হাতে নগদ", "Cash left in the mess": "মেসে বাকি টাকা",
  "Bazar": "বাজার", "Gas": "গ্যাস", "Utilities": "বিল", "Other": "অন্যান্য", "Snacks": "নাস্তা", "Transport": "যাতায়াত",
  "Spent": "খরচ হয়েছে", "Collected": "জমা হয়েছে", "Total paid": "মোট দিয়েছেন", "Total Paid": "মোট দিয়েছেন",
  "Paid": "দিয়েছেন", "Cost": "খরচ", "Meal Cost": "মিলের খরচ", "Meal cost": "মিলের খরচ", "Total Cost": "মোট খরচ",
  "Total Meal Cost": "মোট মিলের খরচ", "Total Deposits": "মোট জমা", "Total Deposited": "মোট জমা", "Total bazar": "মোট বাজার",
  "Approved expenses": "অনুমোদিত খরচ", "Deductions": "কাটা", "Deduction": "কাটা", "Total Reductions": "মোট কাটা",
  "Auto-settlements": "নিজে নিজে মেটানো", "Auto Settlements": "নিজে নিজে মেটানো", "Auto-Settlement": "নিজে নিজে মেটানো",
  "Recent transactions": "সাম্প্রতিক লেনদেন", "Transaction History": "লেনদেনের তালিকা", "All transactions": "সব লেনদেন",
  "Member ledger": "সদস্যের খাতা", "Individual ledger": "একজনের খাতা", "View ledger": "খাতা দেখুন",
  "DUE SETTLEMENTS": "বাকি মেটানো", "Awaiting Settlement": "পাওনা বাকি", "Outstanding Debts": "বাকি দেনা",
  "FINANCE CENTER": "টাকার হিসাব", "Financial Summary": "টাকার সারাংশ", "Money in / out": "টাকা এল / গেল",
  "How much?": "কত টাকা?", "What for?": "কিসের জন্য?", "When?": "কবে?", "Who bought it?": "কে কিনেছে?",
  "Today": "আজ", "Yesterday": "গতকাল", "Amount": "টাকা", "Date": "তারিখ", "Description": "বিবরণ", "Details": "বিস্তারিত",
  "Bought something for the mess?": "মেসের জন্য কিছু কিনেছেন?", "Paid the manager?": "ম্যানেজারকে টাকা দিয়েছেন?",
  "Pending Requests": "অপেক্ষায় থাকা অনুরোধ", "Pending Bazar Requests": "অপেক্ষায় থাকা বাজার", "Pending Deposits": "অপেক্ষায় থাকা জমা",
  "Pending Expenses": "অপেক্ষায় থাকা খরচ", "Unsettled Past Dues": "পুরনো বাকি", "Net Cash Balance": "হাতে নগদ",
  "Round-off": "খুচরা সমন্বয়", "Avg bazar / day": "দিনে গড় বাজার", "Projected cycle spend": "মাস শেষে আনুমানিক খরচ",
  "Day of cycle": "মাসের দিন", "Approve": "অনুমোদন", "Approve?": "অনুমোদন করবেন?", "Reject": "বাতিল", "Reject this request?": "অনুরোধ বাতিল করবেন?",
  "Reject this expense request?": "খরচের অনুরোধ বাতিল করবেন?", "Expense approved": "খরচ অনুমোদিত", "Expense request rejected": "খরচ বাতিল",
  "Request rejected": "অনুরোধ বাতিল", "Request cancelled": "অনুরোধ ফেরত নেওয়া হয়েছে", "Expense updated": "খরচ আপডেট হয়েছে",
  "Looks like a duplicate": "মনে হচ্ছে আগেই দেওয়া হয়েছে", "Please enter a valid amount": "সঠিক টাকা লিখুন", "Check the amount": "টাকার অংক দেখুন",
  "Please choose a member": "একজন সদস্য বেছে নিন", "Choose member…": "সদস্য বাছুন…", "Amount (you can type 120+85)": "টাকা (১২০+৮৫ লিখতে পারেন)",
  "Items (optional) — e.g. chicken, oil, rice": "জিনিস (ইচ্ছামতো) — যেমন মুরগি, তেল, চাল", "Note (optional)": "নোট (ইচ্ছামতো)",
  "Add it in 3 taps — who, how much, which day. An admin approves it.": "৩ ট্যাপে দিন — কে, কত, কবে। অ্যাডমিন অনুমোদন করবেন।",
  "Requests are approved by an admin or manager. You can undo for a few seconds after sending.": "অ্যাডমিন বা ম্যানেজার অনুমোদন করবেন। পাঠানোর পর কয়েক সেকেন্ড ফেরত নিতে পারবেন।",
  "Send a deposit request — it counts once an admin approves it. Old dues are settled automatically.": "জমার অনুরোধ পাঠান — অ্যাডমিন অনুমোদন করলে গোনা হবে। পুরনো বাকি নিজে নিজে মিটবে।",
  "No deposits this cycle.": "এই মাসে কোনো জমা নেই।", "No deposits yet this cycle.": "এই মাসে এখনো জমা নেই।",
  "No transactions recorded yet.": "এখনো কোনো লেনদেন নেই।", "No pending credits": "কোনো পাওনা নেই", "No significant debts": "বড় কোনো বাকি নেই",
  "Search deposits": "জমা খুঁজুন", "Search expenses": "খরচ খুঁজুন", "Search items, shopper, amount…": "জিনিস, ক্রেতা, টাকা খুঁজুন…",
  "Search name, note, amount…": "নাম, নোট, টাকা খুঁজুন…", "All categories": "সব ধরন", "All members": "সব সদস্য", "All shoppers": "সব ক্রেতা",
  "All types": "সব ধরন", "Filter by category": "ধরন দিয়ে বাছুন", "Filter by member": "সদস্য দিয়ে বাছুন", "Filter by shopper": "ক্রেতা দিয়ে বাছুন",
  "Filter by type": "ধরন দিয়ে বাছুন", "All": "সব", "Load older": "আরও আগের দেখুন",

  // Cycle
  "Cycle Management": "মাসের হিসাব", "Close & Start New": "বন্ধ করে নতুন শুরু", "Close Current Cycle & Create New": "এই মাস বন্ধ করে নতুন মাস শুরু",
  "Danger Zone: Close Current Cycle": "সাবধান: এই মাস বন্ধ করুন", "Finalize Cycle": "মাস শেষ করুন", "New Cycle Name": "নতুন মাসের নাম",
  "Select Target Month": "মাস বাছুন", "Start Date": "শুরুর তারিখ", "End Date": "শেষ তারিখ", "Ready to Create Next Cycle": "নতুন মাস শুরু করা যাবে",
  "Cannot close cycle until all checks pass.": "সব চেক ঠিক না হলে মাস বন্ধ করা যাবে না।", "System Health Check": "সিস্টেম চেক",
  "Running diagnostics...": "চেক করা হচ্ছে...", "Close this cycle and start the new one?": "এই মাস বন্ধ করে নতুন মাস শুরু করবেন?",
  "Confirm & Finalize": "নিশ্চিত করে শেষ করুন", "Processing Balances...": "ব্যালান্স হিসাব হচ্ছে...", "No cycles available": "কোনো মাস নেই",
  "This will finalize the current cycle, calculate balances, and create a new cycle with automatic due forwarding.": "এই মাস শেষ হবে, ব্যালান্স হিসাব হবে, আর বাকি টাকা নিয়ে নতুন মাস শুরু হবে।",
  "Run check": "চেক করুন", "Checks cycles, meals, dues and daily entries for problems.": "মাস, মিল, বাকি আর প্রতিদিনের হিসাবে সমস্যা খোঁজে।",
  "Clear tiny dues?": "খুচরা বাকি মুছবেন?", "Fixing…": "ঠিক করা হচ্ছে…", "Repair failed:": "ঠিক করা যায়নি:",
  "Calculating financials...": "হিসাব করা হচ্ছে...", "Calculating…": "হিসাব হচ্ছে…",

  // Members & admin
  "Member": "সদস্য", "Members": "সদস্য", "Manager": "ম্যানেজার", "User": "প্রোফাইল", "Role": "ভূমিকা", "System Role": "ভূমিকা",
  "Admin (Full Control)": "অ্যাডমিন (সব ক্ষমতা)", "Manager (Can edit everything)": "ম্যানেজার (সব বদলাতে পারেন)", "Member (Regular)": "সদস্য (সাধারণ)",
  "Add New Member": "নতুন সদস্য", "Add Member & Create Account": "সদস্য যোগ ও অ্যাকাউন্ট তৈরি", "Edit Member Details": "সদস্যের তথ্য বদলান",
  "Full Name": "পুরো নাম", "Display name": "নাম", "Password": "পাসওয়ার্ড", "New Password": "নতুন পাসওয়ার্ড", "Min 6 characters": "কমপক্ষে ৬ অক্ষর",
  "Login Email": "লগইন ইমেইল", "Profile Email": "প্রোফাইল ইমেইল", "Actual login email": "আসল লগইন ইমেইল",
  "Creates a login account and links it to the member profile.": "লগইন অ্যাকাউন্ট তৈরি করে সদস্যের সাথে যুক্ত করে।",
  "Archive": "আর্কাইভ", "Edit": "বদলান", "Search member...": "সদস্য খুঁজুন...", "Loading members...": "সদস্য আসছে...",
  "No members found.": "কোনো সদস্য পাওয়া যায়নি।", "No members yet": "এখনো সদস্য নেই", "No matching members found.": "মিলে এমন সদস্য নেই।",
  "Role updated successfully": "ভূমিকা বদলানো হয়েছে", "Shut down or start all meals for a member": "একজনের সব মিল বন্ধ বা চালু করুন",
  "Only Admins and Managers can edit member schedules": "শুধু অ্যাডমিন ও ম্যানেজার অন্যের মিল বদলাতে পারেন",
  "System Settings": "সিস্টেম সেটিংস", "Save Settings": "সেটিংস সেভ", "Settings saved successfully!": "সেটিংস সেভ হয়েছে!",
  "Restricted Bazar Range (Lock Time)": "মিল বদলানো বন্ধের সময়", "Start Time": "শুরুর সময়", "End Time": "শেষের সময়",
  "Auto-Entry / Finalize Time": "মিল পাঠানোর সময়", "Force Run Now": "এখনই চালান",

  // Auth & approval
  "Login to Kitchen": "লগইন করুন", "Create Account": "অ্যাকাউন্ট খুলুন", "New to the mess?": "মেসে নতুন?",
  "Email or Username": "ইমেইল বা ইউজারনেম", "Enter credentials": "ইমেইল বা ইউজারনেম লিখুন", "Security Password": "পাসওয়ার্ড",
  "Your kitchen, professionally managed.": "আপনার মেসের হিসাব, সহজে।", "Preparing your kitchen...": "লোড হচ্ছে...",
  "Waiting for approval": "অনুমোদনের অপেক্ষায়", "Not approved yet — please ask an admin.": "এখনো অনুমোদন হয়নি — অ্যাডমিনকে বলুন।",
  "This page updates by itself the moment you're approved.": "অনুমোদন হলেই এই পাতা নিজে বদলে যাবে।", "Welcome!": "স্বাগতম!", "Hello": "হ্যালো",

  // Common actions & states
  "Save": "সেভ", "Cancel": "বাতিল", "Close": "বন্ধ", "Done": "হয়ে গেছে", "Submit": "জমা দিন", "Find": "খুঁজুন",
  "Download": "ডাউনলোড", "Excel": "এক্সেল", "Image (JPG)": "ছবি (JPG)", "Table (Excel)": "টেবিল (এক্সেল)", "Full report": "পুরো রিপোর্ট",
  "Loading...": "লোড হচ্ছে...", "Loading…": "লোড হচ্ছে…", "Saving...": "সেভ হচ্ছে...", "Saving…": "সেভ হচ্ছে…", "Syncing...": "মিলানো হচ্ছে...",
  "Generating...": "তৈরি হচ্ছে...", "Preparing…": "তৈরি হচ্ছে…", "Running...": "চলছে...", "Refresh": "রিফ্রেশ", "Sync": "মিলান",
  "Reload Page": "পাতা আবার লোড", "Update failed": "আপডেট হয়নি", "Update failed:": "আপডেট হয়নি:", "Export failed:": "এক্সপোর্ট হয়নি:",
  "Back online — syncing": "আবার অনলাইন — মিলানো হচ্ছে", "Connecting...": "যুক্ত হচ্ছে...", "LIVE": "লাইভ",
  "File ready": "ফাইল তৈরি", "Share / Save to…": "শেয়ার / সেভ…", "Save to this device's Downloads": "এই ফোনের ডাউনলোডে সেভ",
  "WhatsApp, Drive, Files, Gallery": "হোয়াটসঅ্যাপ, ড্রাইভ, ফাইল, গ্যালারি", "Save image": "ছবি সেভ", "Copy text": "লেখা কপি",
  "Statement copied": "স্টেটমেন্ট কপি হয়েছে", "Statement image ready": "স্টেটমেন্টের ছবি তৈরি", "Summary exported (Excel)": "সারাংশ এক্সপোর্ট হয়েছে",
  "Cycle exported (Excel)": "মাসের হিসাব এক্সপোর্ট হয়েছে", "Full cycle report exported (Excel)": "পুরো রিপোর্ট এক্সপোর্ট হয়েছে",
  "Permission Denied": "অনুমতি নেই", "Blocked": "বন্ধ", "Important": "জরুরি", "Type": "ধরন", "Total": "মোট", "Sum": "সারাংশ",
  "You": "আপনি", "you": "আপনি", "to": "থেকে", "Search notifications": "নোটিফিকেশন খুঁজুন",
  "Search notifications (name, amount, date)…": "নোটিফিকেশন খুঁজুন (নাম, টাকা, তারিখ)…", "Failed to load notifications.": "নোটিফিকেশন আনা যায়নি।",
  "No recent activity": "সাম্প্রতিক কিছু নেই", "Error loading summary": "সারাংশ আনা যায়নি", "Error loading data.": "তথ্য আনা যায়নি।",
  "Cycle changed — refreshing…": "মাস বদলেছে — রিফ্রেশ হচ্ছে…", "Updating MealCal Pro to the latest version…": "নতুন সংস্করণে আপডেট হচ্ছে…",
  "Your role changed — reloading…": "আপনার ভূমিকা বদলেছে — আবার লোড হচ্ছে…", "Pick date": "তারিখ বাছুন",
  "Add to Home Screen for the best experience": "সবচেয়ে ভালো ব্যবহারের জন্য হোম স্ক্রিনে যোগ করুন", "Install MealCal Pro": "MealCal Pro ইনস্টল করুন",

  // Settings page
  "Profile photo": "প্রোফাইল ছবি", "Shown next to your name across the app.": "অ্যাপে আপনার নামের পাশে দেখা যাবে।",
  "Upload photo": "ছবি দিন", "Change photo": "ছবি বদলান", "Remove": "মুছুন", "Remove your photo?": "ছবি মুছবেন?",
  "Your initial will show instead.": "ছবির বদলে নামের প্রথম অক্ষর দেখাবে।", "Uploading photo…": "ছবি আপলোড হচ্ছে…",
  "Photo updated": "ছবি বদলানো হয়েছে", "Photo removed": "ছবি মুছে ফেলা হয়েছে", "Could not upload photo": "ছবি আপলোড হয়নি",
  "Photo is too large (max 15 MB)": "ছবি অনেক বড় (সর্বোচ্চ ১৫ MB)", "Mode": "মোড", "Light, dark, or follow this device.": "হালকা, গাঢ়, নাকি ফোনের মতো।",
  "Device": "ফোনের মতো", "Light": "হালকা", "Dark": "গাঢ়", "UI style": "ডিজাইন", "How cards, buttons and panels look. Works with any colour.": "কার্ড, বোতাম আর প্যানেল দেখতে কেমন হবে। যেকোনো রঙের সাথে চলে।",
  "Neumorphism": "নিউমরফিজম", "Claymorphism": "ক্লেমরফিজম", "Classic": "ক্লাসিক", "Minimal": "মিনিমাল", "Glass": "গ্লাস",
  "Soft, raised clay": "নরম, উঁচু ভাব", "Puffy and playful": "ফোলা ফোলা, মজার", "Clean white cards": "পরিষ্কার সাদা কার্ড",
  "Flat, no shadows": "সমান, ছায়া ছাড়া", "Frosted panels": "ঘষা কাচের মতো", "Colour": "রং",
  "Main colour for buttons, highlights and charts.": "বোতাম, হাইলাইট আর চার্টের মূল রং।", "Orange": "কমলা", "Emerald": "সবুজ",
  "Ocean": "নীল", "Rose": "গোলাপি", "Violet": "বেগুনি", "Teal": "সবুজাভ নীল", "Indigo": "গাঢ় নীল", "Slate": "ধূসর",
  "Font": "ফন্ট", "All fonts support Bangla.": "সব ফন্টে বাংলা দেখা যায়।", "Layout": "সাজানো", "Text size": "লেখার আকার",
  "Small": "ছোট", "Normal": "স্বাভাবিক", "Large": "বড়", "Extra large": "অনেক বড়", "Spacing": "ফাঁকা জায়গা", "Comfortable": "আরামদায়ক",
  "Compact": "ঘন", "Corners": "কোণা", "Sharp": "চোখা", "Soft": "নরম", "Round": "গোল", "Reduce motion": "অ্যানিমেশন কমান",
  "Turn off animations": "নড়াচড়া বন্ধ", "Language": "ভাষা", "English keeps the Bangla meal words. বাংলা uses simple everyday Bangla.": "ইংরেজিতে মিলের শব্দ বাংলায় থাকে। বাংলায় সহজ চলতি ভাষা।",
  "Reset look": "আগের মতো করুন", "Back to the default style, colour and sizes": "সাধারণ ডিজাইন, রং আর আকারে ফিরুন", "Reset": "রিসেট",
  "Look reset to default": "আগের মতো করা হয়েছে", "Your choices are saved to your account and follow you to any phone or computer.": "আপনার পছন্দ অ্যাকাউন্টে সেভ থাকে, যেকোনো ফোন বা কম্পিউটারে একই দেখাবে।",

  // Phase 3
  "to open": "খুলবে", "to lock": "বাকি", "Month-end meal rate": "মাস শেষে মিল রেট",
  "at the last 7 days' pace": "গত ৭ দিনের হিসাবে", "day": "দিন", "days left": "দিন বাকি", "Next bazar": "পরের বাজার",
  "no bazar yet this month": "এই মাসে এখনো বাজার করেননি", "trip(s)": "বার", "last": "শেষবার", "days ago": "দিন আগে",
  "Settle up": "হিসাব মেটান", "Fewest payments to bring everyone to zero": "সবচেয়ে কম লেনদেনে সবার হিসাব শূন্য",
  "Or pay the manager and let the app settle it automatically.": "অথবা ম্যানেজারকে দিন, অ্যাপ নিজে মিটিয়ে নেবে।",
  "Everyone is even — nothing to settle.": "সবার হিসাব সমান — কিছু মেটানোর নেই।", "Locked until": "বন্ধ থাকবে",
  "Guest": "অতিথি", "guest": "অতিথি", "Guests for": "অতিথি —", "How many guests eat with you? 0 removes them.": "আপনার সাথে কয়জন অতিথি খাবে? ০ দিলে মুছে যাবে।",
  "Guests saved": "অতিথি সেভ হয়েছে", "Guests removed": "অতিথি মুছে ফেলা হয়েছে", "Meal calendar": "মিলের ক্যালেন্ডার",
  "upcoming": "আসছে", "days": "দিন", "meals incl. guests": "মিল (অতিথিসহ)", "none": "নেই", "Months": "মাসগুলো",
  "Not enough months yet.": "এখনো যথেষ্ট মাস নেই।", "Average": "গড়", "lowest": "সবচেয়ে কম", "highest": "সবচেয়ে বেশি",
  "Daily spend": "দৈনিক খরচ", "Categories": "ধরন অনুযায়ী", "Insights": "বিশ্লেষণ",
  "A look inside your mess": "আপনার মেসের এক ঝলক", "Read-only preview. Your own meals and money appear after approval.": "শুধু দেখার জন্য। অনুমোদনের পর আপনার মিল আর টাকা দেখা যাবে।",
  "This month": "এই মাস", "Meals so far": "এ পর্যন্ত মিল", "Bazar so far": "এ পর্যন্ত বাজার", "Today's menu": "আজকের মেনু",
  "How the mess works": "মেস কীভাবে চলে", "One session = tonight's রাত + tomorrow's দুপুর.": "এক বেলা = আজ রাত + কাল দুপুর।",
  "Your meals are ON by default; switch any meal off in Profile.": "আপনার মিল সাধারণত চালু থাকে; প্রোফাইল থেকে যেকোনো মিল বন্ধ করতে পারেন।",
  "Lock time": "বন্ধের সময়", "During this time tonight's meals can't be changed (bazar is being done).": "এই সময়ে আজ রাতের মিল বদলানো যায় না (বাজার হচ্ছে)।",
  "Meal rate = total bazar ÷ total meals.": "মিল রেট = মোট বাজার ÷ মোট মিল।", "Your cost = your meals (and guests) × meal rate.": "আপনার খরচ = আপনার মিল (অতিথিসহ) × মিল রেট।",
  "Add money with Add deposit.": "টাকা দিতে \"জমা দিন\" চাপুন।", "It counts once an admin or manager approves it.": "অ্যাডমিন বা ম্যানেজার অনুমোদন করলে গোনা হবে।",
  "Bought something for the mess? Add expense.": "মেসের জন্য কিছু কিনলে \"খরচ যোগ করুন\"।", "Approved expenses go into the meal rate.": "অনুমোদিত খরচ মিল রেটে যোগ হয়।",
  "Month end:": "মাস শেষে:", "the admin closes the month; what you owe or are owed moves to the next month in whole taka.": "অ্যাডমিন মাস বন্ধ করেন; বাকি বা পাওনা পূর্ণ টাকায় পরের মাসে যায়।",
  "Ramadan mode": "রমজান মোড", "First day": "প্রথম দিন", "Last day": "শেষ দিন", "Turn off": "বন্ধ করুন",
  "Between these dates the day meal is shown as Sehri (সেহরি) everywhere. Leave empty to turn off.": "এই তারিখগুলোতে দুপুরের মিল সব জায়গায় সেহরি দেখাবে। বন্ধ করতে খালি রাখুন।",
  "Check again": "আবার দেখুন",

  // Phase 4
  "Mess settings": "মেসের সেটিংস", "Mess name": "মেসের নাম", "Logo": "লোগো", "Upload logo": "লোগো দিন", "Keep history": "কত মাসের হিসাব রাখবে",
  "months": "মাস", "Older months are deleted when a new month is created.": "নতুন মাস খুললে এর চেয়ে পুরনো মাস মুছে যাবে।",
  "Small-change limit (৳)": "খুচরা সীমা (৳)", "Balances under this are not carried to the next month.": "এর কম ব্যালান্স পরের মাসে যাবে না।",
  "New members start with": "নতুন সদস্যের শুরুর মিল", "ON": "চালু", "OFF": "বন্ধ",
  "Lock time, auto-entry time and Ramadan mode are in System Settings.": "বন্ধের সময়, মিল পাঠানোর সময় আর রমজান মোড সিস্টেম সেটিংসে আছে।",
  "Logo ready — tap Save": "লোগো তৈরি — সেভ চাপুন", "Mess settings saved": "মেসের সেটিংস সেভ হয়েছে",
  "Bulk edit": "একসাথে বদলান", "selected": "টি বাছাই", "Tap cells, a date or a name": "ঘর, তারিখ বা নামে ট্যাপ করুন", "Clear": "মুছুন",
  "Undo": "আগের মতো", "Undone": "আগের মতো করা হয়েছে", "Change many cells?": "অনেকগুলো ঘর বদলাবেন?", "cells": "টি ঘর", "Apply": "প্রয়োগ",
  "Preparing report…": "রিপোর্ট তৈরি হচ্ছে…", "Could not make the report": "রিপোর্ট তৈরি হয়নি", "Making the monthly report…": "মাসিক রিপোর্ট তৈরি হচ্ছে…",
  "Monthly report ready": "মাসিক রিপোর্ট তৈরি", "Meal lock timer": "মিল বন্ধের টাইমার",
  "Shows how long you can still change tonight's meals.": "আজ রাতের মিল আর কতক্ষণ বদলাতে পারবেন তা দেখায়।",
  "Your meal switch": "আপনার মিলের সুইচ", "Green = you eat. Tap to switch a meal off or on. ＋ Guest adds guests.": "সবুজ = খাবেন। ট্যাপ করে মিল চালু/বন্ধ করুন। ＋ অতিথি দিয়ে অতিথি যোগ করুন।",
  "Your balance": "আপনার ব্যালান্স", "What you have left (or owe) at today's meal rate.": "আজকের মিল রেটে আপনার কত বাকি আছে (বা দেনা)।",
  "Add money or bazar": "টাকা বা বাজার যোগ", "Add a deposit or an expense in 3 taps. An admin approves it.": "৩ ট্যাপে জমা বা খরচ দিন। অ্যাডমিন অনুমোদন করবেন।",
  "Every change in the mess shows up here.": "মেসের সব পরিবর্তন এখানে দেখা যায়।", "Make it yours": "নিজের মতো সাজান",
  "Settings: photo, style, colour, font and বাংলা.": "সেটিংস: ছবি, ডিজাইন, রং, ফন্ট আর বাংলা।", "Skip": "বাদ দিন", "Next": "পরের",
  "App tour": "অ্যাপ পরিচিতি", "A quick walk through the dashboard": "ড্যাশবোর্ডের ছোট পরিচিতি", "Show tour": "পরিচিতি দেখুন",
  "Daily meal counts": "প্রতিদিনের মিল",
  "You can look around. Changes unlock once an admin approves you.": "সব দেখতে পারবেন। অ্যাডমিন অনুমোদন করলে বদলাতে পারবেন।",
  "Changes unlock once an admin approves you.": "অ্যাডমিন অনুমোদন করলে বদলাতে পারবেন।", "How it works": "কীভাবে চলে",
  "Exp": "খরচ", "Healthy": "ভালো আছে", "Running low": "টাকা কমে আসছে", "No cash left": "টাকা নেই", "Empty": "খালি",
  "Saved": "সেভ হয়েছে", "Meal schedule saved": "মিল সেভ হয়েছে", "Tracker saved": "হিসাব সেভ হয়েছে", "Profile saved": "প্রোফাইল সেভ হয়েছে",
  "Expense saved": "খরচ সেভ হয়েছে", "Deposit saved": "জমা সেভ হয়েছে", "Settings saved": "সেটিংস সেভ হয়েছে", "Menu saved": "মেনু সেভ হয়েছে",
  "Cycle saved": "মাস সেভ হয়েছে", "Dues saved": "বাকি সেভ হয়েছে", "Preference saved": "পছন্দ সেভ হয়েছে",
  "My meal ON": "আমার মিল চালু", "My meal OFF": "আমার মিল বন্ধ", "Good morning": "সুপ্রভাত", "Good afternoon": "শুভ অপরাহ্ন",
  "Good evening": "শুভ সন্ধ্যা", "Good night": "শুভ রাত্রি", "Friend": "বন্ধু",
  "Log in": "লগইন", "Welcome": "স্বাগতম", "Back": "ফিরে যান", "Create account": "অ্যাকাউন্ট খুলুন",
  "Your mess, simply managed — meals, bazar, deposits and the monthly bill in one place.": "আপনার মেসের হিসাব সহজে — মিল, বাজার, জমা আর মাসের বিল এক জায়গায়।",
  "Meals in one tap": "এক ট্যাপে মিল", "Switch tonight's রাত or tomorrow's দুপুর on or off, add guests.": "আজ রাত বা কাল দুপুরের মিল চালু/বন্ধ করুন, অতিথি যোগ করুন।",
  "Fair meal rate": "ন্যায্য মিল রেট", "Total bazar ÷ total meals, worked out automatically every day.": "মোট বাজার ÷ মোট মিল, প্রতিদিন নিজে নিজে হিসাব হয়।",
  "Deposits & bazar": "জমা ও বাজার", "Add money or an expense in 3 taps; the admin approves it.": "৩ ট্যাপে টাকা বা খরচ দিন; অ্যাডমিন অনুমোদন করবেন।",
  "Monthly report": "মাসিক রিপোর্ট", "Balances, dues and a PDF report when the month closes.": "মাস শেষে ব্যালান্স, বাকি আর PDF রিপোর্ট।",
  "New here? Create an account — the mess admin approves it, and you can look around while you wait.": "নতুন? অ্যাকাউন্ট খুলুন — মেসের অ্যাডমিন অনুমোদন করবেন, অপেক্ষার সময় সব দেখতে পারবেন।",
  "Speed": "গতি", "Auto": "নিজে থেকে", "Lite": "হালকা", "Full": "পুরো",
  "This phone looks slow — Auto uses Lite": "ফোনটি ধীর মনে হচ্ছে — নিজে থেকে হালকা চালু",
  "Lite turns off blur, heavy shadows and animations": "হালকা মোডে ঝাপসা, ভারী ছায়া আর অ্যানিমেশন বন্ধ থাকে",
  "Colourful": "রঙিন", "Soft pastel colours": "হালকা মিষ্টি রং",
  "Viewing": "দেখছেন", "closed cycle": "বন্ধ মাস", "Back to": "ফিরুন",
};

// "Prefix: detail" messages (errors etc.) — translate the prefix, keep the detail
const BN_PREFIX = Object.keys(BN).filter((k) => /:$/.test(k)).sort((a, b) => b.length - a.length);

// Phrases with numbers / names
const BN_PATTERNS = [
  [/^Open · changes until (.+)$/, (m) => `খোলা · ${m[1]} পর্যন্ত বদলানো যাবে`],
  [/^Locked until (.+)$/, (m) => `${m[1]} পর্যন্ত বন্ধ`],
  [/^Bazar session · (.+)$/, (m) => `বাজারের দিন · ${m[1]}`],
  [/^You owe (.+) — please deposit \((.+) meals × (.+)\)$/, (m) => `আপনার দেনা ${m[1]} — জমা দিন (${m[2]} মিল × ${m[3]})`],
  [/^You[’']re covered — (.+) left after (.+) meals$/, (m) => `${m[2]} মিলের পর আপনার ${m[1]} বাকি আছে`],
  [/^Short by (.+)$/, (m) => `${m[1]} কম`],
  [/^(\d+)% of (.+)$/, (m) => `${m[2]}-এর ${m[1]}%`],
  [/^PAST DUE: (.+)$/, (m) => `পুরনো বাকি: ${m[1]}`],
  [/^DEBT: (.+)$/, (m) => `দেনা: ${m[1]}`],
  [/^TARGET: (.+) BAZAR$/, (m) => `লক্ষ্য: ${m[1]} বাজার`],
  [/^My meal (ON|OFF) · \+(\d+) guest$/, (m) => `আমার মিল ${m[1] === "ON" ? "চালু" : "বন্ধ"} · +${m[2]} অতিথি`],
  [/^(\d+) meals? × (.+)$/, (m) => `${m[1]} মিল × ${m[2]}`],
  [/^(\d+) Members$/, (m) => `${toBn(m[1])} জন সদস্য`],
  [/^Fixed (\d+) row\(s\)$/, (m) => `${toBn(m[1])}টি ঠিক করা হয়েছে`],
  [/^Cycle closed · (\d+) due\(s\) carried(.*)$/, (m) => `মাস বন্ধ · ${toBn(m[1])}টি বাকি নতুন মাসে গেছে${m[2]}`],
  [/^(.+) ends tonight$/, (m) => `${m[1]} আজ রাতে শেষ`],
  [/^(.+) has ended$/, (m) => `${m[1]} শেষ হয়ে গেছে`],
];

let _lang = "en";
const _origText = new WeakMap();   // text node → original English
const _origAttr = new WeakMap();   // element → {attr: original}
let _i18nObserver = null;

function _split(s) {
  const m = String(s).match(/^([^A-Za-z]*?)([A-Za-z][\s\S]*?)([^A-Za-z.!?…)]*)$/);
  return m ? [m[1], m[2], m[3]] : ["", s, ""];
}
function _bn(core) {
  if (BN[core]) return BN[core];
  for (const [re, fn] of BN_PATTERNS) { const m = core.match(re); if (m) return fn(m); }
  for (const p of BN_PREFIX) if (core.startsWith(p + " ")) return BN[p] + core.slice(p.length);
  return null;
}
/** Translate one UI string (no-op in English). */
function t(text) {
  if (_lang !== "bn" || text == null) return text;
  const s = String(text), whole = s.trim();
  const lead = whole.match(/^[^A-Za-z]*/)[0];            // keep emoji / symbols in front
  const full = _bn(whole);                                 // whole phrase, e.g. "10% of ৳10k"
  if (full) return s.split(whole).join(full);
  const direct = _bn(whole.slice(lead.length));            // phrase after emoji (handles trailing numbers)
  if (direct) return s.split(whole).join(lead + direct);
  const [pre, core, post] = _split(whole);
  const tr = _bn(core.trim());
  return tr ? s.split(whole).join(pre + tr + post) : s;
}

const _SKIP = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "NOSCRIPT"]);
const _ourValue = new WeakMap();   // text node → the Bangla we wrote (so our own edits are ignored)
function _translateNode(root) {
  if (!root) return;
  if (root.nodeType === 3) { _translateText(root); return; }
  if (root.nodeType !== 1 || _SKIP.has(root.tagName) || root.closest?.("[data-no-i18n]")) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      if (n.nodeType === 3) return NodeFilter.FILTER_ACCEPT;
      if (_SKIP.has(n.tagName) || n.hasAttribute("data-no-i18n")) return NodeFilter.FILTER_REJECT;
      if (n.tagName === "TEXTAREA") { _translateAttrs(n); return NodeFilter.FILTER_REJECT; }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  _translateAttrs(root);
  let n;
  while ((n = walker.nextNode())) {
    if (n.nodeType === 3) _translateText(n);
    else _translateAttrs(n);
  }
}
function _translateText(node) {
  if (!node || node.nodeType !== 3) return;
  const raw = node.nodeValue;
  if (!raw || !/[A-Za-z]{2}/.test(raw)) return;
  const tr = t(raw);
  if (tr !== raw) {
    _origText.set(node, raw);
    _ourValue.set(node, tr);
    node.nodeValue = tr;
  }
}
function _translateAttrs(el) {
  for (const a of ["placeholder", "title", "aria-label"]) {
    const v = el.getAttribute?.(a);
    if (!v || !/[A-Za-z]{2}/.test(v)) continue;
    const tr = t(v);
    if (tr !== v) {
      const o = _origAttr.get(el) || {};
      if (!(a in o)) o[a] = v;
      _origAttr.set(el, o);
      el.setAttribute(a, tr);
    }
  }
}
function _restoreEnglish() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = walker.nextNode())) {
    if (n.nodeType === 3 && _origText.has(n)) {
      if (_ourValue.get(n) === n.nodeValue) n.nodeValue = _origText.get(n);   // only if the app hasn't changed it since
      _origText.delete(n); _ourValue.delete(n);
    }
    else if (n.nodeType === 1 && _origAttr.has(n)) { const o = _origAttr.get(n); for (const a in o) n.setAttribute(a, o[a]); _origAttr.delete(n); }
  }
}

/** Switch the whole UI language. */
function applyLanguage(lang) {
  const next = lang === "bn" ? "bn" : "en";
  if (next === _lang && (next === "en" || _i18nObserver)) return;
  _lang = next;
  if (!document.body) { document.addEventListener("DOMContentLoaded", () => { _lang = "en"; applyLanguage(next); }, { once: true }); return; }
  if (_lang === "bn") {
    _translateNode(document.body);
    if (!_i18nObserver) {
      _i18nObserver = new MutationObserver((muts) => {
        if (_lang !== "bn") return;
        for (const m of muts) {
          if (m.type === "characterData") {
            if (_ourValue.get(m.target) === m.target.nodeValue) continue;   // our own write
            _origText.delete(m.target); _ourValue.delete(m.target); _translateText(m.target);
          }
          else m.addedNodes.forEach((n) => _translateNode(n));
        }
      });
      _i18nObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  } else {
    if (_i18nObserver) { _i18nObserver.disconnect(); _i18nObserver = null; }
    _restoreEnglish();
  }
}
function currentLang() { return _lang; }
