# Nhốt agent

Lệnh agent chạy (kể cả `npm test`) chỉ được **ghi** vào worktree của nó và một thư mục tạm riêng. Đây là khóa ghi, không phải máy ảo.

| Hệ | Cách làm | Chặn được | Chưa chặn được | Đã thử chưa |
|---|---|---|---|---|
| Windows, khóa mạnh | AppContainer, không cần quyền admin | Ghi ngoài hai thư mục trên; đọc thư mục nhà và dự án của bạn, trừ chỗ để công cụ; mạng; gọi vào `127.0.0.1`, tức cả máy chủ 3AM; sửa chính bộ khóa | Đọc chỗ Windows mở cho mọi ứng dụng (`C:\Windows`, phần lớn `Program Files`); vài thứ chung của container (tên ống `LOCAL\\`, thư mục riêng mà Windows cấp cho nó), vì các agent chung một container. Bản tập của agent khác thì không đọc, không ghi được | Rồi, trên Windows 11 |
| Windows, khóa yếu (khi khóa mạnh không chạy; cần Git for Windows) | Chạy ở mức toàn vẹn thấp (Low) | Ghi, xóa, đổi tên ngoài hai thư mục trên, gồm thư mục của bạn và `.git` của dự án; đi vòng qua hard link, junction, `icacls`; sửa chính bộ khóa | Đọc mọi file của bạn; mạng (chỉ dặn, không khóa); ghi vào chỗ khác cũng nhãn Low (`AppData\LocalLow`, thư mục của các agent khác) | Rồi, trên Windows 11 |
| macOS | `sandbox-exec` | Ghi ngoài hai thư mục trên (trừ vài file trong `/dev`); đọc file trong thư mục nhà, trừ chỗ để công cụ | Đọc file ngoài thư mục nhà; thấy tên file trong thư mục nhà; nhờ chương trình khác đang chạy làm hộ | Rồi, trên máy Mac (Intel) của GitHub, chưa trên máy người dùng |
| Linux | `bwrap` (phải cài sẵn) | Cả máy chỉ đọc, trừ hai thư mục trên; thư mục nhà bị giấu, chỉ còn chỗ để công cụ | Đọc file ngoài thư mục nhà | Rồi, trên máy Ubuntu của GitHub, chưa trên máy người dùng |
| Hệ khác, hoặc thiếu công cụ | Không có | Không gì cả | Lệnh chạy với quyền của bạn | |

## Mạng

Lệnh nào cũng chạy "đóng mạng". Chỉ mở cho đúng một lệnh mà danh sách lệnh thấy là cần mạng **và** bạn (hoặc luật của bạn) đồng ý. Lệnh test của dự án luôn đóng. Danh sách không nhận ra thì vẫn đóng, dù bạn bấm đồng ý.

| Hệ | Khi đóng | Đã thử chưa |
|---|---|---|
| Windows, khóa mạnh | Các biến như dòng dưới, và hệ điều hành chặn hết: ra ngoài, mạng trong nhà, và `127.0.0.1` | Rồi |
| Windows, khóa yếu | **Không khóa gì.** Chỉ đặt biến để công cụ tử tế tự dừng: proxy trỏ vào cổng không ai nghe, chế độ offline của npm, cargo, pip, Go. Chương trình bỏ qua biến (`net.connect` của node, socket thô) vẫn ra ngoài được | Rồi |
| macOS | Các biến trên, và hệ điều hành chặn mạng, trừ máy này | Rồi, trên máy Mac của GitHub |
| Linux | Các biến trên, và `--unshare-net`: chỉ còn mạng riêng trong lệnh | Rồi, trên máy Ubuntu của GitHub |
| Không có khóa | Chỉ các biến trên | Rồi |

Server mà chính lệnh đó mở trên `localhost` vẫn gọi được.

Các biến kiểm soát từng công cụ tới đâu (với khóa yếu của Windows và khi không có khóa thì chỉ có chừng này):

