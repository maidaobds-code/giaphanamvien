# Chạy 24/7 trên Vercel + Supabase

Vercel chạy máy chủ (miễn phí, không cần bật máy tính), Supabase lưu dữ liệu.
Vercel không có ổ đĩa lâu dài nên **bắt buộc** phải có Supabase, nếu không sẽ gặp lỗi
`500 FUNCTION_INVOCATION_FAILED` / "Chưa cấu hình Supabase".

## 1. Tạo cơ sở dữ liệu trên Supabase

1. Vào https://supabase.com → **New project** (chọn vùng *Southeast Asia (Singapore)* cho nhanh).
2. Mở **SQL Editor** → **New query** → dán toàn bộ nội dung file [`supabase.sql`](supabase.sql) → **Run**.
3. Vào **Project Settings → API** (hoặc *API Keys*), ghi lại:
   - **Project URL** — dạng `https://xxxx.supabase.co`
   - Khóa bí mật: **Project Settings → API Keys → Secret keys** → dòng `default` → bấm nút **sao chép** để lấy
     **đủ** khóa `sb_secret_…` (đừng chép chữ đang hiện, vì phần sau bị che bằng dấu chấm). Project cũ có thể dùng
     khóa **service_role** (tab *Legacy API keys*, dạng `eyJ…`). **Không** dùng khóa *Publishable* / *anon*.
     Khóa này chỉ dán vào Vercel, **không** đưa lên GitHub, không gửi cho ai.

## 2. Cấu hình Vercel

1. Vercel → dự án *giaphanamvien* → **Settings → Environment Variables**, thêm:

   | Tên | Giá trị |
   |---|---|
   | `SUPABASE_URL` | Project URL ở bước 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | khóa bí mật ở bước 1 (`sb_secret_…` hoặc service_role `eyJ…`) |
   | `SEED` | `0` — để bắt đầu với gia phả trống (bỏ qua nếu muốn có dữ liệu mẫu để thử) |
   | `ADMIN_USERNAME` | tên đăng nhập của quản trị, vd. `quantri` (chữ thường không dấu, số, `_` `.`) |
   | `ADMIN_PASSWORD` | mật khẩu quản trị (tối thiểu 6 ký tự) |
   | `ADMIN_NAME` | (tuỳ chọn) họ tên hiển thị, vd. `Ban quản trị làng` |

2. **Settings → Build & Deployment**: *Framework Preset* = **Other**; để trống Build Command
   (file `vercel.json` đã cấu hình sẵn: trang web lấy từ `public/`, API ở `api/index.js`).
3. **Deployments** → bản mới nhất → **Redeploy** (hoặc đẩy code mới lên GitHub, Vercel tự triển khai).

Mở địa chỉ `https://….vercel.app` và đăng nhập bằng `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

### Tài khoản quản trị từ Vercel

- Lần chạy đầu, nếu chưa có tài khoản `ADMIN_USERNAME`, máy chủ tự tạo tài khoản đó: đã duyệt, có quyền quản trị.
- Nếu tài khoản đã có (vd. tài khoản cũ đưa lên từ máy), máy chủ bảo đảm nó **luôn là quản trị** và không bị khóa —
  dùng để lấy lại quyền khi lỡ tay bỏ quyền quản trị của chính mình.
- `ADMIN_PASSWORD` chỉ dùng khi **tạo mới**; sau đó đổi mật khẩu trong mục *Tài khoản* như bình thường.
- **Quên mật khẩu:** đặt `ADMIN_PASSWORD` = mật khẩu mới và thêm `ADMIN_RESET_PASSWORD` = `1`, Redeploy, mở trang một lần
  để máy chủ đặt lại mật khẩu, rồi **xóa** biến `ADMIN_RESET_PASSWORD` (nếu không, mỗi lần đổi mật khẩu trong app sẽ bị đặt lại).
- Muốn thêm quản trị khác: đăng nhập bằng tài khoản này, vào *Tài khoản → Phân quyền*.
- Không đặt `ADMIN_USERNAME`: nếu `SEED=0` thì người **đăng ký đầu tiên** là quản trị; nếu có dữ liệu mẫu thì đăng nhập
  `an` / `123456` rồi **đổi mật khẩu ngay**.

Sau khi đổi biến môi trường trên Vercel, phải **Redeploy** thì mới có hiệu lực.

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

## Tiết kiệm tài nguyên (gói miễn phí Vercel + Supabase)

- Máy chủ giữ dữ liệu trong bộ nhớ và chỉ hỏi Supabase **số phiên bản** (vài chục byte) mỗi lần; chỉ tải lại cả gia phả
  khi có người vừa sửa. Khi ghi, Supabase chỉ trả về số phiên bản.
- Đăng nhập / đăng xuất **không ghi** vào cơ sở dữ liệu (cookie có chữ ký).
- Mở trang chỉ cần **một** lần gọi máy chủ; dữ liệu được nén gzip (~23 KB → ~2 KB) và trình duyệt nhận `304` khi không có gì đổi.
- Hàm Vercel chạy ở Singapore (`sin1`, cùng vùng với Supabase nên nhanh hơn, ít thời gian chạy hơn), tối đa 10 giây.
  Nếu project Supabase ở vùng khác, đổi `regions` trong `vercel.json` cho cùng vùng.
- Vercel Cron gọi `/api/ping` mỗi ngày một lần để project Supabase miễn phí **không bị tạm dừng** sau 7 ngày không ai dùng.

## Lỗi thường gặp

| Thông báo | Cách sửa |
|---|---|
| *Bảng giapha_store chưa được cấp quyền* (`42501`) | Chạy lại **toàn bộ** `supabase.sql` (bản mới có các dòng `grant`) trong SQL Editor |
| *Supabase chưa có bảng giapha_store* (`PGRST205`) | Chạy `supabase.sql` trong **SQL Editor** của **đúng** project có địa chỉ trong `SUPABASE_URL`, rồi tải lại trang |
| *Khóa Supabase không đúng* | `SUPABASE_SERVICE_ROLE_KEY` phải là khóa **service_role** của cùng project; sửa trên Vercel rồi **Redeploy** |
| *Không kết nối được Supabase* | Kiểm tra `SUPABASE_URL`; nếu project bị *Paused* thì bấm **Restore** trên Supabase |
| *Chưa cấu hình Supabase* | Thêm hai biến môi trường trên Vercel rồi **Redeploy** |
