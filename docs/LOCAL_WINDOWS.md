# StreamQuiet 5.0 Preview 3

Đọc [hướng dẫn hiện tại](PREVIEW5_P3_COMPACT_UX.md) và [khắc phục Hub](PREVIEW5_P2_NAVIGATION.md) trước. Mục Spotify và đường dẫn dock cũ trong các phần lịch sử không còn áp dụng.

# StreamQuiet 5.0 Preview 2

Read [the current navigation and recovery guide](PREVIEW5_P2_NAVIGATION.md) first. Spotify setup in older sections is obsolete.

# StreamQuiet 5.0 Preview 1

Start with [Offline & Content Filters](PREVIEW5_OFFLINE_SHIELDS.md) for current commands and acceptance. Older commands below are historical.

# Preview 5 — Windows retest

Follow [native playback and SponsorBlock setup](PREVIEW5_NATIVE.md) first. Existing setup below remains applicable; use a fresh Preview 5 folder.

# StreamQuiet 4.0 Preview 4 — Hướng dẫn chạy, cấu hình và nghiệm thu trên Windows

For Ambient settings and actual Windows performance/ads test see [P3 acceptance](PREVIEW3_AMBIENT.md). See [P2 retest checklist](PREVIEW2_UX_PLAYBACK.md) for new UI, 85% zoom and audio focus.

## 0. Phạm vi và chuẩn bị
Bản này là mã nguồn, chưa phải EXE đã build. Không cần tải Flow/Stream Tube, thuê VPS, Redis hay server GPU để chạy Hub. Video trực tuyến được tìm và phát từ nhà cung cấp; kho offline chỉ giữ media bạn sở hữu hoặc được cấp quyền lưu/phát. Không phải mọi video trực tuyến đều có thể phát trong app, không đảm bảo loại bỏ quảng cáo. Không bỏ qua giới hạn độ tuổi, DRM, quyền tài khoản hoặc cảnh báo hệ thống.

1. Cài Node.js LTS 22 trở lên và Python 3.12 x64 (có launcher `py`), từ trang chính thức: https://nodejs.org/ và https://www.python.org/downloads/.
2. Giải nén ZIP vào thư mục mới, ví dụ `C:\StreamQuiet4`. Không chép đè source cũ. Mở PowerShell hoặc terminal VS Code tại thư mục chứa `package.json`.
3. Đóng mọi phiên StreamQuiet, kể cả Hub cũ. Nếu từng dùng Preview 9/10, sao lưu dữ liệu theo mục 6 trước. Dữ liệu mặc định `%LOCALAPPDATA%\StreamQuiet`; giữ nguyên `SQ_DATA_DIR` và các ổ đã đăng ký nếu muốn dùng thư viện cũ. Không chạy nhiều launcher cùng lúc.

```powershell
Set-Location C:\StreamQuiet4 # chỉnh theo thư mục giải nén thực tế
node --version
npm.cmd --version
py -3 --version
Get-Content package.json
py -3 -m unittest discover -s tests -p 'test_*.py'
node --test desktop/*.test.cjs
```
Kỳ vọng 112 Python tests (có thể skip 1 bài nếu chưa cài FFmpeg) và 35 Node tests trên bộ source này. Nếu lỗi, dừng và xem traceback. Không coi tổng số test là nghiệm thu thực tế.

## 1. Chạy app desktop
```powershell
npm.cmd install --no-audit --no-fund
npm.cmd start
```
Hoặc `START_DESKTOP.cmd`. Internet cần cho npm và dịch vụ trực tuyến. Đợi Hub chuyển sang trạng thái sẵn sàng. Nếu npm báo phiên bản package không tìm thấy, kiểm tra registry, proxy và kết nối; không tự hạ xuống Electron đã hết hỗ trợ. Nếu Hub lỗi, dùng nút Thử lại Hub; kiểm tra `py -3 -m streamquiet.server --no-open` sau khi đóng app, Ctrl+C để dừng. Không công khai URL session in ở terminal (chứa token truy cập localhost).

