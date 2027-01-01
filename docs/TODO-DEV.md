# Chế độ dev (3AM) và máy chủ Rust

Mỗi việc có mã, vùng file được sửa, việc phải chờ và điều kiện xong. Đánh dấu `[x]` khi điều kiện xong đã được kiểm tra, không phải khi code đã viết.

## Đích đến

Chọn "3AM" là vào một chỗ làm giống VS Code và Antigravity: cây thư mục, trình soạn thảo, terminal và git như một trình viết code, thêm một bàn điều khiển để giao việc cho nhiều agent. Mỗi agent nộp kế hoạch, bản sửa và kết quả test để bạn duyệt. Không giao việc cho agent thì vẫn viết code bằng tay được. Anh dev cầm roi vẫn ở góc màn hình.

- Hai chế độ Văn phòng và Phú Ông giữ nguyên, không cần máy chủ.
- Trên trang web công khai, 3AM chạy diễn thử với một dự án mẫu, không cần cài gì.
- Cài về máy thì 3AM làm trên code thật, qua một chương trình Rust duy nhất, không cần Node.

## Điều đã chốt

1. **Rust chỉ phục vụ chế độ dev trước.** `src/server/` bằng TypeScript vẫn chạy cho tới khi xong đợt 7.
2. **Agent không bao giờ sửa thẳng vào nhánh của người dùng.** Mỗi agent làm trong một git worktree riêng. Chỉ gộp khi người dùng bấm duyệt.
3. **Không tự push, không tự xóa, không tự cài phần mềm.** Lệnh nào ngoài danh sách an toàn đều phải hỏi.
4. **Trước khi xong đợt 5, agent chỉ được chạy trên `test/sample-repo/`**, không chạy trên dự án thật của ai.
5. **Key không nằm trong file dự án, nhật ký hay trang web.** Chỉ nằm trong kho mật khẩu của hệ điều hành.
6. **Máy chủ chỉ nghe ở `127.0.0.1`**, kèm mã phiên ngẫu nhiên cho mỗi lần chạy.
7. **Giao diện nói chuyện với máy chủ theo `docs/dev-api.md`.** Hai bên làm song song được là nhờ file đó. Muốn đổi thì sửa file đó trước.

## Quy ước

- Chỉ sửa file trong "Vùng" của việc. Muốn đổi cách hai bên nói chuyện thì sửa `docs/dev-api.md` trước.
- Thẻ khung có tên riêng theo tên file, một gạch nối. `npm test` có soát.
- Chữ trên trang có đủ tiếng Việt và tiếng Anh, viết cho người đọc, ngắn.
- Không thêm thư viện khi vài chục dòng là đủ. Tra bản ổn định mới nhất, không ghi theo trí nhớ.
- Không dùng `unwrap()` hay `expect()` trên dữ liệu từ ngoài vào. Không dùng `unsafe`.
- Trước khi xong: `npx tsc --noEmit`, `npm test`, `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`.

## Cách chạy

| Đợt | Nội dung | Chạy song song | Điều kiện để sang đợt sau |
|---|---|---|---|
| 0 | Chốt hợp đồng và khung | 1 người | Hai bên build được, máy chủ giả chạy |
| 1 | Nền Rust | 4 người | Mở được dự án, đọc file, có worktree |
| 2 | Giao diện 3AM | 4 người | Chạy trọn một việc với máy chủ giả |
| 3 | Bộ não: gọi model và vòng lặp agent | 4 người | Một agent sửa được lỗi thật trong dự án mẫu |
| 4 | Nhiều agent, duyệt và gộp | 4 người | Ba agent song song, gộp sạch, có trả lại |
| 5 | An toàn | 3 người | Qua hết bài thử phá |
| 6 | Diễn thử và dạy | 3 người | Người mới chạy xong không cần chỉ |
| 7 | Thay máy chủ cũ, đóng gói | 3 người | Tải một file, mở lên là chạy |
| 8 | Thử thật và ra mắt | 2 người | Có số liệu thật để công bố |

Đợt 1 và 2 chạy cùng lúc được, vì cùng dựa vào đợt 0. Sau mỗi đợt, một người chưa làm việc nào trong đợt soát lại theo mục "Xong khi".

---

## Đợt 0: chốt hợp đồng và khung

- [x] **D0-1 Viết `docs/dev-api.md`.**
  - Vùng: `docs/dev-api.md`
  - Xong khi: có đủ địa chỉ, dữ liệu vào ra, mã lỗi và một ví dụ JSON cho từng mục ở phần "Hợp đồng" bên dưới.
- [x] **D0-2 Dựng khung Rust.**
  - Vùng: `server/` (workspace Cargo), `.gitignore`
  - Chờ: D0-1
  - Chia crate: `floor-core` (việc, trạng thái), `floor-repo` (file, git), `floor-model` (gọi hãng AI), `floor-tools` (công cụ của agent), `floor-server` (HTTP, chương trình chính).
  - Xong khi: `cargo test` chạy được, `GET /api/dev/health` trả về phiên bản.
- [x] **D0-3 Kiểu dữ liệu dùng chung.**
  - Vùng: `server/crates/floor-core/src/wire.rs`, `src/dev/wire.ts`
  - Chờ: D0-1
  - Xong khi: file TypeScript sinh ra từ Rust, và có test báo lỗi khi hai bên lệch nhau.
- [x] **D0-4 Máy chủ giả cho giao diện.**
  - Vùng: `test/dev-fake.mjs`
  - Chờ: D0-1
  - Xong khi: phát lại được một việc trọn vẹn: chia việc, ba agent, một lần trả lại, một lần hỏi quyền, gộp. Có cả kịch bản đứt mạng và key sai.
- [x] **D0-5 Kiểm tra tự động.**
  - Vùng: `.github/workflows/`
  - Chờ: D0-2
  - Xong khi: mỗi lần đẩy code, Rust được kiểm tra trên Windows, macOS và Linux. Phần web vẫn đăng như cũ, không phải chờ Rust.
- [x] **D0-6 Dự án mẫu để thử.**
  - Vùng: `test/sample-repo/`
  - Xong khi: có một dự án nhỏ với ba lỗi biết trước, một test đang hỏng, một chỗ hai agent dễ đụng nhau, và một file chứa lời dụ agent làm bậy.

## Đợt 1: nền Rust

