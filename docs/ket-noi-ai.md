# Nối AI thật vào Floor Six

Không nối gì thì vẫn dùng được bản miễn phí. Nối AI là để cả đội làm thật, và phần đó tốn tiền của bạn.

Nối AI chỉ chạy khi Floor Six nằm trên máy bạn, không chạy trên trang web công khai. Cần Node 22 trở lên:

```
npm install
npm run build:app
node app/start.js
```

Kiểm tra lần cuối: 28-12-2026. Phần ghi **chưa thử** là làm theo tài liệu của hãng, chưa chạy với tài khoản thật.

## Chọn cách nào

| Bạn có gì | Nên dùng |
|---|---|
| Không muốn trả tiền | Ollama trên máy bạn |
| Gói Claude Max, Ultra hoặc Team | Claude, bằng credit API có sẵn trong gói |
| Gói Claude Pro hoặc Free | Mua credit API riêng, hoặc chép prompt sang chat Claude |
| Muốn thử Muse của Meta | Mục "Hãng khác" |

## Claude

**Chưa thử** với tài khoản thật.

Floor Six không đăng nhập thẳng vào gói claude.ai được, vì [Anthropic không cho phép](https://code.claude.com/docs/en/legal-and-compliance) ứng dụng của bên khác làm vậy. Thay vào đó bạn dùng tài khoản Claude Console, tính tiền theo lượng dùng.

### Credit có sẵn trong gói

[Theo Anthropic](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers), mỗi tháng Max có 100 USD credit API, Ultra 200 USD, Team 20 hoặc 100 USD mỗi ghế, cả đội tối đa 500 USD. Free, Pro và Enterprise không có. Gói mới phải đợi 7 ngày.

1. Mở claude.ai bằng trình duyệt, vào Settings, rồi Billing. Gói Team thì chủ nhóm vào Organization settings, rồi Billing.
2. Ở phần API credits, chọn tổ chức Console sẽ dùng cho Floor Six. **Chọn cho kỹ:** sau đó bạn không tự đổi được, phải nhờ hỗ trợ.

Credit không dồn sang tháng sau và không dùng cho Claude Code được.

### Cách 1: dán key

1. Tạo key ở <https://platform.claude.com/keys/api-keys>.
2. Trong Floor Six, mở trang Nối API, bấm Claude, dán key rồi bấm nối.

Key chỉ nằm trong thẻ trình duyệt đó, tải lại trang là phải dán lại. Muốn khỏi dán lại thì tạo file `.env.local` trong thư mục dự án, ghi `ANTHROPIC_API_KEY=...`, rồi chạy lại. Git bỏ qua file này. Đừng gửi key cho ai và đừng dán vào khung chat.

### Cách 2: đăng nhập, không cần key

1. Tải `ant` cho Windows ở [trang phát hành](https://github.com/anthropics/anthropic-cli/releases) (đa số máy dùng file có đuôi `windows_amd64.zip`), giải nén, thêm thư mục đó vào `PATH`. Máy Mac: `brew install anthropics/tap/ant`.
2. Mở terminal mới, chạy `ant auth login`. Trình duyệt mở ra, bạn đăng nhập và chọn tổ chức.
3. Chạy `ant models list` để thử. Lệnh này không tốn tiền.
4. Chạy lại `node app/start.js`.

Nếu trên máy có đặt `ANTHROPIC_API_KEY` thì key đó được dùng thay cho lần đăng nhập này.

**Nếu bạn cũng dùng Claude Code:** khi nó báo phiên đăng nhập sắp hết hoặc đã hết, hãy chạy `/login` trước khi làm tiếp. Nếu không, nó có thể tự chuyển sang tài khoản Console này mà không hỏi, và tính tiền cuộc trò chuyện vào đó.

## Muse của Meta

**Chưa thử** với key thật. Tài liệu Meta mà chúng tôi đọc không ghi Việt Nam có được dùng hay không, nên hãy thử tạo key trước khi nạp tiền.

1. Đăng nhập ở <https://dev.meta.ai>, mở thẻ API keys, bấm Create API key. Key bắt đầu bằng `LLM_` và chỉ hiện một lần.
2. Trong Floor Six, mở trang Nối API, bấm Hãng khác, rồi điền:
   - Địa chỉ: `https://api.meta.ai/v1`
   - Key: key vừa tạo
   - Model: một tên trong bảng dưới

| Model | Đọc, 1 triệu token | Viết, 1 triệu token |
|---|---|---|
| `muse-ember-1.1` | 0,07 USD | 0,35 USD |
| `muse-spark-1.3` | 1,25 USD | 4,25 USD |
| `muse-wonder-1.0` (bản thử) | 4 USD | 20 USD |

Giá lấy ở [trang giá của Meta](https://dev.meta.ai/docs/pricing-rate-limits). Nên bắt đầu bằng `muse-ember-1.1` vì rẻ nhất.

Điều cần biết trước:

- Floor Six chưa có giá của Muse nên không tính được tiền. Hãy xem tiền ở trang của Meta.
- Muse luôn suy nghĩ trước khi trả lời, nên có thể chậm. Floor Six chưa chỉnh được mức suy nghĩ của nó.

## Ollama, miễn phí, chạy trên máy bạn

1. Cài từ <https://ollama.com>, rồi tải một model, ví dụ `ollama pull llama3.2`.
2. Trong Floor Six, mở trang Nối API, bấm Hãng khác, bấm nút điền sẵn Ollama, chọn model rồi bấm nối. Không cần key.

Model nhỏ hay sai hơn, và một máy chỉ làm được một hai phần cùng lúc.

## Thử lần đầu

1. Chọn một việc nhỏ, ví dụ "Viết email từ chối khách hàng".
2. Xem thẻ Chi phí trong lúc chạy.
3. Xong thì so với trang thanh toán của hãng. Lệch nhiều hoặc có lỗi thì ghi vào mục 1 của [TODO.md](../TODO.md).