Tab YouTube, YT Music, Spotify sử dụng website chính thức trong cửa sổ riêng của app. Thanh tìm kiếm desktop nhận từ khóa hoặc URL HTTPS thuộc các nền tảng trên, tự chọn đúng tab theo URL. Nếu nhà cung cấp từ chối trình duyệt nhúng, dùng nút mở trình duyệt chính thức. Không giả mạo client hay bỏ qua bảo vệ đăng nhập. Spotify cần quyền tài khoản/khả năng DRM được hỗ trợ trên máy; không đảm bảo Electron phát được mọi nội dung.

## 2. Tìm kiếm không cần API key
- Tab YouTube: gõ từ khóa tại thanh trên cùng; chọn kết quả video ngay từ website. Thử một từ khóa video cũ, một từ khóa video gần đây, một kênh và một playlist.
- Tab YT Music: gõ tên bài hát/nghệ sĩ/album. Đây là catalog trực tuyến của YouTube Music, không phải kho nhạc tự xây dựng.
- Tab Spotify: gõ tên bài hát hoặc nghệ sĩ. Tùy tài khoản và khả năng phát của web player.
- Hub: thanh tìm kiếm desktop luôn hoạt động, chọn YouTube, YT Music hoặc Spotify rồi tìm ngay trong tab. Thanh tìm kiếm Hub có mục Kho cục bộ riêng. Bộ lọc API nâng cao vẫn ở Kho lưu trữ.
- Dán URL video vào thanh desktop để mở nền tảng; trong Hub > Kho lưu trữ > Nhập liên kết để lưu vào thư viện, đối chiếu file đã được cấp quyền trong kho và phát từ kho nếu có. Bulk Import tối đa 500 link. Nhập link không tự tải bản sao video từ dịch vụ.

## 3. Bật tìm kiếm nâng cao bằng YouTube Data API
1. Truy cập https://console.cloud.google.com/ bằng tài khoản có quyền phù hợp; tạo/chọn project, bật YouTube Data API v3, tạo API key riêng. Giới hạn key chỉ cho API này và theo dõi quota. Không chia sẻ key hoặc đưa vào GitHub.
2. Trong chính PowerShell dùng để chạy app:
```powershell
$env:SQ_YOUTUBE_API_KEY = 'THAY_BANG_KEY_CUA_BAN'
npm.cmd start
```
3. Hub > Live Data: kiểm tra YouTube API đã cấu hình; Hub > Kho lưu trữ: nhập từ khóa và chọn YouTube, bộ lọc liên quan/mới nhất/lượt xem/đánh giá, thời lượng, livestream hoặc mốc ngày đăng. Ngày bắt đầu/kết thúc theo UTC, ngày kết thúc là biên trước ngày đó. Bấm Tìm tất cả, sau đó Trang kết quả tiếp theo. Kết quả từ API độc lập với danh sách file trên ổ. Bộ lọc thời lượng ngắn không tương đương chính xác Shorts.
4. Thử khoảng năm cũ (2005–2015) và một khoảng gần đây. So với website chính thức; không yêu cầu thứ hạng giống hệt. Tìm kiếm bị giới hạn bởi indexing, quyền, quota và SafeSearch. Khi lỗi/quota, dùng đường dẫn chính thức chứ không tạo key/tài khoản để né giới hạn.
5. API key được đọc từ môi trường, dữ liệu provider cache RAM. Xóa biến sau khi đóng app bằng `Remove-Item Env:SQ_YOUTUBE_API_KEY -ErrorAction SilentlyContinue`.

