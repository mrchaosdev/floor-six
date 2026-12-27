import { bare, tidy } from "./facts";

export const LIBRARY = ["party", "move", "shop", "trip", "study", "cv", "buy", "social", "report", "event", "budget", "website"] as const;
export type LibraryKind = (typeof LIBRARY)[number];

export const PRODUCT = /\b(laptop|may tinh bang|may tinh|dien thoai|(?:smart)?phone|iphone|macbook|tablet|ipad|computer|may anh|camera|tai nghe|headphones?|tivi|tv|may giat|washing machine|tu lanh|fridge|refrigerator|xe may|xe dap|xe dien|xe hoi|o to|car|bike|bicycle|scooter|motorbike|monitor|man hinh|printer|may in|may loc khong khi|may loc nuoc|air fryer|noi chien|may lanh|dieu hoa|robot hut bui|vacuum(?: cleaner)?|mattress|nem|sofa|guitar|e-?reader)\b/;
const PLACES = "(?:quan|tiem|cua hang|cua hieu|sap|gian hang|xe day|shop|store|stall|cafe|coffee shop|bakery|restaurant|food truck|salon|business|boutique|nha hang)";
const NET = "(?:facebook|fb|fanpage|instagram|insta|tiktok|linkedin|zalo|threads|youtube|mang xa hoi)";

