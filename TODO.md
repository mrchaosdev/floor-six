# Việc cần làm

Làm theo thứ tự từ trên xuống. Những gì đã xong nằm trong `docs/PLAN.md`.

## Đang làm

Ưu tiên: trực quan, dễ dùng, nhẹ.

- [ ] **Khu làm việc riêng.** Tách màn hình chạy khỏi phần giới thiệu. Mở ra là thấy ngay ô giao việc, văn phòng và ai đang làm gì. Nhật ký lệnh và chi phí để trong tab.
- [ ] **Thêm GLM và DeepSeek**, gọi API như Claude, GPT và Gemini.
- [ ] **Hãng khác:** tự nhập địa chỉ, tên model và key cho API kiểu OpenAI, ví dụ Ollama hoặc Arkadian khi có. Chỉ dùng được ở bản chạy trên máy.
- [ ] Đăng gói lên npm để chạy bằng `npx floor-six`. Trước đó phải kèm giấy phép của các thư viện đã gộp vào.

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

- [ ] Lưu việc đang chạy và các phần đã xong. Hiện tải lại trang là mất
- [ ] Mở lại trang thì chạy tiếp từ phần còn dở
- [ ] Không lưu key: sau khi tải lại, trang hỏi key lần nữa

## 4. Đưa lên mạng

- [x] Bản diễn thử trên GitHub Pages
- [ ] Hàm server cho `/api/floor-six`
- [ ] Đăng nhập và giới hạn chi tiêu
- [ ] Chuyển bộ đếm lượt gọi ra khỏi bộ nhớ, vì hiện khởi động lại là mất

## Kiểm tra nhỏ còn thiếu

- [ ] Bấm thử nút chép kế hoạch thành prompt
- [ ] Thử lời hỏi lại của trình duyệt khi rời trang lúc agent thật đang chạy