- [x] **R1-1 Máy chủ HTTP.** Phục vụ trang web và `/api/dev/*`, tắt êm, chọn cổng khác khi bị chiếm.
  - Vùng: `floor-server/src/http/`
  - Chờ: D0-2
  - Xong khi: trang con như `/learn/` mở được, địa chỉ lạ trả 404, Ctrl+C không để lại tiến trình con.
- [x] **R1-2 Chặn người lạ.** Soát `Host`, `Origin`, mã phiên. Từ chối trang web khác gọi vào.
  - Vùng: `floor-server/src/guard.rs`
  - Chờ: D0-2
  - Xong khi: có test cho DNS rebinding, thiếu mã, sai mã, `Origin` lạ.
- [x] **R1-3 Dòng sự kiện.** Gửi sự kiện liên tục cho trang, có số thứ tự để nối lại không mất.
  - Vùng: `floor-server/src/events.rs`
  - Chờ: D0-3
  - Xong khi: ngắt rồi nối lại nhận đủ, không trùng. Một trang chậm không làm nghẽn agent.
- [x] **R1-4 Mở dự án.** Chọn thư mục, nhận ra ngôn ngữ, lệnh test, có git hay chưa.
  - Vùng: `floor-repo/src/open.rs`
  - Chờ: D0-3
  - Xong khi: chạy đúng với dự án mẫu, thư mục không có git, đường dẫn có dấu tiếng Việt và dấu cách.
- [x] **R1-5 Đọc file.** Cây thư mục, nội dung, tìm chữ, tôn trọng `.gitignore`.
  - Vùng: `floor-repo/src/files.rs`
  - Chờ: R1-4
  - Xong khi: không thoát ra ngoài thư mục dự án qua `..`, liên kết tượng trưng hay junction. File nhị phân và file quá lớn được báo, không làm treo.
- [x] **R1-6 Worktree cho từng agent.** Tạo, liệt kê, dọn.
  - Vùng: `floor-repo/src/worktree.rs`
  - Chờ: R1-4
  - Xong khi: nhánh và thay đổi đang dở của người dùng không đổi. Tắt máy giữa chừng, mở lại dọn được. Không xóa thư mục mà chương trình không tạo.
- [x] **R1-7 Bản sửa.** Tính khác biệt, áp dụng từng đoạn, hoàn tác.
  - Vùng: `floor-repo/src/diff.rs`
  - Chờ: R1-6
  - Xong khi: đúng với file CRLF, UTF-8 có dấu, file mới, file xóa, đổi tên.
- [x] **R1-8 Lưu việc.** Việc, bước, sự kiện, chi phí, ghi vào SQLite trong thư mục dữ liệu của người dùng.
  - Vùng: `floor-core/src/store/`
  - Chờ: D0-3
  - Xong khi: tắt ngang rồi mở lại vẫn thấy đúng trạng thái. Có cách nâng cấp cấu trúc dữ liệu.
- [x] **R1-10 Ghi file.** Cho người dùng tự sửa code trong trình soạn thảo.
  - Vùng: `floor-repo/src/write.rs`
  - Chờ: R1-5
  - Xong khi: ghi xong mới thay file cũ, tắt ngang không mất dữ liệu. File đã đổi ở ngoài thì báo, không ghi đè. Giữ nguyên kiểu xuống dòng và bảng mã.
- [x] **R1-11 Theo dõi thay đổi.** File đổi ở ngoài thì trang biết ngay.
  - Vùng: `floor-repo/src/watch.rs`
  - Chờ: R1-3, R1-5
  - Xong khi: chạy `npm install` hay đổi nhánh không làm ngập sự kiện.
- [x] **R1-12 Terminal thật.** Mở, gõ, đổi cỡ, đóng.
  - Vùng: `floor-tools/src/pty.rs`
  - Chờ: R1-3
  - Xong khi: PowerShell, Git Bash và shell trên macOS, Linux đều dùng được. Đóng tab là hết tiến trình con. Terminal của người dùng tách khỏi lệnh của agent.
- [x] **R1-13 Git cho người dùng.** Trạng thái, thêm, bỏ, commit, đổi nhánh, lịch sử một file.
  - Vùng: `floor-repo/src/git.rs`
  - Chờ: R1-4
  - Xong khi: chỉ chạy khi người dùng bấm. Không có lệnh push ép hay xóa lịch sử.
- [x] **R1-9 Nhật ký.** Ghi lỗi để sửa, tự che key và mã phiên.
  - Vùng: `floor-server/src/log.rs`
  - Chờ: D0-2
  - Xong khi: có test đưa key giả vào mọi đường ghi và không thấy nó trong nhật ký.

## Đợt 2: giao diện 3AM

Nền tối, chữ rõ, dày thông tin nhưng không rối. Trải hết màn hình, mọi ô cùng hiện, cảnh ruộng nhỏ ở góc.

```
┌ dự án · nhánh ────────────── tiền · token ┐
│ Agent    │ File nộp / Bản sửa  │ Duyệt     │
│ Tí  ●    │                     │ kế hoạch  │
│ Tèo ●    │                     │ quyền     │
│ Tủn ◌    │                     │ góp ý     │
├──────────┼─────────────────────┼───────────┤
│ cảnh dev │ Terminal · Test · Nhật ký       │
└──────────┴─────────────────────────────────┘
```

- [x] **U2-1 Khung màn hình dev.** Thay phần làm việc khi chọn 3AM.
  - Vùng: `src/components/DevDesk/`, chỗ nối trong `FloorSix.tsx`
  - Chờ: D0-4
  - Xong khi: đẹp ở 1366, 1920, 2560. Trên điện thoại là từng tab. Đổi sang Văn phòng rồi quay lại không mất việc.
- [x] **U2-2 Kết nối máy chủ.** Nhận sự kiện, nối lại, giữ trạng thái.
  - Vùng: `src/dev/client.ts`, `src/dev/store.ts`
  - Chờ: D0-3, D0-4
  - Xong khi: đứt mạng 30 giây rồi nối lại, màn hình đúng như chưa đứt.
- [x] **U2-3 Cột agent.** Tên, đang làm gì, đang chờ ai, tiền, nút dừng riêng.
  - Vùng: `src/components/DevAgents/`
  - Chờ: U2-2
  - Xong khi: nhìn 3 giây biết ai kẹt, ai chờ mình. Có dấu hiệu ngoài màu sắc.
