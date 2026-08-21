// ============================================================
// Cau hinh Supabase - THAY 2 GIA TRI DUOI DAY bang thong tin du an
// Supabase that cua ban (Project Settings -> API trong dashboard).
// Day la anon/public key, duoc thiet ke de lo ra client-side, an
// toan vi da co Row Level Security (RLS) chan theo user_id.
// Chua cau hinh (con la "YOUR_...") thi app van chay binh thuong,
// chi khong co dang nhap/dong bo - moi thu van luu trong localStorage.
// ============================================================

const SUPABASE_URL = "sb_publishable_lrJreJg69YB7LxLgo81EOw_wobjQO_2";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljeWljaGRja3Fmb21iZmtxZ2NpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODczMTM1ODIsImV4cCI6MjEwMjg4OTU4Mn0.Vtn5aC2mhgQkKR8eT1C1yu90INAavlWmYr4LADMNPKc";