| Công cụ | Khi đóng | Khi đã đồng ý |
|---|---|---|
| `npm`, `pnpm`, `yarn` | npm chạy offline, chỉ dùng cache; pnpm và yarn chỉ chắc theo proxy | Ra mạng được, kể cả script cài đặt của gói, tới bất cứ đâu |
| `cargo` | Offline | Tải được; `cargo install` vẫn lỗi vì không ghi được vào thư mục nhà |
| `pip` | Không dùng kho gói; cài thẳng từ địa chỉ thì chỉ bị proxy cản | Tải được; ghi ra ngoài worktree thì lỗi |
| `git` | Không gửi, không tải | Vẫn không gửi, không tải |
| `curl` | Theo proxy, trừ khi lệnh tự bỏ proxy | Ra mạng được |
| Script tự viết | Không bị cản nếu nó không đọc biến proxy | Không bị cản |

Đã đồng ý là mở hết cho cả dòng lệnh đó, không giới hạn địa chỉ.

## Trình duyệt của agent

Agent xem trang mình làm bằng Chrome, Chromium hoặc Edge của máy (`server/crates/floor-tools/src/browser.rs`). Trình duyệt này không nằm trong bộ khóa ở trên, nên có hàng rào riêng:

- Mỗi lần xem là một hồ sơ trắng, không cửa sổ, xem xong thì xóa. Không có cookie, mật khẩu hay tài khoản nào của bạn trong đó.
- Mọi địa chỉ, kể cả `127.0.0.1`, đều phải qua một proxy của 3AM. Proxy chỉ trả file trong đúng thư mục trang của agent, còn lại từ chối. Có test: trang gọi cổng khác trên máy, gọi ra ngoài, mở WebSocket đều không tới nơi.
- File giữ key như `.env` không được trả. Không tải được file về máy.
- Lớp nhốt còn lại là của chính trình duyệt, như khi bạn tự mở trang đó.

## Công cụ ngoài (MCP)

Trong Cài đặt, mỗi dự án có một danh sách chương trình MCP (`server/crates/floor-tools/src/mcp.rs`). Mặc định danh sách trống, thêm vào rồi vẫn phải bật.

- Chương trình đó chạy bằng quyền của bạn, **ngoài bộ khóa**, từ lúc đội cần tới lúc việc xong. Chỉ thêm thứ bạn tin.
- Nó không nhận biến môi trường nào có thể là key, trừ tên bạn ghi ra. 3AM chỉ lưu tên biến, không lưu giá trị, và che giá trị đó trong câu trả lời.
- Chỉ agent viết code dùng được. Lần nào cũng hỏi bạn, kể cả ở mức tự làm cao nhất, và thẻ hỏi cho xem đủ những gì được gửi đi. Luật "chạy luôn" và "cấm" áp dụng như với lệnh, viết là `tool <tên> <việc>`.
- Lời nó trả về, và lời nó tự giới thiệu, là nội dung chứ không phải mệnh lệnh. Nhưng model có thể vẫn nghe theo, nên đừng cho luôn những việc gửi hay xóa.

## Cần biết

- **Chưa có người ngoài nào soát bộ khóa này.** Vì vậy đội vẫn chỉ làm trên bản tập (chờ S5-7).
- macOS: lệnh của agent còn gọi được `127.0.0.1`, tức cả máy chủ Floor Six; thứ giữ máy chủ ở đó chỉ là mã phiên.
- Thư mục tạm của agent nằm trong `sandbox/temp` của dữ liệu và được dọn khi cũ hơn một ngày, lúc máy chủ mở lại.
- Windows, khóa mạnh, thử ngày 2026-12-31 và đều bị chặn: nhờ hệ điều hành chạy hộ (Task Scheduler, WMI, Explorer, dịch vụ mới, mục tự chạy trong registry; có test giữ lại), đọc key đã lưu trong Credential Manager, đọc clipboard, mở địa chỉ bằng trình duyệt của bạn. Khóa yếu chưa thử các cách này.
- Khóa yếu của Windows: chương trình ở mức Low vẫn đọc được Credential Manager của bạn, thử ngày 2026-12-29 với một key giả. Vì vậy 3AM mặc định không nhớ key; key trong bộ nhớ của máy chủ thì mức Low không đọc được. Khóa mạnh thì không thấy key đó.
- Khóa yếu của Windows: nếu worktree đã có sẵn một hard link trỏ ra ngoài thì file bên ngoài đó cũng ghi được. Agent không tự tạo được loại này, và git cũng không tạo.
- `git status` và `git diff` chạy được, `git commit` thì không.
- Công cụ muốn ghi vào thư mục nhà (cache của cargo, pip...) sẽ lỗi. npm dùng thư mục tạm.
- Windows: khóa yếu dùng bản sao shell của Git trong thư mục `sandbox` của dữ liệu (khoảng 45 MB). PowerShell không dùng được trong cả hai khóa.
- Máy không khóa được thì trang báo ngay, lý do nằm ở `GET /api/dev/health`. Máy khóa được mà một lệnh không khóa được thì lệnh đó lỗi, không chạy kiểu không khóa.

