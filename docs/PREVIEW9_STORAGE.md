# StreamQuiet 3.0 Preview 9 — Device Storage Edition

## Phạm vi
Nâng cấp trực tiếp từ Preview 8. Mô hình local-first, học cách quản lý dữ liệu trên thiết bị của Zalo PC, không khẳng định Zalo dùng P2P hoặc chỉ dùng ổ người dùng. Nguồn tham khảo: https://help.zalo.me/huong-dan/chuyen-muc/zalo-cong-viec/giai-quyet-van-de-day-dung-luong-o-cung-khi-dung-zalo-pc/

- Media do người dùng sở hữu hoặc được cấp quyền lưu/phát được ghi xuống HDD/SSD/ổ ngoài hoặc thư mục NAS đã được hệ điều hành gắn. Không tự quét ổ đĩa, không chia sẻ file với người khác, không tự tải video YouTube/Spotify từ URL. Import Link vẫn mở nguồn phát chính thức nếu không có media được cấp quyền tương ứng. Có thể có quảng cáo ở nguồn chính thức.
- Không bắt buộc VPS/cloud/object storage; Hub vẫn chạy HTTP loopback trên máy. Kho không tự xóa theo TTL. Tính năng cloud đa thiết bị tùy chọn chưa triển khai.
- Hai bảng SQLite `storage_volumes`, `storage_locations` ghi nhận đường dẫn và vị trí theo SHA-256. Một digest chỉ có một vị trí chính, nhiều hồ sơ có thể tham chiếu cùng object mà không nhân bản file.
- Lần đầu mở kho cũ sẽ ghi nhận thư mục gốc và thêm marker nhận dạng riêng. Trước khi chạy bản mới, đóng app cũ, backup và giữ nguyên `SQ_ARCHIVE_DIR` nếu đã đặt ở Preview 8. Không di chuyển kho thủ công trước khi migration. Sau khi đăng ký, đường dẫn được lưu trong database, biến `SQ_ARCHIVE_DIR` không tự chuyển kho cũ.

## Cài đặt
1. Giải nén source, dùng `START_DESKTOP.cmd` (Python 3.10+, Node LTS và Internet để cài dependencies ở máy build). Không chạy đồng thời launcher cũ và mới. Chưa có file EXE đã build. `BUILD_APP.cmd` là quy trình build Windows.
2. Mở Hub > Kho lưu trữ. Mục Quản lý lưu trữ trên thiết bị hiển thị dung lượng của các thư mục đã đăng ký, số byte archive ghi nhận và trạng thái kết nối.
3. Nhập đường dẫn tuyệt đối của **thư mục trống riêng cho StreamQuiet**, ví dụ `D:\StreamQuietMedia`. Nhấn Thêm vị trí lưu trữ. Có thể dùng nhiều vị trí; không chọn gốc ổ đĩa hay thư mục dữ liệu chung. NAS phải gắn và truy cập được bằng quyền hiện tại, chưa kiểm thử trên NAS thật.
4. File mới tự chọn vị trí online có dung lượng an toàn lớn nhất. Không sao chép một object sang mọi ổ; không chia một file qua nhiều ổ. Dung lượng vật lý còn trống được đọc từ OS, các thư mục trên cùng thiết bị được gộp theo `st_dev` (cần kiểm tra nhận dạng trên Windows/NAS thật).
5. Muốn chuyển file đã lưu, chọn ổ đích trên thẻ media rồi nhấn Chuyển file. Kiểm tra SHA-256 của nguồn và bản đích trước khi đổi vị trí trong SQLite; xóa bản cũ chỉ sau khi commit. Nếu không xóa được (ví dụ đang mở file), thông báo bản cũ còn lại. File không tự xóa chỉ vì ít xem.
6. Nếu rút ổ đĩa, kho báo ngoại tuyến; không tự tạo kho khác ở đường dẫn cũ. Khi cắm lại đúng đường dẫn và marker, bấm Làm mới dung lượng. Nếu ký tự ổ đổi, sử dụng lệnh `reattach` dưới đây khi đã đóng app.

## Dung lượng
Mặc định bỏ giới hạn cố định 100 GiB cũ. Dự phòng mỗi ổ: `min(5 GiB, max(1 GiB, 5% dung lượng ổ))`. Dung lượng hiển thị khả dụng = tổng dung lượng có thể ghi của các thiết bị online đã đăng ký, trừ dự phòng và áp dụng giới hạn tổng nếu có. Tổng khả dụng không bảo đảm một file lớn sẽ vừa trên một ổ riêng lẻ. Không tự thu hồi file, không tự mua dung lượng. File tạm phải có chỗ để ghi; lưu trữ trùng được phát hiện sau khi đọc file. File tải dở bị dọn khi lỗi được xử lý, nhưng tắt máy đột ngột có thể để lại file `.part` hoặc bản sao không được lập chỉ mục. Không xóa thủ công khi app đang hoạt động.

