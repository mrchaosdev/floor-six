# Nhốt agent

Lệnh agent chạy (kể cả `npm test`) chỉ được **ghi** vào worktree của nó và một thư mục tạm riêng. Đây là khóa ghi, không phải máy ảo.

| Hệ | Cách làm | Chặn được | Chưa chặn được | Đã thử chưa |
|---|---|---|---|---|
| Windows (cần Git for Windows) | Chạy ở mức toàn vẹn thấp (Low) | Ghi, xóa, đổi tên ngoài hai thư mục trên, gồm thư mục của bạn và `.git` của dự án; đi vòng qua hard link, junction, `icacls`; sửa chính bộ khóa | Đọc mọi file của bạn; mạng (chỉ dặn, không khóa); ghi vào chỗ khác cũng nhãn Low (`AppData\LocalLow`, thư mục của các agent khác) | Rồi, trên Windows 11 |
| macOS | `sandbox-exec` | Ghi ngoài hai thư mục trên (trừ vài file trong `/dev`) | Đọc file; nhờ chương trình khác đang chạy làm hộ | **Chưa** |
| Linux | `bwrap` (phải cài sẵn) | Cả máy chỉ đọc, trừ hai thư mục trên | Đọc file; nhờ chương trình khác đang chạy làm hộ | **Chưa** |
| Hệ khác, hoặc thiếu công cụ | Không có | Không gì cả | Lệnh chạy với quyền của bạn | |

## Mạng

Lệnh nào cũng chạy "đóng mạng". Chỉ mở cho đúng một lệnh mà danh sách lệnh thấy là cần mạng **và** bạn (hoặc luật của bạn) đồng ý. Lệnh test của dự án luôn đóng. Danh sách không nhận ra thì vẫn đóng, dù bạn bấm đồng ý.

| Hệ | Khi đóng | Đã thử chưa |
|---|---|---|
| Windows | **Không khóa gì.** Chỉ đặt biến để công cụ tử tế tự dừng: proxy trỏ vào cổng không ai nghe, chế độ offline của npm, cargo, pip, Go. Chương trình bỏ qua biến (`net.connect` của node, socket thô) vẫn ra ngoài được | Rồi |
| macOS | Các biến trên, và hệ điều hành chặn mạng, trừ máy này | **Chưa** |
| Linux | Các biến trên, và `--unshare-net`: chỉ còn mạng riêng trong lệnh | **Chưa** |
| Không có khóa | Chỉ các biến trên | Rồi |

Server mà test mở trên `localhost` vẫn gọi được.

Trên Windows, lệnh con được kiểm soát tới đâu:

| Công cụ | Khi đóng | Khi đã đồng ý |
|---|---|---|
| `npm`, `pnpm`, `yarn` | npm chạy offline, chỉ dùng cache; pnpm và yarn chỉ chắc theo proxy | Ra mạng được, kể cả script cài đặt của gói, tới bất cứ đâu |
| `cargo` | Offline | Tải được; `cargo install` vẫn lỗi vì không ghi được vào thư mục nhà |
| `pip` | Không dùng kho gói; cài thẳng từ địa chỉ thì chỉ bị proxy cản | Tải được; ghi ra ngoài worktree thì lỗi |
| `git` | Không gửi, không tải | Vẫn không gửi, không tải |
| `curl` | Theo proxy, trừ khi lệnh tự bỏ proxy | Ra mạng được |
| Script tự viết | Không bị cản nếu nó không đọc biến proxy | Không bị cản |

Đã đồng ý là mở hết cho cả dòng lệnh đó, không giới hạn địa chỉ.

## Cần biết

- **Đọc không bị chặn, và trên Windows mạng cũng không.** Code xấu có thể đọc file của bạn rồi gửi đi. Trên Windows và macOS nó còn gọi được `127.0.0.1`, tức cả máy chủ Floor Six; thứ giữ máy chủ chỉ là mã phiên. Vì vậy đội vẫn chỉ làm trên bản tập (chờ S5-7).
- Windows: chương trình ở mức Low vẫn đọc được Credential Manager của bạn, thử ngày 2026-12-29 với một key giả. Vì vậy 3AM mặc định không nhớ key; key trong bộ nhớ của máy chủ thì mức Low không đọc được. Ai cho nhớ key sẽ thấy lời cảnh báo.
- Windows: nếu worktree đã có sẵn một hard link trỏ ra ngoài thì file bên ngoài đó cũng ghi được. Agent không tự tạo được loại này, và git cũng không tạo.
- Thư mục tạm của agent nằm trong `sandbox/temp` của dữ liệu và được dọn khi cũ hơn một ngày, lúc máy chủ mở lại.
- Windows: đã thử AppContainer ngày 2026-12-28: chặn được cả mạng lẫn việc đọc thư mục nhà mà không cần quyền admin, node chạy được trong đó, nhưng `sh` của Git không khởi động, còn `git` và script node lỗi vì không đọc được gốc ổ đĩa. Để sau, chủ dự án quyết định.
- Windows: chưa thử việc nhờ dịch vụ của hệ điều hành chạy chương trình hộ.
- `git status` và `git diff` chạy được, `git commit` thì không.
- Công cụ muốn ghi vào thư mục nhà (cache của cargo, pip...) sẽ lỗi. npm dùng thư mục tạm.
- Windows: agent dùng bản sao shell của Git trong thư mục `sandbox` của dữ liệu (khoảng 45 MB). PowerShell không dùng được trong chế độ khóa.
- Máy không khóa được thì trang báo ngay, lý do nằm ở `GET /api/dev/health`. Máy khóa được mà một lệnh không khóa được thì lệnh đó lỗi, không chạy kiểu không khóa.
