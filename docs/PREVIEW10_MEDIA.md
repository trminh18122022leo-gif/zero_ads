# Preview 10 — Local Media Edition

## Cách nâng cấp
1. Đóng Preview 9, tạo bản sao lưu ngoại tuyến theo PREVIEW9_STORAGE.md. Không đổi thư mục dữ liệu hoặc ổ đã đăng ký.
2. Giải nén Preview 10 ở thư mục source mới; giữ nguyên SQ_DATA_DIR và các thiết lập kho của bản cũ.
3. Chạy START_DESKTOP.cmd. Node.js và Python cần thiết khi chạy source; BUILD_APP.cmd xây dựng installer và portable trên Windows. Chưa có EXE đã nghiệm thu.

## Media cục bộ
- Hub > Media cục bộ hoặc Kho lưu trữ > Phát từ kho. EQ 5 băng tần 60/250/1000/4000/12000 Hz, ±8 dB, bật chủ động; nút EQ phẳng đưa tất cả về 0 dB. Dùng Web Audio API, giảm gain tổng để có headroom; không phải limiter chống clipping tuyệt đối. Không áp dụng vào trình phát nhúng của nhà cung cấp.
- Chọn file LRC UTF-8 có mốc `[mm:ss.xx]` để hiển thị từng dòng theo thời gian phát. File người dùng tự cung cấp, tối đa 1 MB; chưa có tìm kiếm/tải lời trực tuyến. Có trường chọn WebVTT cho video (tối đa 2 MB); chưa kiểm thử phụ đề thực tế.
- Lặp local: tắt/một/tất cả. Lặp một áp dụng media cục bộ; lặp tất cả đưa media kho vào cuối hàng đợi khi kết thúc. Shuffle chọn ngẫu nhiên mục kế tiếp. Không điều khiển sự kiện kết thúc của iframe nhà cung cấp. Chưa có crossfade.
- Với media trong kho, lưu vị trí mỗi khoảng 5 giây khi phát và khi tạm dừng/thay media. Đọc lại checkpoint khi mở. Checkpoint gắn với profile + SHA-256 nên không phụ thuộc vị trí ổ. Gần cuối file sẽ reset vị trí. File mở trực tiếp không được lưu checkpoint. Tắt đột ngột có thể mất vài giây tiến độ. Không bảo đảm ghi khi hệ điều hành kết thúc tiến trình.

## Recommendation
Trang chủ > Dành cho bạn. Xếp hạng tối đa 12 mục đã lưu theo lịch sử mở, nền tảng và yêu thích; UI hiện tối đa 4 mục. Không gửi lịch sử ra ngoài, không gọi AI hoặc lập chỉ mục toàn bộ YouTube. Tắt ghi lịch sử sẽ tắt phần đề xuất.

## Chuyển thư viện giữa thiết bị
Cài đặt > Chuyển thư viện giữa thiết bị. Xuất JSON ở máy A, chuyển file qua kênh do người dùng chọn, nhập vào hồ sơ đích trên máy B. Hợp nhất các link và bộ sưu tập, giữ mục đã có, hợp nhất watchlist tối đa 50 ID. Toàn bộ lô được kiểm tra trước transaction; dữ liệu sai hoặc vượt giới hạn sẽ không nhập. Không mang theo mật khẩu/token, lịch sử, checkpoint, đường dẫn ổ hay nội dung media. Đây không phải đồng bộ tự động P2P, không có mã hóa gói JSON; chỉ chia sẻ với thiết bị tin cậy. Với media, sử dụng backup/restore của Preview 9.

## Những giới hạn giữ nguyên
Import link nếu thiếu media chỉ lưu tham chiếu và phát nguồn chính thức, có thể có quảng cáo. Chỉ lưu file do người dùng sở hữu hoặc được cấp quyền. Không có kho tập trung bắt buộc. Tính năng online phụ thuộc API/quyền tài khoản; chưa có SLA 15 giây đầu cuối. Không cam kết full feature parity hoặc thay thế toàn bộ YouTube/Spotify.
