# StreamQuiet 5.0 Preview 4 — Apple Glass & Fluid Motion

## Thiết kế
Kế thừa Preview 3 và video Dashboard V18 do người dùng cung cấp. Giữ dock tám mục, logo YouTube/YT Music, zoom Electron 0.85, layout, kho SSD/HDD/NAS, API, cơ chế audio focus, Ambient và bộ lọc cũ. Không thêm Spotify, không thay giao diện website nhúng.

- Hub và toolbar có token vật liệu sáng/tối thống nhất: viền phản sáng, bề mặt bán trong suốt, bóng nhiều tầng. Blur chỉ đặt trên các surface nổi như header/footer; card không chạy backdrop blur liên tục.
- Search dạng viên thuốc kiểu Spotlight, viền focus, icon SVG. Theme sun/moon tùy trạng thái, giữ nhãn truy cập bàn phím.
- Dock spring nhẹ khi chọn; hover lift cho card, scale thumbnail, hero phản hồi khi hover; mini-player nổi và màu nhấn khi có media đã nạp.
- Motion: 120/180/240/320 ms; easing cubic-bezier(.22,1,.36,1); stagger 30–60 ms. View watch chỉ fade, không transform phần media; animation kết thúc/cancel sẽ dọn class. Không tạo loop render mới. Skeleton giới hạn 3 nhịp, aria-busy và thông báo tìm kiếm có aria-live; trạng thái lỗi xóa skeleton.
- Reduced Motion tắt animation và transition; duy trì responsive 720px và 760px. Các tương tác vẫn hoạt động khi giảm chuyển động.

## Tệp thay đổi
`streamquiet/web/style.css`, `app.js`, `index.html`, `desktop/toolbar.css`, `toolbar.html`, `package.json`, hai smoke test và tài liệu. Không thay backend, main Electron, filter engine hoặc dữ liệu.

## Kiểm thử
126 Python PASS; 70 Node PASS, 1 SKIP (Ghostery thật). Chromium navigation, toolbar, universal, full Hub PASS. Navigation/toolbar chạy lại sau chỉnh icon theme và dọn animation. Full Hub và universal chạy trước chỉnh icon cuối; backend và logic playback không đổi. Ảnh preview từ Chromium, viewport logic 1694×1059 tương đương không gian 1440×900 ở zoom 85% (toolbar ở 1440×900); dữ liệu fixture. Không phải screenshot Electron/Windows thật.

## Giới hạn
Chưa đo FPS, GPU/CPU hay độ mượt Electron trên Windows; chưa kiểm thử provider online, Ghostery thật, tỷ lệ ad-free hoặc build EXE. Không triển khai shared-element transition xuyên WebContentsView, AI preview hay animation số liệu; không giả lập hiệu năng. Các website giữ UX gốc. Không thêm dependency hoặc cần migrate dữ liệu.

## Chạy
Sao lưu dữ liệu, đóng app cũ; giải nén vào thư mục riêng. `npm.cmd install --no-audit --no-fund`, `npm.cmd start`. Python 3.10+ và Node.js LTS theo hướng dẫn README. Xem `TEST_REPORT.md`.