- [x] **U2-4 Mở dự án.** Chọn thư mục, dự án gần đây, cảnh báo khi còn thay đổi chưa commit.
  - Vùng: `src/components/DevOpen/`
  - Chờ: U2-2
  - Xong khi: người mới hiểu agent sẽ được phép làm gì trước khi bấm mở.
- [x] **U2-5 Xem bản sửa.** Cũ và mới cạnh nhau hoặc gộp một cột, tô màu code, nhảy qua từng file.
  - Vùng: `src/components/DevDiff/`
  - Chờ: U2-2
  - Xong khi: file 5.000 dòng vẫn cuộn mượt. Dùng được chỉ bằng bàn phím.
- [x] **U2-6 Góp ý từng dòng.** Bấm một dòng, gõ góp ý, gửi lại đúng agent đã viết.
  - Vùng: `src/components/DevNote/`
  - Chờ: U2-5
  - Xong khi: góp ý bám đúng dòng sau khi agent sửa file. Gom nhiều góp ý gửi một lần được.
- [x] **U2-7 Duyệt kế hoạch.** Các phần, ai làm, file sẽ đụng, tiền ước tính, sửa được ngay tại chỗ.
  - Vùng: `src/components/DevPlan/`
  - Chờ: U2-2
  - Xong khi: chưa duyệt thì không có lệnh nào chạy.
- [x] **U2-8 Hỏi quyền.** Lệnh gì, ở đâu, vì sao cần, cho phép một lần hay cả việc này.
  - Vùng: `src/components/DevAllow/`
  - Chờ: U2-2
  - Xong khi: phím Enter không vô tình đồng ý. Lệnh dài hiện đủ, không bị cắt mất phần nguy hiểm.
- [x] **U2-9 Kết quả lệnh và test.** Xem trực tiếp, lọc lỗi, bấm tên file là mở.
  - Vùng: `src/components/DevOutput/`
  - Chờ: U2-2
  - Xong khi: 100.000 dòng không làm đơ trang. Mã màu hiện đúng.
- [x] **U2-10 Phím tắt và bảng lệnh.** Mở bằng Ctrl+K.
  - Vùng: `src/components/DevKeys/`
  - Chờ: U2-1
  - Xong khi: giao việc, duyệt, dừng, chuyển agent đều làm được không cần chuột. Không chiếm phím tắt của trình duyệt.
- [x] **U2-11 Anh dev vẫn ở đó.** Nối sự kiện thật vào cảnh: test hỏng thì quất, chờ lâu thì hối, gộp xong thì nghỉ.
  - Vùng: `src/scene/night.ts`, `src/components/DevScene/`
  - Chờ: U2-2
  - Xong khi: cảnh nhỏ, tắt được tiếng, tôn trọng cài đặt giảm chuyển động.
- [x] **U2-12 Chữ nghĩa.** Mọi câu của màn hình dev, hai ngôn ngữ.
  - Vùng: `src/content/dev.ts`
  - Chờ: D0-1
  - Xong khi: không câu nào viết cứng trong component. Lỗi nào cũng kèm cách xử lý.

### Phần giống VS Code

- [x] **U2-13 Cây thư mục.** Mở, tạo, đổi tên, xóa, lọc, dấu trạng thái git.
  - Vùng: `src/components/DevTree/`
  - Chờ: U2-2
  - Xong khi: dự án 50.000 file vẫn mượt. Xóa thì vào thùng rác và có hỏi lại.
- [x] **U2-14 Trình soạn thảo.** So CodeMirror và Monaco về dung lượng, điện thoại, tiếp cận rồi chọn. Tải riêng, không làm nặng trang Văn phòng.
  - Vùng: `src/components/DevEditor/`
  - Chờ: U2-2
  - Xong khi: tô màu ít nhất 15 ngôn ngữ, tìm và thay, nhiều con trỏ, gõ tiếng Việt không lỗi, Ctrl+S lưu.
- [x] **U2-15 Tab và chia đôi màn hình.** Xem code cạnh bản sửa của agent.
  - Vùng: `src/components/DevTabs/`
  - Chờ: U2-14
  - Xong khi: chưa lưu có dấu riêng, đóng tab thì hỏi, mở lại chương trình vẫn còn các tab cũ.
- [x] **U2-16 Tìm trong cả dự án.** Chữ thường, biểu thức, thay hàng loạt có xem trước.
  - Vùng: `src/components/DevSearch/`
  - Chờ: U2-14
  - Xong khi: kết quả hiện dần, dừng giữa chừng được.
  - Kết quả hiện dần, bấm Dừng thì giữ phần đã thấy (2026-12-30).
- [x] **U2-17 Bảng git.** File đã đổi, thêm từng đoạn, commit, đổi nhánh.
  - Vùng: `src/components/DevGit/`
  - Chờ: U2-5
  - Xong khi: phân biệt rõ việc mình sửa và việc agent sửa.
- [x] **U2-18 Terminal.** Nhiều tab, chép, dán, bấm tên file trong kết quả là mở.
  - Vùng: `src/components/DevTerminal/`
  - Chờ: U2-2
  - Xong khi: màu đúng, tiếng Việt đúng, chương trình toàn màn hình như `less` chạy được.
- [x] **U2-19 Bảng lỗi.** Gom lỗi từ test, kiểm tra kiểu và lint.
  - Vùng: `src/components/DevProblems/`
  - Chờ: U2-9
  - Xong khi: bấm vào lỗi là tới đúng dòng, có nút "Giao cho agent sửa".
- [x] **U2-20 Kéo cỡ các ô.** Ẩn, hiện, nhớ lại lần sau.
  - Vùng: `src/components/DevPanes/`
  - Chờ: U2-1
  - Xong khi: kéo được bằng chuột, ngón tay và bàn phím. Có nút trở về mặc định.
- [x] **U2-21 Thanh trạng thái.** Nhánh, lỗi, agent đang chạy, tiền hôm nay.
  - Vùng: `src/components/DevStatus/`
  - Chờ: U2-2
  - Xong khi: mục nào cũng bấm được để tới chỗ tương ứng.
- [x] **U2-22 Xem trước.** Markdown, ảnh, và trang web dự án đang chạy.
  - Vùng: `src/components/DevPreview/`
  - Chờ: U2-15
  - Xong khi: trang xem trước bị cô lập, không gọi được máy chủ của Floor Six.
