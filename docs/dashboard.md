# Dashboard quản trị & Server cục bộ (`dashboard/`)

## 1. Kiến trúc 12 Tab Ngoại tuyến

`dashboard/generator.mjs` tạo trang HTML khép kín hoàn toàn ngoại tuyến (Content Security Policy `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:;`) với đầy đủ 12 tab dữ liệu thật từ workspace:

1. **Overview:** Tổng số lượt chạy CLI (`N lượt`), trạng thái cài đặt, số skill hợp lệ, phần trăm giảm ngữ cảnh `core` (Estimated), trạng thái Live Tokens (`N/A`), biểu đồ SVG so sánh kích thước ngữ cảnh.
2. **Skills:** Toàn bộ 88 skill từ `core/registry.mjs` kèm tìm kiếm thời gian thực, lọc theo trạng thái (`healthy`/`quarantined`/`error`), sắp xếp, phân trang.
3. **Agents:** 13 subagent (`agk-*`) kèm model và mô tả.
4. **Hooks:** Toàn bộ handler khai báo trong `catalog/hooks.json` và tình trạng tồn tại file.
5. **Runtime:** Phiên bản Node đang chạy, phiên bản khóa, OS/CPU, adapter và trạng thái đồng bộ `.agents/`.
6. **Token Usage:** Tách biệt rạch ròi **Actual** (bytes), **Estimated ±15%** (token ước tính) và **Unavailable** (`N/A`).
7. **Performance:** Bảng p50/p95 ms và số lần lỗi theo từng lệnh đọc trực tiếp từ `.agk/logs/events.jsonl`.
8. **Test Results:** Hiển thị kết quả benchmark 30 tác vụ gần nhất và kế hoạch workspace nếu có.
9. **Logs:** Nhật ký sự kiện CLI đã lọc thông tin nhạy cảm, hỗ trợ tìm kiếm trực tiếp.
10. **Configuration:** Giá trị hợp nhất từ mọi tầng kèm tên nguồn gốc (`defaults` → `flags`), luôn che `trustedKeys`.
11. **Updates:** Metadata bản cài hiện tại (`transaction`, `version`, `installedAt`), `.agk/journal.json` và danh sách backup.
12. **Diagnostics:** Tình trạng conflict, lockfile tồn đọng, journal chưa hoàn tất, thực thi `privacyBlock`.

Hỗ trợ chuyển giao diện **Sáng/Tối** và xuất dữ liệu sang **JSON** / **CSV**.

## 2. Chế độ Xuất file và Server Local (`127.0.0.1`)

```bash
# Xuất báo cáo HTML tĩnh
node bin/agk.mjs dashboard --workspace /duong-dan/du-an --export agk-dashboard.html

# Khởi chạy HTTP server chỉ đọc trên 127.0.0.1 (tự thử cổng 3456..3460 nếu --port 3456 bận)
node bin/agk.mjs dashboard --workspace /duong-dan/du-an --serve --port 3456
```

`dashboard/server.mjs` từ chối mọi địa chỉ không thuộc loopback (`127.0.0.1`, `localhost`, `::1`), chỉ chấp nhận phương thức `GET` (trả HTTP `405` cho `POST`/method ghi khác) với các endpoint:
- `GET /` và `GET /plans` — Giao diện Dashboard HTML
- `GET /api/health` — `{ ok: true, service: "plans-dashboard", product: "Ple Antigravity Open", version: "1.0" }`
- `GET /api/plans` — Dữ liệu các bản kế hoạch trong workspace
- `GET /api/snapshot` — Dữ liệu snapshot JSON đã khử nhạy cảm