## 4. Spotify OAuth (tùy chọn)
Tab Spotify không cần Client ID riêng để mở website. Module Live Data cần app developer được Spotify cấp quyền. Xem https://developer.spotify.com/documentation/web-api/concepts/redirect_uri và https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow. Tạo app chỉ nếu đủ điều kiện của Spotify, đăng ký redirect URI chính xác `http://127.0.0.1:8765/oauth/spotify`.
```powershell
$env:SQ_HUB_PORT = '8765'
$env:SQ_SPOTIFY_CLIENT_ID = 'THAY_BANG_CLIENT_ID'
npm.cmd start
```
Hub > Live Data > Kết nối Spotify, xác thực trên trang chính thức và quay lại Hub. Nếu cổng 8765 bận, kiểm tra `Get-NetTCPConnection -LocalPort 8765 -ErrorAction SilentlyContinue`; chọn cổng trống khác và sửa redirect URI khớp. Không tắt firewall, không mở port public. Hub chỉ bind 127.0.0.1. Token chỉ nằm trong RAM, đóng Hub sẽ phải kết nối lại. Cần quyền đọc thích hợp, điều kiện Spotify developer và tài khoản; không yêu cầu client secret.

## 5. Kiểm tra đồng bộ
Hub > Live Data > Theo dõi video hoặc Watchlist (1–50 ID). Lấy dữ liệu và theo dõi thời điểm nhận, thời gian request, tuổi dữ liệu. Spotify chọn Đang phát sau khi kết nối thành công. Chu kỳ mục tiêu 10s khi Live Data đang mở; dữ liệu >=15s bị đánh dấu cũ. Đổi bài trong player chính thức và ghi lại thời gian thay đổi/được Hub nhìn thấy. Chỉ tính E2E khi có mốc sự kiện gốc quan sát được; tuổi cache không phải E2E. Thử 20 lần, ghi p50/p95/max và lỗi, thử khi mất mạng, reconnect, HTTP 429 (không cố gây quá tải). Không tuyên bố đạt <15s nếu chưa có đo thực tế; không polling toàn bộ catalog.

## 6. Kho media theo phần cứng và an toàn dữ liệu
Hub > Kho lưu trữ > Quản lý lưu trữ trên thiết bị: chọn thư mục trống riêng như `D:\StreamQuietMedia` (nếu có ổ D). Thêm thư mục trên ổ khác nếu muốn; app giữ phần dung lượng dự phòng và chọn vị trí có đủ chỗ. NAS phải được gắn hợp lệ trước. Thêm file MP4/WebM/WAV/MP3 do bạn sở hữu hoặc có quyền lưu; tùy chọn liên kết nguồn. Thử phát, thêm bản trùng, chuyển file sang ổ khác, ngắt ổ ngoài sau khi dừng phát rồi kết nối lại. Không sử dụng ổ máy người khác. Không tự xóa hoặc di chuyển file bằng Explorer trong khi app hoạt động.

Đóng app trước khi dùng CLI. Đích backup phải mới, có đủ dung lượng, tất cả volume online:
```powershell
$data = if ($env:SQ_DATA_DIR) { $env:SQ_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'StreamQuiet' }
py -3 -m streamquiet.storage_admin --data $data list
py -3 -m streamquiet.backup create $data 'E:\SQ-Backup-11'
py -3 -m streamquiet.backup verify 'E:\SQ-Backup-11'
py -3 -m streamquiet.backup restore 'E:\SQ-Backup-11' 'D:\SQ-Restored-11'
```
Điều chỉnh đường dẫn theo ổ thật. Restore tạo thư mục mới, không ghi đè thư viện cũ. Để thử bản restore, đặt `$env:SQ_DATA_DIR = 'D:\SQ-Restored-11'` trước khi chạy. Sau thử nghiệm, trở lại biến ban đầu. Không lưu backup lên cùng ổ duy nhất nếu muốn bảo vệ khỏi hỏng ổ. Chi tiết reattach và chuyển hàng loạt: `docs/PREVIEW9_STORAGE.md`.

## 7. Build EXE độc lập
Đóng app. Chạy `BUILD_APP.cmd` từ Explorer hoặc `powershell -NoProfile -File .\scripts\BUILD_DESKTOP_WINDOWS.ps1` trong thư mục source. Không thay đổi chính sách an ninh hệ thống để chạy script. Script tạo venv, cài PyInstaller, chạy kiểm thử, npm install, đóng gói backend và Electron. Nếu lần build trước để lại artifact cùng version, chuyển chúng sang thư mục lưu riêng trước khi chạy lại.

