# Ma trận parity — 3.0 Preview 1

Nguồn tham khảo công khai: https://puretube.app/en (chọn PureTube iOS/web vì có nhiều sản phẩm trùng tên), https://github.com/Flow-Tube/Flow-Desktop, https://github.com/Avaneesh-Inamdar/Stream-Tube-Desktop. Không nhập source mới từ upstream vào bản 3.0; giữ nguyên source StreamQuiet Beta 1, viết thêm live.py, UI và tests. ZIP legacy có source extension cũ của StreamQuiet, không phải source upstream.

| Nhóm | Trạng thái |
|---|---|
| YouTube × Apple UI, sidebar, themes | Kế thừa Beta 1; có trang Live Data mới, chưa kiểm tra browser trực tiếp |
| Search YouTube/Spotify | Adapter chính thức mới; mock verified, API thật pending |
| Popular / uploads / comments / video statistics | Adapter mới, chỉ trang đầu, không phải feed tài khoản |
| Spotify now playing, saved, recent, playlists | Adapter đọc mới, OAuth PKCE mock verified |
| YouTube Music | Mở link/trình phát chính thức; không có catalog riêng |
| Local media, queue, playlists, profiles, backup, history | Kế thừa Beta 1 |
| PiP, speed, fullscreen | Local media / phụ thuộc trình duyệt và embed |
| Engine launcher | Kế thừa; hai app upstream chạy riêng |
| Push notifications, account subscriptions, account history, mutations | Chưa có |
| Shorts feed, personalized recommendations, live chat, channel pages | Chưa parity; link lưu và video search không tương đương |
| Dedicated music player, lyrics, crossfade, EQ, album/artist, multi-device | Chưa parity |
| Cast, native libmpv, GPU, chapters, subtitles manager, download manager | Chưa tích hợp |
| SponsorBlock, DeArrow, RYD, FlowNeuro | Chưa tự triển khai; nếu đã cài upstream thì có ở app riêng |
| Multi-site browser PureTube | Chưa có browser tổng quát |
| Ad-free streaming | Không chứng nhận; embed chính thức có thể quảng cáo |
| Signed updater, installer, Windows E2E, compliance review | Chưa đạt |

Acceptance: không gọi là full hoặc production cho đến khi các nhóm phù hợp được triển khai và kiểm thử; các tính năng không được nền tảng/API hỗ trợ phải ghi rõ là ngoài phạm vi. Không đánh đồng feature parity với sao chép source hoặc truy cập nội dung bị hạn chế.
