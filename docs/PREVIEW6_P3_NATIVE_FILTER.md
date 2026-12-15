# StreamQuiet 6.0 Preview 3 — Native Filter Recovery

## Mục tiêu / trạng thái
Sửa lỗi P2 `MODULE_NOT_FOUND`, không dùng Brave Browser bên ngoài. Không tuyên bố đạt 95–100% khi chưa có mẫu thực tế. Bản P3 là source thử nghiệm, không phải installer.

## Cài / kiểm tra trên Windows
1. Giải nén P3 vào thư mục mới; giữ nguyên P2, dữ liệu và kho media. Đóng StreamQuiet trước khi thay phiên bản.
2. Có Node.js LTS, Python 3.10+, internet npm/GitHub. Nếu chưa có Rust, cài từ https://rustup.rs/; nếu build Rust MSVC thất bại, cài Visual Studio Build Tools với workload Desktop development with C++ và Windows SDK. Mở lại PowerShell sau cài đặt. `rustc --version`, `cargo --version` phải chạy được nếu cần biên dịch. Không cần Brave Browser.
3. Chạy từng lệnh; dừng và lưu toàn bộ lỗi nếu bước strict không qua:

```powershell
npm.cmd install --include=optional --foreground-scripts --no-audit --no-fund
npm.cmd run setup:brave
npm.cmd run check:strict
npm.cmd run test:lists:strict
npm.cmd start
```

`setup:brave` kiểm tra addon, thử cài/rebuild nếu thiếu rồi xác minh Electron thật. `check:strict` yêu cầu native matcher và native redirect, không chỉ Ghostery companion. `test:lists:strict` yêu cầu toàn bộ list, native engine và resource API. `check:electron` yêu cầu dấu mốc từ main process, không coi dòng "Downloading Electron binary..." là thành công. P3 cấp phép lifecycle script theo đúng phiên bản cho `adblock-rs@0.13.5` và `electron-winstaller@5.4.0` trên npm hỗ trợ `allowScripts`; nếu policy tổ chức chặn, xem lại quyền riêng package, không tắt bảo mật hàng loạt. Không có npm lockfile đã xác thực do registry không truy cập được ở môi trường tạo bản này.

Nếu strict fail, gửi log từ `npm.cmd run setup:brave`, `npm.cmd run check:strict`, `npm.cmd ls adblock-rs`, `node -v`, `npm.cmd -v`. Nếu `node -e "require('adblock-rs')"` lỗi, gửi nội dung lỗi đầy đủ. Không đánh giá fallback là đạt mục tiêu. Có thể mở thử app bằng `npm.cmd start` nếu chỉ muốn thử UI/fallback.

## Thay đổi
- Native adapter thử API chuỗi và mảng, tự kiểm chứng block/allow, exception, request type và source domain; hỗ trợ detailed check và native resource catalog. Native allow không bị companion ghi đè. Giữ Ghostery fallback rõ trạng thái.
- Tài nguyên thay thế: catalog 4 tài nguyên inert nội bộ được nạp vào Rust qua useResources và Ghostery qua updateResources; chỉ redirect data đúng MIME và bytes đã biết. Không tự chạy scriptlet tải từ mạng. Chưa phải toàn bộ Brave resource catalog.
- Preprocessor hiểu một số điều kiện Chromium đơn giản, bỏ qua nhánh không rõ hoặc dành cho extension khác; giữ bảo vệ media/CDN/auth. Không triển khai đầy đủ syntax uBO.
- Scriptlet player thử nghiệm ở preload sandbox, chỉ đúng YouTube/YT Music top frame, chỉ khi advanced enabled và không phải Premium tự khai báo. Xử lý một số trường metadata quảng cáo trên player JSON thành công, giữ streamingData, URL media, login, playability/entitlement; không phá DRM. Không bảo đảm mọi định dạng hoặc biến thể A/B. Có thể tắt lọc/chuyển cơ bản rồi tải lại nếu playback lỗi. Thay đổi chính sách cần reload để bỏ hook đang chạy.
- Fallback bấm nút Skip có sẵn khi marker ad-showing/ad-interrupting xuất hiện, không tăng tốc/seek media. Thống kê số episode quan sát qua DOM và số lần bấm nút, không phải số quảng cáo bị chặn. Không thu cookie/history/video IDs. Marker không bao phủ mọi quảng cáo, nhất là YT Music, live và quảng cáo server-side.
- Giữ Electron sandbox/context isolation/web security và UI/backend/Storage/Discovery/SponsorBlock/Ambient. Không dùng Brave app mode. Không hoàn thiện libmpv, Google auth, Premium auto detection, updater hoặc installer production trong P3.

## Nghiệm thu thực tế
Sau khi strict đạt, mở YouTube và YT Music trong StreamQuiet. Trong toolbar xác minh Brave Rust, không phải Ghostery dự phòng. Chuột phải nút lọc xem engine, native error, request counters và Player hook/episode/skipCount. `hook:true` chỉ là hook cài thành công, không là hiệu quả chặn. Kiểm thử video dài có midroll, video ngắn, bài nhạc, chưa đăng nhập và Free; không trộn Premium. Đối chiếu Brave thật tùy chọn chỉ làm chuẩn so sánh. Ghi cả quảng cáo đã xuất hiện dù tự bấm Skip, video lỗi và trường hợp không rõ. Dùng CSV và `python scripts/ad_acceptance.py docs/AD_ACCEPTANCE_TEMPLATE.csv --output docs/AD_ACCEPTANCE_RESULT.json` sau khi nhập kết quả thực. Không tuyên bố đạt nếu chưa đủ dữ liệu.

## Tài liệu tham chiếu
- https://github.com/brave/adblock-rust/blob/master/js/example.mjs
- https://github.com/brave/adblock-rust/blob/master/js/test/bindings.test.mjs
- https://www.electronjs.org/docs/latest/api/context-bridge
- https://docs.npmjs.com/cli/install/

Upstream master có thể khác bản npm 0.13.5; do đó kiểm thử native thực tế là bắt buộc. Không sao chép toàn bộ upstream resource hay mã Brave vào ZIP; cần audit giấy phép và bản quyền trước phát hành.
