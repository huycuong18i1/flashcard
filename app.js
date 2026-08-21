// ============================================================
// Flashcard Vocabulary App - logic (v4 - spaced repetition)
// Luu tien trinh (Leitner box + ngay on tiep theo cho tung tu,
// lich su kiem tra) vao localStorage.
// "Context" la don vi hoc: co the la 1 muc do (level) hoac 1 chu
// de (topic) hoac 1 tap on lai tu sai (review).
// "Mode" la cach on: flashcard / typing / listening / matching.
// ============================================================

const STORAGE_KEY = "flashcard_vocab_progress_v3";

// Leitner: box 1..6, moi box ung voi so ngay cho den lan on tiep theo.
const BOX_INTERVALS_DAYS = [1, 2, 4, 7, 15, 30];
const MAX_BOX = BOX_INTERVALS_DAYS.length;

// Gioi han tu MOI moi ngay (khoa hoc: tranh qua tai tri nho, chi ap dung
// cho tu chua hoc lan nao - tu can on tap luon duoc uu tien hien du).
const DEFAULT_DAILY_NEW_CAP = 15;

// ---------- Progress persistence ----------

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.cards = parsed.cards || {};
      parsed.history = parsed.history || [];
      parsed.activityDates = parsed.activityDates || [];
      parsed.dailyNewCap = parsed.dailyNewCap || DEFAULT_DAILY_NEW_CAP;
      parsed.dailyNew = parsed.dailyNew || { date: todayISO(), count: 0 };
      parsed.unlockedAchievements = parsed.unlockedAchievements || [];
      return parsed;
    }
  } catch (e) {
    console.warn("Could not read saved progress", e);
  }
  return {
    cards: {},
    history: [],
    activityDates: [],
    dailyNewCap: DEFAULT_DAILY_NEW_CAP,
    dailyNew: { date: todayISO(), count: 0 },
    unlockedAchievements: [],
  };
}

function saveProgress(progress) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  scheduleCloudSync();
}

// ---------- Ngay thang (SRS) ----------

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDaysISO(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatDueDate(iso) {
  const today = todayISO();
  if (iso <= today) return "hôm nay";
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const diffDays = Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000);
  if (diffDays === 1) return "ngày mai";
  if (diffDays <= 7) return `${diffDays} ngày nữa`;
  return `${d}/${m}/${y}`;
}

function getDailyNewCap(progress) {
  return progress.dailyNewCap || DEFAULT_DAILY_NEW_CAP;
}

function getNewWordsIntroducedToday(progress) {
  if (!progress.dailyNew || progress.dailyNew.date !== todayISO()) return 0;
  return progress.dailyNew.count;
}

function recordNewWordIntroduced(progress) {
  const today = todayISO();
  if (!progress.dailyNew || progress.dailyNew.date !== today) {
    progress.dailyNew = { date: today, count: 0 };
  }
  progress.dailyNew.count += 1;
}

// Tra ve danh sach id duoc phep on hom nay: tat ca tu DEN HAN on tap
// (khong gioi han) + tu MOI trong pham vi con lai cua quota hom nay.
function getStudyPoolIds(context, progress) {
  const today = todayISO();
  const reviewIds = [];
  const newIds = [];
  context.words.forEach((w) => {
    const card = progress.cards[w.id];
    if (!card) newIds.push(w.id);
    else if (card.nextReview <= today) reviewIds.push(w.id);
  });
  const remainingQuota = Math.max(0, getDailyNewCap(progress) - getNewWordsIntroducedToday(progress));
  return [...reviewIds, ...newIds.slice(0, remainingQuota)];
}

function updateCardOnAnswer(progress, id, correct) {
  const isNewWord = !progress.cards[id];
  const card = progress.cards[id] || { box: 0, nextReview: todayISO(), reviewCount: 0, lastResult: null };
  card.box = correct ? Math.min(card.box + 1, MAX_BOX) : 1;
  card.nextReview = addDaysISO(todayISO(), BOX_INTERVALS_DAYS[card.box - 1]);
  card.reviewCount += 1;
  card.lastResult = correct ? "correct" : "wrong";
  progress.cards[id] = card;
  if (isNewWord) recordNewWordIntroduced(progress);
  recordActivityToday(progress);
  saveProgress(progress);
}

function recordActivityToday(progress) {
  const today = todayISO();
  if (!progress.activityDates.includes(today)) progress.activityDates.push(today);
}