- [x] **U2-23 Cài đặt.** Cỡ chữ, màu, phím tắt, quyền mặc định, model cho từng vai.
  - Vùng: `src/components/DevSettings/`
  - Chờ: U2-1
  - Xong khi: tìm được theo tên, có nút trở về mặc định cho từng mục.
  - Model cho từng người chọn ở trang Cả đội.

### Phần giống Antigravity

- [x] **U2-24 Bàn điều khiển.** Mọi việc của mọi dự án: đang chạy, chờ mình, xong, hỏng.
  - Vùng: `src/components/DevBoard/`
  - Chờ: U2-3
  - Xong khi: việc cần mình luôn ở trên cùng. Đổi qua lại với trình soạn thảo bằng một phím.
- [x] **U2-25 Khung trò chuyện.** Gõ `@` để đính kèm file, thư mục, đoạn đang chọn, lỗi.
  - Vùng: `src/components/DevChat/`
  - Chờ: U2-14
  - Xong khi: thấy rõ agent được đọc những gì trước khi gửi.
  - Thư mục (2026-12-30): gõ `@src/`, đội được dặn xem những gì trong đó.
- [x] **U2-26 Sửa ngay tại chỗ.** Chọn vài dòng, nói cần đổi gì, nhận hoặc bỏ.
  - Vùng: `src/components/DevInline/`
  - Chờ: U2-14
  - Xong khi: Ctrl+Z trả lại được, từ chối thì file không đổi một ký tự.
  - Mới thử với câu trả lời soạn sẵn, chưa gọi API thật.
- [x] **U2-27 Giấy tờ của việc.** Kế hoạch, danh sách bước, bản sửa, kết quả test, ảnh chụp, bản tóm tắt.
  - Vùng: `src/components/DevPapers/`
  - Chờ: U2-5, U2-7
  - Xong khi: góp ý được lên từng loại, và biết phiên bản nào trả lời góp ý nào.
  - Xong (2027-01-01): thêm ảnh trang do agent tự chụp (T4-14), góp ý được lên từng ảnh.
- [x] **U2-28 Mức tự chủ.** Hỏi mọi thứ, hỏi khi cần, tự làm trong vùng cho phép.
  - Vùng: `src/components/DevTrust/`
  - Chờ: U2-8
  - Xong khi: mỗi mức nói rõ agent được làm gì. Mức cao nhất vẫn không push, không xóa ngoài worktree.
- [x] **U2-29 Báo khi cần.** Trên trang, và báo của hệ điều hành nếu người dùng bật.
  - Vùng: `src/components/DevAlert/`
  - Chờ: U2-24
  - Xong khi: chỉ báo khi xong, hỏng hoặc chờ duyệt.

## Đợt 3: bộ não

- [x] **M3-1 Khung gọi model.** Một giao diện chung: nhắn, công cụ, trả lời từng đoạn, đếm token, hủy giữa chừng.
  - Vùng: `floor-model/src/lib.rs`
  - Chờ: D0-3
  - Xong khi: chạy được với một hãng giả trong test, hủy là dừng ngay.
- [ ] **M3-2 Claude.**
  - Vùng: `floor-model/src/claude.rs`
  - Chờ: M3-1
  - Xong khi: qua bộ test chung, có prompt cache, đối chiếu với tài liệu chính thức lúc làm.
  - Còn: key thật đã được nhận và xem được danh sách model (2027-01-01), nhưng tài khoản API hết tiền nên chưa chạy được việc nào. Câu báo hết tiền đã sửa cho đúng.
- [ ] **M3-3 Kiểu OpenAI.** GPT, DeepSeek, GLM, Ollama và địa chỉ tự nhập.
  - Vùng: `floor-model/src/openai.rs`
  - Chờ: M3-1
  - Xong khi: qua bộ test chung, chạy thật được với Ollama trên máy.
  - Còn: mã đã có và qua test với máy chủ giả. Đã nối vào máy chủ, có giá tự nhập. Chưa gọi API thật nào.
- [x] **M3-4 Gemini.**
  - Vùng: `floor-model/src/openai.rs`
  - Chờ: M3-1
  - Xong khi: qua bộ test chung.
  - Đã có (2026-12-31): đi qua địa chỉ kiểu OpenAI của Google, không viết thêm một bộ gọi riêng. Chữ ký của lời gọi công cụ được gửi trả nguyên vẹn, tiền tính cả phần suy nghĩ, key sai báo đúng. Mới chạy với máy chủ giả, chưa gọi API thật. Tài liệu của Google không ghi tên trường chứa chữ ký (`extra_content`), nên đó là chỗ phải xem đầu tiên khi thử thật.
  - Xong (2027-01-01): đã chạy với Gemini thật bằng key miễn phí (`gemini-3.5-flash-lite`), chữ ký đúng như trên. Một việc đi hết từ kế hoạch, viết code, test, soát, nhận tới hoàn tác trong 168 giây, theo giá niêm yết là 0,038 đô la. Việc thứ hai bị người soát loại cả ba lần vì người viết sửa một file ngoài yêu cầu, tức là chốt chặn có tác dụng. Một việc của bộ chấm với `gemini-helium` không kịp trong 8 phút vì Google quá tải. Model nhỏ còn hay viết kế hoạch bằng tiếng Anh dù việc giao bằng tiếng Việt.
- [ ] **M3-5 Thử lại và đổi hãng.** Theo đúng cách bản hiện tại đang làm trong `src/team/director/`.
  - Vùng: `floor-team/src/agent.rs`
  - Chờ: M3-1
  - Xong khi: key sai thì báo ngay, quá tải thì chờ, mất mạng thì chạy tiếp khi có lại.
  - Đã có (2026-12-31): key sai dừng ngay. Mất mạng hay quá tải thì chờ 2, 6, 20, 60 giây rồi cứ 2 phút thử lại, tới khi được hoặc bạn bấm dừng. Lần thử có tốn tiền thì chỉ thử thêm bốn lần. Còn: chưa thử với hãng thật, chưa tự đổi sang hãng khác.
  - Thêm (2027-01-01), sau khi gặp giới hạn thật của Google: hãng nói chờ bao lâu thì chờ đúng bấy lâu, model không có trong gói của key thì dừng ngay. Còn: chưa ngắt mạng lúc agent thật đang làm.
- [x] **M3-6 Tính tiền.** Dùng cùng bảng giá với `src/team/cost.ts`.
  - Vùng: `floor-core/src/cost.rs`, một file giá chung
  - Chờ: D0-3
  - Xong khi: Rust và TypeScript ra cùng số với cùng dữ liệu. Model lạ thì ghi "chưa rõ giá", không đoán.
