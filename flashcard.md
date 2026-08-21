# Flashcard Vocabulary App — Ghi chú dự án

File này tóm tắt toàn bộ ngữ cảnh của dự án để mở phiên làm việc mới với Claude
mà không cần giải thích lại từ đầu. Đưa file này cùng `data.js` / `app.js` /
`index.html` / `style.css` / `supabase-config.js` hiện tại cho Claude đọc là
đủ để tiếp tục phát triển.

## 1. Mục tiêu dự án

Web app học từ vựng tiếng Anh bằng flashcard, dùng cá nhân, chạy độc lập trên
trình duyệt (không server/backend). Ý tưởng gốc: 3 mức độ (500/1000/3000 từ),
học theo thứ tự ngẫu nhiên, thẻ đã ôn không lặp lại cho đến khi hoàn thành
vòng, có bài kiểm tra lại độ ghi nhớ sau khi học xong. Sau đó phát triển thêm
qua nhiều giai đoạn (xem mục 6).

## 2. Ngăn xếp công nghệ

- Thuần HTML + CSS + vanilla JS — không framework, không build step, không
  npm/node_modules. Mở `index.html` trực tiếp bằng trình duyệt là chạy được.
- Không backend tự viết — `localStorage` vẫn là nguồn dữ liệu chính (app chạy
  được hoàn toàn offline không cần đăng nhập). Kể từ Giai đoạn 7, có thêm lớp
  đồng bộ **tùy chọn** lên Supabase (Postgres + Auth có sẵn) khi người dùng
  đăng nhập — xem mục 6 và mục 11.
- Phát âm dùng Web Speech API (`SpeechSynthesis`) có sẵn trong trình duyệt —
  không cần file âm thanh hay API key nào.

## 3. Cấu trúc file

- `index.html` — toàn bộ màn hình ("screen") là các `<section class="screen">`,
  ẩn/hiện bằng class `.hidden` (xem hàm `showScreen()` trong `app.js`).
- `style.css` — toàn bộ style, dùng CSS variables cho theme (light/dark qua
  `:root[data-theme="dark"]`).
- `data.js` — dữ liệu từ vựng thuần, không phụ thuộc DOM, load trước `app.js`.
- `app.js` — toàn bộ logic ứng dụng.

## 4. Cấu trúc dữ liệu (`data.js`)

- `TOPICS`: object map mã chủ đề (2 ký tự) → nhãn tiếng Việt. 14 chủ đề:
  `gr` chào hỏi & giao tiếp, `fa` gia đình & con người, `fo` ăn uống,
  `da` sinh hoạt hàng ngày, `ti` thời gian, `wo` công việc, `tr` du lịch &
  di chuyển, `sh` mua sắm & tiền bạc, `em` cảm xúc & tính cách, `he` sức khỏe,
  `we` thời tiết & thiên nhiên, `te` công nghệ, `so` xã hội & quan điểm,
  `ed` học tập & giáo dục.
- `LEVEL_META`: mảng 6 mức `{key: "level1".."level6", label, target: 500}`.
- `RAW_LEVEL_1` .. `RAW_LEVEL_6`: mảng tuple `[en, vi, ví_dụ_tiếng_Anh, mã_chủ_đề]`.
- `buildAllWords()` gộp toàn bộ raw thành `ALL_WORDS` (mảng phẳng), mỗi từ có
  `id` tăng dần toàn cục (duy nhất trên toàn bộ app, không lặp theo mức), cộng
  thêm `level` và `topic`.
- `WORD_MAP`: `Map<id, word>` để lookup nhanh (dùng trong `wordById()`).
- Số lượng hiện tại: level1=164, level2=164, level3=144, level4=144,
  level5=144, level6=144 → **tổng 904 từ** (mục tiêu cuối cùng: 500 từ/mức =
  3000 từ tổng — đây là phần còn thiếu lớn nhất, không phải bug). Đã kiểm tra
  không trùng từ tiếng Anh nào giữa các mức (xem script ở mục 9).

## 5. Khái niệm cốt lõi trong `app.js`

- **Context**: đơn vị để học/kiểm tra — `{type, key, label, words}`. 3 loại:
  `"level"` (1 trong 6 mức), `"topic"` (1 trong 14 chủ đề), `"review"` (tập từ
  sai sau khi làm quiz, tạo tạm thời, không lưu lại).
- **Mode**: cách ôn — `flashcard` (lật thẻ), `typing` (gõ nghĩa tiếng Việt),
  `listening` (nghe rồi chọn từ tiếng Anh đúng), `matching` (nối cặp Anh-Việt
  theo batch 6 cặp — xử lý riêng, không dùng chung engine currentPass/passIndex
  của 3 mode kia).
