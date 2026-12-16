# Bổ sung từ v2.0

Ưu tiên [hướng dẫn công cụ mới](release-notes-2.0.md) cho thao tác sửa đổi Word, trình duyệt, MCP và các adapter CLI. Các ví dụ bên dưới là giao diện cơ bản của phiên bản đầu.

# Chọn công cụ theo tác vụ

Các đường dẫn dưới đây tính từ thư mục plugin (hoặc `catalog/` trong bản CLI). Chạy `python scripts/FILE.py --help` để xem tham số. Công cụ Python không tự gọi API hay tải dữ liệu dự án lên mạng.

## Tệp Office

| Tác vụ | Cách sử dụng |
| --- | --- |
| Kiểm tra cấu trúc DOCX, XLSX, PPTX | `python scripts/parts.py validate original.docx` kiểm tra ZIP, các phần XML quan trọng và đường dẫn. Đây là kiểm tra cấu trúc cơ bản. |
| Chỉnh XML | `python scripts/parts.py unpack original.docx parts`, chỉnh bản sao, sau đó `python scripts/parts.py pack parts changed.docx`. Không thêm tệp cá nhân vào thư mục parts. |
| Nhận xét Word | `python scripts/office.py comment draft.docx --find "Chương 1" --with-text "Bổ sung số liệu" --output review.docx` gắn nhận xét vào đoạn đầu tiên khớp. |
| Ghi chú trực tiếp lên PDF | `python scripts/office.py annotate input.pdf --data notes.json --output review.pdf` với `[{"page":1,"rect":[20,50,240,92],"text":"Review"}]`. Đơn vị là point theo hệ tọa độ trang PDF. |
| Ảnh thu nhỏ slide | Chuyển PPTX sang PDF bằng `convert`, dùng `render` xuất từng trang rồi `workspace.py resize` để thu nhỏ. |

Xem thêm [cách tạo và sửa tài liệu](utilities.md). Dùng trình soạn thảo gốc cho các thao tác Track Changes nâng cao hoặc nhập bố cục HTML phức tạp.

## Tìm kiếm và phân tích

Chạy `python scripts/fieldwork.py` kèm các đối số sau.

| Đối số | Kết quả |
| --- | --- |
| `search skills --query "component accessibility"` | Tìm trong hướng dẫn cục bộ. Đổi thư mục để tìm trong kho ví dụ, prompt và tài liệu bạn có quyền dùng. |
| `docs llms.txt --query "authentication"` | Lọc các liên kết HTTPS trong chỉ mục Markdown. |
| `compression raw.txt --compare short.txt --query "invoice,total"` | Đo dung lượng giảm và liệt kê từ khóa bị mất. |
| `design theme.json --output sample.html` | Xem màu và độ tương phản với `{"name":"Studio","background":"#FAFAF7","text":"#16202A","accent":"#007569"}`. |
| `svg-check diagram.svg` | Đọc khung hiển thị, tiêu đề và số lượng phần tử. |
| `container Dockerfile` | Kiểm tra các stage, lệnh COPY toàn thư mục và người dùng chạy ứng dụng. |
| `db-check input.db` | Xem integrity, khóa ngoại và chỉ mục SQLite. |
| `db-backup input.db --output copy.db` | Tạo snapshot bằng API sao lưu SQLite. |
| `db-migrate input.db --output preview.db --query "ALTER TABLE items ADD COLUMN note TEXT"` | Thử một câu lệnh trên bản sao. Chỉ dùng SQL tin cậy. |
| `db-plan input.db --query "SELECT * FROM items WHERE id=1"` | Đọc kế hoạch truy vấn SQLite. |

## Tích hợp bên ngoài

Dùng công cụ tương thích phiên bản của dự án. Các dịch vụ có phí, tài khoản và hạ tầng bên ngoài cần cấu hình riêng. Luôn chọn môi trường thử nghiệm trước khi triển khai.

| Quy trình | Công cụ thực thi và cách kiểm tra |
| --- | --- |
| Tạo dự án, xác thực, UI | Dùng CLI chính thức của Next.js, Shopify, Better Auth, Tailwind hoặc shadcn theo manifest. Xem diff cấu hình, chạy build và đăng nhập bằng tài khoản thử nghiệm. |
| Ảnh, âm thanh, video và phân tích đa phương thức | Dùng dịch vụ mô hình đã kết nối, FFmpeg hoặc công cụ xóa nền cục bộ. Kiểm tra kích thước, định dạng và thời lượng trên một tệp mẫu trước khi xử lý hàng loạt. |
| Trình duyệt, ảnh chụp màn hình | Dùng Playwright với hồ sơ thử nghiệm độc lập. Lưu trace và ảnh đối chiếu theo viewport. |
| Thiết kế và sơ đồ | Dùng Stitch, Excalidraw hoặc Mermaid CLI khi cần tạo hoặc xuất tệp theo định dạng của nhà cung cấp. |
| Cơ sở dữ liệu máy chủ | Dùng trình sao lưu gốc như pg_dump, kiểm tra phục hồi ở máy thử và đọc kế hoạch truy vấn trước khi triển khai migration. |
| Thanh toán và webhook | Dùng SDK chính thức của nhà cung cấp với sandbox. Kiểm tra chữ ký theo tài liệu hiện hành, số tiền và xử lý sự kiện lặp. |
| Cloud và quản lý mã | Dùng CLI hạ tầng của nhà cung cấp, Git, GitHub CLI và Repomix. Kiểm tra đúng tài khoản, nhánh và danh sách tệp trước khi gửi. |
| MCP | Dùng client MCP của host để giao tiếp. Kiểm tra phản hồi đã lưu với `python skills/agk-mcp-builder/scripts/evaluation.py reply.json --expect tool_name`. |
| Đánh giá skill | Dùng bộ chấm từ khóa ngoại tuyến trong `skills/agk-skill-creator/scripts`. Điểm này đo trên ví dụ có nhãn, không đại diện cho kết quả suy luận trực tiếp của mô hình. |

Các tích hợp bên ngoài không được đóng gói thành SDK hoặc script riêng cho từng nhà cung cấp.
