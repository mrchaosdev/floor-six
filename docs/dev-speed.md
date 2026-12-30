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

## So với VS Code

Đo ngày 31-12-2026 trên Windows 11, cùng máy, cùng dự án, cùng một file đang mở. Mỗi bên năm lượt xen kẽ, để yên 60 giây rồi mới đo, lấy lượt ở giữa. RAM ở đây là phần riêng của mọi chương trình mỗi bên mở ra, không đếm lặp, nên không so được với bảng trên.

| | 3AM, dự án mẫu | VS Code, dự án mẫu | 3AM, 20.000 file | VS Code, 20.000 file |
|---|---|---|---|---|
| RAM tổng | **217 MB** | 739 MB | **211 MB** | 713 MB |
| Mở tới lúc dùng được | 3,9 giây | **2,5 giây** | 4,0 giây | **2,6 giây** |
| CPU lúc nghỉ, so với một nhân | 11,9% | **3,0%** | 9,1% | **3,0%** |

3AM tốn khoảng ba phần mười RAM của VS Code, nhưng **mở chậm hơn và lúc nghỉ tốn CPU hơn**. Chưa được nói là "mở nhanh hơn".

- 3AM tính cả một Edge mới mở riêng cho nó (khoảng 97 MB ngoài trang) và PowerShell trong bảng Terminal (22 MB).
- VS Code 1.151.1, hồ sơ mới, không tiện ích cài thêm, không mở terminal. Có tiện ích thì thường nặng hơn, chưa đo.
- Trong lúc đo máy có làm vài việc nhẹ khác, không biên dịch gì.
- Cursor và Antigravity chưa đo: máy này chưa cài.

Tự đo lại: `node build/measure.mjs --project <thư mục> --file <file>`

## Đã sửa nhờ số đo

| Chỗ nặng | Trước | Sau |
|---|---|---|
| CPU khi không ai làm gì (cảnh nông trại vẽ liên tục) | khoảng 43% một nhân | 10 tới 17% một nhân |
| Bảng Git khi 5.000 file đổi cùng lúc | 30.769 thẻ, trang 324 MB | 865 thẻ, trang 127 MB |

## Mức không nên vượt

Máy chủ 50 MB, trang 250 MB, nghỉ thì CPU dưới 20% một nhân.

## Chưa đo

Mở nhiều giờ liền, năm agent cùng viết (hiện tối đa ba), dự án thật có `node_modules` lớn, macOS và Linux, và so với Cursor, Antigravity.