- **Vòng ôn (round)**: với flashcard/typing/listening — pool các từ "due" hôm
  nay được xáo (`session.currentPass`), duyệt từng thẻ đúng 1 lần/lượt. Trả lời
  sai → thẻ vào `missedThisPass`; hết 1 lượt mà còn từ sai thì xáo lại
  `missedThisPass` thành lượt mới (`passNumber` tăng), lặp đến khi hết sạch.
- **Spaced Repetition (Leitner)**: mỗi từ có
  `progress.cards[id] = {box, nextReview, reviewCount, lastResult}`.
  `BOX_INTERVALS_DAYS = [1, 2, 4, 7, 15, 30]`, `MAX_BOX = 6`. Đúng → box + 1
  (tối đa MAX_BOX); sai → box về 1. `nextReview` = hôm nay + số ngày tương ứng
  box mới (hàm `updateCardOnAnswer()`).
- **Giới hạn từ mới mỗi ngày** (chống quá tải trí nhớ — xem mục 6, giai đoạn
  5): `progress.dailyNewCap` (mặc định `DEFAULT_DAILY_NEW_CAP = 15`, chỉnh
  được 5-50 trong màn hình Cài đặt) và `progress.dailyNew = {date, count}`
  đếm số từ MỚI (chưa từng có card) đã học trong ngày hôm nay. Hàm
  `getStudyPoolIds(context, progress)` là nguồn duy nhất build pool cho 1
  vòng ôn: luôn lấy **hết** từ đến hạn ôn tập (không giới hạn) + từ mới trong
  phần quota còn lại của hôm nay. Khi 1 từ mới được trả lời lần đầu,
  `updateCardOnAnswer()` gọi `recordNewWordIntroduced()` để trừ vào quota.
- `computeContextStats(context, progress)` là nguồn duy nhất tính trạng thái
  hiển thị cho 1 context, trả về
  `{total, due, mastered, nextDate, brandNew, newHeldBack, startedCount}`:
  - `due` = số từ sẽ xuất hiện nếu bấm học hôm nay (đã áp dụng cap từ mới).
  - `brandNew` = số từ trong context chưa từng có card (bất kể cap).
  - `newHeldBack` = số từ mới bị "giữ lại" do hết quota hôm nay
    (`brandNew - newAvailableToday`).
  - `startedCount` = `total - brandNew` (số từ đã học qua ít nhất 1 lần,
    bất kể còn "due" hay không) — đây là điều kiện mở khóa "🧠 Kiểm tra trí
    nhớ" (`startedCount >= QUIZ_MIN_WORDS`, hằng số = 4), **cố ý KHÔNG** yêu
    cầu học hết 100% context (trước Giai đoạn 8 từng bắt buộc `allStarted`,
    gây cảm giác "hết việc để làm" khi đạt cap từ mới nhưng chưa học hết cả
    mức — xem giai đoạn 8).
- Quiz cũng gọi `updateCardOnAnswer()` cho mỗi câu — học và kiểm tra đều là
  "sự kiện ôn tập" thống nhất, cùng ảnh hưởng lịch Leitner và cùng trừ quota
  nếu câu đó là từ chưa từng gặp. `startQuizForContext(context)` chỉ lấy câu
  hỏi từ các từ **đã có card** trong `context.words` (không bao giờ hỏi từ
  chưa từng học), và giới hạn tối đa `QUIZ_MAX_QUESTIONS = 20` câu/bài
  (shuffle rồi cắt bớt) để mỗi bài kiểm tra luôn ngắn gọn, không bị dài dằng
  dặc khi context có hàng trăm từ.
- `progress.activityDates`: mảng ngày (ISO `YYYY-MM-DD`) có hoạt động ôn tập,
  dùng để tính streak (`computeStreak()`).
- **Admin Dashboard**: `isAdmin` (biến JS) chỉ là cache hiển thị UI, KHÔNG
  phải chốt chặn bảo mật — chốt chặn thật nằm ở Supabase, trong hàm SQL
  `get_admin_stats()` (`security definer`, tự kiểm tra `auth.uid()` có trong
  bảng `admins` không trước khi trả dữ liệu — xem SQL đầy đủ ở mục 11.5).
  `checkIsAdmin()` gọi thử RPC này mỗi khi trạng thái đăng nhập đổi; gọi
  thành công (không lỗi "not authorized") thì mới hiện icon 🛠️ — nghĩa là
  che giấu nút chỉ là tiện lợi giao diện, ai không có trong bảng `admins`
  dù có mở DevTools gọi thẳng RPC cũng bị Postgres từ chối. Hàm chỉ trả về
  **số liệu tổng hợp** (đếm/trung bình), không bao giờ trả dữ liệu thô của
  từng user — không có cách nào từ dashboard này lần ra được 1 user cụ thể
  đang học từ gì.

