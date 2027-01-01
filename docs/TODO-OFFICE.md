# Chế độ Văn phòng: việc cần làm

Văn phòng, và cả sân nhà Phú Ông, dành cho việc hằng ngày: nói cần gì, xem cả đội chia nhau làm, nhận kết quả dùng được. Người dùng không cần biết code và không cần key. Phần cho lập trình viên nằm ở [TODO-DEV.md](TODO-DEV.md).

Ba điều giữ nguyên:

- Bản miễn phí phải dùng được thật. Không khóa tính năng để ép nối AI.
- Trải hết màn hình, mọi ô cùng hiện, cảnh văn phòng nhỏ.
- Thứ gì soạn sẵn thì ghi là soạn sẵn.

## 1. Một phút đầu tiên

- [x] **O1-1 Lời dẫn lần đầu.** Năm câu ngắn chỉ đúng chỗ cần bấm, từ giao việc tới nhận kết quả.
  - Vùng: `src/components/Welcome/`
  - Xong khi: bỏ qua được bằng một nút, không hiện lại, không che nút đang chỉ.
- [x] **O1-2 Chọn theo nhu cầu.** Nhóm việc mẫu: học, nhà cửa, bán hàng, văn phòng.
  - Vùng: `Workspace/Ask.tsx`, `src/content/workspace.ts`
  - Xong khi: mười hai loại việc đều tìm được trong hai lần bấm.
- [x] **O1-3 Hỏi lại cho rõ.** Đề mơ hồ thì hiện hai ba lựa chọn để bấm, không bắt gõ.
  - Vùng: `src/team/library/ask.ts`, `Workspace/Ask.tsx`
  - Xong khi: "tổ chức tiệc" hỏi số người và tiền, bỏ qua vẫn chạy với giả định có ghi rõ.
- [x] **O1-4 Nói thẳng khi không làm được.** Việc bản miễn phí không có tài liệu thì nói ngay, đưa việc gần nhất và prompt mang đi.
  - Vùng: `src/team/library/`
  - Xong khi: 30 đề lạ trong test đều có câu trả lời hợp lý, không cái nào giả vờ làm được.
- [x] **O1-5 Từ khó.** Chạm vào agent, model, token, API, prompt là hiện giải thích một câu.
  - Vùng: `src/components/Word/`
  - Xong khi: dùng được bằng bàn phím và ngón tay, lấy nghĩa từ `src/content/help.ts`.
- [x] **O1-6 Điện thoại.** Trang Cả đội gập còn một dòng mỗi người, nút chính luôn trong tầm ngón cái.
  - Vùng: `Staff/`, `Lessons/`
  - Xong khi: trang Cả đội ở 360px dưới 2,5 màn hình.

## 2. Kết quả dùng được thật

- [ ] **O2-1 Tải về Word.** Kết quả thành file .docx có tiêu đề, bảng, danh sách.
  - Vùng: `src/team/export/docx.ts`, `TakeHome/`
  - Xong khi: mở được bằng Word và LibreOffice, tiếng Việt và bảng đúng, thư viện chỉ tải khi bấm.
  - Còn: mở được bằng Word thật, chưa thử LibreOffice.
- [x] **O2-2 Tải về Excel.** Bảng số thành .xlsx, số là số, có công thức tổng.
  - Vùng: `src/team/export/xlsx.ts`, `TakeHome/`
  - Xong khi: cộng lại đúng khi sửa một ô.
- [ ] **O2-3 Tải lịch.** Việc có ngày giờ thành file .ics.
  - Vùng: `src/team/export/ics.ts`
  - Xong khi: mở được bằng Google Calendar và Outlook, đúng múi giờ Việt Nam.
  - Còn: giờ Việt Nam và cấu trúc file đã qua test, chưa mở bằng Google Calendar và Outlook.
- [x] **O2-4 Danh sách việc cần làm.** Đánh dấu xong ngay trên giấy, nhớ lại lần sau.
  - Vùng: `src/components/Todo/`
  - Xong khi: tải lại trang vẫn còn.
- [x] **O2-5 Sửa bằng một câu.** "đổi 20 thành 25 người", "rẻ hơn", "bỏ phần thiệp".
  - Vùng: `src/team/revise.ts`
  - Xong khi: 40 câu mẫu tiếng Việt và tiếng Anh trong test, số tiền tính lại đúng.
- [x] **O2-6 So hai bản.** Trước và sau khi sửa, chỗ đổi được tô.
  - Vùng: `src/components/Compare/`
  - Chờ: O2-5
  - Xong khi: đọc được cả khi không phân biệt màu.
