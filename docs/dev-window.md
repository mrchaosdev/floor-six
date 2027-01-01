# 3AM: mở bằng trình duyệt hay làm cửa sổ riêng (P7-3)

**Đề nghị: cứ mở bằng trình duyệt.** Cửa sổ riêng nhẹ hơn khoảng 50 MB RAM, nhưng đổi lại là thêm rất nhiều thư viện phải theo dõi an ninh và ba loại trình duyệt nhúng khác nhau phải thử. Xem lại sau khi có người ngoài dùng thử và họ thật sự hỏi.

Đo ngày 1-1-2027 trên Windows 11, dự án mẫu, để yên 60 giây, bằng cách đo của `build/measure.mjs`. Cửa sổ thử là một chương trình nhỏ dùng `wry` 0.58.3 và `tao` 0.38.1 (WebView2), không nằm trong dự án.

| | Trình duyệt (Edge mở riêng) | Cửa sổ riêng (WebView2) |
|---|---|---|
| RAM tổng | 202 MB | 152 MB |
| Trong đó trang | 74 MB | 57 MB |
| Mở tới khi dùng được | 2,1 giây | 2,3 giây |
| Chương trình tải về nặng thêm | 0 | 0,8 MB |
| Thư viện Rust phải theo dõi thêm | 0 | 254 trong file khóa của bản thử |

- Hai cột đo ở hai lượt khác nhau trong cùng ngày, mỗi cột ít lượt, nên coi 50 MB là con số ước chừng. CPU không so được, vì lúc đo cửa sổ riêng máy đang bận.
- Người đã mở sẵn trình duyệt thì 3AM chỉ thêm một thẻ, nên phần chênh ngoài đời còn nhỏ hơn.
- Công sức nếu làm: Windows cần máy có WebView2, macOS dùng WebKit, Linux cần cài WebKitGTK. Mỗi nơi phải thử lại terminal, phím tắt, micro và tải file.
- Muốn có cửa sổ không thanh địa chỉ ngay bây giờ: Edge hoặc Chrome, menu, "Cài trang này thành ứng dụng".