## 6. Lịch sử phát triển (theo giai đoạn đã làm)

1. **Khởi tạo**: app cơ bản 3 mức (500/1000/3000 — lúc đó chỉ là nhãn, chưa
   đúng số lượng thật), flashcard lật thẻ, quiz trắc nghiệm, lưu `learnedIds`
   đơn giản. Sau đó thêm phát âm (Web Speech API) tự động khi thẻ hiện ra +
   nút loa 🔊 trên cả 2 mặt thẻ và màn hình quiz.
2. **Giai đoạn 1 — Cấu trúc dữ liệu**: đổi 3 mức → 6 mức (`level1`..`level6`),
   thêm 14 chủ đề gắn nhãn cho mỗi từ, thêm tab "Theo mức độ"/"Theo chủ đề" ở
   màn hình chính, mở rộng từ 300 → 460 từ. *Đổi STORAGE_KEY (reset tiến trình
   lần 1, do đổi cấu trúc id/level).*
3. **Giai đoạn 2 — Đa chế độ học**: thêm màn hình chọn chế độ (mode-select)
   sau khi bấm học; thêm 3 chế độ mới bên cạnh flashcard: gõ nghĩa (typing,
   chấm linh hoạt — bỏ qua ghi chú trong ngoặc, chấp nhận 1 trong các nghĩa
   cách nhau bằng `/`), nghe & chọn (listening), nối từ (matching, batch 6
   cặp, không phạt khi bấm sai). Không đổi storage key.
4. **Giai đoạn 3 — Spaced Repetition thật**: bỏ mô hình `learnedIds` tĩnh
   (học xong là xong mãi mãi), chuyển sang Leitner box + `nextReview` cho
   từng từ (mô tả ở mục 5). Card mức/chủ đề hiện "X từ cần ôn hôm nay" thay vì
   %. *Đổi STORAGE_KEY (reset tiến trình lần 2 — lần cuối tính đến nay).*
5. **Giai đoạn 4 — Tiện ích**: thêm màn hình Thống kê (streak ngày liên tiếp,
   tổng từ đã thuộc lâu dài, tổng từ đã học qua, lịch sử điểm kiểm tra); màn
   hình Cài đặt (dark mode qua `data-theme` + CSS variables, chọn giọng đọc
   tiếng Anh cụ thể + tốc độ đọc, xuất/nhập file backup JSON toàn bộ tiến
   trình). Đây là lần đầu **không** cần đổi storage key (chỉ thêm field mới,
   có normalize khi load trong `loadProgress()`).
6. **Giai đoạn 5 — Nhịp độ học khoa học + mở rộng từ vựng**: nạp thêm 144 từ
   (24 từ/mức, 460 → 604 từ). Thêm **giới hạn từ mới mỗi ngày** (mặc định 15,
   chỉnh được trong Cài đặt) dựa trên nguyên lý chống quá tải trí nhớ/đường
   cong quên lãng — từ MỚI bị giới hạn theo quota/ngày, từ CẦN ÔN TẬP thì
   không bao giờ bị giới hạn (xem mục 5). Thêm banner "🆕 từ mới hôm nay /
   🔁 cần ôn tập" ở đầu màn hình chính. Đổi điều kiện mở khóa quiz từ
   `due === 0` sang `allStarted` (đúng bản chất hơn — quiz cần đã học qua hết
   từ, không liên quan gì đến quota từ mới hôm nay). Không đổi storage key
   (chỉ thêm `dailyNewCap`, `dailyNew` vào object `progress` có sẵn).
7. **Giai đoạn 6 — Nâng cấp giao diện**: thêm font Google "Be Vietnam Pro",
   biến gradient `--gradient-primary` (xanh `--primary` → tím `--primary-2`)
   dùng cho tiêu đề, nút chính, mặt sau flashcard, nút loa lớn. Thêm icon cho
   từng mức (`LEVEL_META[].icon`: 🌱🌿🌳🔥⭐👑) và từng chủ đề
   (`TOPIC_ICONS` trong `data.js`) hiển thị trên card và tiêu đề màn chọn chế
   độ (`context.icon`). Thêm hiệu ứng hover nhấc nhẹ cho level-card/mode-option,
   fade-in khi chuyển màn hình (`@keyframes screenFadeIn`). Thêm footer
   copyright ở cuối màn hình chính: "© 2026 Flashcard Từ Vựng · Tạo bởi Huy
   Cường · huycuongytam@gmail.com". Không đổi storage key, không đổi logic —
   thuần chỉnh sửa thị giác.
