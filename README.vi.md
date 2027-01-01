# Floor Six

**Xem sáu agent AI chia nhau một việc. Rồi tự biết có cần tới sáu không.**

[**Mở trên trình duyệt**](https://mrchaosdev.github.io/floor-six/). Không cần key, không cần đăng ký. [English](README.md)

![Sáu agent trong văn phòng pixel chia việc, làm song song, trả lại tấm poster ghi sai ngày, rồi đưa ra một kết quả](docs/images/demo.gif)

Phần lớn công cụ agent chỉ cho bạn xem câu trả lời. Floor Six cho bạn xem cả quá trình làm.

- **Ai biết gì.** Mỗi agent chỉ nhận phiếu việc của mình. Bấm vào một agent để xem nó được đưa gì và không thấy gì.
- **Xem lỗi bị bắt.** Poster ghi Chủ nhật, người kiểm tra trả lại. Cho người kiểm tra nghỉ thì lỗi nào lọt?
- **Học qua bảy bài ngắn.** Có một bài về lúc nào một agent là đủ.
- **Tự chia việc.** Được góp ý cách chia, thêm hai người của riêng bạn, gửi kế hoạch bằng một đường link.
- **Mang kết quả về.** In ra, hoặc lưu thành Word, Excel, file lịch. Hoặc chép một câu lệnh để AI miễn phí nào cũng làm theo cách đó.
- **Xem lại.** Kéo lại cả lần chạy, dừng đúng chỗ bị trả về.

Có [25 việc làm sẵn](https://mrchaosdev.github.io/floor-six/viec/), từ sinh nhật tới chia tiền lương. Bạn gõ con số của mình thì mọi thứ tính lại theo. Phần này không có AI nào viết, và trang ghi rõ như vậy.

Trang có tiếng Việt và tiếng Anh, dùng được trên điện thoại, và mở được khi mất mạng sau lần đầu. Mọi thứ bạn làm nằm trong trình duyệt của bạn.

## Cho AI thật vào làm

Muốn dùng model thật thì chạy trên máy bạn. Cần Node.js 22 trở lên.

```bash
npm install
npm run dev
```

Sau đó mở "Nối API" và nối Claude, GPT, Gemini, DeepSeek, GLM, hoặc bất cứ thứ gì nói chuyện kiểu OpenAI, như [Ollama](https://ollama.com). Bạn thêm được file của mình và đặt số tiền tối đa cho một việc. Từng bước: [docs/ket-noi-ai.md](docs/ket-noi-ai.md). Cách hoạt động và key đi đâu: [docs/live-ai.md](docs/live-ai.md) (tiếng Anh).

Phần này còn mới. Nó đã chạy với một model Ollama và với Gemini thật bằng key miễn phí. Key miễn phí không có model lớn và chỉ được gọi vài lần mỗi phút, nên đội tự dùng model nhỏ hơn và chờ khi cần. Các API khác tới giờ mới thử với máy chủ giả.

Không muốn gõ? Bấm micro cạnh ô nhập rồi nói. Chrome và Edge đổi tiếng thành chữ trên máy chủ của Google và Microsoft.

## 3AM, cho người viết code

![3AM chạy việc mẫu: kế hoạch có giá, ba agent mỗi người một bản sao, một lượt kiểm tra, năm file được đọc và commit](docs/images/3am.gif)

Một bàn làm việc cho dự án nhỏ: file, chỗ sửa code, terminal, test, git và cả đội trên một màn hình. [Trên web](https://mrchaosdev.github.io/floor-six/?look=night) là bản diễn sẵn. Trên máy bạn thì nó làm thật, trên một bản sao để tập. Cần thêm git và [Rust](https://rustup.rs) 1.96:

```bash
npm run 3am:try   # đi hết một việc với câu trả lời soạn sẵn: không key, không tốn tiền
npm run 3am       # làm thật
```

**Chưa dùng được cho code thật của bạn.** Chưa có người ngoài nào soát phần nhốt agent, nên việc chỉ chạy trên bản sao để tập. [Từng bước cài](docs/cai-3am.md), [chặn được những gì](docs/dev-sandbox.md), [so với VS Code](docs/compare.md).

## Góp một tay

[CONTRIBUTING.md](CONTRIBUTING.md) chỉ cách thêm một việc mẫu, một giao diện hoặc một ngôn ngữ. Có sẵn [việc nhỏ cho người mới](docs/small-tasks.md), viết tiếng Việt cũng được. Code sắp xếp ra sao: [docs/code.md](docs/code.md). Sắp làm gì: [TODO.md](TODO.md).

## Giấy phép

[MIT](LICENSE). Người và phòng do [Kenney](https://kenney.nl) vẽ, CC0. Hình file trong 3AM là [Catppuccin Perfect Icons](https://github.com/thang-nm/Catppuccin-Perfect-Icons) của thang-nm và [Catppuccin](https://github.com/catppuccin/vscode-icons), MIT, giấy phép nằm trong `src/dev/icons.json`. Phông chữ theo SIL Open Font License, nằm trong `public/fonts`.
