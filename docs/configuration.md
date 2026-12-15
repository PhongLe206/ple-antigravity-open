# Cấu hình hệ thống (`AGK_*` & `.agk/`)

## 1. Thứ tự ưu tiên nạp cấu hình

`core/config.mjs` nạp cấu hình theo thứ tự từ thấp đến cao (tầng sau ghi đè tầng trước, riêng `paths`, `hooks`, `telemetry` được merge theo khóa):

1. `defaults` (mặc định tích hợp sẵn)
2. `adapterDefaults` (`local` hoặc `antigravity`)
3. `global` (`/etc/agk/config.json` trên Linux, `%ProgramData%\agk\config.json` trên Windows, hoặc biến `AGK_GLOBAL_CONFIG`)
4. `user` (`~/.agk/config.json`)
5. `project` (`<workspace>/.agk/config.json`)
6. `adapter` (`<workspace>/.agk/<platform>.json`)
7. `local` (`<workspace>/.agk/config.local.json`)
8. `vars` (biến môi trường `AGK_PLATFORM`, `AGK_PROFILE`, `AGK_SCOPE`)
9. `flags` (tham số dòng lệnh như `--profile`, `--platform`, `--scope`, `--enable`, `--disable`)

## 2. Cấu trúc `.agk/config.json`

Schema chính thức nằm tại `schemas/agk-config.schema.json`:

```json
{
  "schemaVersion": 1,
  "platform": "antigravity",
  "profile": "core",
  "scope": "workspace",
  "privacyBlock": true,
  "paths": {
    "plans": "plans",
    "docs": "docs"
  },
  "enabled": [],
  "disabled": [],
  "hooks": {
    "enabled": true
  },
  "telemetry": {
    "enabled": false,
    "retentionDays": 14
  },
  "trustedKeys": []
}
```

> **Quy tắc bảo mật bắt buộc:** `privacyBlock` chỉ chấp nhận giá trị `true`. Nếu cố đặt `false` qua cấu hình hoặc hợp nhất 3 chiều, hệ thống sẽ từ chối.

## 3. Biến môi trường `AGK_*`

| Biến | Tác dụng |
|---|---|
| `AGK_PLATFORM` | Ghi đè nền tảng (`local` hoặc `antigravity`) |
| `AGK_PROFILE` | Ghi đè profile cài đặt |
| `AGK_SCOPE` | Ghi đè phạm vi (`workspace` hoặc `user`) |
| `AGK_METRICS` | Đặt `1` để bật ghi nhận telemetry CLI/hook opt-in; đặt `0` để tắt cưỡng bức |
| `AGK_HOME` | Ghi đè thư mục gốc người dùng cho `--scope user` |
| `AGK_GLOBAL_CONFIG` | Đường dẫn tùy chỉnh tới file cấu hình mức hệ thống |
| `AGK_WORKSPACE` | Thư mục workspace truyền cho hook |
| `AGK_PLUGIN_ROOT` | Đường dẫn thư mục gốc plugin khi kiểm thử hook |
| `AGK_OFFLINE` | Đánh dấu chế độ ngoại tuyến khi gọi qua installer |
| `AGK_NODE_BIN` | Đường dẫn binary Node tùy chỉnh cho `.sh` bootstrap |

## 4. Kiểm tra nguồn gốc từng khóa cấu hình

```bash
node bin/agk.mjs config explain --workspace /duong-dan/du-an
node bin/agk.mjs config validate --workspace /duong-dan/du-an
node bin/agk.mjs config show --workspace /duong-dan/du-an
```

`trustedKeys` luôn được che phần đường dẫn thư mục khi in ra bằng `redactConfigValue`.
