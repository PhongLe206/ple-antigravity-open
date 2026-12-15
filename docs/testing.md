# Kiểm thử từ mã nguồn

Dùng Node.js theo .nvmrc và Python 3.12 trong môi trường ảo. Chạy từ thư mục gốc bản clone Git.

~~~sh
npm ci --ignore-scripts
python -m pip install -r catalog/scripts/requirements.txt
python -B -m unittest discover -s tests -p "test_*.py"
node tools/check-scope.mjs
node tools/package-release.mjs
npm test
~~~

Lệnh đóng gói tạo thư mục dist trước khi chạy kiểm tra ZIP. CI chạy riêng trên Windows, Ubuntu và macOS. Antigravity CLI có thể kiểm tra bản plugin sau khi giải nén bằng `agy plugin validate PATH --strict --json`. Kiểm tra định dạng plugin không chạy các dịch vụ bên ngoài.
