# Việc cần làm

Làm theo thứ tự từ trên xuống. Những gì đã xong nằm trong `docs/PLAN.md`.

## Tiếp theo: dễ dùng hơn và chia thành trang riêng

Đích đến: người chưa biết gì mở lên, trong một phút có kết quả dùng được, và muốn gửi link cho người khác. Làm từ trên xuống.

### 1. Chia trang

| Đường dẫn | Trang | Có gì |
|---|---|---|
| `/` | Làm việc | Ô giao việc, cảnh văn phòng, cả đội, nhật ký, kết quả. Không còn mục nào khác bên dưới |
| `/learn` | Học thử | Một agent hay cả đội, thử tìm lỗi trước Bờm, làm lần lượt hay cùng lúc |
| `/plan` | Tự chia việc | Các phần của kế hoạch, link chia sẻ |
| `/team` | Cả đội | Sáu vai, chọn model cho từng vai |
| `/connect` | Nối API | Từng hãng, key, giá |
| `/help` | Hỏi đáp | Câu hỏi, cách cài về máy |

- [ ] Tách sáu trang, menu đánh dấu trang đang mở, nút lùi của trình duyệt chạy đúng
- [ ] Đổi trang thì việc đang chạy vẫn chạy, có một thanh nhỏ báo tiến độ để bấm quay lại
- [ ] Mở thẳng hoặc tải lại một trang con không bị 404, cả trên GitHub Pages lẫn bản cài về máy
- [ ] Link cũ (`#plan=...`, `#api`, `?look=...`) vẫn mở đúng chỗ
- [ ] Mỗi trang có tiêu đề và ảnh xem trước riêng khi gửi link

### 2. Một phút đầu tiên

- [ ] Lần đầu vào: một việc mẫu bấm là chạy, có lời dẫn ngắn ở từng bước, bỏ qua được
- [ ] Chọn việc theo nhu cầu (viết, so sánh, lên lịch, học), không bắt nghĩ đề bài từ đầu
- [ ] Việc bản miễn phí chưa làm được thì nói thẳng, rồi đưa việc gần nhất và prompt để mang đi
- [ ] Bớt từ khó: "model", "token", "API" có giải thích ngay khi chạm vào
- [ ] Nhờ 3 đến 5 người chưa biết gì dùng thử, ghi lại chỗ họ kẹt, sửa rồi mới giới thiệu rộng

### 3. Lý do để quay lại và gửi cho người khác

- [ ] Gửi kết quả bằng một link, người nhận xem được ngay
- [ ] Trang "Việc đã làm": tìm, mở lại, làm lại với đề khác
- [ ] Tải kết quả về Word, chép nguyên bảng sang Excel
- [ ] Thêm việc mẫu cho người Việt: đi học, bán hàng, văn phòng, gia đình

### 4. Dùng AI thật cho dễ

- [ ] Nối API theo từng bước có hình: lấy key ở đâu, dán vào đâu, thử key ngay
- [ ] Báo trước giá ước tính, đặt mức tiền tối đa cho mỗi việc
- [ ] Ollama: tự nhận ra khi máy đang chạy sẵn, không cần key

### 5. Cài về máy

- [ ] Bộ cài Windows trước, macOS sau (xem mục C)

### 6. Soát trước khi giới thiệu rộng

- [ ] Safari, Firefox và điện thoại thật; bàn phím và trình đọc màn hình
- [ ] Trên điện thoại, mục cả đội còn dài, gập bớt
- [ ] README ngắn lại, GIF mới theo giao diện mới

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
