# Việc cần làm

Làm theo thứ tự từ trên xuống. Những gì đã xong nằm trong `docs/PLAN.md`.

## Tiếp theo: dễ dùng hơn và chia thành trang riêng

Đích đến: người chưa biết gì mở lên, trong một phút có kết quả dùng được, và muốn gửi link cho người khác. Thứ tự làm nằm ở cuối phần này. Bản chia nhỏ từng việc, có điều kiện xong: [Văn phòng](docs/TODO-OFFICE.md), 45 việc, và [chế độ dev](docs/TODO-DEV.md), 104 việc.

### 1. Chia trang

| Đường dẫn | Trang | Có gì |
|---|---|---|
| `/` | Làm việc | Ô giao việc, việc mẫu, ba bước, cảnh văn phòng, cả đội, nhật ký, kết quả |
| `/learn` | Học thử | Một agent hay cả đội, thử tìm lỗi trước Bờm, làm lần lượt hay cùng lúc |
| `/plan` | Tự chia việc | Các phần của kế hoạch, link chia sẻ |
| `/team` | Cả đội | Sáu vai, chọn model cho từng vai |
| `/connect` | Nối API | Từng hãng, key, giá |
| `/help` | Hỏi đáp | Câu hỏi, mấy từ khó, cách cài về máy |

- [x] Tách sáu trang, menu đánh dấu trang đang mở, nút lùi của trình duyệt chạy đúng
- [x] Đổi trang thì việc đang chạy vẫn chạy, có một thanh nhỏ báo tiến độ để bấm quay lại
- [x] Mở thẳng hoặc tải lại một trang con không bị 404, cả trên GitHub Pages lẫn bản cài về máy
- [x] Link cũ (`#plan=...`, `#api`, `?look=...`) vẫn mở đúng chỗ
- [x] Mỗi trang có tiêu đề và lời giới thiệu riêng khi gửi link
- [x] Mỗi trang có ảnh xem trước riêng khi gửi link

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

### 7. Mỗi kiểu người một lối vào

- [x] Trang đầu hỏi một câu "Bạn là ai?": người đi học, người bán hàng, dân văn phòng, giáo viên, lập trình viên. Mỗi lối có việc mẫu và lời lẽ riêng
- [x] Trang riêng cho từng loại việc (`/viec/len-thuc-don`, `/viec/so-sanh-bao-gia`...), mở ra là chạy được, tìm trên Google cũng thấy
- [x] Chế độ lớp học: giáo viên gửi một link, cả lớp làm cùng một việc, không cần tài khoản
- [x] Chế độ trình chiếu: chữ to, bấm từng bước, để giảng hoặc giới thiệu trong cuộc họp

### 8. Khóa học ngắn trong lúc chơi

- [ ] Sáu bài, mỗi bài một ý: giao việc cho rõ, chia phần, việc nào chạy song song, tiêu chí đạt, người kiểm tra, khi nào một agent là đủ
- [ ] Mỗi bài kết thúc bằng việc người học tự làm, trang chỉ ra chỗ chưa ổn
- [ ] Tình huống hỏng để tập xử lý: agent bịa số, hai người ghi đè nhau, đề bài mơ hồ, hết tiền giữa chừng
- [ ] Học xong có một trang tóm tắt để in ra, tiến độ lưu trong trình duyệt

### 9. Thư viện đội và việc

- [ ] Lưu cả đội hình và kế hoạch thành mẫu, đặt tên, dùng lại
- [ ] Thư viện mẫu công khai: ai cũng gửi mẫu được qua GitHub, có người duyệt trước khi lên
- [ ] Tự thêm vai mới: tên, nhiệm vụ, điều không được làm, hình người
- [ ] Bấm "Làm bản của tôi" trên một mẫu của người khác

### 10. Mang ra khỏi trang

- [ ] Xuất kế hoạch thành thứ dùng được ở nơi khác: prompt cho chat AI, skill và agent cho Claude Code, file cho các công cụ khác
- [ ] Đọc file của người dùng: Word, PDF, Excel, ảnh chụp. Xử lý trên máy họ, nói rõ phần nào gửi cho hãng AI
- [ ] Cho agent thật tra web, mỗi thông tin kèm nguồn bấm vào được
- [ ] Nhúng một lần chạy vào blog hoặc bài giảng

