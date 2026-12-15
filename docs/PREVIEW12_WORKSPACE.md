# Preview 12 — Provider Workspace

## Thay đổi thực tế
- Thanh Apple/V18 chung 104px, tab dịch vụ độc lập, tìm kiếm toàn cục từ Hub và các tab. Chọn dịch vụ hoặc dán URL HTTPS hợp lệ để tự điều hướng đúng tab. Luồng tìm kiếm desktop không cần backend hoặc API key. Trang kết quả và player thuộc website chính thức trong WebContentsView; không sao chép layout bằng HTML giả, không chèn CSS/JS vào website.
- Hub có lựa chọn Kho cục bộ. Từ khóa các dịch vụ mở trang chính thức; link nhập từ Hub vẫn đối chiếu kho trước. Phát nội dung chưa có bản lưu sẽ chuyển đến tab dịch vụ trong Electron. Hub chạy trình duyệt standalone giữ chế độ nhúng cũ.
- Mục Tài khoản giải thích quyền Premium và mở trang quản lý chính thức. Giữ partition Google chung cho YouTube và Music, Spotify tách biệt. Không thu mật khẩu, chuyển cookie, giả mạo client hoặc bỏ qua bảo vệ tuổi/DRM. Google OAuth phải đi qua trình duyệt hệ thống, không tự chuyển phiên về Electron. Spotify OAuth PKCE cũ chỉ đọc API, không cấp quyền phát. Phiên web không tách theo profile Hub.
- Giữ Import Link/bulk, multi-drive, local media, EQ/LRC, backup và bộ lọc API nâng cao. Không mở rộng bộ lọc quảng cáo. Không lưu tự động media từ provider nếu không có quyền.

## Giới hạn
Chưa thử Electron thực tế, đăng nhập, DRM hoặc quyền Premium thật. Không cam kết mọi video hoặc nội dung không quảng cáo. Website có thể từ chối trình duyệt nhúng, lúc đó dùng trình duyệt hệ thống. Không có native clone tùy biến từng phần website. API nâng cao vẫn chịu quota; ngân sách phiên bảo thủ từ P11 giữ nguyên. Chưa hoàn thiện native libmpv, crossfade/gapless, đồng bộ P2P, signed updater/rollback, Windows EXE và production. Screenshot 13 là thanh công cụ thực render bằng Chromium với IPC giả lập, không phải ảnh website trực tuyến. Các ảnh 01–12 là lịch sử trước P12.