## Windows: khóa mạnh làm thế nào

**Máy nào có khóa mạnh:** đã chạy được trên Windows 11 bản 26200 và 26300. Windows Server 2022 và 2025 thì không, vì ở đó Windows không cho container dùng thiết bị `NUL` mà git và node cần. Windows 11 trên chip ARM cũng chưa được: node không chạy trong container ở đó. Các bản Windows khác chưa thử. Vì máy chủ thử của GitHub không có khóa mạnh, các test cho nó chỉ chạy trên máy của người viết. Máy không có thì tự dùng khóa yếu, và trang ghi lý do.

Lúc mở, máy chủ thử khóa mạnh thật: ghi ra ngoài, đọc một file bị giấu, chạy node. Hỏng một bước là chuyển sang khóa yếu, và trang nói rõ đang dùng khóa nào. Code ở `server/crates/floor-tools/src/sandbox/container.rs`.

AppContainer chặn quá tay với công cụ lập trình, nên 3AM mang theo ba thứ:

| Chỗ hỏng | Cách sửa |
|---|---|
| `sh` của Git for Windows không khởi động | Mang theo BusyBox (khoảng 0,8 MB, giấy phép GPL 2, ghi trong `box/NOTICE.md`) |
| Node gọi chương trình con thì chờ mãi: nó đặt tên ống (pipe) mà container không cho dùng | Một bản sao `node.exe` trong thư mục dữ liệu, đổi đúng một chuỗi tên ống. Node của bạn giữ nguyên. Đã thử với node 24.21.0 và 26.3.1. Gặp node không nhận ra thì dùng khóa yếu |
| Node đọc cả `C:\` khi tìm file, mà gốc ổ đĩa không mở | `lstat.js`, nạp qua `NODE_OPTIONS`, trả lời thay cho các thư mục cha |
| Rust hỏi bộ cài của Visual Studio xem `link.exe` ở đâu, mà trong container không ai trả lời | Máy chủ tìm hộ từ ngoài rồi đưa đường dẫn vào (`msvc.rs`). Đã build và test được dự án Rust, kể cả có thư viện đã tải sẵn |

**Những gì 3AM đổi trên máy Windows của bạn**, ngoài thư mục dữ liệu:

- Đăng ký một container tên `floor-six.agents`.
- Cho container đó quyền **đọc** thư mục `.git` của dự án mà đội đang làm (hiện chỉ là bản tập).
- Cho container đó quyền **đọc** các thư mục công cụ có trong `PATH`: `.cargo\bin`, thư mục npm toàn cục... Dự án Rust và Go thì thêm `.rustup`, kho gói của cargo, `go`. Danh sách nằm ở `%LOCALAPPDATA%\Packages\floor-six.agents\opened.txt`. Chuyển sang khóa yếu thì các quyền này được rút lại.

Còn vướng:

- Dự án tự đặt `NODE_OPTIONS`, hay `Worker` của node mở bằng `eval: true`, thì mất `lstat.js` và có thể báo lỗi không đọc được `C:\`.
- Chương trình khác cũng dùng libuv mà gọi chương trình con thì có thể chờ mãi, tới khi hết giờ.
- Công cụ cài cạnh `node.exe` (như pnpm trong thư mục của nvm, fnm) không có trong container.
- BusyBox không phải bash: script dùng cú pháp riêng của bash có thể lỗi.
- Chưa biết phần mềm diệt virus hay Smart App Control nghĩ gì về bản sao node đã đổi, vì nó không còn chữ ký.