### 11. Đáng tin

- [ ] Kết quả nào là diễn mẫu, kết quả nào do AI thật làm: nhìn là biết ngay
- [ ] Xem lại cả lần chạy như xem phim: ai làm gì, bị trả lại vì sao, sửa chỗ nào
- [ ] So một agent với cả đội trên cùng một đề bằng AI thật: thời gian, tiền, số lỗi. Đội thua thì cũng ghi là thua
- [ ] Trang nói rõ dữ liệu và key đi đâu, giữ ở đâu, xóa thế nào

### 12. Để người ta biết tới

- [ ] Video 30 giây và một ảnh cho mỗi loại việc, đăng ở các nhóm AI, giáo viên và bán hàng tiếng Việt
- [ ] Bài kể "Khi nào một AI là đủ, khi nào cần cả đội", dẫn về trang học thử
- [ ] Bản tiếng Anh ngang bằng bản tiếng Việt, rồi giới thiệu trên Show HN và Product Hunt
- [ ] Tên miền riêng, dễ nhớ và dễ đọc qua điện thoại

### 13. Nghe người dùng

- [x] Nút "Chỗ này khó hiểu" ở mỗi trang, bấm là gửi góp ý
- [ ] Đếm ẩn danh, có báo rõ và tắt được: bao nhiêu người chạy xong việc đầu, bỏ ở bước nào. Không ghi nội dung họ gõ
- [ ] Mỗi tháng sửa ba chỗ nhiều người kẹt nhất, ghi lại đã sửa gì

### 14. Người khác cùng làm

- [ ] Hướng dẫn thêm một loại việc, một giao diện, một ngôn ngữ mà không cần biết hết code
- [ ] Chuẩn bị sẵn vài việc nhỏ cho người mới tham gia
- [ ] Tự động thử trên trình duyệt thật ở mỗi lần đẩy code

### Thứ tự làm

1. **Dùng được ngay:** mục 1, 2, 7 và nút góp ý ở mục 13. Sau đó nhờ người thật thử
2. **Đáng quay lại:** mục 3, 8, 9
3. **Làm việc thật:** mục 4, 10, 11, và "Chạy thử với API thật" bên dưới
4. **Đi rộng:** mục 5, 6, 12, 14

Mục 15 chạy riêng, không chặn các chặng trên.

Chỉ sang chặng sau khi người mới tự làm xong việc đầu mà không cần ai chỉ.

### 15. Chế độ dev (3AM) và máy chủ Rust

Giống VS Code và Antigravity: tự viết code, hoặc giao cho nhiều agent rồi duyệt từng bản sửa. 104 việc nằm ở [docs/TODO-DEV.md](docs/TODO-DEV.md). Làm gì trước, làm gì sau: [docs/KE-HOACH-3AM.md](docs/KE-HOACH-3AM.md).

- [x] Đợt 0: hợp đồng và khung
- [ ] Đợt 1 và 2: nền Rust xong; giao diện xong 28 trên 29 việc
- [ ] Đợt 3 và 4: bộ não, nhiều agent, xong 15 trên 28 việc. Mới chạy trên bản sao để tập, với model giả
- [ ] Đợt 5: an toàn, xong 3 trên 7 việc. Agent đã bị khóa ghi, khóa đọc thư mục nhà và khóa mạng trên cả ba hệ, chờ người ngoài soát (S5-7) rồi mới dùng cho code thật
- [ ] Đợt 6 tới 8: dạy, đóng gói, thử thật
- [x] Chạy lại 3 test cần PowerShell (28-12-2026): cả ba đều qua, PowerShell hết treo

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

Cách nối từng hãng: [docs/ket-noi-ai.md](docs/ket-noi-ai.md).

- [ ] Thử đăng nhập Claude bằng `ant auth login`, không dán key
- [ ] Thử Muse của Meta qua "Hãng khác", rồi thêm mức suy nghĩ và giá của nó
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
