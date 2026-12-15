# StreamQuiet 5.0 Preview 3 — Compact V18

## Rà soát và quyết định
- Giảm cả dock Hub và desktop từ 16 xuống 8 nút. Không xóa dữ liệu người dùng hoặc các tính năng cũ.
- `favorites`, `later`, `subscriptions`, `playlists` là alias tương thích, chuyển vào `library` và chọn bộ sưu tập tương ứng. Không còn renderer playlist trùng. Thư viện hỗ trợ tạo playlist qua dialog thêm mục, phát toàn bộ bộ sưu tập đã chọn. Nhóm mặc định vẫn xuất hiện khi trống.
- Mở file trực tiếp từ Kho lưu trữ/Trang chủ. Live Data truy cập từ Trang chủ/Cài đặt; Engine và Thống kê trong Cài đặt. Route IPC cũ vẫn được chấp nhận. Icon kho khác với icon player. Không cần thao tác vào dock ẩn để mở công cụ.
- Kho lưu trữ ưu tiên thêm file và tìm kiếm. Bộ lọc trực tuyến, nhập nhiều link, quản lý ổ đĩa và bảo trì là vùng thu gọn được. Tùy chọn mở được giữ trong phiên Hub. Dữ liệu và API kho không đổi.
- Bỏ nhánh tìm kiếm Spotify cũ không còn sử dụng trên giao diện kho, icon không dùng và gói ZIP extension 1.1 trong `legacy/`. Giữ parser/dữ liệu tương thích với bản xuất cũ; media đã lưu vẫn sử dụng được. Không có thay đổi DB/schema, không xóa file cá nhân. Không tự động gỡ chương trình bên ngoài.
- Tinh gọn tài liệu khởi động, giữ lịch sử riêng. Thay script render screenshot cũ bằng harness điều hướng hiện tại để tránh trùng hai lớp shell.

## UX
- Giữ V18 / màu lavender / dock đen / Glass / zoom mặc định 85% / Ambient. Transition trang 240 ms, pop icon 250 ms, panel thứ cấp lệch 35 ms. Tác động giới hạn vào transform/opacity; không ép reflow bằng offsetWidth, không tích lũy listener mỗi lần đổi trang. Chuyển nhanh hủy animation đang chờ; dock DOM giữ nguyên. Không chạy animation khi refresh state. Native details cho vùng mở rộng, hỗ trợ bàn phím và reduced-motion.
- Không thêm WebGL, không thay đổi chất lượng video, không benchmark FPS hay GPU Windows. Không đổi cơ chế lọc quảng cáo hoặc native playback.

## Cài đặt / nghiệm thu
Giải nén vào thư mục riêng. Đóng app cũ, sao lưu data và kho, giữ nguyên đường dẫn SQ_DATA_DIR nếu có. Cài Node/Python từ nguồn chính thức.

```powershell
npm.cmd install --no-audit --no-fund
py -3 -m unittest discover -s tests -p "test_*.py"
npm.cmd test
npm.cmd run test:filters
npm.cmd start
```
Nếu Hub lỗi, xem PREVIEW5_P2_NAVIGATION.md. Kiểm tra đủ 8 nút, bộ sưu tập, mở file, import, mở vùng quản lý ổ đĩa và Live Data/Engine/Thống kê. Kiểm tra trên Windows, cả khi đổi nhanh tab, ở 85% zoom, chế độ sáng/tối và Ambient. Không ghi đè hay xóa kho để xử lý sự cố.

## Bằng chứng
126 Python + 70 Node PASS; 1 Node SKIP (Ghostery thật). 5 kịch bản Chromium: full Hub, điều hướng, toolbar, universal, bulk import. Backend HTTP thật qua test bridge; provider API và Electron IPC giả lập. Không có nghiệm thu online, ads, Windows EXE, GPU/FPS. Ảnh `5_preview3_*` là render Chromium, không phải Electron thật.
