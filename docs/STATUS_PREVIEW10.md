# Ma trận nghiệm thu Preview 10

| Module | Trạng thái | Điều kiện còn thiếu |
|---|---|---|
| Desktop shell | Có source, 18 test logic | Chạy Electron/Windows thật |
| UI V18 | Chromium fixture PASS | Giao diện dịch vụ bên thứ ba vẫn chính thức |
| YouTube / YT Music / Spotify | Tab + API một phần | Đăng nhập, phát trực tiếp, chức năng account, parity |
| Import link và bulk | Đã kiểm thử | Không tự tải media dịch vụ |
| Kho multi-drive, migration, backup/restore | Hồi quy PASS | NAS/USB/Windows/TB-scale |
| Playback cục bộ | WAV + tốc độ qua Chromium | Codec matrix, native libmpv, hardware decode |
| Checkpoint | 4 test backend | Kiểm tra resume UI media kho trên Windows |
| EQ | UI control + WebAudio initialization PASS | Đo tín hiệu đầu ra, nhiều codec |
| LRC | UI mốc thời gian PASS | Nguồn lời trực tuyến chưa có |
| WebVTT | Có UI code | Test video thực tế chưa chạy |
| Repeat/shuffle | UI toggles PASS | Test nhiều track thực tế và end-of-queue |
| Crossfade | Chưa triển khai | Chuyển tiếp gapless/crossfade và test |
| Recommendation | Backend PASS | Đề xuất khám phá ngoài thư viện, cá nhân hóa sâu |
| Chuyển thư viện | Merge JSON backend PASS | Sync tự động P2P/Internet, mã hóa và conflict handling |
| Live Data | Hồi quy PASS | SLA đầu cuối 15s, push notifications |
| SponsorBlock / DeArrow / RYD | Chưa tích hợp riêng | Tích hợp hợp lệ + live tests |
| Ad filter | Hồi quy logic PASS | Hiệu quả trực tuyến chưa xác minh |
| Auto Update | Chưa hoàn chỉnh | Signed release, trust root, rollback |
| Windows installer | Script/workflow | Artifact build/test và ký mã |
| Production | NOT READY | Nghiệm thu live, Windows, bảo mật, performance |