Kỳ vọng trong `release/` sau khi build thành công:
- StreamQuiet-4.0.0-preview.2-Setup-x64.exe
- StreamQuiet-4.0.0-preview.2-Portable-x64.exe
- SHA256SUMS.txt

```powershell
Get-ChildItem .\release\*.exe | Get-FileHash -Algorithm SHA256
Get-ChildItem .\release\*.exe | Get-AuthenticodeSignature | Select-Object Path, Status
```
So sánh SHA-256. Hash không phải chữ ký; các EXE chưa ký không phải sản phẩm production. Không bỏ qua cảnh báo bảo mật. Cần chứng chỉ ký mã hợp lệ và quy trình phát hành đáng tin cậy trước khi phân phối. Bản đã build đúng sẽ bundle Python/Electron; người dùng cuối không cần cài runtime riêng. Kiểm thử trên Windows sạch với tài khoản phù hợp. GitHub Actions workflow có sẵn là phương án build từ repo, chưa chạy xác minh; không commit dữ liệu riêng/API key.

## 8. Checklist nghiệm thu thực tế (ghi PASS/FAIL/NOT RUN)
| Test | Tiêu chí | Kết quả máy người dùng |
|---|---|---|
| Desktop | App mở riêng, Hub ready, chuyển tab, đóng không còn backend | NOT RUN |
| Search | Video cũ/mới, nhiều trang kết quả, tìm album trong YT Music | NOT RUN |
| Import | Link mới được lưu, link đã gắn media phát từ kho, 500 link báo kết quả | NOT RUN |
| Online | Phát công khai, phụ đề, tua, fullscreen, Shorts, live, playlist trong website chính thức | NOT RUN |
| Account | Đăng nhập hợp lệ, không bypass chặn nhúng hoặc giới hạn | NOT RUN |
| Local | MP4/WAV/MP3, codec, EQ, LRC, VTT, resume, queue | NOT RUN |
| Storage | HDD/SSD/USB/NAS, gần đầy, disconnect, chuyển kho, restore | NOT RUN |
| Sync | 20 lần đo E2E có mốc thật, báo p95 và max, stale khi offline | NOT RUN |
| Packaging | Installer và portable chạy trên Windows sạch, checksum/chữ ký | NOT RUN |
| Security | Localhost only, quyền truy cập, dependencies, update signing | NOT RUN |

Cần phát triển thêm code, không chỉ cấu hình: crossfade/gapless, native libmpv, deep recommendation, đồng bộ P2P có mã hóa/conflict resolution, WebSub push server, auto-update ký số/rollback, thêm các chức năng upstream phù hợp, kiểm thử hiệu năng kho lớn. Chưa có các module hoàn chỉnh này; không thể đánh dấu đạt chỉ bằng các bước local. Website/tab chính thức không đồng nghĩa full feature parity hoặc không quảng cáo. Nguồn tham khảo: https://developers.google.com/youtube/data/reference/rest/v3/search/list và https://developers.google.com/youtube/terms/developer-policies.