function computeStreak(progress) {
  const set = new Set(progress.activityDates || []);
  let cursor = todayISO();
  if (!set.has(cursor)) {
    cursor = addDaysISO(cursor, -1);
    if (!set.has(cursor)) return 0;
  }
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

function hasActivityToday(progress) {
  return (progress.activityDates || []).includes(todayISO());
}

// ============================================================
// THANH TICH (gamification) - danh sach co dinh, moi thanh tich co
// dieu kien "check" rieng dua tren progress + snapshot thong ke.
// ============================================================

const ACHIEVEMENTS = [
  { id: "words_10", icon: "🌱", label: "10 từ đầu tiên", check: (s) => s.totalStarted >= 10 },
  { id: "words_50", icon: "🌿", label: "50 từ đã học", check: (s) => s.totalStarted >= 50 },
  { id: "words_100", icon: "💯", label: "100 từ đã học", check: (s) => s.totalStarted >= 100 },
  { id: "words_250", icon: "🏆", label: "250 từ đã học", check: (s) => s.totalStarted >= 250 },
  { id: "words_500", icon: "👑", label: "500 từ đã học", check: (s) => s.totalStarted >= 500 },
  { id: "streak_3", icon: "🔥", label: "Streak 3 ngày", check: (s) => s.streak >= 3 },
  { id: "streak_7", icon: "🔥", label: "Streak 7 ngày", check: (s) => s.streak >= 7 },
  { id: "streak_30", icon: "🔥", label: "Streak 30 ngày", check: (s) => s.streak >= 30 },
  { id: "streak_100", icon: "🔥", label: "Streak 100 ngày", check: (s) => s.streak >= 100 },
  { id: "quiz_perfect", icon: "🎯", label: "Điểm tuyệt đối 1 bài kiểm tra", check: (s) => s.hasPerfectQuiz },
  { id: "quiz_10", icon: "📝", label: "Hoàn thành 10 bài kiểm tra", check: (s) => s.quizCount >= 10 },
];

function computeGlobalStats(progress) {
  return {
    totalStarted: Object.keys(progress.cards).length,
    streak: computeStreak(progress),
    hasPerfectQuiz: (progress.history || []).some((h) => h.total > 0 && h.score === h.total),
    quizCount: (progress.history || []).length,
  };
}

function checkAchievements() {
  const progress = loadProgress();
  const stats = computeGlobalStats(progress);
  const newlyUnlocked = [];

  ACHIEVEMENTS.forEach((a) => {
    if (!progress.unlockedAchievements.includes(a.id) && a.check(stats)) {
      progress.unlockedAchievements.push(a.id);
      newlyUnlocked.push(a);
    }
  });

  if (newlyUnlocked.length > 0) {
    saveProgress(progress);
    showAchievementToast(newlyUnlocked);
  }
}

function showAchievementToast(achievements) {
  const container = document.getElementById("achievement-toast-container");
  if (!container) return;

  achievements.forEach((a, i) => {
    setTimeout(() => {
      const toast = document.createElement("div");
      toast.className = "achievement-toast";
      toast.innerHTML = `
        <span class="achievement-toast-icon">${a.icon}</span>
        <div>
          <strong>Đạt thành tích mới!</strong>
          <span>${a.label}</span>
        </div>
      `;
      container.appendChild(toast);
      setTimeout(() => {
        toast.classList.add("achievement-toast-out");
        setTimeout(() => toast.remove(), 400);
      }, 3200);
    }, i * 700);
  });
}

function renderAchievementsGrid() {
  const progress = loadProgress();
  const unlocked = new Set(progress.unlockedAchievements || []);
  const grid = document.getElementById("achievements-grid");
  if (!grid) return;

  grid.innerHTML = ACHIEVEMENTS.map(
    (a) => `
      <div class="achievement-badge ${unlocked.has(a.id) ? "unlocked" : "locked"}">
        <span class="achievement-badge-icon">${a.icon}</span>
        <span class="achievement-badge-label">${a.label}</span>
      </div>
    `
  ).join("");
}

function computeContextStats(context, progress) {
  const today = todayISO();
  let reviewDue = 0;
  let brandNew = 0;
  let mastered = 0;
  let nextDate = null;

  context.words.forEach((w) => {
    const card = progress.cards[w.id];
    if (!card) {
      brandNew += 1;
      return;
    }
    if (card.box >= MAX_BOX) mastered += 1;
    if (card.nextReview <= today) {
      reviewDue += 1;
    } else if (!nextDate || card.nextReview < nextDate) {
      nextDate = card.nextReview;
    }
  });

  const remainingQuota = Math.max(0, getDailyNewCap(progress) - getNewWordsIntroducedToday(progress));
  const newAvailableToday = Math.min(brandNew, remainingQuota);
  const newHeldBack = brandNew - newAvailableToday;

  return {
    total: context.words.length,
    due: reviewDue + newAvailableToday,
    mastered,
    nextDate,
    brandNew,
    newHeldBack,
    startedCount: context.words.length - brandNew,
  };
}

// So tu da hoc toi thieu de mo khoa "kiem tra tri nho" - can du de
// tao cau hoi trac nghiem co y nghia, khong bat hoc xong 100% moi cho lam.
const QUIZ_MIN_WORDS = 4;
// Moi bai kiem tra chi lay toi da tung nay cau (random) - tranh 1 bai
// qua dai gay chan, du context co hang tram tu.
const QUIZ_MAX_QUESTIONS = 20;

// ---------- Helpers ----------

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

function wordById(id) {
  return WORD_MAP.get(id);
}

function normalizeAnswer(s) {
  return s.trim().toLowerCase();
}

function isTypingCorrect(word, input) {
  const answer = normalizeAnswer(input);
  if (!answer) return false;
  const cleaned = word.vi.replace(/\(.*?\)/g, "");
  return cleaned
    .split("/")
    .map(normalizeAnswer)
    .filter(Boolean)
    .some((part) => part === answer);
}

function buildOptions(contextWords, correctWord, field) {
  const pool = contextWords.length >= 4 ? contextWords : ALL_WORDS;
  const others = pool.filter((w) => w.id !== correctWord.id);
  const distractors = shuffle(others)
    .slice(0, 3)
    .map((w) => w[field]);
  return shuffle([correctWord[field], ...distractors]);
}

// ---------- Text-to-speech (phat am) ----------

const VOICE_KEY = "flashcard_voice_settings";

function loadVoiceSettings() {
  try {
    const raw = localStorage.getItem(VOICE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn("Could not read voice settings", e);
  }
  return { voiceURI: "", rate: 0.9 };
}

function saveVoiceSettings(settings) {
  localStorage.setItem(VOICE_KEY, JSON.stringify(settings));
}

function speak(text, opts) {
  if (!("speechSynthesis" in window) || !text) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const settings = loadVoiceSettings();
  const baseRate = settings.rate || 0.9;
  utter.lang = "en-US";
  utter.rate = opts && opts.slow ? Math.max(0.4, baseRate * 0.55) : baseRate;
  if (settings.voiceURI) {
    const voice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === settings.voiceURI);
    if (voice) utter.voice = voice;
  }
  window.speechSynthesis.speak(utter);
}

// Bam lan 1 vao 1 tu -> doc binh thuong. Bam lai NGAY tu do (chua chuyen
// sang tu khac) -> doc cham lai, giong Google Dich/Duolingo. Bam tiep tuc
// quay lai binh thuong. Chuyen sang tu khac thi tu dong reset ve binh thuong.
let toggleSpeakWord = null;
let toggleSpeakSlow = false;

function speakToggle(text, btn) {
  toggleSpeakSlow = toggleSpeakWord === text ? !toggleSpeakSlow : false;
  toggleSpeakWord = text;
  speak(text, { slow: toggleSpeakSlow });

  if (btn && toggleSpeakSlow) {
    btn.classList.remove("speak-slow-flash");
    void btn.offsetWidth; // force reflow de animation co the chay lai lien tiep
    btn.classList.add("speak-slow-flash");
    setTimeout(() => btn.classList.remove("speak-slow-flash"), 900);
  }
}

function populateVoiceOptions() {
  if (!("speechSynthesis" in window)) return;
  const select = document.getElementById("voice-select");
  const voices = window.speechSynthesis.getVoices();
  const settings = loadVoiceSettings();
  select.innerHTML = '<option value="">Mặc định hệ thống</option>';
  voices
    .filter((v) => v.lang.toLowerCase().startsWith("en"))
    .forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.voiceURI === settings.voiceURI) opt.selected = true;
      select.appendChild(opt);
    });
}

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = populateVoiceOptions;
  populateVoiceOptions();
}