8. **Giai đoạn 7 — Đăng nhập & đồng bộ Supabase (bắt đầu để deploy Vercel)**:
   thêm `supabase-config.js` (chứa `SUPABASE_URL`/`SUPABASE_ANON_KEY`, mặc
   định là placeholder — chưa điền thì app chạy y như cũ, không có gì đổi).
   Thêm Supabase JS SDK qua CDN (`unpkg.com/@supabase/supabase-js@2`, bản
   UMD, không cần build step). Thêm màn hình "Tài khoản" (👤 ở top-bar):
   đăng nhập/đăng ký bằng email+mật khẩu, đăng nhập Google (`signInWithOAuth`),
   đăng xuất. Khi đăng nhập, `localStorage` vẫn là nguồn dữ liệu chính (app
   offline-first) nhưng mỗi lần `saveProgress()` chạy sẽ gọi
   `scheduleCloudSync()` (debounce 1.5s) để đẩy toàn bộ object `progress` lên
   bảng Postgres `user_progress` (1 dòng/user, cột `data` kiểu jsonb, khóa
   chính `user_id`). Khi đăng nhập lần đầu trên máy mới: nếu cloud đã có dữ
   liệu → **ghi đè local bằng cloud** (`pullCloudProgress`); nếu cloud chưa
   có → đẩy local hiện tại lên làm bản đầu tiên. Đây là chiến lược 1 chiều
   đơn giản, KHÔNG merge 2 bên — nếu cần merge thông minh hơn (gộp tiến trình
   học trên 2 thiết bị khác nhau) thì phải làm thêm sau, hiện chưa có. Cũng
   bắt đầu quản lý bằng git (`git init` + commit đầu tiên) để chuẩn bị
   push GitHub và deploy Vercel — xem hướng dẫn setup ở mục 11.
9. **Giai đoạn 8 — Sửa "hết việc để làm" + ôn tập trí nhớ toàn cục + mở rộng
   từ vựng**: phát hiện lỗi trải nghiệm — trước đây "🧠 Kiểm tra trí nhớ" chỉ
   mở khóa khi `allStarted` (học xong 100% từ trong context), nên khi đạt
   giới hạn từ mới/ngày nhưng level còn nhiều từ chưa được giới thiệu, người
   dùng hết việc để làm dù đã học được rất nhiều từ rồi. Đổi điều kiện sang
   `startedCount >= QUIZ_MIN_WORDS` (chỉ cần đã học ít nhất 4 từ là có thể
   kiểm tra ngay, xem mục 5). Thêm `QUIZ_MAX_QUESTIONS = 20` để mọi bài kiểm
   tra luôn ngắn gọn (trước đây 1 mức học xong hết có thể ra tới hơn 100
   câu). Thêm nút **"🧠 Ôn tập trí nhớ" toàn cục** trong `#daily-banner` ở
   màn hình chính (`renderDailyBanner()`), lấy ngẫu nhiên tối đa 20 từ trong
   TOÀN BỘ những từ đã học qua (mọi mức/chủ đề, không chỉ 1 context) — đây
   là điểm đến khi đã ôn xong mục tiêu hôm nay nhưng vẫn muốn làm gì đó để
   củng cố trí nhớ (interleaved retrieval practice — trộn từ nhiều chủ đề
   được khoa học chứng minh giúp nhớ lâu hơn ôn theo khối). Nạp thêm 120 từ
   (20/mức, 604 → 724 từ).
10. **Giai đoạn 9 — Đọc chậm khi bấm lần 2 (kiểu Google Dịch/Duolingo)**:
    hàm `speak(text, opts)` nhận thêm `{slow: true}` để đọc ở tốc độ bằng
    ~55% tốc độ bình thường (`Math.max(0.4, baseRate * 0.55)`, tính theo tốc
    độ người dùng đã chọn trong Cài đặt, không phải hằng số cố định). Hàm
    mới `speakToggle(text, btn)` giữ 2 biến toàn cục `toggleSpeakWord` /
    `toggleSpeakSlow`: bấm nút loa lần đầu trên 1 từ → đọc bình thường; bấm
    lại NGAY từ đó (chưa đổi sang từ khác) → đọc chậm; bấm tiếp → quay lại
    bình thường (toggle qua lại). Chuyển sang từ khác thì tự động reset về
    bình thường (so sánh `toggleSpeakWord === text`). Cả 5 nút loa thủ công
    (flashcard mặt trước/sau, typing, listening, quiz) đều dùng
    `speakToggle()`; các lượt phát tự động khi thẻ mới hiện ra vẫn dùng
    `speak()` trực tiếp (luôn bình thường, không tham gia toggle). Có hiệu
    ứng nhấp nháy nhẹ (`.speak-slow-flash`, `@keyframes speakSlowPulse`)
    trên nút vừa bấm khi chuyển sang chế độ chậm, để người dùng nhận biết.
