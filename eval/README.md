# Bộ chấm: 20 việc code thật

Dùng để biết đội làm được tới đâu, và đổi lời dặn, model hay số người thì khá lên hay tệ đi. Mỗi việc nằm trong tiệm tạp hóa mẫu, giao bằng một đoạn tiếng Việt như người thật viết. Đội không bao giờ thấy bài chấm.

| Lệnh | Để làm gì |
|---|---|
| `npm run eval:check` | Kiểm chính bộ chấm: việc nào cũng trượt lúc đầu và đạt với lời giải mẫu. Không cần key, có trong `npm test` |
| `node eval/run.mjs --list` | Xem 20 việc |
| `node eval/run.mjs --script server/crates/floor-team/scripts/repair.json --only three-mistakes` | Chạy thử trọn vòng bằng câu trả lời soạn sẵn, không tốn tiền |
| `node eval/run.mjs --model claude-sonnet-5-6 --most 5` | Chạy thật, **tốn tiền**. Key đặt trong biến `FLOOR_EVAL_KEY` |
| `node eval/run.mjs --report eval-results.local` | Bảng kết quả |

Trước khi chạy cần `cargo build --release -p floor-server` trong thư mục `server`.

## Chạy thật

- `--most` là số tiền tối đa cho cả đợt, bắt buộc phải ghi. `--budget` là mức cho một việc, mặc định 0,5 đô la. Lượt gọi đang dở vẫn có thể vượt mức một chút, nên hãy đặt thêm mức tiền ở bên bán.
- `--coders 1,3` làm mỗi việc hai lần: một người viết code, rồi ba người. Người chia việc và người soát có mặt ở cả hai lần, nên đây **chưa phải** là "một agent so với cả đội" (D8-2).
- `--times 3` làm mỗi việc ba lần. Model trả lời mỗi lần một khác, nên một lần không nói lên gì nhiều.
- API kiểu OpenAI: `--address https://.../v1 --price vào,ra,đã-lưu`, giá tính cho một triệu token.
- Việc nào xin chạy lệnh ngoài danh sách đều bị từ chối. Mọi thứ nằm trong thư mục tạm và được xóa sau đó, thêm `--keep` để giữ lại dự án mà xem.

## Thế nào là đạt

Phải đủ cả ba:

1. Test cũ còn nguyên chỗ và vẫn xanh, kể cả khi đội sửa nội dung của chúng: lúc chấm dùng lại bản gốc.
2. Test do đội viết cũng xanh. Với việc yêu cầu viết test, test đó phải phát hiện được các lỗi cố ý cài vào.
3. Bài chấm giấu kín xanh.

Bảng có cột "Likely between": với ngần ấy lần chạy, tỉ lệ thật nằm trong khoảng nào với độ chắc 95%. Hai khoảng chồng lên nhau nhiều thì chưa kết luận được bên nào hơn. Lần nào hỏng vì mạng hay máy chủ thì không tính, và được ghi riêng.

## Giới hạn

Việc nào cũng nhỏ, bằng JavaScript, trong một dự án chừng mười file. Điểm cao ở đây không có nghĩa là làm tốt trên dự án lớn hay ngôn ngữ khác.
