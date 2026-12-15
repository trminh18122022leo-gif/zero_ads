# StreamQuiet 5.0 Preview 2 — YouTube & Navigation

**Current release: 126 Python + 70 JavaScript checks passed; 1 real Ghostery test skipped.** Spotify is retired as an online workspace; local archive preserved. Hub navigation recovery and compact modes menu. See [current guide](docs/PREVIEW5_P2_NAVIGATION.md). Earlier release notes below are historical.

# StreamQuiet 5.0 Preview 1 — Offline & Content Filters

**PARTIAL. 194 automated checks passed; 1 real Ghostery test skipped because npm registry was unreachable. No live ad-free verification.** See [new scope and Windows instructions](docs/PREVIEW5_OFFLINE_SHIELDS.md). Older sections are historical.

# StreamQuiet 4.0 Preview 7 — Unified Discovery & Native Segments

**PARTIAL; 189 automated tests passed. Live ad-free rate and full native client NOT VERIFIED.** See [Preview 7 guide](docs/PREVIEW7_DISCOVERY_NATIVE.md) and [test report](docs/TEST_REPORT.md). Previous sections are historical.

# StreamQuiet 4.0 Preview 6 — Native Controls & Acceptance

**Current status: PARTIAL; 178 automated tests passed, live playback and ad-free rate NOT VERIFIED.** See [Preview 6 guide](docs/PREVIEW6_CLIENT_ACCEPTANCE.md) and [test report](docs/TEST_REPORT.md). Earlier release notes below are historical.

# StreamQuiet 4.0 Preview 5 — Native Playback Bridge (experimental)

Optional independent mpv/yt-dlp process for permitted public YouTube media, optional community sponsor segment skipping in web views. Not full native client or guaranteed ad-free playback. See [setup and acceptance](docs/PREVIEW5_NATIVE.md), [test report](docs/TEST_REPORT.md). Prior notes below are historical.

# StreamQuiet 4.0 Preview 4 — Dock Cleanup

Removes standalone Shorts dock entry in desktop shell and Hub. YouTube retains Shorts navigation and link support. Resets the existing limited host filter to its default enabled state when clearing provider session. Filter label now accurately states its scope. No new ad-removal mechanism or native online playback. See [P4 notes](docs/PREVIEW4_DOCK.md) and [test evidence](docs/TEST_REPORT.md).

# StreamQuiet 4.0 Preview 3 — Adaptive Ambient

**P3:** [Ambient engine, modes, network-filter scope and acceptance](docs/PREVIEW3_AMBIENT.md). 160 automated tests passed; online playback and Windows GPU/ads remain unverified. P2 sections below are historical baseline.

**Source preview, not production.** [Changes, limitations and Windows retest](docs/PREVIEW2_UX_PLAYBACK.md) · [Test report](docs/TEST_REPORT.md) · [Build](BUILD_DESKTOP.md). Default Electron zoom 85%, exclusive per-view audio focus and brand-shaped local SVG icons. Previous release notes below.

# StreamQuiet 4.0 Preview 1 — Discovery & Media Foundation

**Source preview, not production.** Based on Preview 15, existing V18 styling unchanged. See [what actually changed](docs/PREVIEW4_DISCOVERY_MEDIA.md), [Windows setup](docs/LOCAL_WINDOWS.md), [test evidence](docs/TEST_REPORT.md), [build](BUILD_DESKTOP.md). Local authorized media only for archive/native tools/segments. Official provider workspaces retain their restrictions.

Historical README follows.

# Preview 15 — V18 Motion & Single Shell

Current UX release: [PREVIEW15_UX.md](docs/PREVIEW15_UX.md) · [Test report](docs/TEST_REPORT.md). No Windows installer or live provider acceptance. Prior sections below are historical.

# StreamQuiet 3.0 Preview 14 — Provider Workspace + Account Sessions