11. **Giai đoạn 10 — Streak nổi bật + hệ thống thành tích (gamification, giữ
    chân người dùng)**: thêm `#streak-hero` ngay dưới header màn hình chính
    (`renderStreakHero()`) — 3 trạng thái theo màu: xám trung tính khi
    `streak === 0` (mời gọi bắt đầu), xanh lá khi đã ôn tập hôm nay rồi
    (`hasActivityToday()` true), cam đỏ nhấp nháy nhẹ khi có streak nhưng
    CHƯA ôn hôm nay (cảnh báo mất chuỗi — hiệu ứng loss aversion). Thêm hàm
    `hasActivityToday(progress)` bên cạnh `computeStreak()` đã có.
    Thêm hệ thống thành tích cố định `ACHIEVEMENTS` (mảng
    `{id, icon, label, check(stats)}`, 11 mốc: số từ đã học 10/50/100/250/500,
    streak 3/7/30/100 ngày, 1 bài kiểm tra điểm tuyệt đối, 10 bài kiểm tra đã
    làm). `progress.unlockedAchievements` (mảng id, mặc định `[]`, không cần
    đổi storage key) lưu những gì đã mở khóa. `checkAchievements()` so
    `computeGlobalStats()` (snapshot: totalStarted, streak, hasPerfectQuiz,
    quizCount) với từng điều kiện `check()`, mở khóa cái nào mới đạt thì lưu
    + gọi `showAchievementToast()` (toast trượt lên góc dưới màn hình,
    tự biến mất sau ~3.5s, xếp hàng cách nhau 700ms nếu mở nhiều thành tích
    cùng lúc). Gọi `checkAchievements()` ở các mốc: sau `finishRound()`, sau
    `finishQuiz()`, sau khi import file backup, sau khi
    `pullCloudProgress()` kéo dữ liệu về, và 1 lần lúc khởi động app (để bắt
    kịp các thành tích đã đủ điều kiện từ trước khi tính năng này tồn tại).
    Toàn bộ thành tích (đã mở khóa + còn khóa, xem dạng lưới xám) hiển thị
    trong màn Thống kê (`renderAchievementsGrid()`).
12. **Giai đoạn 11 — Nạp thêm từ vựng (đợt 3)**: thêm 180 từ (30/mức, 724 →
    904 từ). Level 1-2 bổ sung nhóm chủ đề còn thiếu (quần áo, đồ nội thất,
    động từ hành động cơ bản, nghề nghiệp, gia đình mở rộng, sân bay/du lịch).
    Level 3-4 bổ sung từ công sở/giao tiếp xã hội, công nghệ (algorithm,
    database, encryption...), pháp lý (lawsuit, verdict, witness...), môi
    trường (pollution, ecosystem, extinction...). Level 5-6 bổ sung ngôn ngữ
    học/logic học (semantics, syntax, fallacy, inductive...), triết học
    (nihilism, determinism, free will...), kinh tế vĩ mô nâng cao (oligopoly,
    stagflation, austerity...), luật quốc tế (treaty, sanction, embargo...).
13. **Giai đoạn 12 — Admin Dashboard**: thêm khả năng xem thống kê tổng hợp
    toàn bộ user cho tài khoản admin (mô tả đầy đủ ở mục 5). Yêu cầu setup
    thủ công trên Supabase (bảng `admins` + hàm `get_admin_stats()`, xem mục
    11.5) — **quan trọng: chưa chạy SQL đó thì icon 🛠️ sẽ không bao giờ hiện,
    kể cả khi đăng nhập đúng tài khoản dự định làm admin**, vì code chỉ hiện
    icon khi RPC gọi thành công. Dashboard hiển thị 3 nhóm: người dùng (tổng
    số, mới trong 7/30 ngày), mức độ hoạt động (dựa trên `updated_at` của
    lần đồng bộ gần nhất — KHÔNG phải lịch sử hoạt động thật theo từng ngày,
    vì schema `user_progress` chỉ lưu 1 dòng/user ghi đè mỗi lần, không log
    từng sự kiện), và học tập/kiểm tra (trung bình số từ đã học, tổng số bài
    kiểm tra, điểm trung bình toàn nền tảng). Nếu sau này muốn có biểu đồ xu
    hướng theo ngày (DAU chart thật) thì cần thêm 1 bảng `activity_log` ghi
    1 dòng/sự kiện thay vì ghi đè — chưa làm, vượt phạm vi giai đoạn này.

