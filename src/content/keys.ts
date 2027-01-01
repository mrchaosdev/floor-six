import type { Lang } from "@/team/jobs";
import type { Maker } from "@/team/staff";

/** The day the addresses below were held against the pages of the makers. Only what those pages say is in here. */
export const KEYS_CHECKED = { en: "1 January 2027", vi: "1-1-2027" };

type Way = {
  /** Where a key is made, and the page of the maker that says so. */
  key: string; source: string;
  /** What to press there. */
  press: Record<Lang, string>;
  /** What their pages say about paying. */
  money: Record<Lang, string>;
  /** Where to put a limit at the maker, if their pages say. */
  limit?: string;
};
export const KEY_WAYS: Partial<Record<Maker, Way>> = {
  claude: {
    key: "https://platform.claude.com/keys/api-keys", source: "https://platform.claude.com/docs/en/get-api-key", limit: "https://platform.claude.com/spending/spend-limits",
    press: { en: "Press “Create key” and copy it.", vi: "Bấm “Create key” rồi chép key." },
    money: { en: "Set your own limit there first. At the limit, Claude stops answering.", vi: "Đặt mức tiền ở đó trước. Chạm mức thì Claude ngừng trả lời." },
  },
  gpt: {
    key: "https://platform.openai.com/api-keys", source: "https://developers.openai.com/api/docs/quickstart", limit: "https://platform.openai.com/settings/organization/limits",
    press: { en: "Create an API key and copy it. The first one needs a mobile number.", vi: "Tạo một API key rồi chép. Lần đầu phải xác nhận số điện thoại." },
    money: { en: "Look at the limits and the credit before you start. With auto recharge on, credit is bought again by itself.", vi: "Xem mức giới hạn và số dư trước khi chạy. Nếu bật tự nạp thì hết tiền nó tự mua thêm." },
  },
  gemini: {
    key: "https://aistudio.google.com/apikey", source: "https://aistudio.google.com/docs/api-key", limit: "https://aistudio.google.com/spend",
    press: { en: "Press “Create API key” and copy it.", vi: "Bấm “Create API key” rồi chép key." },
    money: { en: "New accounts begin on a free tier. When you pay, set “Monthly spend cap”; it can react about ten minutes late.", vi: "Tài khoản mới bắt đầu ở bậc miễn phí. Khi trả tiền thì đặt “Monthly spend cap”; mức này có thể chặn trễ chừng mười phút." },
  },
  deepseek: {
    key: "https://platform.deepseek.com/api_keys", source: "https://api-docs.deepseek.com/",
    press: { en: "Make a key and copy it.", vi: "Tạo một key rồi chép." },
    money: { en: "It takes money from the balance you topped up. Top up little.", vi: "Tiền trừ vào số dư bạn đã nạp. Nạp ít thôi." },
  },
  glm: {
    key: "https://z.ai/manage-apikey/apikey-list", source: "https://docs.z.ai/guides/overview/quick-start", limit: "https://z.ai/manage-apikey/billing",
    press: { en: "Make a standard API key and copy it.", vi: "Tạo một API key loại thường (Standard) rồi chép." },
    money: { en: "The balance is on their billing page. Top up little.", vi: "Số dư nằm ở trang thanh toán của họ. Nạp ít thôi." },
  },
};

const EN = {
  title: "How to get a key", open: "Open the key page of", moneyPage: "Limit and credit at", paste: "Paste it here and press Connect. That tries the key at once.", free: "Trying is free: it only asks which models there are.", glm: "Trying can cost one word of the cheapest model.",
  checked: "Checked with", on: "on", away: "opens in a new tab", nowhere: "This page has no server behind it, so keep the key for when Floor Six runs on your own computer.",
};
const VI: typeof EN = {
  title: "Cách lấy key", open: "Mở trang key của", moneyPage: "Mức tiền và số dư ở", paste: "Dán vào đây rồi bấm Nối. Bấm là thử key luôn.", free: "Thử không tốn tiền: chỉ hỏi hãng có model nào.", glm: "Lần thử có thể tốn tiền một chữ của model rẻ nhất.",
  checked: "Đã so với", on: "ngày", away: "mở ở thẻ mới", nowhere: "Trang này không có máy chủ phía sau, nên bạn giữ key để dùng khi chạy Floor Six trên máy mình.",
};
export const keyWords = (lang: Lang) => (lang === "vi" ? VI : EN);