Tùy chọn, chỉ khi cần giới hạn tổng dung lượng kho (giữ nguyên giới hạn đã đặt ở Preview 8):
```powershell
$env:SQ_ARCHIVE_MAX_BYTES = [string](2TB)
.\START_DESKTOP.cmd
```
Để quay về tự động khi chạy lần sau: `Remove-Item Env:SQ_ARCHIVE_MAX_BYTES -ErrorAction SilentlyContinue`. Dự phòng mặc định bảo vệ ổ đĩa, có thể tùy chỉnh `SQ_ARCHIVE_RESERVE_BYTES` nhưng không nên bỏ dự phòng trên máy sử dụng hằng ngày. Các biến chỉ ảnh hưởng tiến trình được khởi chạy với chúng.

## Công cụ offline — yêu cầu đóng app trước
Trong PowerShell, mở thư mục source. Dữ liệu Windows mặc định `%LOCALAPPDATA%\StreamQuiet` (trừ khi có `SQ_DATA_DIR`). Dùng lệnh:
```powershell
$data = Join-Path $env:LOCALAPPDATA 'StreamQuiet'
py -3 -m streamquiet.storage_admin --data $data list
```
Sao chép ID ổ nguồn/đích từ kết quả. Chuyển 50 object/lần, lặp đến khi `remaining=0`. Mỗi object commit độc lập, nếu có lỗi dừng ở object đó; sau khi khắc phục chạy lại. Không chạy song song với app/command khác.
```powershell
py -3 -m streamquiet.storage_admin --data $data move-batch default <ID-DICH> --limit 50 --confirm
```
Thay `<ID-DICH>` bằng ID thật (không gõ dấu ngoặc nhọn). Nếu ổ bị đổi ký tự:
```powershell
py -3 -m streamquiet.storage_admin --data $data reattach <ID-O> 'E:\StreamQuietMedia'
```
Marker phải đúng ID đã lưu. Không chỉnh sửa hoặc sao chép marker để giả nhận dạng.

## Backup và restore — không ghi đè
Đóng app trước. Tất cả ổ phải online. Đích phải là thư mục mới nằm ngoài kho nguồn, đủ dung lượng toàn bộ file. Backup chứa SQLite và nội dung vật lý; các đường dẫn nguồn được chuẩn hóa lại khi restore. Backup có thể chứa dữ liệu cá nhân, giữ ở nơi chỉ bạn truy cập.
```powershell
py -3 -m streamquiet.backup create $data 'E:\SQ-Backup-01'
py -3 -m streamquiet.backup verify 'E:\SQ-Backup-01'
py -3 -m streamquiet.backup restore 'E:\SQ-Backup-01' 'D:\SQ-Restored'
$env:SQ_DATA_DIR = 'D:\SQ-Restored'
.\START_DESKTOP.cmd
```
Restore kiểm tra SHA-256, chép vào thư mục tạm, kiểm tra lại file rồi tạo data directory mới. Không ghi đè database cũ; các object được gom vào `archive-media` của thư mục phục hồi. Không mất liên kết do đổi đường dẫn gốc. Giữ biến `SQ_DATA_DIR` trong môi trường khi khởi chạy data directory mới. Bản backup là dữ liệu Hub, không gồm cookie/DRM phiên Electron hoặc dữ liệu tài khoản nhà cung cấp.

## Những hạng mục đã triển khai / chưa đạt
| Hạng mục | Preview 9 |
|---|---|
| Quản lý kho trên thiết bị, thêm ổ, dự phòng, tránh tính trùng | Đã triển khai và test trên Linux, mô phỏng ổ có dung lượng khác |
| Chuyển file xác minh hash, chuyển kho từng lô, gắn lại ổ | Đã kiểm thử tự động, UI chuyển file đã test Chromium |
| Sao lưu nhiều vị trí và restore data directory mới | Đã kiểm thử tự động |
| Import từng link / 500 link | Giữ nguyên từ Preview 8, test hồi quy |
| Tìm trong kho SQLite + provider search | Giữ nguyên; chưa benchmark hàng triệu video |
| YouTube / YT Music / Spotify cùng app | Shell/official views giữ nguyên; chưa chạy Electron online |
| Live Data | Chu kỳ 10s cho dữ liệu ưu tiên; chưa đo E2E 15s |
| Kho cloud / P2P của nhiều người dùng | Không bắt buộc theo yêu cầu local-first mới; chưa triển khai đồng bộ liên thiết bị |
| Native engine, SponsorBlock, DeArrow, RYD, lyrics, EQ, crossfade, recommendation | Chưa hoàn thiện; không có thay đổi thực tế ở Preview 9 |
| Full YouTube parity / hiệu quả chặn quảng cáo | Chưa đạt, chưa xác minh online |
| Auto-update có chữ ký / Windows EXE / production | Chưa đạt |

Không có hạ tầng cloud hoặc tài nguyên dung lượng được cấp kèm. Ổ cứng hỏng/mất có thể mất file nếu không backup. Không bảo đảm vĩnh viễn theo nghĩa vật lý. Cần nghiệm thu file nhiều GB, ổ rời thật, NAS, Windows, mất điện, khóa đa tiến trình và hiệu năng kho rất lớn trước khi gọi production. Lock hiện là in-process và Electron có single-instance lock, không bảo đảm khi người dùng chạy nhiều launcher hoặc thao tác offline đồng thời.
