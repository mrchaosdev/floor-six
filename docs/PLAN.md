# Kế hoạch Floor Six

Mục tiêu: người xem trang tự hiểu cách dùng nhiều agent, bằng cách nhìn, bấm thử và tự chia một việc.

## Đã làm

- Tách khỏi ChaoUi thành dự án riêng. Bản template trong ChaoUi giữ nguyên.
- Dải sáu bước giải thích chuyện đang diễn ra, có nút dừng để đọc.
- Sơ đồ sống: mỗi agent nhận gì, không thấy gì, giao lại gì và vì sao.
- So sánh một agent với cả đội, tự đổi số phần và số agent.
- Tự làm trưởng nhóm: viết kế hoạch, nhận góp ý, cho cả đội chạy, chép thành prompt.
- Thử bỏ người kiểm tra để thấy lỗi lọt qua.
- Văn phòng có tiếng Việt và tiếng Anh.
- Chi phí của từng agent: số token và số tiền theo người, theo bước, theo hãng. Lượt gọi bị ngắt vẫn được tính. Bản diễn thử thì hiện số ước tính.
- Mỗi agent chọn được model của Claude, GPT hoặc Gemini.
- Tự chạy tiếp từ chỗ hỏng: thử lại cùng hãng, rồi chuyển sang hãng khác đã nối, rồi chờ và thử lại theo giờ hẹn. Chỉ phần bị kẹt phải chờ. Yêu cầu bị một hãng từ chối thì không đem sang hãng khác.
- Sửa lỗi: agent thật dừng lại khi chuyển tab. Rời trang lúc agent thật đang chạy thì trình duyệt hỏi lại.

## Làm tiếp, theo thứ tự

1. **Chạy thử với API thật của cả ba hãng.** Mọi thứ mới chỉ được thử với API giả lập trong `test/fake.mjs`. Cần key để thử chia việc, kiểm tra, sửa, kế hoạch tự viết và so tiền với trang thanh toán của từng hãng.
2. **Xem lại bảng giá trong `src/cost.ts`.** Gemini 4 bắt đầu tính thêm tiền ghi cache từ 12/1/2027.
3. **Giữ kết quả khi tải lại trang.** Hiện chỉ tên agent và kế hoạch tự viết được lưu, nên tải lại trang thì việc đang chạy mất.
4. **Đưa lên mạng.** Cần hàm server cho `/api/floor-six`, đăng nhập và giới hạn chi tiêu. Bộ đếm lượt gọi hiện nằm trong bộ nhớ nên mất khi khởi động lại.