document.getElementById("voice-select").addEventListener("change", (e) => {
  const settings = loadVoiceSettings();
  settings.voiceURI = e.target.value;
  saveVoiceSettings(settings);
});

const rateRangeInput = document.getElementById("rate-range");
const rateValueLabel = document.getElementById("rate-value");
rateRangeInput.value = loadVoiceSettings().rate;
rateValueLabel.textContent = rateRangeInput.value;
rateRangeInput.addEventListener("input", () => {
  rateValueLabel.textContent = rateRangeInput.value;
  const settings = loadVoiceSettings();
  settings.rate = parseFloat(rateRangeInput.value);
  saveVoiceSettings(settings);
});

// ---------- Theme ----------

const THEME_KEY = "flashcard_theme";

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

(function initTheme() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
})();

document.getElementById("btn-toggle-theme").addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
});

// ---------- Stats screen ----------

function renderStatsScreen() {
  const progress = loadProgress();
  document.getElementById("stat-streak").textContent = computeStreak(progress);
  document.getElementById("stat-mastered").textContent = ALL_WORDS.filter((w) => {
    const card = progress.cards[w.id];
    return card && card.box >= MAX_BOX;
  }).length;
  document.getElementById("stat-started").textContent = Object.keys(progress.cards).length;

  renderAchievementsGrid();

  const list = document.getElementById("stats-history-list");
  list.innerHTML = "";
  const recent = progress.history.slice(-10).reverse();
  if (recent.length === 0) {
    list.innerHTML = '<p style="text-align:center;color:var(--muted);">Chưa có bài kiểm tra nào.</p>';
  } else {
    recent.forEach((h) => {
      const row = document.createElement("div");
      row.className = "stats-history-row";
      const dateStr = new Date(h.date).toLocaleDateString("vi-VN");
      row.innerHTML = `<span>${h.label}</span><span>${h.score}/${h.total}</span><span class="stats-history-date">${dateStr}</span>`;
      list.appendChild(row);
    });
  }
}

document.getElementById("btn-open-stats").addEventListener("click", () => {
  renderStatsScreen();
  showScreen("screen-stats");
});
document.getElementById("btn-back-from-stats").addEventListener("click", () => showScreen("screen-levels"));

function refreshNewCapInput() {
  const progress = loadProgress();
  const cap = getDailyNewCap(progress);
  document.getElementById("new-cap-range").value = cap;
  document.getElementById("new-cap-value").textContent = cap;
}

document.getElementById("new-cap-range").addEventListener("input", (e) => {
  document.getElementById("new-cap-value").textContent = e.target.value;
});

document.getElementById("new-cap-range").addEventListener("change", (e) => {
  const progress = loadProgress();
  progress.dailyNewCap = parseInt(e.target.value, 10);
  saveProgress(progress);
});

document.getElementById("btn-open-settings").addEventListener("click", () => {
  populateVoiceOptions();
  refreshNewCapInput();
  showScreen("screen-settings");
});
document.getElementById("btn-back-from-settings").addEventListener("click", () => {
  refreshHome();
  showScreen("screen-levels");
});

// ---------- Backup / restore ----------

