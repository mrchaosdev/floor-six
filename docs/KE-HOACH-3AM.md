# Kế hoạch 3AM: dễ dùng, nhẹ, vui

Đích đến: nhiều người tự tải về, dùng lại lần hai, rồi rủ người khác. Mã như U2-25 trỏ tới [TODO-DEV.md](TODO-DEV.md), nơi ghi điều kiện xong của từng việc. Việc không có mã là ý mới.

## Ba lời hứa, và cách biết là đã giữ

| Lời hứa | Coi là đạt khi | Hiện nay (31-12-2026) |
|---|---|---|
| Dễ dùng | 4 trên 5 người mới tự làm xong việc đầu trong 5 phút, không ai chỉ | Chưa có người ngoài nào thử |
| Nhẹ hơn | Đo cùng máy, cùng dự án, tốn ít RAM và mở nhanh hơn VS Code, Cursor, Antigravity | RAM bằng ba phần mười VS Code, mở nhanh ngang, lúc nghỉ tốn CPU ngang ([số đo](dev-speed.md)). Chưa đo Cursor, Antigravity |
| Vui | Người thử tự khoe ảnh hoặc clip mà không ai nhờ | Có ruộng, có roi, có ảnh và clip để khoe. Chưa có người ngoài nào thử |

Cả ba đều vô nghĩa nếu đội không làm được trên code thật. Hiện đội chỉ làm trên bản tập, nên chặng 2 là chặng quyết định.

## Chặng 1: nền chắc, dễ dùng thấy ngay

- [x] Chạy lại 3 bài test cần PowerShell sau khi khởi động lại máy
- [x] Chạy kiểm tra trên GitHub cho macOS và Linux: cả hai đã qua (30-12-2026)
- [x] Cây thư mục cao hơn, trước chỉ thấy vài file
- [x] Khai tên cho git ngay trong trang, khỏi gõ lệnh
- [x] Gõ `@` thêm được cả thư mục (U2-25)
- [x] Tìm trong dự án: kết quả hiện dần, dừng được (U2-16)
- [x] Nút dọn các bản tập cũ
- [x] Lần mở đầu tiên có người dẫn từng bước, bỏ qua được, không có key vẫn đi hết (L6-5)
- [x] Bản diễn thử có thêm `Ctrl+I` và xem ảnh
- [x] Mỗi lỗi hay gặp đều có nút sửa, không chỉ có câu báo
- [ ] Đo VS Code, Cursor và Antigravity cùng điều kiện, ghi cả chỗ 3AM thua (D8-3). Xong VS Code; Cursor và Antigravity chưa cài trên máy đo

## Chặng 2: làm được việc thật

An toàn:

- [x] Chặn mạng trên Windows (S5-6), bằng AppContainer, [không cần quyền admin](dev-sandbox.md)
- [x] Chặn agent đọc thư mục nhà (S5-2), trừ chỗ để công cụ, trên cả ba hệ. Trên macOS và Linux file ngoài thư mục nhà vẫn đọc được
- [x] Agent trên Windows không đọc, không ghi được bản tập của nhau
- [x] Đường tải mã nguồn BusyBox kèm bản phát hành cho Windows (giấy phép GPL bắt buộc): lệnh đóng gói tự lấy về, git đối chiếu đúng commit, thiếu file đó thì không ra bản nháp
- [x] Chạy thử phần khóa trên macOS và Linux (S5-2), trên máy của GitHub
- [ ] Cất key trên Linux, thử Keychain trên máy Mac thật (S5-3). Đã chạy trên máy của GitHub, còn thử trên một máy Mac của người dùng
- [ ] Soát an ninh, do người chưa viết phần này làm (S5-7)
- [ ] Sửa hết lỗi nặng, rồi mới mở cho dự án thật

AI thật, khi chủ dự án có key và muốn thử:

- [ ] Claude (M3-2), địa chỉ kiểu OpenAI (M3-3), Gemini (M3-4). Mã đã có cho cả ba, qua test với máy chủ giả, chưa gọi API thật
- [ ] Key sai báo ngay, quá tải thì chờ, mất mạng thì làm tiếp khi có lại (M3-5)
- [ ] Chỉnh lời dặn từng vai theo kết quả thật (M3-12)
- [ ] So số tiền 3AM tính với hóa đơn bên bán
- [x] Báo trước giá ước tính trước khi giao việc: lấy từ các việc cũ của đội, dưới ba việc thì chưa có số
- [ ] Dùng 3AM sửa chính Floor Six, mười việc (D8-4)

## Chặng 3: nhẹ hơn, có số để chứng minh

- [ ] Bài đo chạy tự động, bản nào nặng hơn mức đã đặt thì báo hỏng (D8-3). Đã tự động cho dung lượng trang; RAM và CPU còn phải chạy tay `build/measure.mjs --check`
- [ ] Đo khi mở nhiều giờ liền. Đã đo 30 phút, chưa thấy rò bộ nhớ
- [x] Đo với `node_modules` lớn: 40.000 file ghi vào lúc 3AM đang mở, CPU đã giảm một nửa
- [x] Đo năm agent cùng viết: máy chủ 13 MB. Mặc định vẫn là ba, chỉnh được tới sáu
- [x] CPU lúc nghỉ xuống dưới 5% một nhân, trước là 10 tới 17%. Thủ phạm là trang văn phòng cũ vẫn vẽ ngầm phía sau, nay bỏ hẳn khi mở 3AM; cảnh ruộng cũng ngủ khi không ai làm gì
- [x] Mở nhanh hơn: phông chữ nằm sẵn trong trang, không còn chờ Google Fonts
- [x] Rà file tải về, bỏ phần không dùng: bỏ 3,2 MB ảnh xem trước cho mạng xã hội, file zip Windows còn 8,6 MB, trước là 10 MB
- [x] Trang mở lên chỉ tải thứ đang thấy, phần khác tải sau: 3AM không còn tải trang văn phòng, có máy chủ thật thì không tải cả bản diễn thử
- [ ] So mở bằng trình duyệt với cửa sổ riêng, chọn theo số đo (P7-3)
- [x] Bảng so sánh công khai, kèm cách đo để ai cũng tự đo lại được: [compare.md](compare.md)

