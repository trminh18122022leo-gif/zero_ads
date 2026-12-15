# 6.0 Preview 2 — phạm vi thực hiện

P2 được phát triển trực tiếp từ ZIP 6.0 P1 do người dùng cung cấp. Giữ các module Hub, offline media/storage, giao diện, audio focus, playlist, EQ và backend hiện có. Không chuyển sang một trình duyệt ngoài. Các báo cáo P1/P5 trong docs là lịch sử, không phải trạng thái P2.

| Hạng mục | Thay đổi P2 | Giới hạn |
|---|---|---|
| YouTube / YT Music | Gỡ launcher Brave, migration cấu hình P1, view riêng; Hub bridge kiểm tra URL và origin | Website thực chưa chạy được trong môi trường test |
| Search / Discovery | Giữ API + local catalog, thêm đường điều hướng trực tiếp trong app không cần key | Không có feed/cards online native không-key; kết quả API cần key |
| Ghostery | Dependency bắt buộc; matcher preflight | Chưa cài được npm ở môi trường giao |
| Brave Rust | Pin addon 0.13.5 (phiên bản npm được tìm thấy), sửa FilterSet.addFilters nhận mảng; matcher self-test; Ghostery fallback | Chưa xác nhận native ABI/Windows, không phải đầy đủ Brave Shields |
| Network | Thêm quick-fixes list; cache last-good; giữ exception và protected media/auth; redirect có kiểm soát | Không xử lý mọi conditional/redirect/media ad rule; không chặn toàn bộ googlevideo để tránh vỡ playback |
| Cosmetic | Mở rộng YT Music; làm mới theo navigation/revision | CSS hide-only và selector giới hạn |
| Procedural | Literal :has-text với danh sách ad-container rõ ràng; exception domain; observer debounce; tắt/dọn khi không active | Không hỗ trợ arbitrary regex hoặc toàn bộ uBO extended syntax |
| Scriptlet | Bộ điều khiển JS cố định, isolated world; hỗ trợ subset local `##+js(sq-hide-sponsored, selector, text)` | Không nạp hoặc chạy arbitrary scriptlet từ danh sách online, không phải Brave/adblock-resources đầy đủ, không document-start main-world |
| Resource replacement | Catalog cục bộ JS no-op, text, JSON, GIF; SHA256; kiểm MIME/byte/request type; Electron callback redirectURL | API Ghostery thật chưa test; catalog giới hạn |
| SponsorBlock | Giữ lookup bounded/cache/segment verification; retry lỗi sau cooldown khi apply lại | Mạng thực chưa test, chỉ xử lý sponsor segments |
| Ambient | Giữ adaptive profile và hoạt động tab hiện tại | GPU/FPS Windows thực chưa benchmark |
| Native | Tìm mpv/yt-dlp/FFmpeg từ thư mục gói trước PATH, có manifest staging | Không có binaries giao kèm, mpv vẫn cửa sổ riêng; không có libmpv embed hoặc DRM |
| Account | Cửa sổ Google chính thức do app quản lý, cùng persistent partition, allowlist origin, reset session | Google có thể chặn embedded login; không bypass, không cookie import, chưa tự nhận Premium hoặc sync API độc lập |
| Installer / production | Gói backend/runtime, native addon unpack, media manifest, tùy chọn gates Rust/resources/media/signing | Chưa build exe hoặc ký; chưa có auto-update hoàn chỉnh |

## Kiến trúc

Hub -> IPC hẹp -> main process -> YouTube/YT Music WebContentsView -> shared session -> một onBeforeRequest handler -> matcher Rust nếu self-test đạt, Ghostery dự phòng -> quyết định cancel/redirect/pass. Cosmetic/DOM scriptlet chỉ chạy trên origin được cho phép. Các request main-frame, auth, API quan trọng và media CDN được bảo vệ. Không tắt sandbox, context isolation hoặc web security. Không ghi cookie/mật khẩu vào Hub.

Brave Rust JS bindings tham khảo https://www.npmjs.com/package/adblock-rs và https://raw.githubusercontent.com/DefinitelyTyped/DefinitelyTyped/master/types/adblock-rs/index.d.ts. Resource schema tham khảo https://github.com/ghostery/adblocker/blob/master/packages/adblocker/assets/ublock-origin/resources.json. Electron callback: https://www.electronjs.org/docs/latest/api/web-request. Đây là tích hợp thư viện, không phải copy Brave browser.

## Nghiệm thu trực tuyến trên Windows

1. Đóng tất cả cửa sổ phát cũ; mở app, kiểm tra không xuất hiện Brave, mở cả hai provider và tìm kiếm từ Hub. Kiểm tra audio không chồng khi chuyển tab, login nếu Google hỗ trợ, lịch sử/playlist qua website.
2. Chạy `npm.cmd run check:filters`, `node desktop/check-filters.cjs --brave --resources`, `npm.cmd run test:lists`. Nếu dependency/engine thiếu thì báo đúng trạng thái, không kết luận ad-free.
3. Dùng cùng máy/mạng/vùng, chia Free/Unknown/Premium, YouTube/Music, nhiều video ngắn/dài/live/track. So sánh với Brave thật như chuẩn đối chiếu riêng, không phụ thuộc Brave để phát trong app. Ghi mọi phiên thử, kể cả lỗi phát và quảng cáo chưa biết; không đưa cookie, video ID, dữ liệu tài khoản vào báo cáo. Dùng `docs/AD_ACCEPTANCE_TEMPLATE.csv`.
4. `python scripts/ad_acceptance.py <csv> --output docs/AD_ACCEPTANCE_RESULT.json`. Gate dùng tỷ lệ phiên phát hoàn tất không có pre/mid/post ads với cận dưới Wilson 95% >= 0.95 và >=100 phiên mỗi nhóm. Không gộp các nhóm để làm đẹp kết quả. Không cam kết kết quả tương lai.
5. Sau khi build installer, chạy trên máy Windows sạch chưa cài Brave/Chrome, Node/Python; test offline và online, tài nguyên, phục hồi lỗi, ký artifact. Chỉ release production khi có evidence thật.

## Migration

P2 đặt `online-runtime.json` về `mode=embedded,pending=false`. Profile Brave P1 và các kho dữ liệu không bị xóa. App không tự đóng Brave P1; người dùng đóng cửa sổ cũ trước chạy P2. Không tự nhập cookie từ Brave. Hãy sao lưu trước khi cập nhật.
