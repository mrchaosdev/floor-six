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

| | 3AM, dự án mẫu | VS Code, dự án mẫu |
|---|---|---|
| RAM tổng | **208 MB** | 688 MB |
| Mở tới lúc dùng được | 2,7 giây | 2,6 giây |
| CPU lúc nghỉ, so với một nhân | 7,3% (6,0 tới 9,5) | **5,3%** (1,7 tới 8,6) |

3AM tốn khoảng ba phần mười RAM của VS Code và mở nhanh ngang nhau. Lúc nghỉ 3AM còn tốn CPU hơn một chút. Con số CPU nhảy nhiều theo việc khác của máy: ba lượt đo riêng 3AM lúc máy yên hơn ra 2,6 tới 4,0%.

Sáng cùng ngày, trước khi sửa: 217 MB, 3,9 giây, 11,9%. Với dự án 20.000 file khi đó: 3AM 211 MB, 4,0 giây, 9,1%; VS Code 713 MB, 2,6 giây, 3,0%.

Dự án 20.000 file, đo lại sau khi sửa (31-12-2026, ba lượt xen kẽ, để yên 60 giây, lấy lượt ở giữa, cùng mở `package.json`):

| | 3AM | VS Code |
|---|---|---|
| RAM tổng | **201 MB** | 679 MB |
| Mở tới lúc dùng được | **2,4 giây** | 2,7 giây |
| CPU lúc nghỉ, so với một nhân | 2,9% (2,8 tới 4,8) | 2,6% (2,0 tới 4,4) |

Lượt này máy yên hơn lượt ở bảng trên, và người chơi roi trong 3AM đã biết nghỉ khi không ai ngồi máy. CPU hai bên coi như bằng nhau.

- 3AM tính cả một Edge mới mở riêng cho nó (khoảng 97 MB ngoài trang) và PowerShell trong bảng Terminal (22 MB).
- VS Code 1.151.1, hồ sơ mới, không tiện ích cài thêm, không mở terminal. Có tiện ích thì thường nặng hơn, chưa đo.
- Trong lúc đo máy có làm vài việc nhẹ khác, không biên dịch gì.
- Cursor và Antigravity chưa đo: máy này chưa cài.

Tự đo lại: `node build/measure.mjs --project <thư mục> --file <file>`

Đo lại ngày 1-1-2027, dự án mẫu, ba lượt xen kẽ, để yên 60 giây, lấy lượt ở giữa: 3AM 207 MB, mở 2,4 giây, CPU 3,1%; VS Code 686 MB, 2,5 giây, 1,4%. Để yên 30 giây như mặc định thì CPU của 3AM có lúc vượt mức, vì cảnh vẽ chỉ nghỉ sau 45 giây không ai đụng máy.

## Đã sửa nhờ số đo

| Chỗ nặng | Trước | Sau |
|---|---|---|
| CPU khi không ai làm gì (cảnh nông trại vẽ liên tục) | khoảng 43% một nhân | 10 tới 17% một nhân |
| Trang văn phòng cũ vẫn vẽ 144 lần mỗi giây phía sau 3AM | cả 3AM 11,9% một nhân | 2,6 tới 9,5% |
| Phông chữ tải từ Google mỗi lần mở | mở 3,9 giây | 2,7 giây, không cần mạng |
| Bảng Git khi 5.000 file đổi cùng lúc | 30.769 thẻ, trang 324 MB | 865 thẻ, trang 127 MB |

## Mức không nên vượt

Máy chủ 50 MB, trang 250 MB, cả 3AM 300 MB, mở trong 6 giây, nghỉ thì CPU dưới 10% một nhân. Thêm `--check` vào lệnh đo ở trên thì vượt mức sẽ báo hỏng. Máy của GitHub đo RAM và thời gian mở ở mỗi lần đẩy code (`--busy` bỏ qua CPU, vì máy đó luôn bận).

## Trang nặng bao nhiêu khi tải về

`npm run weight` đếm sau mỗi lần build, và chạy tự động mỗi khi đẩy lên `main`. Vượt mức là báo hỏng, trang mới không được đưa lên.

| | Đã nén, 31-12-2026 | Mức |
|---|---|---|
| Trang đầu | 139 kB | 155 kB |
| Bàn làm việc 3AM (kể cả phần chung) | 250 kB, trước khi tách là 267 kB | 280 kB |
| Bản diễn thử 3AM, không có máy chủ | 265 kB | 310 kB |
| Tất cả file, chưa nén | 7,2 MB | 8,3 MB |

Trình soạn thảo, terminal và biểu tượng file tải sau, khi cần tới, nên không nằm trong hai dòng đầu.

## Khi dùng nặng

Đo ngày 31-12-2026 trên Windows 11, bản release. RAM là phần riêng của từng chương trình.

**Năm agent cùng viết** (model giả, mỗi người 25 bước, có chạy `npm test`): máy chủ nhiều nhất 13 MB, trang không nặng thêm (146 MB lúc đầu, giảm dần). Lệnh test của cả năm cùng chạy có lúc tốn 93 MB và 22 chương trình.

**Mở 30 phút**, cứ vài giây lại mở một file trong dự án 20.000 file:

| Phút | Máy chủ | Trang |
|---|---|---|
| 5 | 7,5 MB | 100 MB |
| 15 | 7,7 MB | 109 MB |
| 25 | 8,4 MB | 113 MB |
| 30 | 7,2 MB | 116 MB |

Đã so bộ nhớ trước và sau khi mở rồi đóng 60 file: không file nào còn sót lại. Phần tăng là cây thư mục, vì mỗi file mở ra lại bung thêm một thư mục 100 file. Định đo một giờ nhưng dừng ở phút 30, vì PowerShell dùng để đo bị treo.

**`npm install` 40.000 file** trong lúc 3AM đang mở: trang không nhận tin thừa nào, máy chủ giữ dưới 5 MB, câu trả lời chậm nhất 0,6 giây, và sửa một file ngay sau đó thì 0,1 giây là biết. CPU của máy chủ cho cả đợt: 8,9 giây, trước khi sửa là 16,9.

## Chưa đo

Mở nhiều giờ liền, macOS và Linux, và so với Cursor, Antigravity.