## 7. Trạng thái hiện tại

Đã hoàn thành và hoạt động tốt: 6 mức + 14 chủ đề (mỗi mức/chủ đề có icon
riêng), 4 chế độ học, SRS Leitner có giới hạn từ mới/ngày khoa học, quiz tích
hợp Leitner (mở khóa sớm, tối đa 20 câu/bài) + nút ôn tập trí nhớ toàn cục,
đọc chậm khi bấm loa lần 2, streak nổi bật + hệ thống thành tích, thống kê,
dark mode, chọn giọng đọc, backup/restore, đăng nhập/đồng bộ Supabase (tùy
chọn), Admin Dashboard (cần setup SQL thủ công — xem mục 11.5), giao diện
gradient + hiệu ứng hover/fade-in, footer copyright. Vốn
từ: **904/3000** (~30% mục tiêu số lượng) — đây là phần còn
thiếu lớn nhất, thuần túy là thiếu nội dung chứ
không phải lỗi kỹ thuật.

## 8. Việc còn dang dở / gợi ý bước tiếp theo

- **Ưu tiên cao nhất**: bổ sung thêm từ vựng thật vào `RAW_LEVEL_1`..`RAW_LEVEL_6`
  trong `data.js` để tiến gần 500 từ/mức. Mỗi tuple:
  `[en, vi, ví_dụ_tiếng_Anh, mã_chủ_đề]` — `mã_chủ_đề` phải là 1 trong các key
  của `TOPICS`. Khi thêm, cần tránh trùng `en` giữa các mức — chạy lại script
  Node ở mục 9 để kiểm tra (nên dump danh sách `en` hiện có ra trước để không
  đoán mò, dễ trùng khi vốn từ đã lớn).
- **Đã thảo luận nhưng CHƯA làm**: biến thành PWA (manifest.json + service
  worker) để cài lên điện thoại / dùng offline như app thật.
- **Chưa làm**: thông báo nhắc nhở ôn tập hàng ngày (cần PWA + Notification
  API, không khả thi với chỉ localStorage/static file như hiện tại).

## 9. Lệnh hữu ích khi phát triển tiếp

Kiểm tra trùng lặp + đếm số từ mỗi mức sau khi sửa `data.js` (cần Node.js):

```bash
cd flashcard-vocab
node -e "
const fs = require('fs');
const src = fs.readFileSync('data.js', 'utf8');
eval(src.replace(/^const /gm, 'global.'));
const seen = new Map(); const dups = [];
global.ALL_WORDS.forEach(w => {
  if (seen.has(w.en)) dups.push([w.en, seen.get(w.en), w.level]);
  else seen.set(w.en, w.level);
});
console.log('Total:', global.ALL_WORDS.length);
console.log('Duplicates:', JSON.stringify(dups));
LEVEL_META.forEach(m => console.log(m.key, ALL_WORDS.filter(w => w.level === m.key).length));
"
```

Mở app để test nhanh: mở trực tiếp `index.html` bằng trình duyệt, hoặc trên
Windows chạy `start index.html`.

### Các key localStorage đang dùng

| Key | Nội dung |
|---|---|
| `flashcard_vocab_progress_v3` | `{cards, history, activityDates, dailyNewCap, dailyNew}` — tiến trình chính |
| `flashcard_voice_settings` | `{voiceURI, rate}` — cài đặt giọng đọc |
| `flashcard_theme` | `"light"` \| `"dark"` |

Xóa key `flashcard_vocab_progress_v3` trong DevTools (Application → Local
Storage) để reset toàn bộ tiến trình học khi cần test lại từ đầu.

## 10. Quy ước & quyết định thiết kế đáng nhớ

- Không dùng framework/build step — cố ý giữ đơn giản, mở file là chạy được.
- Câu ví dụ trong từ vựng luôn bằng tiếng Anh (không dịch), để vừa học nghĩa
  vừa quen ngữ cảnh câu.
- Nghĩa tiếng Việt có thể chứa `/` để liệt kê nhiều nghĩa (vd: `"vâng / có"`)
  hoặc `(...)` ghi chú loại từ/ngữ cảnh (vd: `"quyết định (danh từ)"`) — chế
  độ gõ nghĩa (typing) tự động bỏ phần trong ngoặc và chấp nhận đúng 1 trong
  các nghĩa cách nhau bằng `/` (xem `isTypingCorrect()`).