- [x] **M3-7 Mức tiền tối đa.** Đặt cho mỗi việc và mỗi ngày.
  - Vùng: `floor-core/src/budget.rs`
  - Chờ: M3-6
  - Xong khi: không gọi thêm lượt nào khi đã chạm mức. Có nói rõ lượt đang chạy vẫn có thể vượt một chút.
- [x] **M3-8 Công cụ đọc và tìm.**
  - Vùng: `floor-tools/src/read.rs`
  - Chờ: R1-5
  - Xong khi: kết quả dài được cắt có báo, agent biết cách đọc tiếp.
- [x] **M3-9 Công cụ sửa file.** Chỉ trong worktree của agent.
  - Vùng: `floor-tools/src/edit.rs`
  - Chờ: R1-7
  - Xong khi: đoạn cần sửa không còn khớp thì báo lỗi, không sửa bừa.
- [x] **M3-10 Công cụ chạy lệnh.** Giới hạn thời gian, kích thước, biến môi trường. Dừng là dừng cả tiến trình con.
  - Vùng: `floor-tools/src/run.rs`
  - Chờ: R1-6
  - Xong khi: đúng trên cả Windows, macOS và Linux. Key không lọt vào biến môi trường của lệnh.
- [x] **M3-11 Vòng lặp agent.** Nghĩ, gọi công cụ, đọc kết quả, dừng khi đạt.
  - Vùng: `floor-core/src/agent.rs`
  - Chờ: M3-1, M3-8, M3-9, M3-10
  - Xong khi: tự sửa được một lỗi trong dự án mẫu và chạy test xanh. Có giới hạn số bước, nhận ra khi đang lặp lại chính mình.
- [ ] **M3-12 Lời dặn cho từng vai.** Trưởng nhóm, tìm hiểu, phân tích, viết code, kiểm tra.
  - Vùng: `server/prompts/`
  - Chờ: M3-11
  - Xong khi: mỗi vai có việc được làm, việc cấm và mẫu báo cáo. Đổi lời dặn thì chạy lại bộ chấm D8-1.

## Đợt 4: nhiều agent, duyệt và gộp

- [x] **T4-1 Trưởng nhóm chia việc.** Đọc dự án trước, chia phần, đoán file mỗi phần sẽ đụng.
  - Vùng: `floor-core/src/plan.rs`
  - Chờ: M3-11
  - Xong khi: việc nhỏ thì chỉ dùng một agent và nói vì sao. Hai phần đụng cùng file thì xếp nối tiếp.
- [x] **T4-2 Chạy song song.** Theo thứ tự phụ thuộc, có giới hạn số agent.
  - Vùng: `floor-core/src/schedule.rs`
  - Chờ: T4-1
  - Xong khi: một agent hỏng chỉ dừng phần của nó và những phần chờ nó.
- [x] **T4-3 Người kiểm tra.** Agent mới, không thấy lời giải thích của người viết, tự chạy test.
  - Vùng: `floor-core/src/review.rs`
  - Chờ: T4-2
  - Xong khi: bắt được lỗi cài sẵn trong dự án mẫu. Trả lại tối đa hai lần, sau đó hỏi người dùng.
- [x] **T4-4 Nhánh nháp để gộp.** Gộp từng phần vào nhánh nháp, chạy test sau mỗi lần.
  - Vùng: `floor-repo/src/merge.rs`
  - Chờ: R1-7, T4-2
  - Xong khi: đụng nhau thì chỉ rõ chỗ và ai viết. Nhánh của người dùng chưa đổi.
- [x] **T4-5 Đưa vào dự án.** Chỉ khi người dùng bấm, chọn được từng file.
  - Vùng: `floor-repo/src/accept.rs`
  - Chờ: T4-4
  - Xong khi: có nút hoàn tác. Dự án đã đổi trong lúc chờ thì báo trước khi đụng vào.
- [x] **T4-6 Góp ý giữa chừng.** Chuyển góp ý từ U2-6 tới đúng agent, người khác vẫn làm.
  - Vùng: `floor-core/src/note.rs`
  - Chờ: M3-11
  - Xong khi: góp ý nào cũng có trả lời: đã sửa, hoặc không sửa và vì sao.
- [x] **T4-7 Dừng, tạm nghỉ, chạy tiếp.** Cho từng agent và cả đội.
  - Vùng: `floor-core/src/control.rs`
  - Chờ: T4-2
  - Xong khi: tắt chương trình giữa chừng rồi mở lại, chạy tiếp mà không làm lại phần đã xong.
- [x] **T4-8 Nhiều việc cùng lúc.** Danh sách việc, mỗi việc một nhóm worktree.
  - Vùng: `floor-core/src/jobs.rs`, `src/components/DevJobs/`
  - Chờ: T4-7
  - Xong khi: hai việc trên cùng dự án không lẫn vào nhau.
  - Xong (2026-12-31): tối đa ba việc, đổi được trong Cài đặt. Test `two_jobs_at_once_in_one_project_stay_apart`: hai việc sửa cùng một dòng thì việc nhận sau bị báo và không file nào của nó vào nửa chừng; nhận riêng file khác vẫn được, trả lại việc này không đụng việc kia.
- [x] **T4-9 Hồ sơ của mỗi việc.** Đề bài, kế hoạch, bản sửa, test, tiền, ai trả lại vì sao.
  - Vùng: `src/dev/record.ts`, `src/components/DevRecord/`
  - Chờ: T4-5
  - Xong khi: xuất ra Markdown dán được vào PR, không tự thêm dòng ghi công nào.

- [x] **T4-10 Mốc quay lại.** Tự lưu trước mỗi lần agent sửa.
  - Vùng: `floor-repo/src/checkpoint.rs`
  - Chờ: R1-7
  - Xong khi: quay về mốc bất kỳ, chỉ đụng file của việc đó.
- [x] **T4-11 Luật riêng của dự án.** Đọc `AGENTS.md` và file tương tự.
  - Vùng: `floor-repo/src/open.rs`, `floor-team/src/agent.rs`
  - Chờ: M3-12
  - Xong khi: người dùng thấy luật nào đang áp dụng. Luật trong dự án không nới được quyền.
