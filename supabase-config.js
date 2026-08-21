// ============================================================
// Cau hinh Supabase - THAY 2 GIA TRI DUOI DAY bang thong tin du an
// Supabase that cua ban (Project Settings -> API trong dashboard).
// Day la anon/public key, duoc thiet ke de lo ra client-side, an
// toan vi da co Row Level Security (RLS) chan theo user_id.
// Chua cau hinh (con la "YOUR_...") thi app van chay binh thuong,
// chi khong co dang nhap/dong bo - moi thu van luu trong localStorage.
// ============================================================

const SUPABASE_URL = "YOUR_SUPABASE_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