Tìm kiếm chính không cần API key từ mọi tab; khung Apple/V18 gọn; video trực tuyến mở trong tab đúng nền tảng, kho cục bộ vẫn ưu tiên khi có media. Mục Tài khoản giải thích giới hạn đăng nhập và quyền Premium, không tự chuyển cookie hoặc quyền truy cập.

- [Phạm vi Preview 14](docs/PREVIEW14_ACCOUNTS.md)
- [Nền giao diện Preview 13](docs/PREVIEW13_PROVIDER_SHELL.md)
- [Lịch sử Preview 12](docs/PREVIEW12_WORKSPACE.md)
- [Chạy và nghiệm thu Windows](docs/LOCAL_WINDOWS.md)
- [Kiểm thử Preview 14](docs/TEST_REPORT.md)

Các phần bên dưới là lịch sử phiên bản, không phải trạng thái hiện tại.

# StreamQuiet 3.0 Preview 11 — Discovery & Local Acceptance

Tìm kiếm YouTube có bộ lọc thời gian, phân trang và fallback chính thức; sửa đường dẫn YT Music; nhập URL từ desktop; tùy chọn cổng OAuth loopback. Giữ kho nhiều ổ, Import Link, EQ/LRC và V18.

- [Chạy, cấu hình và nghiệm thu Windows](docs/LOCAL_WINDOWS.md)
- [Kết quả kiểm thử Preview 11](docs/TEST_REPORT.md)
- [Trạng thái các module](docs/STATUS_PREVIEW11.md)

Phần dưới là README lịch sử của Preview 10 trở về trước.

# StreamQuiet 3.0 — Preview 10 / Local Media Edition

Nâng cấp trực tiếp Preview 9. EQ 5 băng tần, LRC từ file người dùng, WebVTT, lặp media cục bộ, shuffle hàng đợi, checkpoint kho, đề xuất cục bộ, chuyển thư viện + watchlist bằng JSON. Giữ nguyên kho nhiều ổ, import link, UI V18 và các tab chính thức. Không phải bản production.

- [Hướng dẫn và các giới hạn Preview 10](docs/PREVIEW10_MEDIA.md)
- [Ma trận nghiệm thu](docs/STATUS_PREVIEW10.md)
- [Kiểm thử](docs/TEST_REPORT.md)
- [Build Windows](BUILD_DESKTOP.md)

Đóng app cũ, sao lưu theo tài liệu Preview 9, giữ nguyên đường dẫn dữ liệu. Chạy `START_DESKTOP.cmd` trên Windows; `BUILD_APP.cmd` cần môi trường build và mạng. Không có EXE đã build trong gói.

---

# StreamQuiet 3.0 — Preview 9 / Device Storage Edition

Kho local-first theo dung lượng HDD/SSD/ổ ngoài/NAS của người dùng; nhiều vị trí, dự phòng, chuyển file xác minh SHA-256, batch relocation, backup và restore sang thư mục mới. Không tự sao lưu nội dung YouTube/Spotify qua link; không cần cloud storage. **Đọc [hướng dẫn Preview 9](docs/PREVIEW9_STORAGE.md) trước khi nâng cấp kho cũ.** [Báo cáo kiểm thử](docs/TEST_REPORT.md) · [Build Windows](BUILD_DESKTOP.md). Các mô tả phiên bản cũ bên dưới chỉ là lịch sử; cấu hình lưu trữ và trạng thái kiểm thử mới nhất nằm trong tài liệu Preview 9.

---

# StreamQuiet 3.0 — Preview 8 / Archive Operations

Bổ sung Import Link hàng loạt (1–500), kiểm tra kho, chống xung đột link và sao lưu SHA-256 ngoại tuyến. Xem [Preview 8](docs/PREVIEW8.md) và [kết quả kiểm thử](docs/TEST_REPORT.md). Chạy `START_DESKTOP.cmd`; kho nằm trong tab Thư viện > Kho lưu trữ. Chưa có EXE đã build hoặc cloud server.

---

# StreamQuiet 3.0 — Preview 7 / Archive Edition

