# Nghiệm thu Preview 3 trên Windows

## Reference UI
Video 7.97 giây: Dashboard V18 với dock tối dạng viên thuốc ở cạnh trái, nền trắng/tím nhạt, các card dashboard và tab/pill. Không lấy nguyên hình ảnh hay source từ video. Toolbar mới dùng pastel, pill tab, dock và shortcut. Hub có CSS dock nổi và các thẻ bo góc. Website dịch vụ giữ giao diện gốc; không claim redesign toàn bộ website.

## Ad filtering
- Mở YouTube, xác nhận nút Lọc quảng cáo: Bật. Mở một video bình thường; kiểm tra tải và phát, tua, chất lượng, phụ đề, fullscreen. Ghi số request lọc và quảng cáo thực tế riêng.
- Tắt bộ lọc, tải lại trang, kiểm tra phát. Bật lại, thử lại; đóng app, mở lại và kiểm tra thiết lập được lưu. Nếu phát lỗi, tắt lọc.
- Chuyển YouTube Music: cấu hình lọc phải cùng YouTube; chuyển Spotify: cấu hình riêng. Không suy ra đã chặn quảng cáo nếu bộ đếm tăng.
- Không đánh dấu PASS chặn toàn bộ nếu vẫn có pre-roll/mid-roll/audio ad. Bộ lọc không xử lý quảng cáo cùng luồng. Không can thiệp DRM, quyền thuê bao hoặc xác minh tuổi.

## Parity & sync
- Kiểm tra Home, search, Shorts, subscriptions, explore, history, playlists, watch later, liked, channel, community, notifications, comments, livestream/chat, caption, PiP, cast, account/region. Kiểm tra riêng tính năng phụ thuộc tài khoản hợp lệ. Nếu không hoạt động trong Electron: ghi FAIL/UNSUPPORTED, dùng trình duyệt chính thức nếu phù hợp.
- Music: home/explore/library/liked, album/artist, search, lyrics, queue, radio/shuffle/repeat, playback. Spotify: home/search/collection và playback.
- Hub: cấu hình API theo LIVE_SYNC.md; so sánh thời điểm nguồn và thời điểm UI khi có timestamp. Không coi 10s polling hay tuổi cache <15s là chứng minh độ trễ đầu cuối. Ghi P50/P95/max và số mẫu; khi không có timestamp nguồn, ghi UNMEASURABLE.
- Không auto-refresh website khi phát. Quota/backoff được ưu tiên hơn tốc độ. Không bảo đảm 100% parity; không có automatic upstream feature replication.
