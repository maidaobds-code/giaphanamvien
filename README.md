# Gia Phả Làng Nam Viên

Ứng dụng web quản lý gia phả **nhiều dòng họ** trong một làng. Chạy bằng Node.js, **không cần cài thêm thư viện**.

## Chạy

```powershell
node server.js
```

Mở <http://localhost:3000>. Đổi cổng bằng biến `PORT`. Dữ liệu lưu tại `data/db.json`.

- `node server.js --reset` — xóa dữ liệu, nạp lại dữ liệu mẫu.
- Khởi tạo **gia phả trống** (không có dữ liệu mẫu): xóa `data/db.json` rồi chạy với `SEED=0`
  (PowerShell: `$env:SEED='0'; node server.js`). Người **đăng ký đầu tiên** sẽ là Trưởng tộc (quản trị).

### Tài khoản mẫu (mật khẩu đều là `123456`)

| Tài khoản | Người trong gia phả | Vai trò |
|---|---|---|
| `an` | Nguyễn Văn An | Quản trị, chủ gia phả họ Nguyễn |
| `thanh` | Lê Văn Thành | Chủ gia phả họ Lê |
| `duc` | Phạm Văn Đức (sinh 1972) | Chủ gia phả họ Phạm |
| `cuong`, `khanh`, `linh`, `minh` | thành viên | Thành viên |

> Đổi mật khẩu các tài khoản mẫu (mục **Tài khoản**) hoặc khởi tạo gia phả trống trước khi dùng thật.

## Tính năng

- **Nhiều dòng họ**: dữ liệu mẫu có họ Nguyễn, Phạm, Lê lấy vợ gả chồng qua lại. Họ tính theo **dòng cha**, con cái nằm
  trong cây họ cha; con dâu / rể vẫn giữ họ gốc và có ghi chú "↗ thuộc họ …" trên cây.
- **Các dòng họ**: danh sách các họ trong làng (số người, số đời, số chi, số hộ, dâu/rể, thủy tổ), quan hệ thông gia
  giữa các họ; từ đây xem cây, danh sách hoặc in gia phả riêng từng họ. Cây gia phả và danh sách đều lọc được theo họ.
- **Phân quyền (mục Tài khoản, chỉ quản trị)**: bật / tắt **quyền quản trị** cho từng người và **giao quyền phê duyệt**
  (chủ gia phả) từng dòng họ; xem nhanh người phê duyệt của mỗi dòng họ.
- **Đăng ký có xác nhận**: người đăng ký nhập họ tên, năm sinh, **tên bố, tên mẹ**; yêu cầu được gửi tới **quản trị**
  (mục *Chờ duyệt* → *Tài khoản mới chờ xác nhận*). App gợi ý người khớp trong gia phả (trùng tên, tên bố, tên mẹ, năm sinh)
  để quản trị xác nhận và liên kết luôn, hoặc từ chối kèm lý do. Chưa được xác nhận thì chưa đăng nhập được.
  Người đăng ký đầu tiên (khi gia phả còn trống) thành quản trị ngay.
- **Dòng họ tính theo thủy tổ, không theo tên họ**: hai dòng cùng họ Nguyễn nhưng không chung tổ tiên là hai dòng riêng
  (mỗi dòng có cây, chủ gia phả, chữ Hán riêng). Đặt **tên gọi phân biệt** (vd. "xóm Đông", "xóm Bắc"); nếu chưa đặt,
  app tự ghi "dòng cụ …". Nếu biết hai dòng thực ra là hai chi của một họ, quản trị **gộp** lại (và tách ra được).
  Dữ liệu mẫu có họ Nguyễn xóm Đông và họ Nguyễn xóm Bắc, mỗi dòng có một ông Nguyễn Văn An.
