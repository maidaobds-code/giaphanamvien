-- Chạy trong Supabase: Dashboard → SQL Editor → New query → dán TOÀN BỘ file này → Run.
-- Chạy lại nhiều lần cũng không sao (không xóa dữ liệu).
-- Toàn bộ gia phả được lưu trong một dòng (cột data, kiểu jsonb).
create table if not exists public.giapha_store (
  id          integer primary key,
  data        jsonb   not null,
  version     integer not null default 1,
  updated_at  timestamptz not null default now()
);

-- Bật bảo mật theo dòng và KHÔNG tạo chính sách nào: chỉ khóa bí mật (Secret key / service_role, đặt trên Vercel)
-- mới đọc / ghi được; khóa công khai (Publishable / anon) không xem được dữ liệu.
alter table public.giapha_store enable row level security;

-- Cấp quyền cho khóa bí mật (project Supabase mới không tự cấp → lỗi 42501 "permission denied").
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.giapha_store to service_role;
-- Chắc chắn khóa công khai không có quyền gì.
revoke all on table public.giapha_store from anon, authenticated;

-- Báo Supabase nạp lại danh sách bảng ngay (tránh lỗi "Could not find the table ... in the schema cache").
notify pgrst, 'reload schema';
