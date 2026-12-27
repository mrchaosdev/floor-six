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
- Sửa lỗi: agent thật dừng lại khi chuyển tab. Rời trang lúc agent thật đang chạy thì trình duyệt hỏi lại.

## Làm tiếp, theo thứ tự

1. **Chạy thử với API thật.** Mọi thứ mới chỉ được thử bằng kịch bản. Cần một key để thử chia việc, kiểm tra, sửa và kế hoạch tự viết.
2. **Hiện số token và số tiền thật** của từng agent. Server chưa trả số liệu này về trang.
3. **Chạy tiếp từ chỗ hỏng.** Hiện một lần gọi lỗi là cả việc dừng, các phần đã xong không được dùng lại.
4. **Giữ kết quả khi tải lại trang.** Hiện chỉ tên agent và kế hoạch tự viết được lưu.
5. **Đưa lên mạng.** Cần hàm server cho `/api/floor-six`, đăng nhập và giới hạn chi tiêu. Bộ đếm lượt gọi hiện nằm trong bộ nhớ nên mất khi khởi động lại.
