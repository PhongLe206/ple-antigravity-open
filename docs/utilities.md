# Công cụ cục bộ

Chạy từ thư mục `catalog` của bộ cài hoặc từ thư mục gốc của plugin đã giải nén. Dùng Python 3.12 trong môi trường ảo với `python -m pip install -r scripts/requirements.txt`. Chỉ xử lý tài liệu tin cậy. Chọn tên đầu ra chưa tồn tại.

## Soạn báo cáo

Lưu ví dụ sau vào `report.json`. Một tệp JSON có thể cung cấp nội dung cho nhiều định dạng.

~~~json
{
  "title": "Sprint 01",
  "paragraphs": ["Build passed"],
  "rows": [["Region", "Units"], ["North", 14]],
  "slides": [{"title": "Sprint 01", "bullets": ["Build passed"]}],
  "pages": [["First"], ["Second"]]
}
~~~

~~~sh
python scripts/office.py create report.docx --data report.json
python scripts/office.py create report.xlsx --data report.json
python scripts/office.py create report.pptx --data report.json
python scripts/office.py create report.pdf --data report.json
python scripts/office.py inspect report.xlsx
python scripts/office.py replace report.docx --find Sprint --with-text Week --output week.docx
python scripts/office.py split report.pdf --pages 1 --output first.pdf
python scripts/office.py merge first.pdf report.pdf --output combined.pdf
python scripts/office.py render report.pdf --output pages
~~~

- PDF tiếng Việt cần `--font` kèm đường dẫn đến phông TTF tương thích. Để điền biểu mẫu dùng `fill form.pdf --data fields.json --output result.pdf` với JSON ánh xạ tên trường sang giá trị.
- Excel hỗ trợ nhiều sheet qua `{"sheets":{"Data":[[1,2]],"Other":[[3]]}}`. Dùng `patch report.xlsx --data patch.json --output changed.xlsx` với `{"Data":{"B2":17}}`. Dùng `--formulas` chỉ khi tin cậy công thức. Dùng `recalc changed.xlsx --output computed.xlsx` và `inspect computed.xlsx --cached` để đọc kết quả sau khi tính.
- PowerPoint hỗ trợ `replace` và `reorder deck.pptx --pages 2,1 --output new.pptx` cho bài hai slide.
- `recalc` và `convert report.docx --output preview.pdf` cần LibreOffice với `soffice` trong PATH. Không dùng với tệp không rõ nguồn gốc.

## Dự án

~~~sh
python scripts/workspace.py graph .. imports.mmd
python scripts/workspace.py index .. llms.txt
python scripts/workspace.py reader ../README.md book.html
python scripts/workspace.py progress plan.md tasks.json
python scripts/workspace.py context notes.txt size.json
python scripts/workspace.py style notes.txt style.json
python scripts/workspace.py resize input.jpg small.jpg --width 900
~~~

Sơ đồ chỉ dò import tương đối có đường dẫn tĩnh. Kiểm tra lại các trang trước khi chia sẻ danh mục. Bộ đọc Markdown hiển thị tiêu đề, đoạn văn và khối mã mà không chạy HTML nhúng.
