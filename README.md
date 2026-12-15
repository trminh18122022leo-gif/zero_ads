# StreamQuiet 6.0 Preview 4 — Advanced Filter Foundation

YouTube + YouTube Music trong runtime Chromium đóng gói cùng Electron; **không cài Brave Browser, Chrome hay extension để phát trực tuyến**. Bản này sửa hướng 6.0 P1, giữ UI Apple-inspired, dock 8 nút, zoom 85%, dữ liệu offline. Brave Rust là thư viện lọc native, không phải trình duyệt. Fallback Ghostery chỉ dành cho thử nghiệm; strict build yêu cầu Rust thật.

## Khởi động source trên Windows

Đóng bản cũ và các cửa sổ Brave do bản cũ mở; sao lưu `%LOCALAPPDATA%\StreamQuiet`, thư mục dữ liệu Electron/Hub và các kho media đã đăng ký. Không xóa profile cũ. Cần Node.js LTS và Python 3.10+ cho bản source, kết nối npm khi cài dependency.

```powershell
npm.cmd install --include=optional --foreground-scripts --no-audit --no-fund
npm.cmd run setup:brave
npm.cmd run check:strict
npm.cmd run test:lists:strict
npm.cmd start
```

- Bấm YouTube hoặc YT Music: hai view riêng trong StreamQuiet, dùng chung phiên đăng nhập Google nếu được hỗ trợ. Tìm theo từ khóa hoặc URL. Không cần API key để mở trang tìm kiếm; kết quả dạng thẻ API trong Hub vẫn cần khóa YouTube Data API.
- Cài đặt → Trình phát trực tuyến: trạng thái runtime và cập nhật bộ lọc. Chuột phải nút bộ lọc: nâng cao/cơ bản, cập nhật, chẩn đoán. Gói Free/Premium là lựa chọn người dùng, chưa xác thực quyền Premium tự động.
- Ghostery là dependency chính; `adblock-rs` là optional ở npm để có thể chạy chẩn đoán fallback nhưng strict setup, strict checks và build bắt buộc Rust. `node desktop/check-filters.cjs --brave --resources` yêu cầu kiểm tra matcher Rust và resource replacement thật. Rust có thể cần toolchain trên máy build, không yêu cầu người dùng installer tự biên dịch. Không phải mọi quy tắc Brave/uBO được hỗ trợ.
- SponsorBlock (tự chọn bật) xử lý đoạn tài trợ trong nội dung; không phải quảng cáo nền tảng. Ambient thích ứng và audio focus vẫn chạy trong app. mpv/yt-dlp chỉ là tùy chọn thử nghiệm cho nội dung được phép, cửa sổ mpv riêng, không dùng cookie hoặc DRM.
- Chưa có kết quả nghiệm thu 95–100% ad-free, Windows Electron thật, Google login thực tế, installer hoặc production release. Xem báo cáo kiểm thử. Không dùng số request lọc làm số quảng cáo bị chặn.

- P3 bổ sung player metadata hook thử nghiệm, tự bấm nút Skip khi nút có sẵn, thống kê dấu hiệu quảng cáo trên DOM. Đổi cấu hình lọc cần tải lại tab. Không tính nút Skip là phiên ad-free.

## Preview 4

Bổ sung cache hai thế hệ và rollback, kiểm tra checksum, preprocessor, DOM cosmetics, procedural registry, chẩn đoán matcher và probe native chi tiết. Xem [phạm vi P4](docs/PREVIEW6_P4_FOUNDATION.md). Chưa nghiệm thu runtime thật.

## Tài liệu
- [Phạm vi P3, hướng dẫn fix và giới hạn](docs/PREVIEW6_P3_NATIVE_FILTER.md)
- [Báo cáo kiểm thử P4](docs/TEST_REPORT.md)
- [Build Windows](BUILD_DESKTOP.md)
- [Mẫu nghiệm thu thủ công](docs/AD_ACCEPTANCE_TEMPLATE.csv)