- [x] **O2-7 Gửi kết quả bằng link.** Cả kết quả nằm trong link, không tải lên đâu.
  - Vùng: `src/team/share.ts`, `src/components/SharedResult/`
  - Xong khi: link quá dài thì đề nghị tải file. Dữ liệu trong link không được tin, có test phá.

## 3. Thêm việc làm sẵn

- [x] **O3-1 Mười hai việc mới.** Thực đơn tuần, viết email khó, so báo giá, họp phụ huynh, tuyển người, khám sức khỏe định kỳ, trả nợ, thuê nhà, sửa nhà, quà Tết, kế hoạch đọc sách, bán đồ cũ.
  - Vùng: `src/team/library/`
  - Xong khi: mỗi việc ít nhất bốn phần, tính theo số người dùng gõ, có tiếng Anh, qua test nhận việc.
- [x] **O3-2 Soát nội dung cũ.** Mười hai việc đang có: câu dài, số vô lý, lời khuyên chung chung.
  - Vùng: `src/team/library/`
  - Chờ: O3-1
  - Xong khi: mỗi việc chạy với ba đề khác nhau, đọc lại từ đầu tới cuối.
- [x] **O3-3 Lời khuyên có rủi ro.** Sức khỏe, tiền, pháp lý: ghi rõ giới hạn và nên hỏi ai.
  - Vùng: `src/team/library/`
  - Chờ: O3-1
  - Xong khi: không đưa liều thuốc, không hứa lãi, không khẳng định luật.
- [x] **O3-4 Trang riêng cho từng việc.** `/viec/<tên>` tiếng Việt, `/jobs/<name>` tiếng Anh, có đoạn giới thiệu và nút chạy.
  - Vùng: `src/content/pages.ts`, `src/components/JobPage/`, `vite.config.ts`
  - Chờ: O3-1
  - Xong khi: mở thẳng được, có tiêu đề riêng, có trong sitemap.
  - Sitemap nằm ở `/floor-six/sitemap.xml`, chủ dự án cần khai trong Google Search Console thì Google mới biết.

## 4. Học trong lúc chơi

- [x] **O4-1 Sáu bài học.** Giao việc cho rõ, chia phần, làm song song, tiêu chí đạt, người kiểm tra, khi nào một agent là đủ.
  - Vùng: `src/content/course.ts`, `Lessons/`
  - Xong khi: mỗi bài dưới ba phút, có việc tự làm và nhận xét ngay.
- [x] **O4-2 Tình huống hỏng.** Agent bịa số, hai người ghi đè, đề mơ hồ, hết tiền giữa chừng.
  - Vùng: `src/components/Mishap/`
  - Chờ: O4-1
  - Xong khi: người học chọn cách xử lý và thấy hậu quả.
  - Xong (2027-01-01): bài học "Lúc hỏng thì sao", `src/components/Mishap/`.
- [x] **O4-3 Tiến độ và trang tóm tắt.** Lưu trong trình duyệt, in được.
  - Vùng: `src/team/progress.ts`, `Lessons/`
  - Chờ: O4-1
  - Xong khi: xóa được, không cần tài khoản.
  - Xong (2027-01-01): bảy bài, mỗi bài để lại một câu, in được. `src/components/Learned/`.
- [x] **O4-4 Chế độ lớp học.** Giáo viên tạo link có sẵn bài và việc cho cả lớp.
  - Vùng: `src/components/Class/`
  - Chờ: O4-1
  - Xong khi: không thu tên hay dữ liệu học sinh.
- [x] **O4-5 Trình chiếu.** Chữ to, bấm từng bước.
  - Vùng: `src/components/Stage/`
  - Chờ: O4-1
  - Xong khi: đọc được từ cuối phòng ở 1280x720.

## 5. Đội của riêng bạn

- [x] **O5-1 Việc đã làm.** Trang riêng: tìm, mở lại, làm lại với đề khác, xóa.
  - Vùng: `src/components/History/`, `src/team/past.ts`
  - Xong khi: giữ 50 việc, đầy bộ nhớ thì báo, việc cũ của bản trước vẫn mở được.
- [x] **O5-2 Lưu đội và kế hoạch.** Đặt tên, dùng lại, chia sẻ.
  - Vùng: `src/team/teams.ts`, `Staff/`
  - Xong khi: đổi tên người hay model không làm hỏng mẫu đã lưu.
