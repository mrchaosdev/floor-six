# Việc cần làm

File này chỉ giữ việc cần người làm, và ý tưởng chưa có trong danh sách nào. Phần còn lại, mỗi việc nằm ở đúng một chỗ:

| Danh sách | Có gì | Đã xong |
|---|---|---|
| [docs/KE-HOACH-3AM.md](docs/KE-HOACH-3AM.md) | 3AM: làm gì trước, làm gì sau | |
| [docs/TODO-DEV.md](docs/TODO-DEV.md) | 3AM: từng việc, có điều kiện xong | 85 trên 104 |
| [docs/TODO-OFFICE.md](docs/TODO-OFFICE.md) | Văn phòng: từng việc, có điều kiện xong | 40 trên 45 |
| [docs/small-tasks.md](docs/small-tasks.md) | Việc nhỏ cho người mới góp code | |

## 1. Chạy thử với AI thật

Tới giờ mọi thứ mới chạy với máy chủ giả. Phần này tốn tiền API: đặt mức tiền thấp ở trang của hãng trước, và chỉ dán key vào trang của chương trình, không dán vào khung chat.

Chuẩn bị:

- [x] Khởi động lại máy, vì PowerShell đang treo
- [x] Đo lại RAM và CPU: `node build/measure.mjs --project <thư mục> --file <file> --settle 60 --check`. Đạt hết mức ngày 1-1-2027, số trong [docs/dev-speed.md](docs/dev-speed.md)

3AM, mở bằng `npm run 3am`:

- [ ] Dán key trong Cài đặt, đặt mức tiền cho một ngày
- [x] Giao một việc nhỏ trên bản sao để tập, đi hết: duyệt kế hoạch, xem bản sửa, nhận, hoàn tác (1-1-2027, Gemini thật, key miễn phí)
- [ ] Thử từng hãng: Gemini đã xong (M3-4). Claude: key đúng nhưng tài khoản API hết tiền, cần nạp ở platform.claude.com. GPT: cần key
- [x] Thử key sai với máy chủ thật của Claude, GPT, Gemini và Muse: đều báo đúng, việc dừng ngay (1-1-2027, không tốn tiền)
- [ ] Ngắt mạng giữa chừng khi agent thật đang làm (M3-5)
- [ ] Chấm một việc trước khi chạy cả bộ, cách làm trong [eval/README.md](eval/README.md)

Văn phòng, cách nối từng hãng trong [docs/ket-noi-ai.md](docs/ket-noi-ai.md):

- [ ] Giao một việc cho từng hãng, rồi một việc trộn cả ba. Gemini đã xong (1-1-2027)
- [ ] Thử đủ các bước: chia việc, kiểm tra, gộp đã chạy với Gemini thật. Còn trả lại sửa và kế hoạch tự viết
- [x] Thử key sai với máy chủ thật của cả sáu hãng, trên cả hai máy chủ (1-1-2027). Đã sửa một lỗi: bản Node không nhận ra key Gemini sai
- [ ] Ngắt mạng giữa chừng, nối key mới lúc đang kẹt
- [ ] Thử đăng nhập Claude bằng `ant auth login`, không dán key
- [ ] Thử Muse của Meta qua "Hãng khác", rồi thêm mức suy nghĩ và giá của nó
- [ ] Thử lời hỏi lại của trình duyệt khi rời trang lúc agent thật đang chạy

Xong thì so tiền:

- [ ] So số tiền trên trang với trang thanh toán của từng hãng
- [ ] Xem lại giá trong `src/team/cost.ts` (1-1-2027 đã so lại các model đang dùng, chưa đổi giá nào). Gemini 4 tính thêm tiền ghi cache từ 12-1-2027

## 2. Cần chủ dự án

- [ ] Tìm một người soát an ninh từ bên ngoài (S5-7). Chưa qua bước này thì chưa phát hành, chưa dùng cho code thật
- [ ] Mời ba lập trình viên và hai người mới dùng thử, ngồi xem mà không nhắc (D8-5)
- [ ] Mượn một máy Mac để thử bộ cài và cất key (P7-5, S5-3)
- [ ] Có mua chứng chỉ ký cho Windows và Apple không
- [ ] Giữ hay bỏ máy chủ TypeScript (P7-9)
- [ ] Chạy phát hành lần đầu (P7-7), sau khi qua S5-7
- [ ] Mở các việc trong [small-tasks.md](docs/small-tasks.md) thành issue trên GitHub
- [ ] Đăng lên npm để chạy bằng `npx floor-six`: cần `npm login`, rồi bỏ `"private": true`
- [ ] Tên miền riêng, dễ nhớ và dễ đọc qua điện thoại
- [ ] Đăng bài và video ở đâu, lúc nào
- [ ] Có đếm lượt dùng ẩn danh không. Nếu có thì báo rõ, tắt được, không ghi nội dung người dùng gõ

## 3. Kiểm tra nhỏ còn thiếu

- [ ] Mở trang trên Safari, Firefox và điện thoại thật
- [x] Bấm thử nút chép kế hoạch thành prompt: máy tự bấm trong `npm run test:browser`
- [ ] Nói thử vào micro thật bằng tiếng Việt, trên Chrome, Edge, Safari và điện thoại. Máy mới chỉ thử với tiếng nói giả

## 4. Ý tưởng, chưa xếp lịch

- [ ] Thư viện mẫu công khai: gửi mẫu qua GitHub, có người duyệt. Bấm "Làm bản của tôi" trên mẫu của người khác
- [ ] Nhúng một lần chạy vào blog hoặc bài giảng
- [ ] So một agent với cả đội trong Văn phòng bằng AI thật: thời gian, tiền, số lỗi. Đội thua thì cũng ghi là thua
- [ ] Tự nhận ra Ollama khi máy đang chạy sẵn
- [ ] Bản tiếng Anh ngang bằng bản tiếng Việt, trước khi giới thiệu ra nước ngoài
- [ ] Mỗi tháng sửa ba chỗ nhiều người kẹt nhất, ghi lại đã sửa gì
- [ ] Đưa Văn phòng có AI thật lên mạng: hàm server cho `/api/floor-six`, đăng nhập, giới hạn chi tiêu, bộ đếm lượt gọi không mất khi khởi động lại
