# Build Windows x64 — StreamQuiet 6.0 P4

Máy build cần Windows x64, Node.js LTS, Python 3.10+, internet npm/pip. Native Rust addon yêu cầu Rust/Cargo/MSVC Build Tools nếu phải biên dịch từ source. Người dùng bộ cài không cần cài Brave, Python hay Node riêng.

## Preview build

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\BUILD_DESKTOP_WINDOWS.ps1
```

Script test Python/JS, chạy strict setup, kiểm tra native matcher và resource trực tiếp trong Node và Electron, tạo backend PyInstaller, đóng gói NSIS và portable, lập SHA256SUMS. Không tự ghi đè artifact cũ. Media binaries là tùy chọn; nếu được staging phải xác minh manifest. Đường dẫn dự kiến (chỉ sau build thành công):

- `release/StreamQuiet-6.0.0-preview.4-Setup-x64.exe`
- `release/StreamQuiet-6.0.0-preview.4-Portable-x64.exe`
- `release/SHA256SUMS.txt`

## Bổ sung yêu cầu media và chữ ký (không phải bằng chứng production)

```powershell
$env:SQ_REQUIRE_MEDIA = '1'
$env:SQ_REQUIRE_SIGNED = '1'
powershell -ExecutionPolicy Bypass -File .\scripts\BUILD_DESKTOP_WINDOWS.ps1
```

Trước strict build: cài toolchain nếu npm cần Rust, provision chứng chỉ ký hợp lệ, staging `runtime/media` theo README của thư mục này. Không có binary mpv/yt-dlp trong source giao ở đây; không có chứng chỉ hoặc chữ ký giả. Có thể dùng `npm.cmd run check:media` trước build. FFmpeg tùy chọn cho đo loudness; nếu đóng gói, khai báo file và license trong manifest. Không tải binary tùy tiện khi app chạy.

Ngay cả strict build thành công vẫn phải test sạch trên Windows thật (máy không có Brave/Node/Python), offline, online, chuyển tab, login, lỗi mạng, native player và mẫu quảng cáo trước khi gọi production. Bộ kiểm tra chữ ký `desktop/verify-update.cjs` chỉ xác minh artifact theo public key được cung cấp; chưa có auto-update production.

Workflow `.github/workflows/windows-build.yml` có bước chuẩn bị Rust và ghi `release/BUILD_RUNTIME_EVIDENCE.txt` khi build thành công. Chưa chạy workflow trong cloud hiện tại.