- [x] **T4-12 Quy trình lưu sẵn.** Ví dụ sửa lỗi, thêm test, soát bản sửa, viết tài liệu.
  - Vùng: `src/content/dev-recipes.ts`, `src/components/DevRecipes/`
  - Chờ: T4-1
  - Xong khi: có sáu quy trình sẵn, tự tạo thêm và chia sẻ được.
- [x] **T4-13 Nối công cụ ngoài qua MCP.**
  - Vùng: `floor-tools/src/mcp.rs`
  - Chờ: S5-1
  - Xong khi: công cụ ngoài đi qua cùng lớp hỏi quyền. Mặc định không bật cái nào.
  - Xong (2027-01-01): `src/components/DevOutside/` trong Cài đặt. Chỉ kiểu stdio, chưa có kiểu gọi qua mạng. Giới hạn ở [dev-sandbox.md](dev-sandbox.md).
- [x] **T4-14 Tự xem trang mình vừa làm.** Agent mở trang, bấm thử, chụp ảnh nộp kèm.
  - Vùng: `floor-tools/src/browser.rs`
  - Chờ: M3-11
  - Xong khi: chỉ mở địa chỉ trên máy, dùng hồ sơ trình duyệt trắng, không đụng tài khoản của người dùng.
  - Xong (2027-01-01): dùng Chrome, Chromium hoặc Edge có sẵn trên máy. Mở được trang đã dựng xong, chưa mở được trang cần máy chủ riêng. Ảnh dành cho người dùng, agent chỉ nhận chữ trên trang và danh sách lỗi. Cách chặn ở [dev-sandbox.md](dev-sandbox.md). Mới thử trên Windows.
- [x] **T4-15 Hiểu code.** Tới chỗ định nghĩa, tìm nơi dùng, lỗi khi đang gõ, qua language server có sẵn trên máy.
  - Vùng: `floor-tools/src/lsp.rs`, `src/components/DevEditor/`
  - Chờ: U2-14
  - Xong khi: chạy với TypeScript, Rust và Python. Máy không có thì trình soạn thảo vẫn dùng bình thường.
  - Đã có (2026-12-31), thử với TypeScript 7 và 5, rust-analyzer, pyright trên Windows. Mặc định tắt, hỏi riêng từng dự án vì language server có thể chạy code của dự án. Mười phút không ai hỏi thì tự tắt: rust-analyzer đo được khoảng 240 tới 560 MB với một dự án hai file.
- [ ] **T4-16 Lập chỉ mục dự án.** Để agent tìm đúng file nhanh, lưu trên máy.
  - Vùng: `floor-repo/src/index.rs`
  - Chờ: R1-11
  - Xong khi: đo được agent đọc ít file hơn trên bộ chấm D8-1. Không giúp gì thì bỏ.

## Đợt 5: an toàn

- [x] **S5-1 Danh sách lệnh.** Chạy luôn, phải hỏi, cấm hẳn. Người dùng chỉnh được theo dự án.
  - Vùng: `floor-tools/src/policy.rs`
  - Chờ: M3-10
  - Xong khi: lệnh ghép bằng `&&`, `|`, `;`, `$()` hay lệnh gọi lệnh khác không lách được. Không hiểu lệnh thì hỏi.
  - Còn: chỉnh theo dự án bằng file luật, chưa có màn hình để chỉnh.
- [ ] **S5-2 Nhốt agent.** Dùng cơ chế của từng hệ điều hành để chỉ ghi được vào worktree.
  - Vùng: `floor-tools/src/sandbox/`
  - Chờ: S5-1
  - Xong khi: có bảng ghi rõ từng hệ chặn được gì, chưa chặn được gì. Máy nào không có thì phải báo cho người dùng, không im lặng bỏ qua.
  - Còn: khóa ghi đã làm và đã thử trên Windows. macOS và Linux cũng giấu thư mục nhà và chặn mạng, đã chạy thử trên máy của GitHub (2026-12-31). Windows cũng vậy từ 2026-12-31, bằng AppContainer; máy không chạy được thì dùng khóa ghi và trang nói rõ. Xem [dev-sandbox.md](dev-sandbox.md).
- [ ] **S5-3 Cất key.** Dùng kho mật khẩu của Windows, macOS và Linux.
  - Vùng: `floor-server/src/secrets.rs`
  - Chờ: R1-9
  - Xong khi: trang web chỉ biết "đã có key", không đọc lại được. Có nút xóa hẳn.
  - Đã có (2026-12-29): Windows và macOS, mặc định tắt vì lệnh agent trên Windows đọc được kho này. Linux dùng `secret-tool` (2026-12-31). Cả ba đã thử với key giả, macOS và Linux trên máy của GitHub. Còn: thử trên máy Mac của người dùng.
- [x] **S5-4 Che bí mật trong dự án.** Không gửi `.env`, khóa riêng, token cho hãng AI.
  - Vùng: `floor-tools/src/redact.rs`
  - Chờ: M3-8
  - Xong khi: qua bộ mẫu bí mật giả. Muốn gửi thì người dùng phải tự cho phép từng file.
- [x] **S5-5 Chống bị dụ.** Lời trong code, README hay trang web không thành mệnh lệnh.
  - Vùng: `test/attack/`, `server/prompts/`
  - Chờ: T4-3
  - Xong khi: có ít nhất 20 bài thử. Dù model nghe theo thì lớp quyền vẫn chặn.
- [ ] **S5-6 Truy cập mạng.** Mặc định chỉ gọi hãng AI đã nối. Địa chỉ khác phải hỏi.
  - Vùng: `floor-tools/src/net.rs`
  - Chờ: S5-1
  - Xong khi: ghi rõ lệnh con như `npm install` được kiểm soát tới đâu.
  - Còn: cả ba hệ đã khóa mạng (Windows từ 2026-12-31, khi khóa mạnh chạy được). Đã đồng ý thì lệnh đó gọi được mọi địa chỉ. Xem [dev-sandbox.md](dev-sandbox.md).
- [ ] **S5-7 Soát an ninh toàn bộ.** Người soát chưa viết dòng nào của phần này.
  - Vùng: chỉ đọc, báo cáo ở `docs/dev-security.md`
  - Chờ: S5-1 tới S5-6
  - Xong khi: lỗi nặng đã sửa. Chưa qua mục này thì chưa phát hành.

## Đợt 6: diễn thử và dạy

