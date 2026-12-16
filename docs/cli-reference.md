# Tham chiếu CLI `agk` (`bin/agk.mjs`)

Cú pháp tổng quát:

```bash
node bin/agk.mjs <command> [subcommand] [options]
```

## 1. Lệnh quản lý vòng đời (Lifecycle)

| Lệnh | Tham số chính | Tác dụng |
|---|---|---|
| `agk --version` (`-v`) | `[--json]` | In phiên bản (`2.0`) |
| `agk --help` (`-h`) | — | In hướng dẫn sử dụng |
| `agk init` | `[--workspace PATH] [--profile NAME] [--platform local\|antigravity] [--apply] [--force]` | Khởi tạo `.agk/config.json` & `.agk/config.base.json` |
| `agk install` | `--workspace PATH [--profile NAME] [--platform NAME] [--scope workspace\|user] [--from ZIP] [--sha256 HEX] [--signature SIG] [--trusted-key PEM]... [--apply] [--dry-run]` | Render hoặc bung bundle vào `.agk/plugin/` (và `.agents/plugins/antigravity-kit` nếu `platform=antigravity`) |
| `agk update` | `--workspace PATH [tùy chọn như install] [--force] [--apply]` | Cập nhật an toàn với backup, journal, 3-way merge cấu hình, chống hạ cấp |
| `agk rollback` | `--workspace PATH --transaction UUID [--apply]` | Khôi phục nguyên trạng từ backup theo `transaction` UUID |
| `agk uninstall` | `--workspace PATH [--scope workspace\|user] [--apply] [--force]` | Gỡ bỏ chỉ các file do kit quản lý, giữ nguyên cấu hình & dữ liệu người dùng |
| `agk repair` | `--workspace PATH [--apply]` | Phục hồi từ `.agk/journal.json` gián đoạn và dọn stale `.agk/install.lock` |
| `agk verify` | `[--workspace PATH] [--full]` | Xác thực digest cài đặt (`--full` kiểm tra sâu từng hash, YAML, `plugin.json`, `hooks.json`) |
| `agk doctor` | `[--workspace PATH]` | Kiểm tra OS, kiến trúc CPU, Node, npm, Python (cảnh báo WindowsApps), pip, Git, `agy`, ổ đĩa, quyền ghi |
| `agk status` | `[--workspace PATH]` | Hiển thị phiên bản, profile, số backup, transaction, đồng bộ workspace plugin |

## 2. Lệnh Cấu hình, Skill, Agent & Hook

| Lệnh | Tham số chính | Tác dụng |
|---|---|---|
| `agk config show` | `[--workspace PATH]` | Xuất cấu hình hiệu lực (ẩn phần đường dẫn `trustedKeys`) |
| `agk config validate` | `[--workspace PATH]` | Kiểm định cấu hình theo `schemas/agk-config.schema.json` |
| `agk config explain` | `[--workspace PATH]` | Liệt kê giá trị và nguồn tầng cấu hình của từng khóa |
| `agk skills list` | `[--workspace PATH]` | Liệt kê 88 skill cùng trạng thái bật/tắt & health |
| `agk skills info <id>` | `[--workspace PATH]` | Xem đủ 17 trường metadata registry của một skill |
| `agk skills validate [<id>]` | `[--workspace PATH]` | Kiểm định YAML frontmatter & giới hạn byte skill |
| `agk skills enable <id>` | `[--workspace PATH] [--dry-run]` | Bật skill trong `.agk/state/registry.json` và `.agk/config.json` |
| `agk skills disable <id>` | `[--workspace PATH] [--dry-run]` | Tắt skill mà không xóa file catalog |
| `agk skills update` | `[--workspace PATH] [--apply] [--dry-run]` | Làm mới checksum cache registry; kết hợp cập nhật plugin nếu `--apply` |
| `agk agents list` | — | Liệt kê 13 subagent (`agk-*`) |
| `agk agents validate` | — | Kiểm định frontmatter `name`, `model`, `subagent: true` của 13 agent |
| `agk hooks list` | — | Liệt kê các hook đã khai báo trong `catalog/hooks.json` |
| `agk hooks validate` | — | Kiểm tra sự kiện, file tồn tại và cú pháp Node `--check` |
| `agk hooks test` | `[--event NAME] [--input JSON] [--workspace PATH]` | Chạy thật handler `.cjs` với JSON payload qua stdin |

## 3. Lệnh Plan & Dashboard

| Lệnh | Tham số chính | Tác dụng |
|---|---|---|
| `agk plan create` | `--title TEXT [--phases a,b,c] [--dir PATH] [--priority P1\|P2\|P3] [--global]` | Tạo thư mục kế hoạch với `plan.md` và các file phase |
| `agk plan status` | `[--dir PATH] [--workspace PATH]` | Đọc trạng thái bảng Phase và tiến độ checkbox |
| `agk plan check <phase>` | `[--dir PATH] [--workspace PATH]` | Đánh dấu phase hoàn tất (`completed`, checkbox `[x]`) |
| `agk plan uncheck <phase>` | `[--dir PATH] [--workspace PATH]` | Đưa phase về `pending` (`[ ]`) |
| `agk plan add-phase` | `--title TEXT [--dir PATH] [--priority P1\|P2\|P3]` | Thêm phase kế tiếp và tự đồng bộ `plan.md` |
| `agk dashboard` | `[--export FILE.html] [--serve] [--port 3456] [--host 127.0.0.1] [--clear-metrics] [--export-metrics FILE.json]` | Xuất HTML 12 tab ngoại tuyến hoặc mở HTTP server chỉ đọc trên loopback |

## 4. Mã thoát (Exit Codes)

| Exit Code | Ý nghĩa |
|---:|---|
| `0` | Thành công |
| `2` | Lỗi tham số, cú pháp hoặc vi phạm schema (`AgkError`) |
| `3` | Thiếu hoặc sai phiên bản dependency khi chạy `doctor` (Node, Git...) |
| `4` | Lỗi tính toàn vẹn archive (`INVALID_ARCHIVE`, `CHECKSUM_MISMATCH`, `INVALID_SIGNATURE`, `NO_TRUSTED_KEYS`) |
| `5` | Lỗi xác minh/xung đột (`INSTALL_CONFLICT`, `CONFIG_CONFLICT`, `DOWNGRADE_BLOCKED`, `verify` fail) |
| `6` | Đang có tiến trình khác giữ khóa (`.agk/install.lock`) |
| `7` | Lỗi IO hệ điều hành (`PERMISSION_DENIED`, `DISK_FULL`, `FILE_LOCKED`) |
