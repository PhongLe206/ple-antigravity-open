# Ple Antigravity Open 2.0

[PhongLe206](https://github.com/PhongLe206/ple-antigravity-open) · [Gói tải về](https://github.com/PhongLe206/ple-antigravity-open/releases)

## Bắt đầu

Dùng Node theo .nvmrc và Python 3.12. Từ thư mục gốc repo hoặc ZIP CLI, cài phụ thuộc Python trong môi trường ảo bằng `python -m pip install -r catalog/scripts/requirements.txt`. Với ZIP plugin, bỏ tiền tố `catalog/`. Các lệnh trong trang này chạy từ thư mục dự án của bạn với đường dẫn đến script đã cài.

### Điều phối và đánh giá

~~~sh
python catalog/scripts/flow.py start --route cook --goal "Add CSV export"
python catalog/scripts/flow.py board
python catalog/scripts/flow.py done --evidence "Inspected export API"
python catalog/scripts/flow.py done --approve --evidence "Plan approved by project owner"
python catalog/scripts/flow.py status
~~~

Chọn plan, cook, fix, vibe, ship hoặc auto. Lưu riêng từng luồng bằng `--state PATH`. Dùng assign với --owner và --evidence để giao trách nhiệm, block và resume để ghi lý do chờ hoặc tiếp tục. Các bước plan, review và release cần --approve. Trạng thái phản ánh bằng chứng do người điều phối cung cấp. Script không tự merge, gửi thông báo hay triển khai. Đọc handoff và retro để kiểm tra lịch sử Git.

- **xia** dùng `flow.py compare --source PATH --goal SYMBOL` để lập danh sách đường dẫn liên quan trong hai bản Git. Agent đối chiếu hành vi rồi viết lại tính năng theo stack đích.
- **predict** dùng `flow.py predict --goal "Proposal"` để lấy năm câu hỏi. Thêm `--responses votes.json` có dạng `{"quality":{"vote":"revise","reason":"Missing rollback case"}}`. Lấy phản biện của từng vai trước khi quyết định.
- **agentize** dùng `author.py agentize PATH --function app:handle` để tạo CLI Python đọc JSON stdin và trả JSON stdout. Chỉ chọn hàm tin cậy đã có kiểm tra đầu vào.
- **show-off** dùng `studio.py showcase a.png b.png --output show.html` để tạo trang HTML tự chứa. Dùng `--theme finance` hoặc một theme khác trong --help.

### Công cụ

| Script trong catalog/scripts | Cách dùng |
| --- | --- |
| flow.py | Theo dõi workflow, đánh giá, so sánh, thống kê Git |
| studio.py | `brief --theme education --shot logo`, `search --subject lighting`, `resize a.jpg b.jpg --output small`. Video cần FFmpeg, cutout cần rembg và model, diagram cần CairoSVG, capture cần Playwright và Chromium. Chỉ dùng HTML tin cậy. |
| docplus.py | `track source.docx --find draft --replace final --output edited.docx` cho một run văn bản trong đoạn thân bài. `errors computed.xlsx` thống kê ô lỗi đã có kết quả. `fields form.pdf` xem tọa độ, `tables data.pdf` trích bảng, `slides outline.html --output deck.pptx` chuyển h1/h2 và p/li thành slide có thể sửa. `thumbnails deck.pptx --output thumbs` cần LibreOffice. |
| reader.py | `reader.py one.md two.md` phục vụ trang sách cục bộ. Ctrl+C để dừng. |
| report.py | `report.py case.json case.docx` nhận title, summary, findings với severity, observation, evidence, action, owner. Hỗ trợ events có utc, observation và danh sách questions. |
| author.py | `new agk-demo --description "Describe the use case"`, `validate agk-demo`, `pack agk-demo --output demo.zip`. Kiểm tra thủ công toàn bộ nội dung trước khi chia sẻ ZIP. Benchmark dùng `benchmark agk-demo --examples examples.json --output scores.html --apply --runner python trusted.py`. Runner nhận JSON có query và skill qua stdin, trả JSON có trigger kiểu boolean. |
| devtools.py | `--help` liệt kê lệnh. Dùng pg hoặc mongo với hậu tố -backup, -restore, -stats hoặc -migrate và --database, --path. Cần CLI nhà cung cấp và cấu hình kết nối riêng. Lệnh tạo dự án yêu cầu CLI cài sẵn qua npm. `test-report --path report.json` phân tích Playwright. `polluter --arg RUNNER --path cases.json` nhận target và candidates. |
| connect.py | Kết nối MCP, đọc chỉ mục và tích hợp API tùy chọn. Xem bên dưới. |

### Tích hợp tùy chọn

Chỉ thêm --apply sau khi kiểm tra lệnh, tài khoản, đích gửi và nội dung. Luôn thử migration trên bản sao trước. Không lưu khóa, header thật hay tệp trạng thái nhạy cảm vào Git.

- `connect.py mcp --server SERVER --apply` liệt kê tool qua stdio. Có thể thay --server bằng --url HTTPS cho Streamable HTTP. Thêm `--tool NAME --input cases.json` với `[{"arguments":{"name":"Ple"},"contains":"Hello"}]`. Lệnh thực thi tool thực sự.
- `connect.py ai --provider gemini --model MODEL --input batch.json --apply` dùng SDK openai với giao diện Chat Completions tương thích. Đầu vào `[{"content":"Summarize this text"}]`. Provider gemini, minimax và openrouter dùng GEMINI_API_KEY, MINIMAX_API_KEY và OPENROUTER_API_KEY. Chỉ gửi nội dung đã được phép. Kiểu media tùy model, có thể tính phí.
- Polar dùng polar-sdk, POLAR_SANDBOX_TOKEN cho checkout sandbox và POLAR_WEBHOOK_SECRET cho webhook. SePay chỉ kiểm tra chế độ API key với SEPAY_API_KEY. Dùng `connect.py polar --headers headers.json --input body.bin` đối với payload gốc. Không tự động ghi nhận thanh toán.
- Stitch hoặc dịch vụ khác có MCP sử dụng connect.py với máy chủ do người dùng cấu hình. Các dịch vụ bên ngoài cần tự cấp tài khoản và quyền.

## Giới hạn

Đây là triển khai mới. Các tệp tham khảo và dữ liệu mẫu cũ không đi kèm. Thư viện thiết kế có 10 theme và 8 bố cục ảnh. HTML sang slide chỉ đọc cấu trúc nội dung. CLI workflow quản lý các bước, agent thực hiện công việc chuyên môn. Kiểm thử tự động sử dụng dữ liệu mẫu và MCP cục bộ. Không suy rộng kết quả sang API có phí, môi trường production hoặc toàn bộ hành vi của các phiên bản khác. Các ZIP có checksum, chưa ký số.


## Thí nghiệm và tra cứu

Dùng `experiment.py params.json scores.json --repeats 3 --seconds 120 --apply --runner python evaluator.py` với danh sách JSON các bộ tham số. Chương trình đánh giá đọc params và seed qua stdin, trả JSON có score. Thêm --maximize trước --runner nếu tối ưu điểm cao. Dùng `knowledge.py index.db --files guide.md app.py` và `knowledge.py index.db --query SYMBOL` để tra cứu văn bản và liên kết nội bộ. Giữ cơ sở dữ liệu riêng tư vì có lưu nội dung gốc.
