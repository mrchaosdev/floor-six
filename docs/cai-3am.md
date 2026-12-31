# Cài 3AM lên máy

English: [3am.md](3am.md)

3AM là bàn làm việc cho một dự án code nhỏ: file, trình soạn code, terminal, git và một đội agent. Nó mở trong trình duyệt và chỉ trả lời máy của bạn.

**Chưa làm được:** agent chỉ làm trên bản tập của một dự án mẫu, chưa làm trên code của bạn. Phần khóa agent trong thư mục của nó chưa được người ngoài soát lại. Còn xem file, viết code, terminal và git thì dùng được với mọi thư mục.

## Cách 1: tải file về chạy

1. Tải file cho máy bạn ở [Releases](https://github.com/mrchaosdev/floor-six/releases) rồi giải nén. Chưa có bản nào ở đó thì dùng cách 2.
2. Mở `3am`. Một cửa sổ chữ hiện ra, rồi trang mở trong trình duyệt. Còn mở cửa sổ đó thì 3AM còn chạy.
3. File chưa có chữ ký số. Windows sẽ báo lạ: bấm **More info**, rồi **Run anyway**. macOS chặn lần đầu: vào **System Settings**, **Privacy & Security**, bấm **Open Anyway**. Chỉ làm vậy với file tải từ trang trên. File `.sha256` bên cạnh để kiểm tra tải về có nguyên vẹn không. File `busybox-w32-...-source` là mã nguồn của một công cụ nằm trong bản Windows, không cần tải để dùng 3AM.

Cần có [git](https://git-scm.com/downloads), và [Node.js](https://nodejs.org) để chạy test của dự án tập. 3AM không cài gì vào máy: muốn bỏ thì ngắt AI trong đó, xóa chương trình và thư mục dữ liệu ghi bên dưới.

## Cách 2: tải code về chạy

Cần git, Node.js 22 trở lên và [Rust](https://rustup.rs) 1.96 trở lên.

```bash
git clone https://github.com/mrchaosdev/floor-six
cd floor-six
npm run 3am:try
```

`3am:try` diễn trọn một việc bằng câu trả lời soạn sẵn: không cần key, không tốn tiền. `npm run 3am` là bản thật. Lần đầu phải dựng hết nên mất vài phút. `npm run 3am:pack` làm ra đúng file như ở Releases.

## Nối AI

Ở trang đầu tiên, hoặc sau này trong **Cài đặt**:

- **Claude**, key tạo ở [platform.claude.com](https://platform.claude.com/keys/api-keys).
- **Địa chỉ riêng của bạn**: API nào nói kiểu Chat Completions của OpenAI cũng được. Gõ địa chỉ tới hết `/v1`, gõ key, bấm **Lấy danh sách model**. Bên đó không có danh sách thì tự gõ tên.

Nối cả hai cũng được, rồi chọn model cho từng agent. **Thử** hỏi một câu ngắn và cho biết model có dùng được công cụ không. Không dùng được thì agent không làm việc với nó được.

Ghi giá model của bạn, tính bằng đô la cho một triệu token, miễn phí thì ghi 0. Không có giá thì việc có đặt mức tiền sẽ không chạy với model đó.

Key chỉ nằm trong bộ nhớ: mở lại phải dán lại, và lệnh của agent không với tới được. Bạn có thể cho nhớ trong Credential Manager của Windows, Keychain của macOS, hoặc kho mà `secret-tool` dùng trên Linux. **Máy Windows nào chỉ chạy được khóa yếu thì test hay script agent chạy có thể đọc được key ở đó** (đã thử; với khóa mạnh thì không đọc được), nên key đó hãy đặt mức tiền thấp ở bên bán. Key không bao giờ nằm trong file của 3AM. Những gì agent đọc được gửi tới địa chỉ bạn nối.

## Dùng hằng ngày

- **Mở dự án:** bấm vào thư mục trong danh sách, hoặc dán địa chỉ GitHub để tải code về đúng chỗ đang chọn. Thư mục chưa có git thì có nút tạo.
- **Giao việc cho đội:** viết ở khung bên phải, gõ `@` để thêm file, hoặc bấm một mẫu có sẵn. Bạn duyệt kế hoạch rồi nhận kết quả. Năm bước ở trên cùng cho biết việc đang tới đâu và có đang chờ bạn không.
- **Sửa vài dòng:** chọn dòng trong file, bấm `Ctrl+I`, nói cần đổi gì, rồi nhận hoặc bỏ. `Ctrl+Z` trả lại như cũ.
- **Commit:** ở mục Git, đánh dấu cả file, hoặc mở file ra rồi chỉ thêm vài đoạn.
- **Luật riêng của dự án:** viết vào `AGENTS.md` ở thư mục gốc. Đội đọc nó trước mỗi việc.
- **Biên bản:** ở Giấy tờ của việc, chép tất cả thành Markdown để dán vào pull request.
- **Xem lại cả việc:** việc đã xong chạy lại như phim, nhanh tới 16 lần. Bấm dấu đỏ để xem phần nào bị trả lại và vì sao.
- **Chỉ làm việc:** nông trại, roi và mọi trò khác tắt bằng một nút, trong Cài đặt, mục Cho vui, hoặc bằng `Ctrl+K`.

- **Bản mới:** Cài đặt, mục 3AM, bấm **Xem ngay**. Muốn tự xem mỗi ngày thì bật ở đó, mặc định là tắt. 3AM chỉ hỏi GitHub số của bản mới nhất, GitHub thấy địa chỉ mạng của máy bạn như mọi lần vào web. Không có gì tự cài.

`Ctrl+K` tìm mọi lệnh và file. Hiện đội và `Ctrl+I` chỉ làm trên bản tập.

## Dữ liệu nằm đâu

| Hệ điều hành | Thư mục |
|---|---|
| Windows | `%LOCALAPPDATA%\Floor Six` |
| macOS | `~/Library/Application Support/Floor Six` |
| Linux | `~/.local/share/floor-six` |

Trong đó có các việc, bản tập, đội của bạn và nhật ký lỗi. `3am --help` cho xem các tùy chọn, ví dụ đổi cổng.
