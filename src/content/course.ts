import type { Lang } from "@/team/jobs";

/** One short lesson: press the lines that fit. Each one answers at once, and `end` is what to remember. */
export type Drill = {
  id: "brief" | "split" | "together" | "goal"; title: string; task: string;
  lines: [text: string, fits: boolean, why: string][]; end: string;
  /** The request as it grows, where the lines that fit are added to it. */
  start?: string;
};
export type Course = { found: (n: number, of: number) => string; again: string; request: string; yes: string; no: string; drills: Drill[] };

const EN: Course = {
  found: (n, of) => `${n} of ${of} found`, again: "Start again", request: "Your request", yes: "Fits.", no: "Not this one.",
  drills: [
    { id: "brief", title: "Say it clearly", task: "“Plan a birthday” is too little to go on. Which details change the result?", start: "Plan a birthday", lines: [
      ["for 20 people", true, "Now the food and the chairs can be counted."], ["make it nice", false, "Everybody means something else by nice."], ["with $300", true, "Now nobody plans a $2,000 party."], ["as soon as possible", false, "Soon is not a date. Say which day."], ["on Saturday at 6 pm", true, "Now there is a day to work back from."], ["two guests cannot eat peanuts", true, "Nobody could have guessed this one."],
    ], end: "How many, how much, when, and what must not happen. The rest you can leave to the team." },
    { id: "split", title: "Split it into parts", task: "You open a sandwich stall. Which of these can you hand to one person?", lines: [
      ["Do everything for the opening", false, "That is the whole job, not a part of it."], ["A price list for 8 sandwiches", true, "One person, one sheet, and you can see when it is done."], ["Think about customers", false, "Nothing comes out of it that you could check."], ["A shopping list for the first day", true, "A list somebody can take to the market."], ["The price list and the poster", false, "Two different things. Split them, and two people can work at once."], ["A poster with the day and address", true, "One sheet, and it is clear what goes on it."],
    ], end: "A good part has one owner and one thing that comes out of it." },
    { id: "together", title: "Work side by side", task: "Six jobs for a party, one hour each. Which can start right now?", lines: [
      ["Write the guest list", true, "It needs nothing from the others."], ["Buy food for the guests", false, "First you need to know how many are coming."], ["Pick the music", true, "It does not depend on who comes."], ["Send the invitations", false, "Without the guest list you do not know where to."], ["Find a cake recipe", true, "You can look for it at once."], ["Seat the guests", false, "That waits for the list too."],
    ], end: "One person needs 6 hours. Three people do the first three together, then the other three: 2 hours. Only what really waits should wait." },
    { id: "goal", title: "Say when it is good", task: "The checker holds the work against a goal. Which goals can be checked?", lines: [
      ["Looks professional", false, "One says yes, another says no, and both are right."], ["8 dishes, each with a price", true, "Count them. It is right or it is not."], ["Fits on one page", true, "One look is enough."], ["Is good for customers", false, "Good in what way? Say what they should find in it."], ["The costs add up to $300", true, "Add them up again and you know."], ["Not too long", false, "Say a number: under 100 words."],
    ], end: "If you can count it or point at it, someone else can check it for you." },
  ],
};
const VI: Course = {
  found: (n, of) => `Tìm được ${n} trên ${of}`, again: "Làm lại", request: "Đề của bạn", yes: "Được.", no: "Chưa được.",
  drills: [
    { id: "brief", title: "Giao việc cho rõ", task: "“Tổ chức sinh nhật” thì ít quá. Chi tiết nào làm kết quả khác đi?", start: "Tổ chức sinh nhật", lines: [
      ["cho 20 người", true, "Giờ mới đếm được đồ ăn và ghế."], ["làm cho đẹp", false, "Mỗi người nghĩ đẹp một kiểu."], ["trong 5 triệu", true, "Không ai lên kế hoạch 30 triệu nữa."], ["càng sớm càng tốt", false, "Sớm là hôm nào? Ghi ngày ra."], ["thứ Bảy, 6 giờ tối", true, "Có ngày thì mới tính ngược được."], ["có 2 khách dị ứng đậu phộng", true, "Điều này không ai đoán ra được."],
    ], end: "Mấy người, bao nhiêu tiền, khi nào, và điều gì không được xảy ra. Còn lại cứ để cả đội lo." },
    { id: "split", title: "Chia thành từng phần", task: "Bạn mở sạp bánh mì. Phần nào giao cho một người làm được?", lines: [
      ["Lo hết chuyện khai trương", false, "Đó là cả việc, chưa phải một phần."], ["Bảng giá 8 loại bánh mì", true, "Một người, một tờ, xong hay chưa nhìn là biết."], ["Nghĩ về khách hàng", false, "Nghĩ xong không có gì để kiểm tra."], ["Danh sách đồ mua cho ngày đầu", true, "Cầm đi chợ được luôn."], ["Bảng giá và tấm poster", false, "Hai thứ khác nhau. Tách ra thì hai người làm cùng lúc."], ["Poster có ngày và địa chỉ", true, "Một tờ, biết rõ phải có gì."],
    ], end: "Một phần tốt có một người làm và một thứ làm ra." },
    { id: "together", title: "Làm song song", task: "Sáu việc cho một bữa tiệc, mỗi việc một giờ. Việc nào làm được ngay?", lines: [
      ["Viết danh sách khách", true, "Không cần chờ ai cả."], ["Mua đồ ăn cho khách", false, "Phải biết mấy người tới đã."], ["Chọn nhạc", true, "Ai tới thì nhạc vậy thôi."], ["Gửi thiệp mời", false, "Chưa có danh sách thì chưa biết gửi cho ai."], ["Tìm công thức làm bánh", true, "Tìm được ngay."], ["Xếp chỗ ngồi", false, "Việc này cũng chờ danh sách khách."],
    ], end: "Một người làm mất 6 giờ. Ba người làm ba việc đầu cùng lúc, rồi tới ba việc sau: 2 giờ. Chỉ bắt chờ khi thật sự phải chờ." },
    { id: "goal", title: "Thế nào là đạt", task: "Người kiểm tra so bài làm với tiêu chí. Tiêu chí nào kiểm tra được?", lines: [
      ["Trông chuyên nghiệp", false, "Người bảo có, người bảo không, ai cũng đúng."], ["Đủ 8 món, món nào cũng có giá", true, "Đếm là biết đúng hay sai."], ["Vừa một trang giấy", true, "Nhìn một cái là biết."], ["Tốt cho khách hàng", false, "Tốt ở chỗ nào? Ghi khách cần thấy gì trong đó."], ["Các khoản cộng lại đúng 5 triệu", true, "Cộng lại một lần là biết."], ["Đừng dài quá", false, "Ghi con số: dưới 100 chữ."],
    ], end: "Đếm được hoặc chỉ ra được thì người khác mới kiểm tra giúp bạn được." },
  ],
};
export const course = (lang: Lang) => (lang === "vi" ? VI : EN);