- [x] **O5-3 Tự thêm vai.** Tên, việc, điều không được làm, hình người.
  - Vùng: `src/team/staff.ts`, `Staff/`
  - Chờ: O5-2
  - Xong khi: tối đa tám người, vai mới có chỗ trong cảnh và trong kế hoạch.
  - Xong (2027-01-01): thêm được hai người, có bàn trong cả ba cảnh. Bản miễn phí giao cho mỗi người một phần đúng loại; với AI thật thì trưởng nhóm đọc việc của họ rồi chia, người kiểm tra so cả điều không được làm. Cả hai máy chủ.
- [x] **O5-4 Mẫu làm sẵn.** Mười kế hoạch để lấy về sửa.
  - Vùng: `src/content/templates.ts`, `PlanYourOwn/`
  - Xong khi: kế hoạch nào cũng chạy trọn trong test.
- [x] **O5-5 Xuất và nhập dữ liệu.** Một file chứa mọi thứ đã lưu trong trình duyệt.
  - Vùng: `src/team/backup.ts`, trang Hỏi đáp
  - Chờ: O5-1
  - Xong khi: file hỏng thì báo và không làm mất dữ liệu cũ.
  - Xong (2027-01-01): cuối trang Hỏi đáp, `src/components/Backup/`. Không bao giờ có key trong file.

## 6. AI thật cho dễ

- [x] **O6-1 Hướng dẫn lấy key.** Từng bước cho từng hãng, có nút thử key.
  - Vùng: `Connect/`
  - Xong khi: link đối chiếu với trang chính thức, ghi ngày kiểm tra.
  - Xong (2027-01-01): `src/components/Connect/KeyWay.tsx`, đường dẫn đã mở xem từng hãng. Bấm nối là thử key luôn.
- [x] **O6-2 Báo giá trước.** Khoảng thấp và cao trước khi chạy.
  - Vùng: `src/team/cost.ts`, `Workspace/Approve.tsx`
  - Xong khi: so với chi phí thật của máy chủ giả, lệch bao nhiêu có ghi.
  - Xong (2027-01-01). Với máy chủ giả, 8 lượt gọi, mỗi lượt đếm cứng 1000 chữ vào và 100 chữ ra:

    | Hãng | Báo trước (đô la) | Máy chủ giả tính |
    |---|---|---|
    | Claude | 0,034 tới 0,450 | 0,021 |
    | GPT | 0,048 tới 0,634 | 0,024 |
    | Gemini | 0,030 tới 0,403 | 0,016 |
    | DeepSeek | 0,007 tới 0,088 | 0,004 |
    | GLM | 0,016 tới 0,191 | 0,010 |

    Máy chủ giả viết ngắn nên rẻ hơn mức thấp. Một việc thật với Gemini (`gemini-helium`, 7 lượt, 7.886 chữ vào, 8.251 chữ ra) theo giá niêm yết là 0,074 đô la, nằm trong khoảng của Gemini ở bảng trên.
- [x] **O6-3 Mức tiền tối đa.** Cho mỗi việc, chạm mức thì hỏi.
  - Vùng: `src/team/director/`
  - Chờ: O6-2
  - Xong khi: có test, không gọi thêm lượt nào khi chưa được đồng ý.
  - Xong (2027-01-01): `src/team/cap.ts`, `src/components/Cap/`, có test.
- [ ] **O6-4 Đọc file của bạn.** PDF, Word, Excel, ảnh, đọc ngay trên máy.
  - Vùng: `src/components/Files/`
  - Xong khi: file hỏng và file 20 MB không làm treo trang, nói rõ phần nào sẽ gửi cho hãng AI.
  - Xong (2027-01-01) với PDF, Word, Excel, CSV và chữ. Còn: ảnh, trang nói thẳng là chưa đọc được.
- [ ] **O6-5 Nguồn bấm được.** Thông tin tra web kèm nguồn.
  - Vùng: `src/server/`, `Sheet/`
  - Xong khi: không có nguồn thì ghi "chưa kiểm chứng".
  - Xong (2027-01-01) phần nguồn: bấm được, không có nguồn thì ghi "Chưa kiểm chứng", cả trong danh sách cuối. Còn: agent tự tra web, cần key để thử.

## 7. Đáng tin và nhanh

- [x] **O7-1 Mẫu hay AI thật.** Nhãn rõ trên giấy, bản in và file tải về.
  - Vùng: `Sheet/`, `TakeHome/`
  - Xong khi: người chưa biết nhìn là trả lời được.
