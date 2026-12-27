# Việc cần làm

Làm theo thứ tự từ trên xuống. Những gì đã xong nằm trong `docs/PLAN.md`.

## Đợt này

Mục tiêu: người chưa biết gì, không có key, vẫn hiểu cách một đội AI chia việc và mang được thứ gì đó về dùng.

### A. Bản mới lên trang thật

- [x] DeepSeek, GLM và hãng khác kiểu OpenAI (Ollama, Arkadian nếu API của họ theo kiểu này)
- [x] Văn phòng mới: gạch bông, cửa chớp, khay trà. Cả trang dùng chung một tông màu
- [x] Khu làm việc ba bước: giao việc, bạn duyệt, nhận kết quả. Phần kỹ thuật nằm sau "Xem chi tiết"
- [x] Khoảng 12 loại việc hay gặp, kết quả dùng được mà không cần key
- [x] Gộp lại, cho Bờm đóng vai người mới dùng thử, đẩy lên `main`
- [ ] Nhờ một người thật chưa biết gì dùng thử, ngồi xem họ kẹt ở đâu
- [x] Làm lại ảnh xem trước, icon và GIF trong README theo giao diện mới

### B. Tính năng mới

- [x] **Mang về dùng:** chép prompt của việc vừa làm để dán vào một chat AI miễn phí, cả bản một lần lẫn bản từng phần
- [x] **Thử làm người kiểm tra:** đưa một kết quả có lỗi, bạn tìm lỗi trước Bờm. Xong thì giải thích vì sao phải có người kiểm tra
- [x] **Việc đã làm:** giữ vài việc gần nhất trong trình duyệt, tải lại trang vẫn mở lại được. Không lưu key
- [x] **In hoặc lưu PDF** cho kết quả

- [x] **Điền ngay trên giấy:** chỗ team chưa biết là ô vàng, bấm vào gõ, in ra có luôn
- [x] Vừa mọi cỡ máy: điện thoại từ 320px, máy tính bảng, màn lớn và toàn màn hình. Sơ đồ trên điện thoại chạy từ trên xuống
- [x] Mỗi thẻ khung có tên riêng theo tên file, `npm test` soát
- [x] Đưa về bố cục trải hết màn hình như bản cũ: chat, cảnh, ai đang làm gì, nhật ký và sơ đồ cùng hiện

### C. Cài bằng một lệnh

- [x] Kèm giấy phép của các thư viện đã gộp (`licenses.md`), soát gói: 668 KB, không kéo thêm thư viện nào
- [ ] **Bộ cài cho Windows và macOS:** mở lên là chạy, không cần Node, không cần gõ lệnh. Bản không ký thì máy sẽ cảnh báo, nên cần tính tới chứng chỉ ký của Windows và Apple
- [ ] Đăng lên npm để chạy bằng `npx floor-six`. Tên còn trống. Cần chủ dự án chạy `npm login`, rồi bỏ `"private": true`

## 1. Chạy thử với API thật

Mọi thứ mới chỉ được thử với API giả lập trong `test/fake.mjs`.

- [ ] Chạy `npm run dev`, dán key Claude, GPT và Gemini vào mục "Nối API"
- [ ] Giao một việc cho từng hãng, rồi một việc trộn cả ba
- [ ] Thử đủ các bước: chia việc, kiểm tra, trả lại sửa, gộp, kế hoạch tự viết
- [ ] Thử chỗ hỏng: key sai, ngắt mạng giữa chừng, nối key mới lúc đang kẹt
- [ ] So số tiền trên trang với trang thanh toán của từng hãng

## 2. Bảng giá

- [ ] Xem lại giá trong `src/team/cost.ts` (kiểm tra lần cuối 27/12/2026)
- [ ] Gemini 4 tính thêm tiền ghi cache từ 12/1/2027

## 3. Giữ kết quả khi tải lại trang

- [x] Lưu cả việc đang chạy dở, không chỉ việc đã xong
- [x] Mở lại trang thì chạy tiếp từ phần còn dở
- [x] Không lưu key: sau khi tải lại, trang hỏi key lần nữa

## 4. Đưa lên mạng

- [x] Bản diễn thử trên GitHub Pages
- [ ] Hàm server cho `/api/floor-six`
- [ ] Đăng nhập và giới hạn chi tiêu
- [ ] Chuyển bộ đếm lượt gọi ra khỏi bộ nhớ, vì hiện khởi động lại là mất

## Kiểm tra nhỏ còn thiếu

- [ ] Bấm thử nút chép kế hoạch thành prompt
- [ ] Thử lời hỏi lại của trình duyệt khi rời trang lúc agent thật đang chạy