document.getElementById("btn-export").addEventListener("click", () => {
  const raw = localStorage.getItem(STORAGE_KEY) || JSON.stringify({ cards: {}, history: [], activityDates: [] });
  const blob = new Blob([raw], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `flashcard-progress-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

document.getElementById("btn-import").addEventListener("click", () => {
  document.getElementById("import-file").click();
});

document.getElementById("import-file").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (typeof parsed !== "object" || !parsed.cards) throw new Error("invalid backup file");
      if (!confirm("Khôi phục sẽ ghi đè toàn bộ tiến trình hiện tại. Tiếp tục?")) return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      alert("Khôi phục thành công!");
      refreshHome();
      checkAchievements();
    } catch (err) {
      alert("File không hợp lệ, không thể khôi phục.");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

// ---------- Contexts (level / topic / review) ----------

function getLevelContext(levelKey) {
  const meta = LEVEL_META.find((m) => m.key === levelKey);
  return {
    type: "level",
    key: levelKey,
    label: meta.label,
    icon: meta.icon,
    target: meta.target,
    words: ALL_WORDS.filter((w) => w.level === levelKey),
  };
}

function getTopicContext(topicKey) {
  return {
    type: "topic",
    key: topicKey,
    label: TOPICS[topicKey],
    icon: TOPIC_ICONS[topicKey] || "📌",
    words: ALL_WORDS.filter((w) => w.topic === topicKey),
  };
}

// ============================================================
// TAB SWITCH (theo muc do / theo chu de)
// ============================================================

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    document.getElementById("level-cards").classList.toggle("hidden", tab !== "level");
    document.getElementById("topic-cards").classList.toggle("hidden", tab !== "topic");
  });
});

// ---------- Level / topic select screen ----------

function renderLevelCards() {
  const progress = loadProgress();
  const container = document.getElementById("level-cards");
  container.innerHTML = "";

  LEVEL_META.forEach((meta) => {
    const context = getLevelContext(meta.key);
    renderContextCard(container, context, progress, meta.target);
  });
}

function renderTopicCards() {
  const progress = loadProgress();
  const container = document.getElementById("topic-cards");
  container.innerHTML = "";

  Object.keys(TOPICS).forEach((topicKey) => {
    const context = getTopicContext(topicKey);
    if (context.words.length === 0) return;
    renderContextCard(container, context, progress, null);
  });
}

function renderContextCard(container, context, progress, targetOverride) {
  const stats = computeContextStats(context, progress);
  const pct = stats.total ? Math.round((stats.mastered / stats.total) * 100) : 0;

  let metaLine;
  if (stats.due > 0) {
    metaLine = `${stats.due} từ cần ôn hôm nay · ${stats.mastered}/${stats.total} đã thuộc lâu dài`;
  } else if (stats.newHeldBack > 0) {
    metaLine = `Đã đạt giới hạn từ mới hôm nay · còn ${stats.newHeldBack} từ mới chờ đến mai · ${stats.mastered}/${stats.total} đã thuộc lâu dài`;
  } else {
    metaLine = `Đã ôn hết hôm nay ✅ · ${stats.mastered}/${stats.total} đã thuộc lâu dài${
      stats.nextDate ? ` · quay lại ${formatDueDate(stats.nextDate)}` : ""
    }`;
  }

  const studyLabel =
    stats.due > 0 ? `Ôn hôm nay (${stats.due})` : stats.newHeldBack > 0 ? "Đạt giới hạn hôm nay" : "Đã ôn hết hôm nay";
  const quizReady = stats.startedCount >= QUIZ_MIN_WORDS;

  const card = document.createElement("div");
  card.className = "level-card";
  card.innerHTML = `
    <div class="level-card-head">
      <span class="level-icon">${context.icon || "📌"}</span>
      <h3>${context.label}</h3>
    </div>
    <p class="level-meta">${metaLine}${targetOverride ? ` · mục tiêu ${targetOverride} từ` : ""}</p>
    <div class="level-progress-bar"><div class="level-progress-fill" style="width:${pct}%"></div></div>
    <div class="level-card-actions">
      <button class="btn btn-primary" data-action="study" data-type="${context.type}" data-key="${context.key}" ${
    stats.due === 0 ? "disabled" : ""
  }>${studyLabel}</button>
      ${
        quizReady
          ? `<button class="btn btn-secondary" data-action="quiz" data-type="${context.type}" data-key="${context.key}">🧠 Kiểm tra trí nhớ</button>`
          : ""
      }
    </div>
  `;
  container.appendChild(card);
}

function contextFromButton(btn) {
  return btn.dataset.type === "level" ? getLevelContext(btn.dataset.key) : getTopicContext(btn.dataset.key);
}

function handleCardClick(e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn || btn.disabled) return;
  const context = contextFromButton(btn);

  if (btn.dataset.action === "study") {
    openModeSelect(context);
  } else if (btn.dataset.action === "quiz") {
    startQuizForContext(context);
  }
}

document.getElementById("level-cards").addEventListener("click", handleCardClick);
document.getElementById("topic-cards").addEventListener("click", handleCardClick);

function renderDailyBanner() {
  const progress = loadProgress();
  const today = todayISO();
  const introduced = getNewWordsIntroducedToday(progress);
  const cap = getDailyNewCap(progress);
  let reviewDue = 0;
  let startedTotal = 0;
  ALL_WORDS.forEach((w) => {
    const card = progress.cards[w.id];
    if (card) {
      startedTotal += 1;
      if (card.nextReview <= today) reviewDue += 1;
    }
  });
  const pct = cap ? Math.min(100, Math.round((introduced / cap) * 100)) : 0;
  const doneForToday = reviewDue === 0;
  const canReview = startedTotal >= QUIZ_MIN_WORDS;

  document.getElementById("daily-banner").innerHTML = `
    <div class="daily-banner-row">
      <span>🆕 Từ mới hôm nay: <strong>${introduced}/${cap}</strong></span>
      <span>🔁 Cần ôn tập: <strong>${reviewDue}</strong> từ</span>
    </div>
    <div class="level-progress-bar"><div class="level-progress-fill" style="width:${pct}%"></div></div>
    ${
      canReview
        ? `<button id="btn-global-review" class="btn btn-primary daily-review-btn">${
            doneForToday ? "🎉 Đã xong hôm nay · Ôn tập trí nhớ thêm" : "🧠 Ôn tập trí nhớ"
          }</button>`
        : ""
    }
  `;
}

document.getElementById("daily-banner").addEventListener("click", (e) => {
  if (!e.target.closest("#btn-global-review")) return;
  const progress = loadProgress();
  const startedWords = ALL_WORDS.filter((w) => progress.cards[w.id]);
  startQuizForContext({
    type: "global",
    key: null,
    label: "Ôn tập trí nhớ",
    icon: "🧠",
    words: startedWords,
  });
});

function renderStreakHero() {
  const progress = loadProgress();
  const streak = computeStreak(progress);
  const doneToday = hasActivityToday(progress);
  const el = document.getElementById("streak-hero");
  if (!el) return;

  el.classList.remove("streak-hero-active", "streak-hero-warning");

  if (streak === 0) {
    el.innerHTML = `
      <span class="streak-hero-icon">🔥</span>
      <span class="streak-hero-text">
        <strong>Bắt đầu chuỗi ngày học của bạn!</strong>
        <span>Ôn tập hôm nay để mở streak đầu tiên.</span>
      </span>
    `;
  } else if (doneToday) {
    el.classList.add("streak-hero-active");
    el.innerHTML = `
      <span class="streak-hero-icon">🔥</span>
      <span class="streak-hero-text">
        <strong>${streak} ngày liên tiếp!</strong>
        <span>Bạn đã ôn tập hôm nay — giữ vững nhé!</span>
      </span>
    `;
  } else {
    el.classList.add("streak-hero-warning");
    el.innerHTML = `
      <span class="streak-hero-icon">🔥</span>
      <span class="streak-hero-text">
        <strong>${streak} ngày liên tiếp</strong>
        <span>Ôn hôm nay để không mất chuỗi!</span>
      </span>
    `;
  }
}

function refreshHome() {
  renderStreakHero();
  renderDailyBanner();
  renderLevelCards();
  renderTopicCards();
}

// ============================================================
// MODE SELECT SCREEN
// ============================================================

let pendingStudyContext = null;

function openModeSelect(context) {
  pendingStudyContext = context;
  document.getElementById("mode-select-title").textContent = `${context.icon || ""} ${context.label}`.trim();
  showScreen("screen-mode-select");
}

document.querySelectorAll(".mode-option").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!pendingStudyContext) return;
    const mode = btn.dataset.mode;
    if (mode === "matching") {
      startMatchingForContext(pendingStudyContext);
    } else {
      startRoundForContext(pendingStudyContext, undefined, mode);
    }
  });
});

document.getElementById("btn-back-from-mode-select").addEventListener("click", () => {
  pendingStudyContext = null;
  refreshHome();
  showScreen("screen-levels");
});

// ============================================================
// STUDY ROUND (flashcard / typing / listening deu dung chung)
// ============================================================

let session = null;

function startRoundForContext(context, quizContext, mode) {
  const progress = loadProgress();
  const poolIds = getStudyPoolIds(context, progress);

  session = {
    mode: mode || "flashcard",
    context,
    quizContext: quizContext || context,
    totalWords: poolIds.length,
    masteredThisRound: 0,
    currentPass: shuffle(poolIds),
    passIndex: 0,
    missedThisPass: [],
    passNumber: 1,
  };
  showScreen("screen-study");
  renderRoundLabel();
  renderCurrentCard();
}

function renderRoundLabel() {
  const label = document.getElementById("round-label");
  label.textContent =
    session.passNumber === 1
      ? session.context.label
      : `${session.context.label} · Ôn lại vòng ${session.passNumber} (${session.currentPass.length} từ chưa nhớ)`;
}

function updateStudyProgress() {
  const fill = document.getElementById("study-progress-fill");
  const text = document.getElementById("study-progress-text");
  const pct = session.totalWords ? Math.round((session.masteredThisRound / session.totalWords) * 100) : 0;
  fill.style.width = pct + "%";
  text.textContent = `${session.masteredThisRound}/${session.totalWords} đã thuộc`;
}

function renderCurrentCard() {
  updateStudyProgress();

  if (session.passIndex >= session.currentPass.length) {
    if (session.missedThisPass.length > 0) {
      session.currentPass = shuffle(session.missedThisPass);
      session.missedThisPass = [];
      session.passIndex = 0;
      session.passNumber += 1;
      renderRoundLabel();
    } else {
      finishRound();
      return;
    }
  }

  const id = session.currentPass[session.passIndex];
  const word = wordById(id);

  document.getElementById("panel-flashcard").classList.toggle("hidden", session.mode !== "flashcard");
  document.getElementById("panel-typing").classList.toggle("hidden", session.mode !== "typing");
  document.getElementById("panel-listening").classList.toggle("hidden", session.mode !== "listening");

  if (session.mode === "flashcard") renderFlashcardPanel(word);
  else if (session.mode === "typing") renderTypingPanel(word);
  else if (session.mode === "listening") renderListeningPanel(word);
}

function markKnown() {
  const id = session.currentPass[session.passIndex];
  const progress = loadProgress();
  updateCardOnAnswer(progress, id, true);
  session.masteredThisRound += 1;
  session.passIndex += 1;
  renderCurrentCard();
}

function markUnknown() {
  const id = session.currentPass[session.passIndex];
  const progress = loadProgress();
  updateCardOnAnswer(progress, id, false);
  session.missedThisPass.push(id);
  session.passIndex += 1;
  renderCurrentCard();
}

let pendingQuizContext = null;

function finishRound() {
  const progress = loadProgress();
  const quizContext = session.quizContext;
  const stats = computeContextStats(quizContext, progress);

  document.getElementById("round-done-summary").textContent =
    `Bạn đã ôn xong ${session.totalWords} từ trong ${session.context.label}. ` +
    `${stats.mastered}/${stats.total} từ của ${quizContext.label} đã thuộc lâu dài.`;

  const quizReady = stats.startedCount >= QUIZ_MIN_WORDS;
  pendingQuizContext = quizReady ? quizContext : null;
  document.getElementById("btn-start-quiz").classList.toggle("hidden", !quizReady);

  showScreen("screen-round-done");
  session = null;
  checkAchievements();
}

// ---------- Panel: Flashcard ----------

function renderFlashcardPanel(word) {
  document.getElementById("card-front-word").textContent = word.en;
  document.getElementById("card-back-meaning").textContent = word.vi;
  document.getElementById("card-back-example").textContent = word.ex || "";
  document.getElementById("flashcard").classList.remove("flipped");
  speak(word.en);
}

document.getElementById("flashcard").addEventListener("click", () => {
  document.getElementById("flashcard").classList.toggle("flipped");
});

document.getElementById("btn-speak-front").addEventListener("click", (e) => {
  e.stopPropagation();
  if (!session) return;
  speakToggle(wordById(session.currentPass[session.passIndex]).en, e.currentTarget);
});

document.getElementById("btn-speak-back").addEventListener("click", (e) => {
  e.stopPropagation();
  if (!session) return;
  speakToggle(wordById(session.currentPass[session.passIndex]).en, e.currentTarget);
});

document.getElementById("btn-known").addEventListener("click", markKnown);
document.getElementById("btn-unknown").addEventListener("click", markUnknown);

// ---------- Panel: Typing ----------

function renderTypingPanel(word) {
  const input = document.getElementById("typing-input");
  input.value = "";
  input.disabled = false;
  document.getElementById("typing-feedback").className = "typing-feedback hidden";
  document.getElementById("btn-typing-check").classList.remove("hidden");
  document.getElementById("btn-typing-next").classList.add("hidden");
  document.getElementById("typing-word").textContent = word.en;
  speak(word.en);
  input.focus();
}

function checkTypingAnswer() {
  if (!session) return;
  const word = wordById(session.currentPass[session.passIndex]);
  const input = document.getElementById("typing-input");
  const correct = isTypingCorrect(word, input.value);
  input.disabled = true;

  const feedback = document.getElementById("typing-feedback");
  feedback.className = "typing-feedback " + (correct ? "correct" : "wrong");
  feedback.textContent = correct ? "✓ Chính xác!" : `✗ Chưa đúng. Đáp án: ${word.vi}`;

  document.getElementById("btn-typing-check").classList.add("hidden");
  document.getElementById("btn-typing-next").classList.remove("hidden");
  session.typingCorrect = correct;
}

document.getElementById("btn-typing-check").addEventListener("click", checkTypingAnswer);

document.getElementById("btn-typing-next").addEventListener("click", () => {
  if (!session) return;
  if (session.typingCorrect) markKnown();
  else markUnknown();
});

document.getElementById("typing-input").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  if (!document.getElementById("btn-typing-check").classList.contains("hidden")) {
    document.getElementById("btn-typing-check").click();
  } else if (!document.getElementById("btn-typing-next").classList.contains("hidden")) {
    document.getElementById("btn-typing-next").click();
  }
});

document.getElementById("btn-speak-typing").addEventListener("click", (e) => {
  if (!session) return;
  speakToggle(wordById(session.currentPass[session.passIndex]).en, e.currentTarget);
});

// ---------- Panel: Listening ----------

function renderListeningPanel(word) {
  speak(word.en);
  const options = buildOptions(session.context.words, word, "en");
  const wrap = document.getElementById("listening-options");
  wrap.innerHTML = "";

  options.forEach((optionEn) => {
    const btn = document.createElement("button");
    btn.className = "quiz-option";
    btn.textContent = optionEn;
    btn.addEventListener("click", () => handleListeningAnswer(word, optionEn, btn));
    wrap.appendChild(btn);
  });
}

function handleListeningAnswer(word, chosenEn, btn) {
  const allBtns = document.querySelectorAll("#listening-options .quiz-option");
  allBtns.forEach((b) => (b.disabled = true));

  const correct = chosenEn === word.en;
  if (correct) {
    btn.classList.add("correct");
  } else {
    btn.classList.add("wrong");
    allBtns.forEach((b) => {
      if (b.textContent === word.en) b.classList.add("correct");
    });
  }

  setTimeout(() => {
    if (correct) markKnown();
    else markUnknown();
  }, 700);
}

document.getElementById("btn-speak-listening").addEventListener("click", (e) => {
  if (!session) return;
  speakToggle(wordById(session.currentPass[session.passIndex]).en, e.currentTarget);
});

// ---------- Back buttons (study / round-done) ----------

document.getElementById("btn-back-from-study").addEventListener("click", () => {
  window.speechSynthesis.cancel();
  session = null;
  refreshHome();
  showScreen("screen-levels");
});

document.getElementById("btn-round-done-back").addEventListener("click", () => {
  refreshHome();
  showScreen("screen-levels");
});

document.getElementById("btn-start-quiz").addEventListener("click", () => {
  if (pendingQuizContext) startQuizForContext(pendingQuizContext);
});

// ============================================================
// MATCHING MODE (noi tu - nghia)
// ============================================================

const MATCH_BATCH_SIZE = 6;

function startMatchingForContext(context, quizContext) {
  const progress = loadProgress();
  const poolIds = shuffle(getStudyPoolIds(context, progress));
  const batches = [];
  for (let i = 0; i < poolIds.length; i += MATCH_BATCH_SIZE) {
    batches.push(poolIds.slice(i, i + MATCH_BATCH_SIZE));
  }

  session = {
    mode: "matching",
    context,
    quizContext: quizContext || context,
    totalWords: poolIds.length,
    masteredThisRound: 0,
    batches,
    batchIndex: 0,
  };
  document.getElementById("matching-label").textContent = context.label;
  showScreen("screen-matching");
  renderMatchingBatch();
}

function updateMatchingProgress() {
  const fill = document.getElementById("matching-progress-fill");
  const text = document.getElementById("matching-progress-text");
  const pct = session.totalWords ? Math.round((session.masteredThisRound / session.totalWords) * 100) : 0;
  fill.style.width = pct + "%";
  text.textContent = `${session.masteredThisRound}/${session.totalWords} đã thuộc`;
}

function renderMatchingBatch() {
  updateMatchingProgress();

  if (session.batchIndex >= session.batches.length) {
    finishRound();
    return;
  }

  const batchIds = session.batches[session.batchIndex];
  const words = batchIds.map(wordById);
  session.matchedCount = 0;
  session.selectedEn = null;
  session.selectedVi = null;

  const colEn = document.getElementById("matching-col-en");
  const colVi = document.getElementById("matching-col-vi");
  colEn.innerHTML = "";
  colVi.innerHTML = "";

  shuffle(words).forEach((w) => {
    const btn = document.createElement("button");
    btn.className = "match-card";
    btn.textContent = w.en;
    btn.dataset.id = w.id;
    btn.addEventListener("click", () => onMatchCardClick("en", w.id, btn));
    colEn.appendChild(btn);
  });

  shuffle(words).forEach((w) => {
    const btn = document.createElement("button");
    btn.className = "match-card";
    btn.textContent = w.vi;
    btn.dataset.id = w.id;
    btn.addEventListener("click", () => onMatchCardClick("vi", w.id, btn));
    colVi.appendChild(btn);
  });
}

function onMatchCardClick(side, id, btn) {
  if (btn.classList.contains("matched") || btn.classList.contains("selected")) return;

  if (side === "en") {
    if (session.selectedEn) session.selectedEn.btn.classList.remove("selected");
    session.selectedEn = { id, btn };
  } else {
    if (session.selectedVi) session.selectedVi.btn.classList.remove("selected");
    session.selectedVi = { id, btn };
  }
  btn.classList.add("selected");

  if (!session.selectedEn || !session.selectedVi) return;

  const { selectedEn, selectedVi } = session;
  if (selectedEn.id === selectedVi.id) {
    selectedEn.btn.classList.remove("selected");
    selectedVi.btn.classList.remove("selected");
    selectedEn.btn.classList.add("matched");
    selectedVi.btn.classList.add("matched");
    selectedEn.btn.disabled = true;
    selectedVi.btn.disabled = true;
    speak(wordById(selectedEn.id).en);
    session.matchedCount += 1;
    session.selectedEn = null;
    session.selectedVi = null;

    if (session.matchedCount >= session.batches[session.batchIndex].length) {
      const progress = loadProgress();
      const batchIds = session.batches[session.batchIndex];
      batchIds.forEach((wid) => updateCardOnAnswer(progress, wid, true));
      session.masteredThisRound += batchIds.length;
      session.batchIndex += 1;
      setTimeout(renderMatchingBatch, 500);
    }
  } else {
    selectedEn.btn.classList.add("wrong-flash");
    selectedVi.btn.classList.add("wrong-flash");
    const en = selectedEn.btn;
    const vi = selectedVi.btn;
    setTimeout(() => {
      en.classList.remove("selected", "wrong-flash");
      vi.classList.remove("selected", "wrong-flash");
    }, 500);
    session.selectedEn = null;
    session.selectedVi = null;
  }
}

document.getElementById("btn-back-from-matching").addEventListener("click", () => {
  window.speechSynthesis.cancel();
  session = null;
  refreshHome();
  showScreen("screen-levels");
});

// ============================================================
// QUIZ (retention check)
// ============================================================

let quizSession = null;

function startQuizForContext(context) {
  const progress = loadProgress();
  const startedWords = context.words.filter((w) => progress.cards[w.id]);
  quizSession = {
    context,
    questions: shuffle(startedWords).slice(0, QUIZ_MAX_QUESTIONS),
    index: 0,
    score: 0,
    wrong: [],
  };
  showScreen("screen-quiz");
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const total = quizSession.questions.length;
  const fill = document.getElementById("quiz-progress-fill");
  const text = document.getElementById("quiz-progress-text");
  fill.style.width = Math.round((quizSession.index / total) * 100) + "%";
  text.textContent = `${quizSession.index}/${total}`;

  const word = quizSession.questions[quizSession.index];
  document.getElementById("quiz-word").textContent = word.en;
  speak(word.en);

  const options = buildOptions(quizSession.context.words, word, "vi");
  const wrap = document.getElementById("quiz-options");
  wrap.innerHTML = "";

  options.forEach((optionVi) => {
    const btn = document.createElement("button");
    btn.className = "quiz-option";
    btn.textContent = optionVi;
    btn.addEventListener("click", () => handleQuizAnswer(word, optionVi, btn));
    wrap.appendChild(btn);
  });
}

function handleQuizAnswer(word, chosenVi, chosenBtn) {
  const allBtns = document.querySelectorAll("#quiz-options .quiz-option");
  allBtns.forEach((b) => (b.disabled = true));

  const isCorrect = chosenVi === word.vi;
  const progress = loadProgress();
  updateCardOnAnswer(progress, word.id, isCorrect);

  if (isCorrect) {
    quizSession.score += 1;
    chosenBtn.classList.add("correct");
  } else {
    chosenBtn.classList.add("wrong");
    quizSession.wrong.push({ id: word.id, en: word.en, vi: word.vi });
    allBtns.forEach((b) => {
      if (b.textContent === word.vi) b.classList.add("correct");
    });
  }

  setTimeout(() => {
    quizSession.index += 1;
    if (quizSession.index >= quizSession.questions.length) {
      finishQuiz();
    } else {
      renderQuizQuestion();
    }
  }, 700);
}

function finishQuiz() {
  const { context, score, questions, wrong } = quizSession;
  const total = questions.length;

  const progress = loadProgress();
  progress.history.push({ date: new Date().toISOString(), label: context.label, score, total });
  saveProgress(progress);

  document.getElementById("quiz-score").textContent = `Bạn đạt ${score}/${total} câu đúng`;

  const wrongList = document.getElementById("quiz-wrong-list");
  wrongList.innerHTML = "";
  if (wrong.length === 0) {
    wrongList.innerHTML = `<p style="text-align:center;color:var(--muted);">Xuất sắc! Bạn trả lời đúng hết.</p>`;
  } else {
    wrong.forEach((w) => {
      const row = document.createElement("div");
      row.className = "quiz-wrong-item";
      row.innerHTML = `<span class="w-en">${w.en}</span><span class="w-vi">${w.vi}</span>`;
      wrongList.appendChild(row);
    });
  }

  document.getElementById("btn-review-wrong").classList.toggle("hidden", wrong.length === 0);
  showScreen("screen-quiz-result");
  checkAchievements();
}

document.getElementById("btn-back-from-quiz").addEventListener("click", () => {
  window.speechSynthesis.cancel();
  quizSession = null;
  refreshHome();
  showScreen("screen-levels");
});

document.getElementById("btn-speak-quiz").addEventListener("click", (e) => {
  if (!quizSession) return;
  speakToggle(quizSession.questions[quizSession.index].en, e.currentTarget);
});

document.getElementById("btn-review-wrong").addEventListener("click", () => {
  const originalContext = quizSession.context;
  const wrongIds = quizSession.wrong.map((w) => w.id);

  const progress = loadProgress();
  wrongIds.forEach((id) => {
    if (progress.cards[id]) progress.cards[id].nextReview = todayISO();
  });
  saveProgress(progress);

  const reviewContext = {
    type: "review",
    key: null,
    label: `${originalContext.label} (ôn từ sai)`,
    words: wrongIds.map((id) => wordById(id)),
  };

  quizSession = null;
  startRoundForContext(reviewContext, originalContext, "flashcard");
});

document.getElementById("btn-retake-quiz").addEventListener("click", () => {
  startQuizForContext(quizSession.context);
});

document.getElementById("btn-quiz-result-back").addEventListener("click", () => {
  quizSession = null;
  refreshHome();
  showScreen("screen-levels");
});

// ============================================================
// DANG NHAP / DANG KY + DONG BO TIEN TRINH LEN SUPABASE
// (chi hoat dong khi da dien SUPABASE_URL / SUPABASE_ANON_KEY that
// vao supabase-config.js - neu khong, app chi dung localStorage
// nhu binh thuong, khong co gi thay doi.)
// ============================================================

const PROGRESS_TABLE = "user_progress";

const supabaseClient =
  typeof SUPABASE_URL !== "undefined" &&
  typeof supabase !== "undefined" &&
  SUPABASE_URL &&
  !SUPABASE_URL.startsWith("YOUR_")
    ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

let currentUser = null;
let cloudSyncTimer = null;
let authMode = "login";

function updateSyncStatus(text) {
  const el = document.getElementById("auth-sync-status");
  if (el) el.textContent = text;
}

async function pullCloudProgress() {
  const { data, error } = await supabaseClient
    .from(PROGRESS_TABLE)
    .select("data")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) {
    console.warn("Không tải được tiến trình từ cloud", error);
    return;
  }

  if (data && data.data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data.data));
    updateSyncStatus("Đã đồng bộ lúc " + new Date().toLocaleTimeString("vi-VN"));
    checkAchievements();
  } else {
    await pushCloudProgress();
  }
}

async function pushCloudProgress() {
  if (!supabaseClient || !currentUser) return;
  const progress = loadProgress();
  const { error } = await supabaseClient
    .from(PROGRESS_TABLE)
    .upsert({ user_id: currentUser.id, data: progress, updated_at: new Date().toISOString() });

  if (error) {
    console.warn("Không đồng bộ được lên cloud", error);
    updateSyncStatus("Đồng bộ thất bại, sẽ thử lại.");
  } else {
    updateSyncStatus("Đã đồng bộ lúc " + new Date().toLocaleTimeString("vi-VN"));
  }
}

function scheduleCloudSync() {
  if (!supabaseClient || !currentUser) return;
  updateSyncStatus("Đang đồng bộ…");
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(pushCloudProgress, 1500);
}

function renderAuthScreen() {
  const notConfigured = document.getElementById("auth-not-configured");
  const loggedOut = document.getElementById("auth-logged-out");
  const loggedIn = document.getElementById("auth-logged-in");

  if (!supabaseClient) {
    notConfigured.classList.remove("hidden");
    loggedOut.classList.add("hidden");
    loggedIn.classList.add("hidden");
    return;
  }
  notConfigured.classList.add("hidden");

  if (currentUser) {
    loggedOut.classList.add("hidden");
    loggedIn.classList.remove("hidden");
    document.getElementById("auth-current-email").textContent = currentUser.email;
  } else {
    loggedOut.classList.remove("hidden");
    loggedIn.classList.add("hidden");
  }
}

document.getElementById("btn-open-auth").addEventListener("click", () => {
  renderAuthScreen();
  showScreen("screen-auth");
});

document.getElementById("btn-back-from-auth").addEventListener("click", () => {
  refreshHome();
  showScreen("screen-levels");
});

document.querySelectorAll(".auth-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".auth-tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    authMode = btn.dataset.authTab;
    document.getElementById("auth-submit-btn").textContent = authMode === "login" ? "Đăng nhập" : "Đăng ký";
    document.getElementById("auth-error").classList.add("hidden");
    document.getElementById("auth-notice").classList.add("hidden");
  });
});

document.getElementById("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!supabaseClient) return;

  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;
  const errorEl = document.getElementById("auth-error");
  const noticeEl = document.getElementById("auth-notice");
  errorEl.classList.add("hidden");
  noticeEl.classList.add("hidden");

  const submitBtn = document.getElementById("auth-submit-btn");
  submitBtn.disabled = true;

  try {
    if (authMode === "login") {
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.auth.signUp({ email, password });
      if (error) throw error;
      noticeEl.textContent =
        "Đăng ký thành công! Nếu dự án bật xác nhận email, hãy kiểm tra hộp thư rồi quay lại đăng nhập.";
      noticeEl.classList.remove("hidden");
    }
  } catch (err) {
    errorEl.textContent = err.message || "Có lỗi xảy ra, vui lòng thử lại.";
    errorEl.classList.remove("hidden");
  } finally {
    submitBtn.disabled = false;
  }
});

document.getElementById("btn-google-login").addEventListener("click", async () => {
  if (!supabaseClient) return;
  await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.href },
  });
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut();
});

// ============================================================
// ADMIN DASHBOARD (chi tai khoan co trong bang `admins` tren Supabase
// moi goi thanh cong get_admin_stats() - xem flashcard.md muc 11.5).
// Nut admin chi hien khi RPC nay tra ve du lieu that su, khong dua vao
// bat ky co client-side nao - viec chan truy cap nam o phia database.
// ============================================================

let isAdmin = false;

async function checkIsAdmin() {
  if (!supabaseClient || !currentUser) {
    isAdmin = false;
    document.getElementById("btn-open-admin").classList.add("hidden");
    return;
  }
  const { data, error } = await supabaseClient.rpc("get_admin_stats");
  isAdmin = !error && !!data;
  document.getElementById("btn-open-admin").classList.toggle("hidden", !isAdmin);
}

function setAdminStat(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

async function renderAdminScreen() {
  document.getElementById("admin-loading").classList.remove("hidden");
  document.getElementById("admin-error").classList.add("hidden");
  document.getElementById("admin-content").classList.add("hidden");

  const { data, error } = await supabaseClient.rpc("get_admin_stats");

  document.getElementById("admin-loading").classList.add("hidden");

  if (error || !data) {
    document.getElementById("admin-error").textContent =
      "Không tải được số liệu (bạn có thể không còn quyền admin, hoặc lỗi kết nối).";
    document.getElementById("admin-error").classList.remove("hidden");
    return;
  }

  setAdminStat("admin-total-users", data.total_registered_users);
  setAdminStat("admin-new-7d", data.new_users_7d);
  setAdminStat("admin-new-30d", data.new_users_30d);
  setAdminStat("admin-active-today", data.active_today);
  setAdminStat("admin-active-7d", data.active_7d);
  setAdminStat("admin-active-30d", data.active_30d);
  setAdminStat("admin-avg-words", data.avg_words_started);
  setAdminStat("admin-max-words", data.max_words_started);
  setAdminStat("admin-total-quizzes", data.total_quizzes_taken);
  setAdminStat("admin-avg-score", `${data.avg_quiz_score_pct}%`);

  document.getElementById("admin-content").classList.remove("hidden");
}

document.getElementById("btn-open-admin").addEventListener("click", () => {
  showScreen("screen-admin");
  renderAdminScreen();
});
document.getElementById("btn-refresh-admin").addEventListener("click", renderAdminScreen);
document.getElementById("btn-back-from-admin").addEventListener("click", () => showScreen("screen-levels"));

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((event, session) => {
    currentUser = session ? session.user : null;
    renderAuthScreen();
    checkIsAdmin();

    if (currentUser) {
      pullCloudProgress().then(() => refreshHome());
      if (event === "SIGNED_IN") {
        document.getElementById("auth-email").value = "";
        document.getElementById("auth-password").value = "";
        showScreen("screen-levels");
      }
    } else {
      refreshHome();
    }
  });
}

// ---------- Init ----------
refreshHome();
showScreen("screen-levels");
checkAchievements();
