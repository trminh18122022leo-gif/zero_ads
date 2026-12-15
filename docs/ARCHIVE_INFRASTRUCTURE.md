# Archive Edition — Hạ tầng và vận hành

## Đã triển khai
- Hub có Kho lưu trữ, danh sách phân trang (50 mục), tìm theo tên và URL liên kết, thống kê số file duy nhất, số mục hồ sơ, giới hạn cấu hình và ổ đĩa còn trống.
- Đọc dữ liệu file từ request theo khối 1 MiB; SHA-256; ghi file staging, fsync, đổi tên, SQLite ghi chỉ mục. Không đọc toàn bộ file vào RAM. Header media được kiểm tra sơ bộ, không phải bộ quét malware hay kiểm chứng codec toàn diện. Hỗ trợ MP4, WebM, WAV, MP3, Ogg và M4A tùy codec hệ thống.
- Nội dung đã được cấp quyền lưu lâu dài, không có TTL hoặc tự xóa. Một file vật lý cho cùng SHA-256; nhiều hồ sơ có thể lưu mục riêng. URL alias cho phép gắn một số link với cùng một file. URL provider không phải file media, không tự tải hoặc sao lưu từ nguồn. Xác nhận quyền do người dùng cung cấp, không thay thế bằng chứng cấp phép.
- API nhập link chuẩn hóa watch/shorts/live/youtu.be/YouTube Music và Spotify track/episode; nếu có file liên kết trong hồ sơ thì phát file từ kho, nếu chưa có thì lưu link và dùng player chính thức. Tìm kiếm online phụ thuộc API key, OAuth, quota; nếu thiếu cấu hình thì cung cấp nút mở tìm kiếm chính thức. YouTube Music không có API danh mục công khai được tích hợp.
- HTTP Range cho phát và tua file, kiểm tra Host, Origin, token phiên cho upload/API, URL media theo token phiên. Profile là phân tách dữ liệu cục bộ, không phải xác thực nhiều người dùng không tin cậy.
- Kho mặc định `archive-media` trong thư mục dữ liệu StreamQuiet. SQLite `library.sqlite3` nằm trong cùng thư mục dữ liệu ứng dụng. Giới hạn mặc định 100 GiB, không cấp phát trước. Có thể chọn ổ HDD/SSD hoặc thư mục NAS đã mount và có quyền ghi; không cần VPS để chạy một máy.

## Cấu hình kho lớn trên Windows (PowerShell)
Thoát app trước khi cấu hình. Nếu đã có dữ liệu, sao lưu DB và media, di chuyển cây thư mục media hoàn chỉnh sang đích, rồi mới đổi đường dẫn. Không đổi root tùy tiện. Đặt biến môi trường cho phiên build/run, không đưa key vào source.

```powershell
$env:SQ_ARCHIVE_DIR = 'D:\StreamQuietArchive'
$env:SQ_ARCHIVE_MAX_BYTES = [string](1TB)
.\START_DESKTOP.cmd
```

Có thể dùng đường dẫn UNC NAS (ví dụ `\\NAS\Media\StreamQuietArchive`) khi quyền truy cập hệ điều hành đã thiết lập; chỉ một instance backend quản lý kho. Không chia sẻ cùng thư mục object giữa những database độc lập. Dung lượng 1 TiB chỉ là giới hạn logic, cần đủ dung lượng vật lý và không gian staging để lưu bản nhập.

Dữ liệu gốc Windows: `%LOCALAPPDATA%\StreamQuiet`; Linux: `$XDG_DATA_HOME/streamquiet` hoặc `~/.local/share/streamquiet`. App hiện chỉ lắng nghe 127.0.0.1. Không thay bind address để đưa ra internet. Sao lưu khi ứng dụng đã dừng: toàn bộ thư mục DB và thư mục archive-media (hoặc root tùy chỉnh). Kiểm tra restore ở thư mục khác trước khi thay dữ liệu sản xuất. Bản sao thứ hai trên thiết bị khác để tránh mất dữ liệu do hỏng ổ đĩa.

## Phương án triển khai public (chưa được triển khai)
1. Object storage S3-compatible (R2/MinIO) cho nội dung có quyền phân phối; khóa object bằng digest; lưu metadata PostgreSQL; versioning và backup. Không dùng bucket công khai mặc định.
2. API gateway HTTPS, đăng nhập, RBAC theo tenant, signed URLs ngắn hạn, hạn mức theo người dùng; quyền upload/phát và chia sẻ riêng. Upload multipart có resume, quota theo tenant và job idempotency, đối soát orphan/staging và kiểm tra tính toàn vẹn.
3. Search index full text cho kho được phép lưu, truy vấn online qua adapter được hỗ trợ; metadata cache có TTL, làm mới theo chính sách từng provider, phân biệt nguồn và độ mới. Không cam kết mọi video YouTube đều có trong kết quả API, không sao lưu tự động media YouTube/Spotify.
4. Realtime events cho thay đổi của kho; push WebSub khi được hỗ trợ cho nguồn; batch watchlist 10s của Preview 5–6 tiếp tục dùng trong Hub. Đo p95 event-to-UI dưới 15s theo từng nguồn, tách latency từ nguồn upstream. Hiện chưa đo SLA trực tuyến.
5. Media server chỉ phục vụ nội dung có quyền; tải video YouTube/Spotify từ nguồn chính thức. Chi phí kho phụ thuộc số byte lưu, bản sao, lượt đọc và băng thông. Có thể mở rộng lên TB/PB nhưng cần dự toán, benchmark, quyền lưu trữ, bảo mật, và backup.

## Release gates còn mở
- Cloud server / R2 / NAS thực tế và phục hồi backup chưa nghiệm thu. Chưa có đồng bộ kho nhiều người dùng qua Internet, S3 multipart, signed update hoặc kiểm thử tải quy mô TB.
- Windows installer, Electron runtime, tài khoản provider, ad filtering và playback online chưa được xác minh trong môi trường build.
- Không có full feature parity với YouTube hoặc YouTube Music; app vẫn kết hợp các tab chính thức và Hub. Không đảm bảo chặn quảng cáo với nội dung phát từ YouTube/Spotify.
