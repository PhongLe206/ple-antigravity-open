# Chính sách Quyền riêng tư & Telemetry (`core/events.mjs`)

## 1. Mặc định không thu thập (Opt-in)
- Ple Antigravity Open **không** gửi telemetry ra ngoài mạng trong mọi trường hợp.
- Ghi log sự kiện nội bộ tại `.agk/logs/events.jsonl` mặc định **tắt** (`telemetry.enabled: false`). Chỉ ghi khi người dùng bật `AGK_METRICS=1` hoặc cấu hình `telemetry.enabled: true` (và bị tắt cưỡng bức khi `AGK_METRICS=0`).

## 2. Dữ liệu tuyệt đối không lưu trữ
`core/events.mjs` sử dụng danh sách cho phép nghiêm ngặt (`ALLOWED_COMMANDS` và `allowedKeys`) để loại bỏ ngay lập tức trước khi ghi xuống đĩa:
- Khóa API, token xác thực, mật khẩu, private key PEM.
- Nội dung prompt gốc hoặc phản hồi mô hình thô.
- Mã nguồn dự án riêng tư hoặc toàn bộ biến môi trường hệ thống.
- Đường dẫn thư mục người dùng cá nhân (`C:\Users\<name>`, `/home/<name>`) được thay bằng `[REDACTED]`.

## 3. Xoay vòng, Lưu trữ & Xóa dữ liệu
- **Giới hạn file & xoay vòng:** Tự động xoay file `.agk/logs/events.jsonl` khi kích thước đạt `10 MiB` (`10.485.760` bytes) với quyền truy cập giới hạn (`0o600`).
- **Thời gian lưu giữ:** Mặc định `14 ngày` (cấu hình được từ `1..365` ngày qua `telemetry.retentionDays`), các file xoay vòng quá hạn tự động bị xóa ở lần ghi tiếp theo.
- **Xuất an toàn & Xóa sạch dữ liệu cục bộ:**

```bash
node bin/agk.mjs dashboard --workspace /duong-dan/du-an --export-metrics safe-metrics.json
node bin/agk.mjs dashboard --workspace /duong-dan/du-an --clear-metrics
```