- **Danh mục họ Việt Nam kèm chữ Hán** (hơn 170 họ, ví dụ Nguyễn 阮, Trần 陳, Lê 黎, Phạm 范): hiện trên thẻ dòng họ,
  ô lọc, chi tiết từng người và tiêu đề bản in (阮族家譜). Khi thêm người chỉ cần gõ vài chữ để **chọn họ** (con tự lấy họ cha);
  họ chưa có trong danh mục sẽ được **lưu lại** kèm chữ Hán. Chủ gia phả / quản trị chọn được chữ Hán cho họ có nhiều cách viết
  (vd. Chu 周 / 朱). Danh mục có sẵn nằm ở `public/js/surnames.js`.
- **Đăng nhập / đăng ký**; mỗi tài khoản liên kết với một người trong gia phả (yêu cầu liên kết cũng phải được xác nhận).
- **Cây gia phả từ trên xuống**: kéo để di chuyển, cuộn để phóng to, tìm tên, bấm vào người để xem chi tiết,
  thêm con / vợ chồng / cha mẹ, sửa thông tin, xem lịch sử.
- **Danh xưng tự động**: chọn "Xưng hô theo" một người, mọi thẻ trên cây và danh sách tự hiện quan hệ
  (ông nội, bác ruột, chú họ, anh họ, thím, mợ, con dâu…). Vai vế tính theo **nhánh** và **tuổi / con thứ**
  (con nhà bác là anh/chị dù ít tuổi hơn; anh của bố là bác, em là chú/cô…).
- **Tìm quan hệ** (kể cả khác họ): nhập tên và năm sinh (hoặc tuổi). Không nhớ năm sinh thì hiện tất cả người trùng
  tên kèm **cha mẹ, vợ chồng, con cái** để chọn đúng người (dữ liệu mẫu có 2 người tên Phạm Văn Đức). Kết quả hai
  chiều: cách gọi / xưng, tổ tiên chung, đường quan hệ và sơ đồ nhỏ.
- **Sửa phải được chủ gia phả duyệt**: mọi thêm / sửa / xóa đều là *đề xuất*, lưu lịch sử (cũ → mới, ai đề xuất,
  ai góp ý, ai duyệt). Đề xuất **chỉ hiển thị khi chủ gia phả** của dòng họ liên quan bấm *Duyệt*; chủ gia phả
  *Từ chối* thì không hiển thị. Thành viên khác chỉ góp ý đúng / sai để chủ gia phả tham khảo.
  - Mỗi dòng họ có một chủ gia phả, do quản trị chỉ định ở trang **Các dòng họ**
    (mẫu: họ Nguyễn – `an`, họ Phạm – `duc`, họ Lê – `thanh`).
  - Sửa người là dâu/rể hoặc người có quan hệ với hai họ thì chủ gia phả của một trong các họ đó duyệt được.
  - Dòng họ chưa có chủ gia phả thì quản trị duyệt thay. Chủ gia phả tự sửa họ mình thì hiển thị ngay.
- **Danh sách** tự sắp xếp theo đời & tuổi, hoặc theo hộ gia đình; kèm danh xưng.
- **In gia phả**: in **cả một dòng họ**, hoặc chọn *từ người này đến người kia* (hoặc toàn bộ hậu duệ của một người), chọn khổ giấy,
  xem trước bản in kiểu truyền thống (khung đỏ – vàng, dải "Đời thứ…", con dấu) rồi in / lưu PDF.

## Cấu trúc

```
server.js            máy chủ HTTP + API + quy tắc duyệt
seed.js              dữ liệu mẫu
public/index.html
public/css/style.css
public/js/kinship.js thuật toán quan hệ & xưng hô
public/js/tree.js    dựng cây (màn hình & bản in)
public/js/app.js     giao diện
```

Quy tắc duyệt nằm ở `hasAuthority` / `evaluate` trong `server.js`.

## Chạy 24/7 trên mạng (Vercel + Supabase)

Xem [DEPLOY.md](DEPLOY.md). Tóm tắt: tạo bảng bằng `supabase.sql`, đặt biến môi trường `SUPABASE_URL` và
`SUPABASE_SERVICE_ROLE_KEY` trên Vercel, rồi triển khai lại. Không có hai biến này thì máy chủ lưu vào `data/db.json`
(chỉ dùng được khi chạy trên máy tính / VPS, không dùng được trên Vercel).

