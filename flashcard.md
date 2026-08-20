# Flashcard Vocabulary App — Ghi chú dự án

File này tóm tắt toàn bộ ngữ cảnh của dự án để mở phiên làm việc mới với Claude
mà không cần giải thích lại từ đầu. Đưa file này cùng `data.js` / `app.js` /
`index.html` / `style.css` hiện tại cho Claude đọc là đủ để tiếp tục phát triển.

## 1. Mục tiêu dự án

Web app học từ vựng tiếng Anh bằng flashcard, dùng cá nhân, chạy độc lập trên
trình duyệt (không server/backend). Ý tưởng gốc: 3 mức độ (500/1000/3000 từ),
học theo thứ tự ngẫu nhiên, thẻ đã ôn không lặp lại cho đến khi hoàn thành
vòng, có bài kiểm tra lại độ ghi nhớ sau khi học xong. Sau đó phát triển thêm
qua nhiều giai đoạn (xem mục 6).

## 2. Ngăn xếp công nghệ

- Thuần HTML + CSS + vanilla JS — không framework, không build step, không
  npm/node_modules. Mở `index.html` trực tiếp bằng trình duyệt là chạy được.
- Không backend — toàn bộ tiến trình lưu trong `localStorage` của trình duyệt.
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
- Số lượng hiện tại: level1=114, level2=114, level3=94, level4=94, level5=94,
  level6=94 → **tổng 604 từ** (mục tiêu cuối cùng: 500 từ/mức = 3000 từ tổng —
  đây là phần còn thiếu lớn nhất, không phải bug). Đã kiểm tra không trùng từ
  tiếng Anh nào giữa các mức (xem script ở mục 9).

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
  `{total, due, mastered, nextDate, brandNew, newHeldBack, allStarted}`:
  - `due` = số từ sẽ xuất hiện nếu bấm học hôm nay (đã áp dụng cap từ mới).
  - `brandNew` = số từ trong context chưa từng có card (bất kể cap).
  - `newHeldBack` = số từ mới bị "giữ lại" do hết quota hôm nay
    (`brandNew - newAvailableToday`).
  - `allStarted` = `brandNew === 0` (mọi từ đã được học qua ít nhất 1 lần) —
    đây là điều kiện để mở khóa quiz, **không phụ thuộc** vào cap hay due.
- Quiz cũng gọi `updateCardOnAnswer()` cho mỗi câu — học và kiểm tra đều là
  "sự kiện ôn tập" thống nhất, cùng ảnh hưởng lịch Leitner và cùng trừ quota
  nếu câu đó là từ chưa từng gặp.
- `progress.activityDates`: mảng ngày (ISO `YYYY-MM-DD`) có hoạt động ôn tập,
  dùng để tính streak (`computeStreak()`).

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

## 7. Trạng thái hiện tại

Đã hoàn thành và hoạt động tốt: 6 mức + 14 chủ đề (mỗi mức/chủ đề có icon
riêng), 4 chế độ học, SRS Leitner có giới hạn từ mới/ngày khoa học, quiz tích
hợp Leitner, thống kê, dark mode, chọn giọng đọc, backup/restore, giao diện
gradient + hiệu ứng hover/fade-in, footer copyright. Vốn từ: **604/3000**
(~20% mục tiêu số lượng) — đây là phần còn thiếu lớn nhất, thuần túy là thiếu
nội dung chứ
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

## 11. Quy tắc làm việc với Claude cho dự án này

- **Sau khi hoàn thành một việc quan trọng (thêm giai đoạn mới, đổi cấu trúc
  dữ liệu/storage, thêm tính năng lớn), PHẢI cập nhật lại file `flashcard.md`
  này ngay** — không đợi người dùng nhắc. "Quan trọng" nghĩa là: đổi
  STORAGE_KEY, thêm/đổi khái niệm cốt lõi trong mục 5, thêm 1 giai đoạn mới
  vào mục 6, hoặc thay đổi số liệu ở mục 4/7 (số từ, số mức...). Việc sửa nhỏ
  lặt vặt (chỉnh 1 dòng CSS, sửa 1 câu ví dụ) thì không cần.