- Chế độ nối từ (matching) không phạt khi bấm sai — chỉ cần ghép đúng cuối
  cùng là được, giữ trải nghiệm nhẹ nhàng kiểu "chơi mà học".
- Bài kiểm tra dùng CHUNG cơ chế Leitner với lúc học, không tách biệt — mọi
  lần tương tác với 1 từ (ở bất kỳ chế độ/màn hình nào) đều ảnh hưởng lịch ôn
  tiếp theo của từ đó.
- Giới hạn từ mới/ngày chỉ áp dụng cho từ **chưa từng có card** — từ đã học
  rồi mà đến hạn ôn lại thì luôn được hiển thị đầy đủ, không bao giờ bị hoãn
  vì lý do quota (bỏ ôn tập mới thực sự gây hại cho trí nhớ, khác với việc
  hoãn từ mới).
- Đồng bộ cloud là **lớp tùy chọn phủ lên trên** localStorage, không thay thế
  — không đăng nhập thì app hoạt động y hệt bản thuần localStorage trước đó.
  Chiến lược đồng bộ cố tình đơn giản (ghi đè 1 chiều, xem mục 6 giai đoạn 7)
  thay vì merge — chấp nhận đánh đổi để tránh code phức tạp cho 1 app cá nhân.

## 11. Hướng dẫn setup Supabase / GitHub / Vercel

Các bước dưới đây phải làm thủ công trên dashboard (Claude không có quyền
tạo tài khoản/project hộ) — làm 1 lần, sau đó code đã sẵn sàng dùng ngay.

### 11.1. Tạo project Supabase

1. Vào https://supabase.com → tạo project mới (free tier là đủ).
2. Vào **SQL Editor**, chạy đoạn SQL sau để tạo bảng lưu tiến trình + bật
   Row Level Security (mỗi user chỉ đọc/ghi được đúng dòng của mình):

```sql
create table user_progress (
  user_id uuid references auth.users(id) primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table user_progress enable row level security;

create policy "select own progress" on user_progress
  for select using (auth.uid() = user_id);
create policy "insert own progress" on user_progress
  for insert with check (auth.uid() = user_id);
create policy "update own progress" on user_progress
  for update using (auth.uid() = user_id);
```

3. Vào **Project Settings → API**, copy **Project URL** và **anon public
   key**, dán vào 2 biến trong `supabase-config.js` (thay chỗ `"YOUR_..."`).
4. (Tùy chọn, để test đăng ký nhanh không phải xác nhận email) vào
   **Authentication → Settings** → tắt "Confirm email".

### 11.2. Bật đăng nhập Google (tùy chọn)

1. Vào Supabase **Authentication → Providers → Google**, bật lên — trang này
   sẽ hiện sẵn **redirect URI** cần dùng (dạng
   `https://<project-ref>.supabase.co/auth/v1/callback`).
2. Vào Google Cloud Console → tạo OAuth Client ID (loại "Web application"),
   dán redirect URI ở trên vào ô "Authorized redirect URIs".
3. Copy Client ID + Client Secret từ Google, dán ngược lại vào ô tương ứng
   trong Supabase Google provider settings, bấm Save.
4. **Lưu ý quan trọng**: đăng nhập Google (và OAuth nói chung) cần app chạy
   trên `http://` hoặc `https://` thật — mở trực tiếp `index.html` bằng
   `file://` sẽ KHÔNG hoạt động được với Google login (đăng nhập email vẫn
   chạy được qua `file://` nhưng Google thì không). Test bằng
   `npx serve` chạy local server, hoặc test luôn trên bản đã deploy Vercel.

### 11.3. Đẩy code lên GitHub

Repo git local đã được tạo sẵn (`git init` + commit đầu). Các bước còn lại
cần làm thủ công vì cần tài khoản GitHub của bạn:

```bash
# Tạo repo rỗng trên github.com trước, rồi:
git remote add origin https://github.com/<username>/<repo-name>.git
git branch -M main
git push -u origin main
```

### 11.4. Deploy Vercel

1. Vào https://vercel.com → "Add New Project" → chọn repo GitHub vừa tạo.
2. Framework Preset: chọn **Other** (không cần build command, không cần
   output directory — đây là site tĩnh thuần HTML/CSS/JS).
3. Deploy — xong là có link demo public ngay.

