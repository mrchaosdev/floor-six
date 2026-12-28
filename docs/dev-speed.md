# Tốc độ và bộ nhớ của 3AM

Đo ngày 28-12-2026 trên Windows 11, bằng Edge chạy ẩn, máy chủ bản debug. Số RAM lấy từ `tasklist`, có đếm lặp phần dùng chung. Model là kịch bản có sẵn, không gọi AI thật.

| Lúc đo | Máy chủ | Trang |
|---|---|---|
| Dự án mẫu, vừa mở | 24 MB | 139 MB |
| Dự án 50.000 file, vừa mở | 25 MB | 126 MB |
| Ba agent viết code cùng lúc (mức tối đa hiện nay) | 30 MB | 154 MB |
| Sau bốn việc liên tiếp | 36 MB | 192 MB, nghỉ 45 giây còn 158 MB |

Chưa tính: phần chung của trình duyệt (khoảng 350 MB, một trình duyệt đang mở thì đã có sẵn), PowerShell trong bảng Terminal (58 MB), và lệnh do agent chạy.

Dự án 50.000 file: mở mất 0,2 tới 0,3 giây, cây file hiện sau 0,4 tới 0,6 giây, tìm một chữ hiếm trong mọi file khoảng 1 giây.

## Đã sửa nhờ số đo

| Chỗ nặng | Trước | Sau |
|---|---|---|
| CPU khi không ai làm gì (cảnh nông trại vẽ liên tục) | khoảng 43% một nhân | 10 tới 17% một nhân |
| Bảng Git khi 5.000 file đổi cùng lúc | 30.769 thẻ, trang 324 MB | 865 thẻ, trang 127 MB |

## Mức không nên vượt

Máy chủ 50 MB, trang 250 MB, nghỉ thì CPU dưới 20% một nhân.

## Chưa đo

Mở nhiều giờ liền, năm agent cùng viết (hiện tối đa ba), dự án thật có `node_modules` lớn, macOS và Linux, và so với VS Code trong cùng điều kiện.