Nâng cấp trên Preview 6. Kho media bền vững dành cho file tự sở hữu hoặc được cấp quyền lưu và phát. Vào tab Hub > Kho lưu trữ để nhập link, thêm file, tìm kiếm kết hợp và phát. Các link YouTube/Spotify là tham chiếu; không tự tải media của dịch vụ. Kho không chèn quảng cáo; trình phát chính thức có thể có quảng cáo. Giữ các chức năng V18, Live Data, watchlist và shell Electron trước đó.

- [Hướng dẫn kho và hạ tầng](docs/ARCHIVE_INFRASTRUCTURE.md)
- [Kết quả nghiệm thu Preview 7](docs/TEST_REPORT.md)
- [Build Windows](BUILD_DESKTOP.md)
- `START_DESKTOP.cmd` chạy source; `BUILD_APP.cmd` build installer/portable trên Windows có môi trường build. Chưa có EXE thực tế.

---

# StreamQuiet 3.0 — Preview 6 / V18 UX

Bản nâng cấp UX từ Preview 5. Tham chiếu video Dashboard V18 do người dùng cung cấp: dock biểu tượng nổi, dashboard Bento, trang Collections và hồ sơ. Source tự viết; không sao chép source giao diện trong video. Chế độ sáng mặc định cho cài đặt mới; cài đặt theme đã lưu được giữ lại.

- Dock icon SVG, mở rộng bằng nút Menu, Escape để thu, Ctrl+K để tìm kiếm; nhãn truy cập và trạng thái active.
- Dashboard với số liệu SQLite thực, thẻ dịch vụ, hoạt động gần đây; thumbnail trang trí là placeholder, không phải thumbnail nội dung thật.
- Thư viện / Xem sau có Collections, bộ lọc theo dịch vụ & danh sách, grid/list và số mục kết quả.
- Hồ sơ, player bar, dark/light, chuyển động có reduced-motion và layout đáp ứng cửa sổ nhỏ.
- Ảnh chụp render source trong `screenshots/` bằng Chromium với dữ liệu mẫu, không phải Electron đang kết nối trực tuyến.

Xem [PREVIEW6_UX.md](docs/PREVIEW6_UX.md), [TEST_REPORT.md](docs/TEST_REPORT.md) và [BUILD_DESKTOP.md](BUILD_DESKTOP.md). Chạy `START_DESKTOP.cmd` hoặc build bằng `BUILD_APP.cmd`. Chuyển sang tab Thư viện để xem giao diện mới. Không có EXE đã build. Trang web chính thức trong các tab YouTube / YouTube Music / Spotify không được thiết kế lại. Không thay đổi bộ lọc quảng cáo, Live API hay giới hạn dịch vụ.

---

# Preview 5 — Watchlist, recovery & integration tests

See [PREVIEW5.md](docs/PREVIEW5.md) for the new watchlist, bounded restart, packaging improvements, test scope and unresolved release gates. This source is not a built EXE.

# Preview 4 — Desktop packaging

See [BUILD_DESKTOP.md](BUILD_DESKTOP.md) for the standalone Windows packaging configuration and screenshot evidence. This source is not a built Windows EXE.

# StreamQuiet 3.0 Preview 3 — V18 UI & Network Filter

Ứng dụng desktop thử nghiệm. Một cửa sổ có 4 tab: YouTube, YouTube Music, Spotify, Thư viện & Live Data. Các tab dịch vụ dùng **website chính thức** trong Electron WebContentsView, không phải bản tự triển khai toàn bộ website, lọc các tên miền quảng cáo riêng biệt; không thay đổi DRM/kiểm tra tuổi/quyền tài khoản. Hub giữ nguyên backend và được bổ sung CSS theo Dashboard V18.