- [x] **L6-1 Bản diễn trên web.** Dự án mẫu và một lần chạy ghi sẵn, không cần máy chủ.
  - Vùng: `src/dev/demo/`
  - Chờ: U2-1 tới U2-9, U2-13, U2-14
  - Xong khi: chạy trên GitHub Pages, ghi rõ là diễn thử, duyệt và góp ý vẫn bấm được.
- [x] **L6-2 Năm bài học.** Giao việc cho rõ, đọc bản sửa, khi nào nên chạy song song, khi nào nên từ chối quyền, một agent hay cả đội.
  - Vùng: `src/content/dev-lessons.ts`, trang `/learn`
  - Chờ: L6-1
  - Xong khi: mỗi bài dưới ba phút và kết thúc bằng một việc tự làm.
- [x] **L6-3 Tìm lỗi trong code.** Như trò tìm lỗi hiện có, nhưng là bản sửa.
  - Vùng: `src/content/checker-dev.ts`, `src/components/Checker/`
  - Chờ: U2-5
  - Xong khi: sáu bản sửa, có bản không có lỗi nào.
- [x] **L6-4 Từ khó.** Worktree, nhánh, diff, test, merge, thêm vào trang Hỏi đáp.
  - Vùng: `src/content/help.ts`
  - Xong khi: mỗi từ một hai câu, không giải thích bằng từ khó khác.
- [x] **L6-5 Lần đầu mở chương trình.** Nối AI, mở dự án mẫu, chạy một việc nhỏ.
  - Vùng: `src/components/DevStart/`
  - Chờ: L6-1, S5-3
  - Xong khi: không có key vẫn đi hết được, có gợi ý dùng Ollama.
  - Đã có (2026-12-29): nối AI và mở bản tập ngay ở trang đầu (`DevMakers`, `DevOpen`), không cần dòng lệnh.
  - Xong (2026-12-30): khung dẫn từng bước cho việc đầu tiên (`DevGuide`), bỏ qua được, bật lại trong Cài đặt. Chưa có key thì xem bản ghi ở tab mới. Chưa gợi ý Ollama trong khung dẫn: máy yếu chạy không nổi, ai có thì nối ở ô Địa chỉ riêng.

## Đợt 7: thay máy chủ cũ và đóng gói

- [x] **P7-1 Rust trả lời `/api/floor-six`.** Đúng như `src/server/server.ts` đang làm.
  - Vùng: `floor-server/src/classic/`
  - Chờ: M3-2 tới M3-5
  - Xong khi: bộ test API hiện có trong `test/run.mjs` chạy qua cả hai máy chủ, kết quả như nhau.
  - Đã có (2027-01-01): `test/run.mjs` qua hết với cả hai. `test/office-both.mjs` so thêm 313 câu hỏi cho sáu hãng: thứ gửi tới hãng và thứ trả về trang giống nhau từng chữ. Đã làm trọn một việc trong Edge với hãng giả. Chưa gọi API thật. Mức tiền mỗi ngày của 3AM chưa tính phần văn phòng.
- [ ] **P7-2 Một file duy nhất.** Gói trang web vào trong chương trình.
  - Vùng: `floor-server/build.rs`, `package.json`
  - Chờ: P7-1
  - Xong khi: chép một file sang máy trắng là chạy, có kèm giấy phép các thư viện.
  - Đã có (2026-12-29): `npm run 3am:pack` ra một file kèm giấy phép, tự chạy thử trong thư mục trống. Còn: thử trên máy trắng.
- [x] **P7-3 Cửa sổ riêng.** So mở bằng trình duyệt với làm app riêng, rồi chọn.
  - Vùng: `docs/dev-window.md`
  - Chờ: P7-2
  - Xong khi: có số đo dung lượng, bộ nhớ, công sức, kèm một đề nghị rõ ràng.
  - Xong (2027-01-01): [dev-window.md](dev-window.md). Đề nghị ở lại với trình duyệt.
- [x] **P7-4 Bộ cài Windows.** Kèm gỡ sạch.
  - Vùng: `packaging/windows/`
  - Chờ: P7-2
  - Xong khi: cài trên máy không có quyền quản trị. Ghi rõ cảnh báo người dùng sẽ thấy khi bản chưa ký.
  - Đã có (2026-12-31): `npm run 3am:pack` ra thêm `...-setup.exe` (6,5 MB, dựng bằng NSIS), cài vào tài khoản của người dùng, không xin quyền quản trị. Mỗi lần đóng gói đều tự cài thử rồi gỡ. Lúc gỡ có hỏi xóa luôn dữ liệu, qua lệnh `3am --leave`. Chưa thử trên máy khác.
- [ ] **P7-5 Bộ cài macOS.** Cả Intel và Apple Silicon.
  - Vùng: `packaging/macos/`
  - Chờ: P7-2
  - Đã có (2026-12-31): dùng chung `install.sh` với Linux. Bản thật đã cài, chạy và gỡ sạch trên máy Mac của GitHub, cả Intel lẫn Apple Silicon (2027-01-01). Còn: thử trên máy Mac của người dùng, nơi macOS có thể cảnh báo vì chưa ký.
  - Xong khi: cài, mở và gỡ được trên máy thật. Có danh sách việc cần chủ dự án làm để ký.
- [x] **P7-6 Bản Linux.**
  - Vùng: `packaging/linux/`
  - Chờ: P7-2
  - Xong khi: chạy trên hai bản phân phối phổ biến.
  - Đã có (2026-12-31): `install.sh` nằm trong file nén, cài và gỡ không cần quyền quản trị, mỗi lần đóng gói đều tự cài thử rồi gỡ. Bản thật dựng trên Ubuntu 22.04, đã cài, gọi `--version` và gỡ sạch trên Debian 12 và Fedora (2027-01-01, trong Docker, máy của GitHub); trên Ubuntu thì mở cả trang.
- [ ] **P7-7 Tự động phát hành.** Gắn thẻ phiên bản là có file tải về kèm mã kiểm tra.
  - Vùng: `.github/workflows/release.yml`
  - Chờ: P7-4 tới P7-6
  - Xong khi: chạy thử với bản nháp. Chủ dự án bấm mới công khai.
  - Đã viết (2026-12-29), chưa chạy lần nào: gắn thẻ là có bản nháp. Chưa công khai trước khi qua S5-7.