`supabase-config.js` có thể commit thẳng lên GitHub kể cả repo public: anon
key + Project URL được Supabase thiết kế để lộ ra client-side, bảo mật thực
sự nằm ở RLS policies (bước 11.1), không phải ở việc giấu key.

### 11.5. Bật Admin Dashboard (xem thống kê toàn bộ user)

Đây là bước bắt buộc phải làm thủ công vì lý do bảo mật — không thể tự
động hóa từ phía app (xem giải thích ở mục 5, phần "Admin Dashboard").

1. Đăng ký/đăng nhập 1 tài khoản trong app đã deploy (chính là tài khoản bạn
   muốn dùng làm admin).
2. Vào Supabase dashboard → **Authentication → Users**, tìm đúng email đó,
   copy cột **UID** (dạng uuid).
3. Vào **SQL Editor**, chạy đoạn SQL sau (thay `<UID_CUA_BAN>` bằng UID vừa
   copy):

```sql
-- Bang danh sach admin - KHONG bat RLS policy select/insert/update/delete
-- nao ca, nghia la khong ai (ke ca authenticated) doc/ghi truc tiep duoc
-- bang nay qua anon key. Chi ban them/xoa duoc qua SQL Editor nay.
create table admins (
  user_id uuid primary key references auth.users(id)
);
alter table admins enable row level security;

insert into admins (user_id) values ('<UID_CUA_BAN>');

-- Ham tra thong ke tong hop - tu kiem tra nguoi goi co phai admin khong
-- truoc khi tra du lieu. SECURITY DEFINER cho phep ham nay doc ca
-- auth.users (binh thuong anon key khong doc duoc bang nay).
create or replace function get_admin_stats()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  result json;
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  select json_build_object(
    'total_registered_users', (select count(*) from auth.users),
    'new_users_today', (select count(*) from auth.users where created_at >= current_date),
    'new_users_7d', (select count(*) from auth.users where created_at >= now() - interval '7 days'),
    'new_users_30d', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
    'active_today', (select count(*) from user_progress where updated_at >= current_date),
    'active_7d', (select count(*) from user_progress where updated_at >= now() - interval '7 days'),
    'active_30d', (select count(*) from user_progress where updated_at >= now() - interval '30 days'),
    'avg_words_started', (select coalesce(round(avg(word_count), 1), 0) from (
      select (select count(*) from jsonb_object_keys(up.data->'cards')) as word_count
      from user_progress up
    ) t),
    'max_words_started', (select coalesce(max(word_count), 0) from (
      select (select count(*) from jsonb_object_keys(up.data->'cards')) as word_count
      from user_progress up
    ) t),
    'total_quizzes_taken', (select coalesce(sum(jsonb_array_length(coalesce(data->'history', '[]'::jsonb))), 0) from user_progress),
    'avg_quiz_score_pct', (select coalesce(round(avg(
      case when (h->>'total')::numeric > 0 then (h->>'score')::numeric / (h->>'total')::numeric * 100 else null end
    ), 1), 0) from user_progress up, jsonb_array_elements(coalesce(up.data->'history', '[]'::jsonb)) h)
  ) into result;

  return result;
end;
$$;

grant execute on function get_admin_stats() to authenticated;
```

4. Đăng nhập lại bằng tài khoản admin trong app — icon 🛠️ sẽ tự xuất hiện ở
   top-bar màn hình chính (icon này ẩn với mọi user khác, kể cả user khác
   đã đăng nhập, vì hàm `get_admin_stats()` sẽ báo lỗi "not authorized" và
   app tự ẩn icon đi).
5. **Lưu ý**: đoạn SQL trên mình chưa chạy thử được trên project Supabase
   thật (không có quyền truy cập) — nếu SQL Editor báo lỗi cú pháp khi bạn
   chạy, gửi lại thông báo lỗi để mình sửa. Muốn thêm admin thứ 2 thì chạy
   lại dòng `insert into admins ...` với UID khác.

## 12. Quy tắc làm việc với Claude cho dự án này

- **Sau khi hoàn thành một việc quan trọng (thêm giai đoạn mới, đổi cấu trúc
  dữ liệu/storage, thêm tính năng lớn), PHẢI cập nhật lại file `flashcard.md`
  này ngay** — không đợi người dùng nhắc. "Quan trọng" nghĩa là: đổi
  STORAGE_KEY, thêm/đổi khái niệm cốt lõi trong mục 5, thêm 1 giai đoạn mới
  vào mục 6, hoặc thay đổi số liệu ở mục 4/7 (số từ, số mức...). Việc sửa nhỏ
  lặt vặt (chỉnh 1 dòng CSS, sửa 1 câu ví dụ) thì không cần.