- [x] **O7-2 Xem lại cả lần chạy.** Kéo thanh thời gian, tới chỗ bị trả lại.
  - Vùng: `src/components/Replay/`
  - Xong khi: việc 10 phút tua mượt trên điện thoại.
  - Xong (2027-01-01): tab "Xem lại", đo 138 hình mỗi giây, vừa khổ điện thoại.
- [x] **O7-3 Trang nhẹ hơn.** Tách code theo trang và chế độ.
  - Vùng: `vite.config.ts`, `FloorSix/`
  - Xong khi: lần mở đầu tải ít hơn 40% so với bây giờ, ghi số trước và sau.
- [x] **O7-4 Mở khi mất mạng.** Cài như app trên điện thoại.
  - Vùng: `public/`, `vite.config.ts`
  - Chờ: O7-3
  - Xong khi: có bản mới thì báo, không kẹt ở bản cũ.
  - Xong (2027-01-01): `build/offline.ts`. Đã tắt máy chủ rồi mở năm trang trong Edge. Có bản mới thì báo, không tự tải lại. Còn nên thử cài trên điện thoại thật.
- [ ] **O7-5 Tiếp cận.** Bàn phím, trình đọc màn hình, độ tương phản, cỡ chữ 200%.
  - Vùng: mọi component
  - Xong khi: đạt WCAG 2.1 AA ở sáu trang và ba giao diện, có danh sách chỗ chưa đạt.
  - Xong (2027-01-01) phần máy đo được, danh sách chỗ chưa đạt ở [access.md](access.md). Còn: một người dùng trình đọc màn hình nghe thử.
- [x] **O7-6 Thử trên trình duyệt thật.** Chạy tự động với Chromium, Firefox, WebKit.
  - Vùng: `test/browser/`, `.github/workflows/`
  - Xong khi: năm đường đi chính, ba cỡ màn hình, chạy dưới năm phút.
  - Xong (2027-01-01): `npm run test:browser`, năm đường đi, ba cỡ, ba trình duyệt, khoảng ba phút. Trang chỉ lên mạng khi qua hết.
- [x] **O7-7 Tách director.ts.** File hơn 1.000 dòng, chia theo việc.
  - Vùng: `src/team/director/`
  - Chờ: O7-6
  - Xong khi: không đổi hành vi, mọi test cũ vẫn qua.
  - Xong (2027-01-01): tám file nhỏ, file dài nhất chưa tới 500 dòng.

## 8. Để người ta biết tới

- [x] **O8-1 Ảnh xem trước từng trang.** Tự vẽ lúc build.
  - Vùng: `build/`
  - Chờ: O3-4
  - Xong khi: đúng 1200x630, chữ tiếng Việt không lỗi.
- [x] **O8-2 GIF và ảnh README mới.** Theo giao diện hiện tại.
  - Vùng: `docs/images/`, `README.md`
  - Xong khi: GIF dưới 4 MB, README đọc hết trong hai phút.
  - Xong (2027-01-01): GIF 3,2 MB, README còn 550 chữ. Phần chi tiết dời sang [live-ai.md](live-ai.md) và [code.md](code.md).
- [x] **O8-3 README tiếng Việt.**
  - Vùng: `README.vi.md`
  - Chờ: O8-2
  - Xong khi: nội dung khớp bản tiếng Anh.
  - Xong (2027-01-01).
- [x] **O8-4 Góp ý.** Nút "Chỗ này khó hiểu" mở sẵn một góp ý trên GitHub.
  - Vùng: `src/components/Unclear/`
  - Xong khi: người dùng xem trước nội dung, không tự gửi gì.
- [x] **O8-5 Hướng dẫn đóng góp.** Thêm một việc, một giao diện, một ngôn ngữ.
  - Vùng: `CONTRIBUTING.md`
  - Xong khi: làm theo từ đầu tới cuối ra được một việc mới.
  - Xong (2027-01-01): đã làm theo từng bước để ra việc thứ 25, "Chuẩn bị đón em bé". Phần giao diện và ngôn ngữ chưa ai làm thử.
- [x] **O8-6 Bài viết và kịch bản video.** Nháp để chủ dự án duyệt, không tự đăng.
  - Vùng: `docs/launch/`
  - Chờ: O8-2
  - Xong khi: một bài kể, ba kịch bản 30 giây.
  - Xong (2027-01-01): bản nháp ở [launch/](launch/), chờ chủ dự án duyệt.

## Cần chủ dự án quyết

- [ ] Tên miền riêng.
- [ ] Đăng bài và video ở đâu, lúc nào.
- [ ] Có đếm lượt dùng ẩn danh hay không.
- [ ] Mời ai dùng thử.
