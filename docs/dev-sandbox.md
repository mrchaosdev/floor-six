# Nhốt agent

Lệnh agent chạy (kể cả `npm test`) chỉ được **ghi** vào worktree của nó và một thư mục tạm riêng. Đây là khóa ghi, không phải máy ảo.

| Hệ | Cách làm | Chặn được | Chưa chặn được | Đã thử chưa |
|---|---|---|---|---|
| Windows (cần Git for Windows) | Chạy ở mức toàn vẹn thấp (Low) | Ghi, xóa, đổi tên ngoài hai thư mục trên, gồm thư mục của bạn và `.git` của dự án; đi vòng qua hard link, junction, `icacls`; sửa chính bộ khóa | Đọc mọi file của bạn; mạng; ghi vào chỗ khác cũng nhãn Low (`AppData\LocalLow`, thư mục của các agent khác) | Rồi, trên Windows 11 |
| macOS | `sandbox-exec` | Ghi ngoài hai thư mục trên (trừ vài file trong `/dev`) | Đọc file; mạng; nhờ chương trình khác đang chạy làm hộ | **Chưa** |
| Linux | `bwrap` (phải cài sẵn) | Cả máy chỉ đọc, trừ hai thư mục trên | Đọc file; mạng; nhờ chương trình khác đang chạy làm hộ | **Chưa** |
| Hệ khác, hoặc thiếu công cụ | Không có | Không gì cả | Lệnh chạy với quyền của bạn | |

## Cần biết

- **Đọc và mạng không bị chặn.** Code xấu có thể đọc file của bạn rồi gửi đi. Mạng gồm cả `127.0.0.1`, tức cả máy chủ Floor Six; thứ giữ nó chỉ là mã phiên. Vì vậy đội vẫn chỉ làm trên bản tập (chờ S5-6, S5-7).
- Windows: nếu worktree đã có sẵn một hard link trỏ ra ngoài thì file bên ngoài đó cũng ghi được. Agent không tự tạo được loại này, và git cũng không tạo.
- Thư mục tạm của agent nằm trong `sandbox/temp` của dữ liệu và được dọn khi cũ hơn một ngày, lúc máy chủ mở lại.
- Windows: chưa thử việc nhờ dịch vụ của hệ điều hành chạy chương trình hộ.
- `git status` và `git diff` chạy được, `git commit` thì không.
- Công cụ muốn ghi vào thư mục nhà (cache của cargo, pip...) sẽ lỗi. npm dùng thư mục tạm.
- Windows: agent dùng bản sao shell của Git trong thư mục `sandbox` của dữ liệu (khoảng 45 MB). PowerShell không dùng được trong chế độ khóa.
- Máy không khóa được thì trang báo ngay, lý do nằm ở `GET /api/dev/health`. Máy khóa được mà một lệnh không khóa được thì lệnh đó lỗi, không chạy kiểu không khóa.