/** Requests that only look like one of ours. */
const OTHER = /\b(bug|debug|crash|refactor|unit tests?|sua loi|bao loi|bao cao loi|bi loi|poem|song|lyrics|novel|short story|a story|bai tho|bai hat|truyen|tieu thuyet|dich (?:bai|sang|doan|tai lieu)|translate|cong thuc|recipe|(?:app|play) store|fix (?:\w+ ){0,3}(?:website|page|app|login))\b/;
const KINDS: Record<LibraryKind, [RegExp, RegExp?]> = {
  website: [new RegExp("\\b(web ?sites?|web ?page|home ?page|landing page|trang web|trang chu|(?:lam|tao|thiet ke|dung|xay|build|make|create|need|can) (?:mot |cai |trang |a |an |simple |small )*web)\\b")],
  report: [/\b(bao cao|thuyet trinh|tieu luan|luan van|khoa luan|presentation|slides?|slide deck|essay|report (?:on|about|for)|(?:write|make|prepare|do|draft|finish|monthly|weekly|annual|quarterly|school|book|written|project|final|lab|business|research|my|a|the) report|give a talk|term paper)\b/, /\breport (?:a|the|my) (?:broken|problem|stolen|lost)/],
  cv: [/\b(cv|resume|xin viec|tim viec|kiem viec|ung tuyen|don xin viec|phong van|cover letter|job (?:hunt|search|interview|application)\w*|(?:find|get|land|looking for|look for|apply for|applying for|need) (?:a |an |my |the )?(?:new )?(?:\w+ ){0,3}(?:job|position|internship)|thuc tap)\b/, /phong van (?:khach|nguoi dung|nhan vat|chuyen gia)|tuyen (?:dung|nhan vien)|^resume (?:the|my) (?!cv)/],
  social: [new RegExp(`\\b(lich dang|dang bai|bai dang|social media|social posts?|content calendar|content plan|(?:ke hoach|lich) (?:noi dung|content)|noi dung (?:cho )?${NET}|${NET} (?:posts?|content|calendar|captions?|noi dung)|(?:posts?|captions?|bai viet|bai|content|noi dung) (?:\\w+ ){0,4}${NET}|month of posts|viet (?:\\w+ )?captions?)\\b`)],
  buy: [new RegExp(`\\b(?:mua|chon|tim mua|sam|doi dien thoai|buy|buying|choos\\w+|pick\\w*|which|purchas\\w+|get (?:a|an|my) new|need a new|shopping for|compare|so sanh|tu van)\\b(?=.{0,60}?${PRODUCT.source})|${PRODUCT.source} (?:nao|gi)\\b`), /mua ban|\b(?:insurance|loan|rental|bao hiem)\b/],
  study: [/\b(on thi|luyen thi|on tap|thi (?:dai hoc|lai xe|bang lai|cuoi ky|hoc ky|giua ky|tot nghiep|chung chi|vao)|ielts|toeic|toefl|hsk|jlpt|hoc (?:lai xe|tieng|ngoai ngu|toan|lap trinh|code|python|excel|guitar|piano|dan|ve|tin hoc|ke toan)|ke hoach hoc|lich hoc|lo trinh hoc|tu hoc|study (?:plan|schedule|timetable)|(?<!case )study(?:ing)? for|learn(?:ing)? (?:to (?:code|speak|play|draw|drive)|english|spanish|french|german|japanese|chinese|mandarin|korean|italian|portuguese|vietnamese|python|javascript|coding|programming|guitar|piano|excel|maths?)|(?:final |entrance |driving )?exams?|revis(?:e|ion) for|pass (?:my|the) (?:\w+ )?test)\b/, /\b(?:medical|eye|physical) exam|(?:make|write|grade|mark|cham|ra) (?:an |the |de )?exam/],
  shop: [new RegExp(`\\b(?:(?:mo|khai truong|kinh doanh|start|starting|open|opening|launch|set up|setting up|run)(?: \\w+){0,4}? ${PLACES}|(?:mo|khai truong) ban|ban (?:tra sua|do an|ca phe|cafe|banh|com|hang online|hang rong|bun|pho|nuoc|hoa|quan ao|online)|small business)\\b`), /\b(?:open|opening) (?:hours|times)|\bmo cua hang (?:tuan|ngay)/],
  move: [/\b(chuyen (?:nha|tro|phong|can ho|cho o|chung cu|van phong)|don (?:sang|ve|toi|den|qua|vao) (?:nha|phong|cho|can ho|o)|doi cho o|mov(?:e|ing) (?:house|home|flats?|apartments?|out|offices?|day|in with|in together|(?:in)?to (?:a |an |my |our |the )?(?:new |bigger |smaller |another )?(?:house|home|flat|apartment|place|office|city|room))|house move)\b/],
  party: [/\b(tiec|sinh nhat|lien hoan|tat nien|tan gia|day thang|thoi noi|dam cuoi|le cuoi|party|birthday|baby shower|house ?warming|wedding|bbq|barbecue)\b/, /(?:qua|thiep|loi chuc|bai hat) (?:mung )?(?:sinh nhat|cuoi)|(?:birthday|wedding) (?:gift|present|card|message|wish|speech|dress|trip)|(?:third|political|other|1st|3rd)[ -]party/],
  event: [/\b(da ngoai|cam trai|hoi thao|workshop|meetup|(?:class|school|field) (?:trip|outing)|team ?building|ngoai khoa|tham quan|su kien|buoi (?:gap mat|giao luu)|hop lop|reunion|(?:small|charity|community|local|school|club) event|(?:organi[sz]e|plan|hold|host|run) an? (?:\w+ )?event|hoi cho|fundraiser|picnic|open day|(?:chuyen di|di choi|du lich) (?:cho |cua |cung |voi )?(?:ca )?(?:lop|truong|cong ty))\b/, /event (?:handler|listener|loop|driven)/],
  trip: [/\b(du lich|phuot|di (?:da lat|nha trang|phu quoc|ha long|sa ?pa|hoi an|da nang|vung tau|ha giang|mui ne|con dao|quy nhon|ninh binh|hue|thai lan|nhat ban|han quoc|singapore)(?! (?:hoc|lam))|chuyen di|di (?:choi|nghi mat|bien|tour|\w+(?: \w+){0,3} (?:\d+ (?:ngay|n\d|dem|nguoi)|cuoi tuan))|lich trinh|itinerary|trip|travel(?:ling|ing)? to|vacation|holiday (?:in|to|plan)|weekend (?:in|away)|days in|visit(?:ing)? \w+|\d+ ?n ?\d+ ?d)\b/, /\bdi (?:lam|hoc|bo|cho)\b(?!.*du lich)|visit(?:ing|or)? (?:rate|count|my website)/],
  budget: [/\b(chi tieu|(?:chia|tien|quan ly) luong|luong (?:thang )?\d\w*|salary|paycheck|ngan sach (?:gia dinh|hang thang|thang|ca nhan)|quan ly (?:tien|tai chinh ca nhan)|tiet kiem (?:tien|duoc|moi|hang|\d\w*)|thu chi|(?:household|monthly|family|personal|home) (?:budget|spending|expenses)|budget (?:my|our|for (?:the|a|my|our) (?:month|house|home|family))|budgeting|manage (?:my|our) money|save (?:money|up|[$€£]|more)|spending plan|(?:my|our) spending)\b/, /\b(?:marketing|ads|quang cao|du an|project|company|cong ty|government)\b/],
};

/** The kind of job somebody typed, or null. Whatever is said first is what they want; money comes with nearly everything, so it comes last. */
export function kindOfAsk(ask: string): LibraryKind | null {
  // Wishes that came later stand on lines of their own, and do not make it another job.
  const text = bare(tidy(ask.trim().split("\n", 1)[0]).slice(0, 1200));
  if (OTHER.test(text)) return null;
  let best: { kind: LibraryKind; at: number } | null = null;
  for (const [kind, [yes, no]] of Object.entries(KINDS) as [LibraryKind, [RegExp, RegExp?]][]) {
    const at = yes.exec(text)?.index ?? -1;
    if (at < 0 || no?.test(text)) continue;
    const rank = kind === "budget" ? at + 1e4 : at;
    if (!best || rank < best.at) best = { kind, at: rank };
  }
  return best?.kind ?? null;
}
