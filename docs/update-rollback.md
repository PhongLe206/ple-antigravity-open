# Cập nhật an toàn, Rollback & Gỡ cài đặt

## 1. Cập nhật từ gói phân phối (`--from`) kèm kiểm tra toàn vẹn

```bash
node bin/agk.mjs update \
  --workspace /duong-dan/du-an \
  --from ./antigravity-kit-2.0-plugin.zip \
  --sha256 <SHA256_HEX> \
  --apply
```

### Quy tắc xác minh chữ ký Ed25519
- Nếu truyền `--signature <file.sig>`, bạn **bắt buộc** phải chỉ định public key tin cậy qua `--trusted-key <pub.pem>` hoặc mảng `trustedKeys` trong `.agk/config.json`.
- Ple Antigravity Open **không** tự tạo khóa ký hay tự ngầm tin cậy khóa chưa được người dùng cấu hình (trả lỗi `NO_TRUSTED_KEYS`, exit code `4`).
- Không cho phép hạ cấp phiên bản qua `update` nếu không có cờ `--force` (`DOWNGRADE_BLOCKED`, exit code `5`).

## 2. Hợp nhất cấu hình 3 chiều (3-Way Merge)
- Khi cập nhật có cấu hình mẫu mới (`incomingConfig`), hệ thống so sánh bản gốc `.agk/config.base.json`, cấu hình người dùng `.agk/config.json` và bản mới qua `core/merge.mjs`.
- Các thay đổi của bạn trên nhánh khóa khác được giữ nguyên.
- Nếu cùng một khóa bị sửa khác nhau ở cả hai phía (trừ khi truyền `--force`), giao dịch dừng an toàn với mã `5` (`CONFIG_CONFLICT`) trước khi động vào bản cài hiện hành.
- Khóa `privacyBlock` không bao giờ có thể bị tắt xuống `false`.

## 3. Giao dịch nguyên tử, Retry & Rollback
- Trong quá trình cập nhật, trạng thái được ghi vào `.agk/journal.json` (`preparing` → `backed_up` → `activated` → `committed`).
- Nếu gặp khóa file tạm thời trên Windows (`EBUSY`), hệ thống tự retry giới hạn 4 lần; nếu vẫn thất bại hoặc có lỗi giữa chừng, bản backup trước đó được hoàn trả tự động.
- Sau khi commit thành công, hệ thống giữ lại tối đa **2 bản backup gần nhất** trong `.agk/backups/`.
- Hoàn tác thủ công bất kỳ lúc nào theo `transaction` UUID:

```bash
node bin/agk.mjs rollback --workspace /duong-dan/du-an --transaction <UUID> --apply
```

## 4. Gỡ cài đặt an toàn (`uninstall`)

```bash
node bin/agk.mjs uninstall --workspace /duong-dan/du-an --apply
```

Chỉ xóa `.agk/plugin/`, bản sao `.agents/plugins/antigravity-kit/` do kit quản lý, `.agk/installed.json`, `.agk/backups/`, `.agk/config.base.json`, `.agk/journal.json`. **Giữ nguyên** `.agk/config.json`, `.agk/config.local.json`, `.agk/logs/`, `.agk/state/`, `plans/`, `docs/` và toàn bộ mã nguồn của bạn.
