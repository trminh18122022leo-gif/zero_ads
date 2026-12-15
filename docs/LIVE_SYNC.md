# StreamQuiet 3.0 Preview 1 — đồng bộ dữ liệu

## Bắt đầu trên Windows

Python 3.10+, Chrome/Edge. Giải nén dự án, chạy START_WINDOWS.cmd. Không cần API key để chạy thư viện và trình phát cũ. Live Data yêu cầu cấu hình API tự sở hữu và quyền được nền tảng cấp.

Trong PowerShell tại thư mục dự án, đặt biến môi trường cho phiên hiện tại (không lưu key trong source hoặc gửi cho người khác):

```powershell
$env:SQ_YOUTUBE_API_KEY = '<API key của dự án Google Cloud đã bật YouTube Data API v3>'
$env:SQ_SPOTIFY_CLIENT_ID = '<Client ID ứng dụng Spotify Developer đã được cấp phép>'
py -3 -m streamquiet.server
```

YouTube: giới hạn API key chỉ cho YouTube Data API v3, theo dõi quota ở Google Cloud. Spotify: đăng ký redirect URI loopback `http://127.0.0.1/oauth/spotify` (Spotify hỗ trợ port động cho loopback IP literals; nếu dashboard không chấp nhận, dùng đúng URI có port mà terminal in ra và giữ server đang chạy). Khi dashboard yêu cầu Premium hoặc quyền truy cập developer, tuân theo yêu cầu đó. Không dùng token, cookie, credentials của người khác. Chọn Live Data > Kết nối Spotify, đăng nhập trang Spotify chính thức và cấp quyền đọc. Token/refresh token chỉ giữ trong RAM, xóa khi ngắt kết nối hoặc tắt server. Không có chức năng ghi vào tài khoản Spotify/Google.

## Chế độ dữ liệu

| Module | Khoảng cách tối thiểu giữa request thành công | Điều kiện |
|---|---:|---|
| YouTube video | 10s | Nhập video ID 11 ký tự |
| Spotify playback | 10s | OAuth và scope phù hợp |
| YouTube search / Spotify search | Theo yêu cầu; cache 60s | API key / OAuth |
| YouTube phổ biến | 120s | API key |
| YouTube uploads | 60s | Channel ID UC...; không phải feed subscriptions |
| YouTube comments | 30s | Bình luận được API công khai |
| Spotify playlists / saved tracks | 60s | OAuth |
| Spotify recently played | 30s | OAuth |

Polling hoạt động khi trang Live Data đang hiện và tab không bị ẩn. Chỉ một nguồn đang chọn được theo dõi; chế độ Watchlist mới cho phép 1–50 Video ID trong một request và lưu theo hồ sơ. Khi đổi nguồn/profile, kết quả cũ bị loại khỏi giao diện. Tự tìm lại dữ liệu sau lỗi (trừ tìm kiếm, cần chủ động yêu cầu lại). Mỗi API call timeout socket 4s, không phải hard deadline toàn request; lỗi 429 dùng Retry-After và backoff chung theo provider. Giới hạn nội bộ YouTube 90 search và 8000 request khác/ngày UTC trong phiên, cùng trần 10.000 đơn vị ước tính (search 100, request khác 1), không thay thế quota máy chủ và không duy trì qua restart. Cache RAM tối đa 128 mục, không ghi token hay dữ liệu API vào SQLite. Dữ liệu cục bộ của người dùng vẫn giữ ở SQLite.

Giao diện báo tuổi dữ liệu kể từ lúc nhận, trạng thái stale nếu >=15s. Không đo được độ trễ từ sự kiện gốc của nền tảng nếu không có timestamp phù hợp. Khoảng 10s không phải bảo đảm SLA 15s; mạng chậm, quota, cache phía server, tab bị ẩn hoặc lỗi kết nối có thể làm vượt ngưỡng. Không có push/WebSub, OAuth Google, Spotify writes, full pagination, native playback, YouTube Music catalog API, account recommendations hay tự động cập nhật engine.

## Tài liệu chính thức
- https://developers.google.com/youtube/data/determine_quota_cost
- https://developers.google.com/youtube/data/guides/push_notifications
- https://developer.spotify.com/documentation/web-api/concepts/rate-limits
- https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
- https://developer.spotify.com/documentation/web-api/concepts/redirect_uri
- https://developers.google.com/youtube/terms/developer-policies-guide
- https://developer.spotify.com/policy

Trình phát nhúng chính thức không can thiệp quảng cáo, DRM, giới hạn độ tuổi hay giới hạn tài khoản. Không cam kết xem/nghe không quảng cáo. Không sử dụng dữ liệu Spotify để trộn stream hoặc thay thế dịch vụ phát nhạc.
