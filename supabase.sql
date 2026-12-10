-- Chạy một lần trong Supabase: Dashboard → SQL Editor → New query → dán vào → Run.
-- Toàn bộ gia phả được lưu trong một dòng (cột data, kiểu jsonb).
create table if not exists public.giapha_store (
  id          integer primary key,
  data        jsonb   not null,
  version     integer not null default 1,
  updated_at  timestamptz not null default now()
);

-- Bật bảo mật theo dòng và KHÔNG tạo chính sách nào: chỉ khóa service_role (đặt trên Vercel)
-- mới đọc / ghi được; khóa công khai (anon) không xem được dữ liệu.
alter table public.giapha_store enable row level security;

-- Báo Supabase nạp lại danh sách bảng ngay (tránh lỗi "Could not find the table ... in the schema cache").
notify pgrst, 'reload schema';
