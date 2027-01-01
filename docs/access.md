# Tiếp cận: đã đạt gì, chưa đạt gì

Áp dụng cho chế độ Văn phòng và Phú Ông trên web. Cập nhật 1-1-2027.

## Đã đo, và máy đo lại ở mỗi lần đẩy code

`npm run test:browser` chạy [axe](https://github.com/dequelabs/axe-core) theo WCAG 2.1 mức A và AA trên Chromium, Firefox và WebKit:

- Sáu trang, mỗi trang ba giao diện: không lỗi nào.
- Một việc lúc đang làm, lúc có kết quả và lúc xem lại: không lỗi nào.
- Cỡ chữ 200%: không mất chữ, không phải kéo ngang.
- Giao việc đầu tiên, duyệt và đọc kết quả chỉ bằng bàn phím.

Máy chỉ bắt được một phần các lỗi WCAG, nên phần dưới đây quan trọng hơn.

## Chưa đạt hoặc chưa biết

| Chỗ | Thiếu gì | Đi vòng thế nào |
|---|---|---|
| Trình đọc màn hình | Chưa có ai dùng NVDA, JAWS hay VoiceOver nghe hết một việc. Tên và vai của từng nút thì máy đã kiểm tra | Chưa có |
| Cảnh văn phòng | Là hình vẽ. Trình đọc màn hình chỉ nghe được một câu mô tả, không nghe ai đang đi đâu | Danh sách cả đội và Nhật ký nói cùng nội dung bằng chữ |
| Bấm vào người trong cảnh | Chỉ dùng được bằng chuột hoặc ngón tay | Bấm tên người đó trong danh sách cả đội |
| Lời thoại trong cảnh | Hiện vài giây rồi mất | Bấm "Tạm dừng", hoặc mở Nhật ký |
| Giọng nói của Phú Ông và 3AM | Chỉ có tiếng Việt | Giao diện Văn phòng có tiếng Anh |
| File PDF, Word bạn tải về | Có tiêu đề và bảng thật, nhưng chưa thử bằng trình đọc màn hình | Đọc kết quả ngay trên trang |
| 3AM | Máy đã kiểm năm chỗ chính theo cùng bộ luật, chưa ai thử bằng trình đọc màn hình, xem D8-6 trong [TODO-DEV.md](TODO-DEV.md) | |

Gặp chỗ không dùng được? Bấm "Chỗ này khó hiểu" ở cuối trang, hoặc mở một issue.