## Chạy trên Windows
1. Cài Node.js LTS và Python 3.10+ (có `py -3` trên Windows; cần Python cho Hub).
2. Giải nén ZIP, mở thư mục StreamQuiet_3.0_preview9.
3. Chạy `START_DESKTOP.cmd` (lần đầu tải Electron 45.6.1 từ npm; cần internet). Hoặc `npm install` rồi `npm start`.
4. Tab YouTube là mặc định; chuyển qua YouTube Music, Spotify hoặc Hub ở thanh trên. Hai tab YouTube dùng cùng partition trình duyệt, Spotify và Hub dùng partition riêng. Mỗi tab đã mở giữ view riêng; không đồng nghĩa đảm bảo phát nền.
5. Nút Mở trình duyệt mở trang hiện tại bằng trình duyệt hệ thống. Xác thực Google có thể không được hỗ trợ trong Electron. Không đồng bộ cookie hoặc chuyển phiên đăng nhập từ trình duyệt hệ thống vào Electron. Các dịch vụ không đăng nhập có thể hạn chế dữ liệu/tính năng. Không cấp quyền camera, micro, location trong shell này.
6. `START_WINDOWS.cmd` cũ vẫn mở Hub riêng qua Chrome/Edge. Không cần chạy đồng thời hai launcher. Các API của Hub vẫn cần cấu hình trong docs/LIVE_SYNC.md. Đóng app để dừng subprocess Hub.

## Giới hạn
- Chỉ shell và điều hướng được viết mới, website được hiển thị từ nhà cung cấp. Không cam kết đủ 100% tính năng; chưa thử tải trang thật, phát video/nhạc, DRM, tài khoản, kiểm tra tuổi, lịch sử/tài khoản giữa tab và Hub, PiP/cast hoặc fullscreen trên Windows. Phiên web không phải profile SQLite của Hub. Spotify có thể không phát do hỗ trợ DRM/codec. Bộ lọc mạng chỉ chặn request khớp danh sách hostname; không chặn quảng cáo ghép vào media hoặc cùng endpoint.
- Trang chính thức tải dữ liệu trực tiếp; không có SLA 15 giây. Hub giữ cơ chế polling 10s với các endpoint đã hỗ trợ, và không đo được độ trễ cập nhật nguồn. Các chức năng phụ thuộc quyền tài khoản và khu vực.
- Không có EXE hoặc installer đã build. Preview 2 bị lỗi npm DNS (EAI_AGAIN); Preview 3 chưa cài/chạy Electron trong môi trường này, chưa có package-lock đã xác minh.
- Chỉ chạy bản Electron còn được hỗ trợ; kiểm tra bản vá bảo mật trước khi phân phối.

## Test
`npm test` hoặc `node --test desktop/*.test.cjs` (không cần Electron để chạy test thuần); `python -m unittest discover -s tests -p 'test_*.py'`; `node --check desktop/main.cjs`.

Xem [TEST_REPORT.md](docs/TEST_REPORT.md), [YOUTUBE_PARITY.md](docs/YOUTUBE_PARITY.md), [LIVE_SYNC.md](docs/LIVE_SYNC.md). Các gate cũ chưa đạt vẫn mở.

## Mới ở Preview 3
- Bộ lọc tích hợp Electron, mặc định bật trên hai partition dịch vụ. YouTube và YouTube Music dùng chung cấu hình; Spotify độc lập. Công tắc lưu vào userData. Bộ đếm chỉ là số request bị hủy, không phải số quảng cáo đã loại bỏ. Nếu lỗi phát, tắt lọc và tải lại.
- Thanh tab dạng pill, dock điều hướng tối, màu tím pastel, shortcut YouTube/Music/Spotify, CSS Hub lấy cảm hứng từ video Dashboard V18 được cung cấp. Theme toolbar độc lập với theme Hub và website.
- Không tự reload website mỗi 10 giây (gây gián đoạn phát). Live Data của Hub giữ chu kỳ 10s với endpoint ưu tiên; dữ liệu khác tuân theo TTL/quota.
- Không triển khai tính năng Premium, không giả lập tài khoản, không vô hiệu hóa kiểm tra tuổi hoặc DRM. Chính sách dịch vụ có thể hạn chế việc lọc quảng cáo; không bảo đảm tương thích.
- Mở docs/ACCEPTANCE_PREVIEW3.md để kiểm thử trên máy thật.