## Chặng 4: vui, và có thứ để khoe

- [x] Bắp lớn dần theo tiến độ
- [x] Nhận việc xong thì thu hoạch: gốc rạ và một giỏ bắp mỗi hàng
- [x] Mỗi đứa một tính: câu nói riêng khi xong, khi bị trả lại, khi bị quất
- [x] Bấm một nút ra ảnh của việc vừa xong. Không lộ code, tên dự án hay key
- [x] Clip ngắn của việc vừa xong: mười giây, MP4, quay ngay trong trình duyệt. Chỉ diễn lại điều có trong nhật ký, không lộ code hay tên file
- [x] Xem lại cả việc như xem phim, tua nhanh được: mỗi người một hàng, chỗ bị trả lại bấm vào là tới
- [x] Bảng trong ngày: ai làm nhiều, ai bị trả lại nhiều, ai ăn roi nhiều (trong Các việc)
- [x] Vài sự kiện hiếm trên ruộng: mưa, trâu đi lạc, trăng theo đúng pha thật
- [x] Đổi quần áo cho từng đứa: bảy kiểu đội đầu, sáu kiểu áo, mặc ở mọi chỗ có mặt họ, kể cả ảnh khoe. Đặt tên thì có từ trước
- [x] Tắt hết được bằng một nút, cho người chỉ muốn làm việc (Cài đặt, mục Cho vui, hoặc Ctrl+K)

Luật của phần này: không che việc đang làm, không làm chậm, không giả vờ là roi làm agent nhanh hơn.

## Chặng 5: đội giỏi hơn

- [x] Nhiều việc cùng lúc, không lẫn nhau (T4-8)
- [ ] Agent mở trang vừa làm, bấm thử, chụp ảnh nộp kèm (T4-14, U2-27)
- [x] Tới chỗ định nghĩa, tìm nơi dùng, báo lỗi khi đang gõ (T4-15)
- [ ] Lập chỉ mục dự án, không giúp gì thì bỏ (T4-16)
- [ ] Nối công cụ ngoài qua MCP, mặc định tắt (T4-13)
- [x] Bộ chấm 20 việc code thật (D8-1): [cách dùng](../eval/README.md). Mới chạy với câu trả lời soạn sẵn, chưa chạy với AI thật
- [ ] Một agent so với cả đội, thua thì ghi là thua (D8-2)

## Chặng 6: tới tay mọi người

Cài đặt:

- [ ] Chạy file đóng gói trên máy trắng (P7-2)
- [x] Trang văn phòng nối được AI thật trong bản đóng gói (P7-1). Đã thử với hãng giả, chưa gọi API thật
- [ ] Bộ cài Windows, macOS, Linux, gỡ ra sạch (P7-4 tới P7-6). Windows và Linux xong. macOS đã chạy bản thật trên máy của GitHub, cả hai loại chip, còn thử trên máy Mac của người dùng
- [ ] Ký bộ cài, để máy không cảnh báo người tải
- [ ] Tự động phát hành, báo có bản mới nhưng không tự cài (P7-7, P7-8). Báo bản mới đã xong; tự động phát hành đã viết, chưa chạy lần nào

Người dùng thật:

- [ ] Ba lập trình viên và hai người mới dùng thử, ngồi xem mà không nhắc (D8-5)
- [ ] Sửa ba chỗ nhiều người kẹt nhất, rồi thử lại với người khác
- [ ] Thử trình đọc màn hình (D8-6)

Giới thiệu:

- [ ] README mở đầu bằng một clip ngắn và một nút tải. Đã có clip, cả của 3AM; nút tải thêm khi có bản phát hành đầu tiên
- [x] Trang diễn thử chạy ngay trên web, không cần cài, có nút cài đặt ở cuối
- [ ] Tài liệu và video cài đặt, nói rõ cả giới hạn (D8-7)
- [ ] Bài kể: khi nào một AI là đủ, khi nào cần cả đội, dùng số từ D8-2
- [ ] Giới thiệu trong nhóm lập trình tiếng Việt trước, sửa theo góp ý, rồi mới lên Show HN và Product Hunt
- [ ] Việc nhỏ dán nhãn sẵn cho người muốn góp code. Danh sách đã có, chỗ thiếu nào cũng đã thử: [small-tasks.md](small-tasks.md). Còn mở thành issue trên GitHub, dán nhãn `good first issue`

## Thứ tự

1. Chặng 1, vì thấy khác ngay và số đo VS Code cho biết lời hứa "nhẹ" có thật không.
2. Chặng 2. Không phát hành trước khi qua S5-7.
3. Chặng 3 và 4 làm xen nhau, mỗi đợt một ít.
4. Năm người dùng thử ngay sau chặng 2, không chờ mọi thứ đẹp.
5. Chặng 5 theo thứ người dùng thử thấy thiếu.
6. Phần còn lại của chặng 6.

## Cần chủ dự án

- Key API, tự dán vào Cài đặt, với mức tiền thấp
- Một người soát an ninh
- Năm người dùng thử
- Một máy Mac để thử
- Quyết định có mua chứng chỉ ký hay không
- Bấm phát hành
