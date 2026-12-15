# StreamQuiet 6.0 P1 — Brave Runtime Hybrid

## Kiến trúc
- `desktop/brave-runtime.cjs`: dò executable Brave Stable hoặc đường dẫn tuyệt đối `SQ_BRAVE_EXE`. Chỉ mở URL HTTPS hợp lệ thuộc YouTube/YT Music; `--app=<url>` và `--user-data-dir=<Electron userData>/brave-runtime-profile`. Không mở cổng debug, không dùng shell, không đọc/copy cookies, không tắt sandbox hay Shields. Dùng Brave thật đã cài trên máy, không bundle Chromium hay Brave.
- `desktop/main.cjs`: route dock, URL từ Hub, tìm kiếm và provider link sang Brave mặc định. Nếu thiếu Brave, thông báo lỗi; không tự downgrade. Electron là lựa chọn riêng trong Cài đặt; engine chỉ khởi tạo ở chế độ đó. Ghostery tùy chọn khi cài, kiểm tra bằng `npm run test:filters` nếu dùng fallback.
- `online-runtime.json` lưu mode và cờ handoff chưa xác nhận. Khi yêu cầu mở Brave, app tắt tiếng các WebContents, yêu cầu dừng local mpv và gửi focus=false cho Hub. Không coi sự kiện spawn/exit là bằng chứng cửa sổ đã mở/đóng. User phải dừng tất cả media hoặc đóng cửa sổ Brave rồi xác nhận trước khi trả focus. Nếu người dùng xác nhận sai hoặc có browser ngoài app đang phát, không đảm bảo exclusive audio. Không tự kill Brave (tránh ảnh hưởng profile/công việc khác). Không tự phát lại local media khi trả focus.
- `hub-preload.cjs`, `streamquiet/web/app.js`: bridge giới hạn, kiểm tra session Hub trong main. Nút runtime nhỏ trên toolbar, và mục Cài đặt. Giữ CSS/motion cũ, thêm quy tắc layout nút. Giữ database và app ID cũ. Không chuyển dữ liệu Brave/Electron qua nhau.

## Windows: lần đầu
Cài Brave từ https://brave.com/download/. `npm.cmd install --no-audit --no-fund`, `npm.cmd run test:runtime`, `npm.cmd start`. Bấm nút Brave ở Hub → Cấu hình Shields trong Brave. Trong cửa sổ cấu hình Brave của profile riêng, kiểm tra Shields, mức lọc bạn muốn, cập nhật Brave bình thường. Đóng cửa sổ và xác nhận trong Hub. Bấm YouTube hoặc YT Music; App Mode là cửa sổ riêng. Có thể đăng nhập lại trong profile này; cookie Brave cá nhân và Electron không được chuyển sang. Đường dẫn profile chỉ thuộc user, có thể chứa thông tin nhạy cảm, không chia sẻ thư mục này.

## Nghiệm thu bắt buộc (chưa thực hiện ở đây)
1. Kiểm tra phiên bản Brave đang chạy, hệ điều hành, khu vực, cùng mức Shields trên profile riêng và profile đối chiếu. Cùng loại tài khoản, cùng điều kiện mạng. Kiểm tra đăng nhập, tìm kiếm, mở video, chuyển YT/YTM. So sánh cùng tập video bằng cách xen kẽ các phiên; quảng cáo có thể ngẫu nhiên. Không thay đổi tài khoản/khu vực để cải thiện số liệu.
2. Dùng `docs/AD_ACCEPTANCE_TEMPLATE.csv` và điền mỗi lần phát là một hàng. `mode=brave_app` cho cửa sổ do StreamQuiet mở; `mode=brave_reference` cho Brave đối chiếu. `provider=youtube` hoặc `music`; phân biệt free/premium/unknown. Ghi số quảng cáo trước/giữa/sau, lỗi hoặc unknown trung thực; không dùng số request lọc. Đặt session_id riêng cho từng lần và ghi mã cặp thử nghiệm trong notes. Kiểm tra 100 lần mỗi nhóm và mỗi mode, gồm video dài, ngắn, live nếu phù hợp; quan sát hết phần cần kiểm chứng. Sponsor là chỉ số riêng.
3. Chạy `py -3 scripts/ad_acceptance.py docs/AD_ACCEPTANCE_TEMPLATE.csv --output docs/AD_ACCEPTANCE_RESULT.json`. Báo cáo phân nhóm không gộp; gate kiểm tra Wilson 95% lower >= 95%, không có dữ liệu unknown. So sánh các nhóm tương ứng; không diễn giải PASS_SAMPLE_ONLY là bảo đảm trong tương lai hoặc chứng minh tương đương thống kê. Hiện NO_EVIDENCE.
4. Kiểm tra mở Brave khi chưa cài, lỗi executable, hai cửa sổ, đóng và trả quyền phát local, khởi động lại sau khi Brave còn mở, app đóng khi Brave vẫn chạy, no overlap, offline playback và giữ thư viện.
5. Windows runtime, EXE, đăng nhập, GPU/FPS, Shields thật, quảng cáo và điều khiển cửa sổ Brave chưa được nghiệm thu. Không phát hành production trước các bước này.

## Nguồn kỹ thuật
- https://support.brave.app/hc/en-us/articles/360044860011-How-Do-I-Use-Command-Line-Flags-in-Brave
- https://github.com/brave/brave-core/blob/master/chromium_src/chrome/app/resources/manpage.1.in
