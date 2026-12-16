<img src="catalog/assets/logo.png" alt="" width="84">

# Ple Antigravity Open 2.0

[Hướng dẫn v2.0 và các tiện ích mới](docs/release-notes-2.0.md)

[PhongLe206](https://github.com/PhongLe206) phát triển và duy trì dự án này. Dùng CLI `agk` để chọn bộ kỹ năng, cài plugin vào dự án, quản lý kế hoạch và xuất báo cáo cục bộ.

[![Kiểm thử đa nền tảng](https://github.com/PhongLe206/ple-antigravity-open/actions/workflows/scope.yml/badge.svg)](https://github.com/PhongLe206/ple-antigravity-open/actions/workflows/scope.yml)
[Tải bản phát hành](https://github.com/PhongLe206/ple-antigravity-open/releases/latest) · [Danh mục 88 skill](docs/skills.md) · [Các lệnh CLI](docs/cli-reference.md)

## Cài đặt

Cần Git, Node.js và npm. CI dùng Node.js 24.24.0. Chọn **một** cách lấy bản cài.

- Giải nén `antigravity-kit-2.0.zip` rồi mở terminal tại thư mục chứa `package.json`. Bản `-plugin.zip` chỉ chứa plugin đã dựng cho Antigravity.
- Hoặc tải mã nguồn bằng `git clone https://github.com/PhongLe206/ple-antigravity-open.git` và chạy `cd ple-antigravity-open`.

Cài thư viện và kiểm tra danh mục.

~~~sh
npm ci --ignore-scripts --omit=dev
node bin/agk.mjs --version
node bin/agk.mjs skills validate
~~~

Thay `../my-project` bằng thư mục gốc dự án Git của bạn. Chạy thử trước khi thêm `--apply`. Nếu đã có plugin khác dùng thư mục `.agk` hoặc `.agents/plugins/antigravity-kit`, hãy dùng một dự án thử nghiệm riêng.

~~~sh
node bin/agk.mjs doctor --workspace "../my-project"
node bin/agk.mjs install --workspace "../my-project" --platform antigravity --profile full
node bin/agk.mjs install --workspace "../my-project" --platform antigravity --profile full --apply
node bin/agk.mjs verify --workspace "../my-project" --full
node bin/agk.mjs dashboard --workspace "../my-project" --export overview.html
~~~

Có thể thay `antigravity` bằng `local` để làm việc không cần tích hợp host. Dùng `core` cho 6 skill cơ bản hoặc chọn `frontend`, `backend`, `fullstack`, `research`, `design`, `devops`, `custom` hay `full`.

## Thành phần

| Nhóm | Chức năng |
| --- | --- |
| CLI | Kiểm tra, cài đặt, cập nhật, rollback, phục hồi và gỡ phần do kit quản lý |
| Plugin | 88 hướng dẫn tác vụ, 13 agent, 6 quy tắc, 6 kiểu trả lời và 6 nhóm hook |
| Quản lý | Kế hoạch theo giai đoạn, dashboard HTML chạy ngoại tuyến và máy chủ loopback |
| Tài liệu | [Công cụ Python](docs/utilities.md) cho DOCX, XLSX, PPTX, PDF và xử lý tệp dự án |

Skill là hướng dẫn cho mô hình. Một số tác vụ yêu cầu công cụ bên ngoài, tài khoản dịch vụ hoặc API riêng. Các ví dụ chạy bằng CLI và các ca kiểm thử tự động có trong [hướng dẫn kiểm thử](docs/testing.md). Xem [phạm vi bản phát hành](docs/release-notes-2.0.md) trước khi dùng trong dự án thực.

## Tài liệu

[Bảng tra công cụ và tích hợp ngoài](docs/workflows.md)

[Cấu hình](docs/configuration.md) · [Dashboard](docs/dashboard.md) · [Cập nhật và khôi phục](docs/update-rollback.md) · [Quyền riêng tư](docs/privacy.md) · [Nguồn dự án](NOTICE.md)