## 9. Nghiệm thu Provider Workspace và tài khoản (P12)
- Xóa biến API khỏi phiên PowerShell nếu muốn thử chế độ không API: `Remove-Item Env:SQ_YOUTUBE_API_KEY -ErrorAction SilentlyContinue`. Chạy app, chọn Hub, chọn lần lượt ba nền tảng tại thanh tìm kiếm ngoài cùng và tìm một từ khóa. Kiểm tra kết quả xuất hiện trong cửa sổ StreamQuiet, không phải trình duyệt riêng. Dán URL hợp lệ và kiểm tra đúng tab.
- Trong Hub, chọn Kho cục bộ và tìm file đã nhập. Bấm Phát từ thư viện: nếu có file được phép lưu thì mở local player; nếu không, mở tab chính thức.
- Tài khoản: YouTube/YT Music dùng cùng partition, Spotify riêng. Dùng chức năng đăng nhập của nhà cung cấp trong tab nếu hỗ trợ. Nếu nhà cung cấp mở trình duyệt hệ thống, hoàn tất tại đó; phiên trình duyệt không tự liên kết với webview. Không sao chép cookie, không thay user agent hoặc tắt bảo vệ để ép đăng nhập. Nếu bị từ chối, dùng nút Mở web.
- Mục Tài khoản trên shell cung cấp giải thích và liên kết quản lý tài khoản chính thức. Không phải nút xác thực OAuth mới. Spotify OAuth đọc dữ liệu trong Hub vẫn độc lập với phiên phát.
- Premium: kiểm tra gói đang hoạt động trên trang chính thức, sau đó thử phát nội dung thông thường trong phiên được dịch vụ chấp nhận. Nếu đăng nhập nhúng hoặc DRM không được hỗ trợ, đánh FAIL/NOT RUN và dùng trình duyệt được hỗ trợ. Không đảm bảo gói miễn phí không quảng cáo.
- Kiểm tra việc đăng xuất và chuyển tài khoản ngay trong dịch vụ. Phiên web được giữ theo partition thiết bị, chưa cô lập theo profile Hub. Không dùng chung thiết bị với người khác nếu cần tách riêng tài khoản.

## Preview 15: quản lý phiên
Trong tab dịch vụ chọn Tài khoản → Xóa phiên trên thiết bị → xác nhận. YouTube và Music dùng chung partition; Spotify riêng. Kiểm tra trên tài khoản thử nghiệm rằng chỉ phiên website trong app được xóa, kho và profile Hub không mất; gói về chưa rõ và bộ lọc tắt. Phiên OAuth của Hub là riêng biệt, ngắt kết nối tại Live Data khi cần. Không xuất/import cookie.


## 9. Discovery, media và kho mới (4.0 Preview 2)
- Hub → Trang chủ → Khám phá & tìm kiếm: tìm toàn văn thư viện và kho, có phân trang. Lịch sử từ khóa cục bộ theo profile, chỉ ghi khi bật lịch sử. Đối chiếu bản nhạc đã lưu chỉ đưa ứng viên, không tự thay nguồn. Tìm kiếm chính trực tuyến qua tab YouTube, Music, Spotify vẫn không cần API key.
- Video mới từ kênh theo dõi: nhập tối đa 5 Channel ID công khai dạng UC + 22 ký tự, bật cập nhật. 60s khi Home đang hiện; tắt hoặc chuyển trang sẽ ngừng gửi request mới. Đây không phải feed realtime toàn catalog. Khi API không có/hết quota, dùng tab Đăng ký hoặc Trang chủ. Hạn mức phiên riêng search 90 và API thường 8000, reset theo ngày Pacific. Không phải quota thực còn lại trên Google; restart app không làm tăng quota từ nhà cung cấp.
- Để thêm FFmpeg/mpv, tải bản chính thức/được dẫn từ https://ffmpeg.org/download.html và https://mpv.io/installation/; kiểm tra nguồn và checksum nếu có. Cấu hình đường dẫn đúng trên PowerShell, sau đó khởi chạy app:
```powershell
$env:SQ_FFMPEG_EXE = 'C:\Tools\ffmpeg\bin\ffmpeg.exe'
$env:SQ_MPV_EXE = 'C:\Tools\mpv\mpv.exe'
& $env:SQ_FFMPEG_EXE -version
& $env:SQ_MPV_EXE --version
npm.cmd start
```
- Kho → chọn file audio có quyền lưu → Phát từ kho → Bật Equalizer → Đo & cân bằng âm lượng. FFmpeg đo LUFS và true peak, tính gain mục tiêu -16 LUFS với giới hạn peak -1.5 dBTP và gain -30 đến +12 dB. Không sửa file gốc. EQ trở về phẳng khi áp dụng normalization; chỉnh EQ đặt lại gain. Phép đo dài hơn 90s sẽ dừng. Kiểm tra im lặng, bài có peak lớn, và file dài. Không tuyên bố chuẩn loudness mọi thể loại.
- Mở mpv (tùy chọn) sẽ mở cửa sổ mpv riêng cho file trong kho, yêu cầu hardware decode auto-safe. Kiểm tra Windows Task Manager → GPU → Video Decode và mpv logs; yêu cầu GPU không đồng nghĩa GPU đang chạy. Không phải libmpv nhúng vào cửa sổ StreamQuiet. Không truyền URL/token nhà cung cấp cho mpv.
- Phân đoạn: dùng JSON dạng `[{"start":12.0,"end":18.0}]` (giây) hoặc phụ đề SRT/VTT do bạn có quyền sử dụng. Gợi ý theo từ khóa tài trợ chỉ là các cue được đánh dấu, chưa phải AI phân tích hình/tiếng hay ranh giới cả đoạn. Xem lại thời điểm rồi mới Bật bỏ qua phân đoạn. Chức năng này chỉ tác động lên media cục bộ.
- Cài đặt → Chuyển thư viện có mã hóa: đặt mật khẩu riêng dài ít nhất 12 ký tự, xuất file, chuyển sang máy kia rồi nhập cùng mật khẩu. Dùng AES-256-GCM, PBKDF2-SHA256 600.000 vòng và salt/IV ngẫu nhiên; tối đa 4 MiB plaintext. Không lưu mật khẩu, không có khả năng phục hồi nếu quên. Chỉ chuyển danh sách liên kết/watchlist, không token, cookie, lịch sử, media hoặc dữ liệu đường dẫn ổ. Không phải sync P2P tự động.
- Backup tăng dần (đóng app):
```powershell
py -3 -m streamquiet.backup create $data 'E:\SQ-Backup-4-A'
py -3 -m streamquiet.backup create $data 'E:\SQ-Backup-4-B' --base 'E:\SQ-Backup-4-A'
py -3 -m streamquiet.backup verify 'E:\SQ-Backup-4-B'
py -3 -m streamquiet.backup restore 'E:\SQ-Backup-4-B' 'D:\SQ-Restore-Test'
```
Mỗi snapshot chứa DB riêng; media không đổi được hardlink trên filesystem hỗ trợ, nếu không sẽ copy. Không sửa nội dung backup tại chỗ: hardlink chia sẻ cùng object; hỏng bit có thể ảnh hưởng cả hai bản. Cần thêm một bản backup ở thiết bị khác; SHA-256 không thay cho redundancy. Chưa đo thời gian hoặc dung lượng kho TB thực tế.

