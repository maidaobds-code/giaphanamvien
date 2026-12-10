# Chạy 24/7 trên Vercel + Supabase

Vercel chạy máy chủ (miễn phí, không cần bật máy tính), Supabase lưu dữ liệu.
Vercel không có ổ đĩa lâu dài nên **bắt buộc** phải có Supabase, nếu không sẽ gặp lỗi
`500 FUNCTION_INVOCATION_FAILED` / "Chưa cấu hình Supabase".

## 1. Tạo cơ sở dữ liệu trên Supabase

1. Vào https://supabase.com → **New project** (chọn vùng *Southeast Asia (Singapore)* cho nhanh).
2. Mở **SQL Editor** → **New query** → dán toàn bộ nội dung file [`supabase.sql`](supabase.sql) → **Run**.
3. Vào **Project Settings → API** (hoặc *API Keys*), ghi lại:
   - **Project URL** — dạng `https://xxxx.supabase.co`
   - Khóa **service_role** (bí mật) — chỉ dán vào Vercel, **không** đưa lên GitHub, không gửi cho ai.

## 2. Cấu hình Vercel

1. Vercel → dự án *giaphanamvien* → **Settings → Environment Variables**, thêm:

   | Tên | Giá trị |
   |---|---|
   | `SUPABASE_URL` | Project URL ở bước 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | khóa service_role ở bước 1 |
   | `SEED` | `0` — để bắt đầu với gia phả trống (bỏ qua nếu muốn có dữ liệu mẫu để thử) |

2. **Settings → Build & Deployment**: *Framework Preset* = **Other**; để trống Build Command
   (file `vercel.json` đã cấu hình sẵn: trang web lấy từ `public/`, API ở `api/index.js`).
3. **Deployments** → bản mới nhất → **Redeploy** (hoặc đẩy code mới lên GitHub, Vercel tự triển khai).

Mở địa chỉ `https://….vercel.app`:
- Nếu đặt `SEED=0`: người **đăng ký đầu tiên** trở thành quản trị.
- Nếu không: có dữ liệu mẫu, đăng nhập `an` / `123456` rồi **đổi mật khẩu ngay**.

## 3. (Tuỳ chọn) Đưa dữ liệu đang có trên máy lên Supabase

Ghi đè dữ liệu trên Supabase bằng `data/db.json` của máy này. Chạy trong PowerShell tại thư mục dự án:

```powershell
$env:SUPABASE_URL = "https://xxxx.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "<khóa service_role>"
node scripts/push-to-supabase.js          # xem trước
node scripts/push-to-supabase.js --yes    # ghi lên
```

## Chạy trên máy tính với dữ liệu Supabase

Đặt hai biến môi trường như trên rồi `node server.js` — máy chủ sẽ đọc / ghi Supabase thay cho `data/db.json`.

## Cách lưu dữ liệu

Toàn bộ gia phả là một tài liệu JSON trong bảng `giapha_store` (một dòng). Mỗi lần ghi kèm số phiên bản:
nếu hai người sửa cùng lúc, máy chủ đọc lại dữ liệu mới nhất và xử lý lại, nên không ai ghi đè ai.
Cách này phù hợp quy mô một làng (vài nghìn người). Bảng bật Row Level Security và không có chính sách
nào, nên chỉ khóa service_role trên máy chủ đọc / ghi được.