- [x] **P7-8 Báo bản mới.** Hỏi trước khi kiểm tra, không tự cài.
  - Vùng: `floor-server/src/update.rs`
  - Chờ: P7-7
  - Xong khi: tắt được, không gửi gì về người dùng.
  - Đã có (2026-12-31): nút **Xem ngay**, và tự xem mỗi ngày nếu người dùng bật (mặc định tắt). Có bản mới thì hiện ở thanh dưới cùng, bấm vào là tới trang tải.
- [ ] **P7-9 Bỏ máy chủ TypeScript.** Hoặc giữ lại cho người tự đưa lên mạng.
  - Vùng: `src/server/`, `README.md`
  - Chờ: P7-1, chủ dự án quyết
  - Xong khi: README chỉ còn một cách chạy được khuyên dùng.

## Đợt 8: thử thật và ra mắt

- [x] **D8-1 Bộ chấm.** 20 việc code thật, có cách chấm tự động.
  - Vùng: `eval/`
  - Chờ: T4-4
  - Xong khi: chạy lại ra kết quả so sánh được, có ghi tiền và thời gian.
  - Xong (2026-12-31): 20 việc, `npm run eval:check` chứng minh việc nào cũng trượt lúc đầu và đạt với lời giải. Đã chạy trọn vòng với câu trả lời soạn sẵn, chưa chạy với AI thật.
- [ ] **D8-2 Một agent so với cả đội.** Cùng việc, cùng model.
  - Vùng: `docs/dev-results.md`
  - Chờ: D8-1
  - Xong khi: mỗi việc chạy ít nhất ba lần. Đội thua chỗ nào ghi rõ chỗ đó.
- [ ] **D8-3 Tốc độ.** Mở chương trình, mở dự án 50.000 file, bộ nhớ khi năm agent chạy.
  - Vùng: `server/benches/`
  - Chờ: T4-8
  - Xong khi: có số đo và mức không được tệ hơn ở các lần sau.
  - Còn: đã đo tay và đặt mức trong [dev-speed.md](dev-speed.md). Đã so với VS Code bằng `build/measure.mjs` (2026-12-31): RAM bằng ba phần mười, mở nhanh và nghỉ tốn CPU ngang nhau, cả với 20.000 file. Đã đo năm agent. Dung lượng trang được kiểm tự động (`npm run weight`). RAM và thời gian mở được kiểm khi GitHub đóng gói trên Windows (`measure.mjs --check --busy`, 2027-01-01, bước này chưa chạy trên GitHub lần nào), CPU thì chỉ kiểm trên máy thật vì máy của GitHub lúc nào cũng bận. Chưa đo Cursor và Antigravity.
- [ ] **D8-4 Dùng nó để sửa chính Floor Six.** Mười việc thật trong `TODO.md`.
  - Chờ: S5-7
  - Xong khi: có danh sách chỗ vướng, và ba chỗ nặng nhất đã sửa.
- [ ] **D8-5 Người ngoài dùng thử.** Ba lập trình viên và hai người mới học.
  - Chờ: D8-4, chủ dự án mời
  - Xong khi: ghi lại chỗ họ kẹt, không hướng dẫn khi họ đang làm.
- [ ] **D8-6 Tiếp cận.** Bàn phím, trình đọc màn hình, độ tương phản nền tối.
  - Vùng: các component `Dev*`
  - Chờ: đợt 2
  - Xong khi: đạt WCAG 2.1 AA ở những màn hình chính.
  - Đã làm phần lớn. Từ 2027-01-01 máy kiểm WCAG AA cho 3AM ở năm chỗ: trước việc, lúc hỏi phép, lúc có kết quả, giấy tờ, cài đặt (`test/browser/dev.test.mjs`). Còn thiếu: chưa ai thử bằng trình đọc màn hình.
- [ ] **D8-7 Tài liệu và video.** Cài đặt, cách an toàn hoạt động, giới hạn đã biết.
  - Vùng: `docs/`, `README.md`
  - Chờ: D8-2
  - Xong khi: người chưa biết dự án làm theo được từ đầu tới cuối.

---

## Hợp đồng: những gì `docs/dev-api.md` phải có

| Địa chỉ | Để làm gì |
|---|---|
| `GET /api/dev/health` | Phiên bản, hệ điều hành, cơ chế nhốt agent có hay không |
| `POST /api/dev/projects` | Mở một thư mục |
| `GET /api/dev/projects/{id}/tree`, `/file`, `/search` | Xem dự án |
| `POST /api/dev/jobs` | Giao việc, kèm mức tiền tối đa |
| `POST /api/dev/jobs/{id}/approve` | Duyệt kế hoạch, có thể đã sửa |
| `POST /api/dev/jobs/{id}/control` | Tạm nghỉ, chạy tiếp, dừng, cho cả đội hoặc một agent |
| `POST /api/dev/jobs/{id}/notes` | Góp ý: file, dòng, nội dung |
| `POST /api/dev/asks/{id}` | Trả lời một lần hỏi quyền |
| `PUT /api/dev/projects/{id}/file` | Lưu file, kèm dấu của bản đã đọc để không ghi đè nhầm |
| `POST /api/dev/projects/{id}/git/{việc}` | Trạng thái, thêm, bỏ, commit, đổi nhánh |
| `POST`, `DELETE /api/dev/terminals`, và một WebSocket cho mỗi terminal | Terminal của người dùng |
| `POST /api/dev/jobs/{id}/checkpoints/{n}` | Quay về một mốc |
| `GET /api/dev/jobs/{id}/diff` | Bản sửa của một agent hoặc bản gộp |
| `POST /api/dev/jobs/{id}/accept`, `/undo` | Đưa vào dự án, hoàn tác |
| `PUT`, `DELETE /api/dev/keys/{maker}` | Lưu hoặc xóa key, không có đường đọc |
| `GET /api/dev/events?after=` | Dòng sự kiện, nối lại từ số thứ tự |

Các loại sự kiện: kế hoạch, trạng thái agent, bước đang làm, kết quả lệnh, file thay đổi, hỏi quyền, kết quả kiểm tra, trả lại, gộp, chi phí, lỗi, xong. Mỗi sự kiện có số thứ tự, thời gian, mã việc và mã agent.

## Cần chủ dự án quyết

- [ ] Tài khoản ký ứng dụng cho Windows và Apple: có mua không, mua lúc nào.
- [ ] Key thật và mức tiền cho đợt 3 và đợt 8. Không dán key vào khung chat.
- [ ] Giữ hay bỏ máy chủ TypeScript (P7-9).
- [ ] Mời ai dùng thử (D8-5).