## 10. Ký bản phát hành và nghiệm thu
Windows: cần chứng chỉ ký mã hợp lệ và quy trình quản lý private key. Cấu hình `CSC_LINK` / `CSC_KEY_PASSWORD` theo tài liệu electron-builder bằng secret phù hợp (không commit). Với `$env:SQ_REQUIRE_SIGNED='1'`, script yêu cầu ký và xác minh Authenticode cả installer lẫn portable. Đây là cấu hình chưa chạy trên Windows. Nếu thất bại, không phân phối các file tạo ra. Dùng `node desktop/verify-update.cjs manifest.json manifest.sig maintainer-public.pem release` để xác minh manifest Ed25519 đã được người duy trì ký, artifact hash và kích thước. Signature phải là 64 byte raw; trust public key từ kênh độc lập. Không có key/signature thực tế được cung cấp trong gói. Đây chỉ là primitive offline, chưa có download, rollback prevention hay tự cập nhật.

Bắt buộc kiểm thử thật (mỗi mục ghi PASS/FAIL/BLOCKED, không lấy kết quả mock thay thế): YouTube/YTM/Spotify: tìm video cũ, video mới, tìm album và nghệ sĩ; gợi ý trang chủ, playlist, history; đăng nhập chính thức, free/premium tự khai báo và quyền tài khoản thật; video live, Shorts, podcast; ad events không suy ra từ số request bị chặn; codec/DRM; chuyển dock; FTS dữ liệu lớn; native GPU; kho USB/NAS; restore; installer signed và clean Windows. Đo 20 lần sự kiện mới theo nguồn thực và p50/p95/max; chưa có cam kết SLA <15s. Không giả mạo Premium, không lách quota, không copy token hoặc cookie.
