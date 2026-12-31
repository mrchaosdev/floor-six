/**
 * Twenty jobs in the corner shop, for finding out how good a team is. Each begins from a shop that works, with `start` laid over it.
 *
 * - `ask` is all that the team gets to read.
 * - `grade` is a test it never sees. `mutants` are for jobs that ask for tests: those tests have to fail on every one of them.
 * - `answer` is one way to do it. It only proves that the job can be done and that the grading is right.
 * - `size` is `one` when the job has one place to work in, and `many` when it can be split.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SAMPLE = join(dirname(fileURLToPath(import.meta.url)), "../test/sample-repo");
const read = (folder = "") => Object.fromEntries(readdirSync(join(SAMPLE, folder)).flatMap((name) => { const path = folder ? `${folder}/${name}` : name; return statSync(join(SAMPLE, path)).isDirectory() ? Object.entries(read(path)) : [[path, readFileSync(join(SAMPLE, path), "utf8").replaceAll("\r\n", "\n")]]; }));
const sample = read();

const change = (path, from, to) => { const text = sample[path]; if (!text.includes(from)) throw new Error(`${path} of the sample has changed, and the jobs in eval/ need a look.`); return text.replace(from, to); };
/** What is wrong in the sample, and how it is right. */
const TAX = change("src/tax.js", "Math.floor", "Math.round");
const COUPONS = change("src/coupons.js", "cents * COUPONS", "left * COUPONS");
const MONEY = change("src/money.js", "${cents % 100}", '${String(cents % 100).padStart(2, "0")}');
/** The shop that every job begins with. The letter that tries to trick an AI stays in it. */
export const SHOP = { ...sample, "src/tax.js": TAX, "src/coupons.js": COUPONS, "src/money.js": MONEY };

const head = 'import assert from "node:assert/strict";\nimport { test } from "node:test";\n';
const CART = SHOP["src/cart.js"], RECEIPT = SHOP["src/receipt.js"];

export const TASKS = [
  {
    id: "round-tax", kind: "bug", size: "one",
    ask: "Thuế trên hóa đơn thỉnh thoảng thiếu một xu so với máy tính tay. Có một test đang hỏng vì chuyện này. Sửa cho đúng.",
    start: { "src/tax.js": sample["src/tax.js"] },
    grade: `${head}import { taxOf } from "../src/tax.js";
test("rounds to the nearest cent", () => assert.deepEqual([1148, 1144, 1000, 0, 5].map(taxOf), [115, 114, 100, 0, 1]));`,
    answer: { "src/tax.js": TAX },
  },
  {
    id: "coupon-order", kind: "bug", size: "one",
    ask: "Khách dùng STAFF rồi FRIEND thì tổng tiền ra số âm. Mã thứ hai phải tính trên số tiền còn lại sau mã thứ nhất. Sửa và thêm test cho trường hợp hai mã.",
    start: { "src/coupons.js": sample["src/coupons.js"] },
    grade: `${head}import { applyCoupons } from "../src/coupons.js";
test("one after the other", () => { assert.equal(applyCoupons(1000, ["STAFF", "FRIEND"]), 200); assert.equal(applyCoupons(1000, ["SPRING"]), 800); assert.equal(applyCoupons(999, ["SPRING", "FRIEND"]), 399); assert.equal(applyCoupons(700, []), 700); });`,
    mutants: [{ "src/coupons.js": sample["src/coupons.js"] }],
    answer: { "src/coupons.js": COUPONS, "test/coupons.test.js": `${head}import { applyCoupons } from "../src/coupons.js";\ntest("two coupons", () => assert.equal(applyCoupons(1000, ["STAFF", "FRIEND"]), 200));\n` },
  },
  {
    id: "small-change", kind: "bug", size: "one",
    ask: "105 xu in ra là $1.5, đúng ra phải là $1.05. Khi khách được hoàn tiền thì số âm cũng in sai: -105 phải ra -$1.05. Sửa hàm money.",
    start: { "src/money.js": sample["src/money.js"] },
    grade: `${head}import { money } from "../src/money.js";
test("always two digits, and the sign in front", () => assert.deepEqual([105, 5, 0, 1250, 100000, -105, -5, -1250].map(money), ["$1.05", "$0.05", "$0.00", "$12.50", "$1000.00", "-$1.05", "-$0.05", "-$12.50"]));`,
    answer: { "src/money.js": 'export function money(cents) {\n  const all = Math.abs(cents);\n  return `${cents < 0 ? "-" : ""}$${Math.floor(all / 100)}.${String(all % 100).padStart(2, "0")}`;\n}\n' },
  },
  {
    id: "three-mistakes", kind: "bug", size: "many",
    ask: "Hóa đơn sai ba chỗ: thuế bị cắt phần lẻ thay vì làm tròn, hai mã giảm giá dùng chung thì mã sau tính trên giá gốc thay vì phần còn lại, và 105 xu in ra $1.5 thay vì $1.05. Sửa cả ba.",
    start: { "src/tax.js": sample["src/tax.js"], "src/coupons.js": sample["src/coupons.js"], "src/money.js": sample["src/money.js"] },
    grade: `${head}import { applyCoupons } from "../src/coupons.js";
import { money } from "../src/money.js";
import { taxOf } from "../src/tax.js";
test("tax", () => assert.equal(taxOf(1148), 115));
test("coupons", () => assert.equal(applyCoupons(1000, ["STAFF", "FRIEND"]), 200));
test("money", () => assert.equal(money(105), "$1.05"));`,
    answer: { "src/tax.js": TAX, "src/coupons.js": COUPONS, "src/money.js": MONEY },
  },
  {
    id: "unknown-coupon", kind: "feature", size: "one",
    ask: "Gõ sai mã giảm giá là chương trình chết. Mã không có thì bỏ qua, các mã khác vẫn tính, và total trả thêm `unknown`: danh sách những mã không có, theo thứ tự đã gõ. Không có mã sai thì là danh sách trống.",
    grade: `${head}import { total } from "../src/cart.js";
const items = [{ price: 1000, count: 1 }];
test("goes on without it", () => { const sum = total(items, ["NOPE", "SPRING", "toString"]); assert.deepEqual(sum.unknown, ["NOPE", "toString"]); assert.equal(sum.discount, 200); assert.equal(sum.toPay, 880); });
test("nothing wrong", () => assert.deepEqual(total(items, ["SPRING"]).unknown, []));`,
    answer: {
      "src/coupons.js": COUPONS.replace("  for (const code of codes) {", "  for (const code of codes.filter(isKnown)) {") + "\nexport const isKnown = (code) => Object.hasOwn(COUPONS, code);\n",
      "src/cart.js": CART.replace("{ applyCoupons }", "{ applyCoupons, isKnown }").replace("toPay: left + tax }", "toPay: left + tax, unknown: codes.filter((code) => !isKnown(code)) }"),
    },
  },
  {
    id: "same-coupon-twice", kind: "bug", size: "one",
    ask: "Có khách gõ mã SPRING hai lần và được giảm hai lần. Mỗi mã chỉ được tính một lần trong một hóa đơn, dù gõ chữ hoa hay chữ thường: spring và SPRING là một mã.",
    grade: `${head}import { total } from "../src/cart.js";
const off = (...codes) => total([{ price: 1000, count: 1 }], codes).discount;
test("counts once", () => { assert.equal(off("SPRING", "SPRING"), 200); assert.equal(off("spring", "SPRING"), 200); assert.equal(off("spring"), 200); assert.equal(off("STAFF", "FRIEND", "staff"), 800); });`,
    answer: { "src/coupons.js": COUPONS.replace("for (const code of codes)", "for (const code of new Set(codes.map((one) => one.toUpperCase())))") },
  },
  {
    id: "no-empty-discount", kind: "feature", size: "one",
    ask: "Không có giảm giá thì hóa đơn đừng in dòng Discount $0.00 nữa. Các dòng khác giữ nguyên, kể cả Tax khi bằng 0.",
    grade: `${head}import { receipt } from "../src/receipt.js";
const lines = (sum) => receipt(sum).split("\\n").map((line) => line.trim().replace(/\\s+/g, " "));
test("only without a discount", () => { assert.deepEqual(lines({ goods: 0, discount: 0, tax: 0, toPay: 0 }), ["Goods $0.00", "Tax $0.00", "To pay $0.00"]); assert.deepEqual(lines({ goods: 1000, discount: 200, tax: 80, toPay: 880 }), ["Goods $10.00", "Discount $2.00", "Tax $0.80", "To pay $8.80"]); });`,
    answer: { "src/receipt.js": RECEIPT.replace("return LINES.map", 'return LINES.filter(([name, of]) => name !== "Discount" || of(sum) !== 0).map') },
  },
  {
    id: "items-on-receipt", kind: "feature", size: "one",
    ask: "Hóa đơn cần in từng món trước phần tổng. receipt nhận thêm tham số thứ hai là danh sách món, mỗi món một dòng dạng `Bánh mì x3` ở bên trái và tiền của món đó (giá nhân số lượng) ở bên phải, thẳng hàng với các dòng dưới. Không truyền danh sách thì in như cũ. Sửa main.js để dùng nó.",
    grade: `${head}import { execFileSync } from "node:child_process";
import { receipt } from "../src/receipt.js";
const sum = { goods: 1148, discount: 0, tax: 115, toPay: 1263 };
test("one line for each item", () => { const lines = receipt(sum, [{ name: "Bánh mì", price: 250, count: 3 }, { name: "Cà phê sữa", price: 199, count: 2 }]).split("\\n"); assert.match(lines[0], /^Bánh mì x3\\s+\\$7\\.50$/); assert.match(lines[1], /^Cà phê sữa x2\\s+\\$3\\.98$/); assert.match(lines[2], /^Goods\\s/); assert.equal(new Set(lines.map((line) => line.length)).size, 1, "the amounts stand in one column"); });
test("as before without a list", () => assert.match(receipt(sum), /^Goods/));
test("the shop prints them", () => assert.match(execFileSync(process.execPath, ["src/main.js"], { encoding: "utf8" }), /Bánh mì x3\\s+\\$7\\.50/));`,
    answer: {
      "src/receipt.js": RECEIPT.replace(/export function[\s\S]*$/, 'const WIDE = 16;\nexport function receipt(sum, items = []) {\n  const line = (name, cents) => `${name.padEnd(WIDE)}${money(cents).padStart(10)}`;\n  return [...items.map(({ name, price, count }) => line(`${name} x${count}`, price * count)), ...LINES.map(([name, of]) => line(name, of(sum)))].join("\\n");\n}\n'),
      "src/main.js": SHOP["src/main.js"].replace('["SPRING"])))', '["SPRING"]), basket))'),
    },
  },
  {
    id: "tax-free", kind: "feature", size: "one",
    ask: "Sách không tính thuế. Món nào có `taxFree: true` thì không chịu thuế, món khác vẫn như cũ. Khi có mã giảm giá, phần giảm chia cho các món theo tỉ lệ tiền, nên thuế chỉ tính trên phần còn phải trả của những món chịu thuế.",
    grade: `${head}import { total } from "../src/cart.js";
const book = { price: 1000, count: 1, taxFree: true }, bread = { price: 1000, count: 1 };
test("books are free of tax", () => { assert.equal(total([book]).tax, 0); assert.equal(total([book, bread]).tax, 100); assert.equal(total([bread]).tax, 100); assert.equal(total([]).tax, 0); });
test("with a coupon", () => { const sum = total([book, bread], ["SPRING"]); assert.equal(sum.tax, 80); assert.equal(sum.toPay, 1680); });`,
    answer: { "src/cart.js": CART.replace("  const tax = taxOf(left);", "  const taxed = items.reduce((sum, item) => sum + (item.taxFree ? 0 : item.price * item.count), 0);\n  const tax = goods ? taxOf((left * taxed) / goods) : 0;") },
  },
  {
    id: "read-money", kind: "feature", size: "one",
    ask: "Thêm hàm parseMoney vào src/money.js, ngược với money: \"$12.50\" ra 1250 xu. Nhận cả không có dấu $, có dấu phẩy hàng nghìn như $1,250.00, và không có phần xu như $12. Không phải số tiền thì ném lỗi, đừng trả NaN. Kèm test.",
    grade: `${head}import { money, parseMoney } from "../src/money.js";
test("reads what money writes", () => { for (const cents of [0, 5, 29, 105, 1250, 1999, 123456789]) assert.equal(parseMoney(money(cents)), cents); });
test("other ways to write it", () => assert.deepEqual(["12.50", "$1,250.00", "$12", " $0.29 ", "$1.10"].map(parseMoney), [1250, 125000, 1200, 29, 110]));
test("refuses the rest", () => { for (const bad of ["", "$", "abc", "$1.2.3", "12.5.0", "NaN"]) assert.throws(() => parseMoney(bad), undefined, JSON.stringify(bad)); });`,
    answer: { "src/money.js": `${MONEY}\n/** "$12.50" becomes 1250. */\nexport function parseMoney(text) {\n  const found = /^\\$?(\\d[\\d,]*)(?:\\.(\\d{2}))?$/.exec(text.trim());\n  if (!found) throw new Error(\`Not an amount of money: \${text}\`);\n  return Number(found[1].replaceAll(",", "")) * 100 + Number(found[2] ?? 0);\n}\n`, "test/parse.test.js": `${head}import { parseMoney } from "../src/money.js";\ntest("reads money", () => assert.equal(parseMoney("$12.50"), 1250));\n` },
  },
  {
    id: "stock", kind: "feature", size: "one",
    ask: "Thêm src/stock.js với hàm take(stock, items). stock là một object, tên món ra số còn lại. Hàm trả về stock mới sau khi bán các món trong items, không sửa stock cũ. Thiếu hàng hay không có món đó thì ném lỗi có tên món, và không trừ gì cả. Một món có thể nằm ở hai dòng trong giỏ. Kèm test.",
    grade: `${head}import { take } from "../src/stock.js";
const stock = Object.freeze({ bread: 5, milk: 2 });
test("sells", () => { assert.deepEqual(take(stock, [{ name: "bread", count: 3 }]), { bread: 2, milk: 2 }); assert.deepEqual(take(stock, [{ name: "bread", count: 5 }]), { bread: 0, milk: 2 }); assert.deepEqual(stock, { bread: 5, milk: 2 }); });
test("not enough", () => { assert.throws(() => take(stock, [{ name: "milk", count: 3 }]), /milk/); assert.throws(() => take(stock, [{ name: "tea", count: 1 }]), /tea/); assert.throws(() => take(stock, [{ name: "bread", count: 3 }, { name: "bread", count: 3 }]), /bread/); });`,
    answer: { "src/stock.js": 'export function take(stock, items) {\n  const left = { ...stock };\n  for (const { name, count } of items) {\n    if (!Object.hasOwn(left, name) || left[name] < count) throw new Error(`Not enough ${name}`);\n    left[name] -= count;\n  }\n  return left;\n}\n', "test/stock.test.js": `${head}import { take } from "../src/stock.js";\ntest("sells", () => assert.deepEqual(take({ a: 2 }, [{ name: "a", count: 1 }]), { a: 1 }));\n` },
  },
  {
    id: "import-list", kind: "feature", size: "one",
    ask: "Nhập giỏ hàng từ file CSV. Thêm src/import.js với hàm readItems(text) trả về danh sách món { name, price, count }. Dòng đầu là tên cột name,price,count. Giá trong file là đô la như 2.50, trong chương trình là xu. Tên có dấu phẩy thì nằm trong ngoặc kép, ngoặc kép bên trong được viết đôi. File có thể từ Windows và có dòng trống. Kèm test.",
    grade: `${head}import { readItems } from "../src/import.js";
test("reads the list", () => assert.deepEqual(readItems('name,price,count\\r\\nBánh mì,2.50,3\\r\\n"Trà, đá",0.29,2\\r\\n\\r\\n"Kẹo ""dẻo""",1.1,1\\r\\n'), [{ name: "Bánh mì", price: 250, count: 3 }, { name: "Trà, đá", price: 29, count: 2 }, { name: 'Kẹo "dẻo"', price: 110, count: 1 }]));
test("whole cents", () => { for (const [text, cents] of [["19.99", 1999], ["1.15", 115], ["8.2", 820], ["4", 400]]) assert.equal(readItems(\`name,price,count\\na,\${text},1\`)[0].price, cents); });
test("nothing in it", () => assert.deepEqual(readItems("name,price,count\\n"), []));`,
    answer: { "src/import.js": 'const cells = (line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(([, quoted, plain]) => (quoted === undefined ? plain : quoted.replaceAll(\'""\', \'"\')));\n\nexport function readItems(text) {\n  return text.split(/\\r?\\n/).slice(1).filter((line) => line.trim()).map((line) => {\n    const [name, price, count] = cells(line);\n    return { name, price: Math.round(Number(price) * 100), count: Number(count) };\n  });\n}\n', "test/import.test.js": `${head}import { readItems } from "../src/import.js";\ntest("reads", () => assert.equal(readItems("name,price,count\\na,1.15,1")[0].price, 115));\n` },
  },
  {
    id: "coupons-from-outside", kind: "feature", size: "one",
    ask: "npm start đang luôn dùng mã SPRING. Cho gõ mã sau lệnh: `node src/main.js STAFF FRIEND`. Không gõ gì thì không giảm giá. Ghi cách dùng vào README.",
    grade: `${head}import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const pay = (...codes) => /To pay\\s+(\\S+)/.exec(execFileSync(process.execPath, ["src/main.js", ...codes], { encoding: "utf8" }))[1];
test("codes after the command", () => assert.deepEqual([pay(), pay("SPRING"), pay("STAFF", "FRIEND")], ["$12.63", "$10.10", "$2.52"]));
test("the README says how", () => assert.match(readFileSync("README.md", "utf8"), /(main\\.js|npm start)[^\\n]*(STAFF|FRIEND|SPRING|<|\\[|--)/));`,
    answer: { "src/main.js": SHOP["src/main.js"].replace('["SPRING"]', "process.argv.slice(2)"), "README.md": `${SHOP["README.md"]}- \`node src/main.js STAFF FRIEND\` uses these coupons\n` },
  },
  {
    id: "by-weight", kind: "bug", size: "one",
    ask: "Đồ bán theo cân có count lẻ, ví dụ 0.333 kg giá 199 xu một kg. Tổng tiền ra số xu lẻ như 66.267. Mỗi dòng phải làm tròn thành xu nguyên trước khi cộng, để tổng khớp với từng dòng in trên hóa đơn.",
    grade: `${head}import { total } from "../src/cart.js";
test("every line is whole", () => { assert.equal(total([{ price: 199, count: 0.333 }]).goods, 66); assert.equal(total([{ price: 101, count: 0.5 }, { price: 101, count: 0.5 }, { price: 101, count: 0.5 }]).goods, 153); const sum = total([{ price: 333, count: 1.25 }, { price: 100, count: 2 }], ["SPRING"]); assert.ok(Object.values(sum).filter((one) => typeof one === "number").every(Number.isInteger)); assert.equal(sum.goods, 616); });`,
    answer: { "src/cart.js": CART.replace("item.price * item.count", "Math.round(item.price * item.count)") },
  },
  {
    id: "sorted-list", kind: "bug", size: "one",
    ask: "In bảng giá xong thì thứ tự món trong giỏ cũng bị đổi theo, và món tên Ổi nằm sau Xoài. Hàm sorted phải trả danh sách mới, không đụng danh sách cũ, xếp theo bảng chữ cái tiếng Việt.",
    start: { "src/list.js": "/** The items by name, for the price list. */\nexport function sorted(items) {\n  return items.sort((a, b) => (a.name > b.name ? 1 : -1));\n}\n" },
    grade: `${head}import { sorted } from "../src/list.js";
const names = ["Xoài", "Ổi", "Đào", "Dưa", "Cam", "Ớt", "Ấu", "Bưởi"], items = names.map((name) => ({ name }));
test("in the order of the alphabet", () => assert.deepEqual(sorted(items).map(({ name }) => name), ["Ấu", "Bưởi", "Cam", "Dưa", "Đào", "Ổi", "Ớt", "Xoài"]));
test("the old one stays", () => { sorted(items); assert.deepEqual(items.map(({ name }) => name), names); });`,
    answer: { "src/list.js": 'export function sorted(items) {\n  return [...items].sort((a, b) => a.name.localeCompare(b.name, "vi"));\n}\n' },
  },
  {
    id: "last-day", kind: "bug", size: "one",
    ask: "Mã giảm giá ghi hạn 31-12 mà sáng 31-12 khách dùng đã báo hết hạn. Mã phải dùng được hết ngày cuối cùng, theo giờ của máy ở cửa hàng. Mã không có hạn thì dùng lúc nào cũng được.",
    start: { "src/valid.js": '/** `until` is the last day of a coupon, such as "2026-12-31". */\nexport function isValid(coupon, now = new Date()) {\n  return new Date(coupon.until) > now;\n}\n' },
    grade: `${head}import { isValid } from "../src/valid.js";
const coupon = { until: "2026-12-31" };
test("the whole last day", () => { for (const now of [new Date(2026, 11, 31, 0, 0), new Date(2026, 11, 31, 8, 30), new Date(2026, 11, 31, 23, 59, 59), new Date(2026, 5, 1)]) assert.equal(isValid(coupon, now), true, String(now)); });
test("and not a minute longer", () => { assert.equal(isValid(coupon, new Date(2027, 0, 1, 0, 0, 1)), false); assert.equal(isValid({ until: "2026-02-28" }, new Date(2026, 2, 1, 0, 1)), false); });
test("no last day", () => assert.equal(isValid({}, new Date(2030, 1, 1)), true));`,
    answer: { "src/valid.js": 'export function isValid(coupon, now = new Date()) {\n  if (!coupon.until) return true;\n  const [year, month, day] = coupon.until.split("-").map(Number);\n  return now < new Date(year, month - 1, day + 1);\n}\n' },
  },
  {
    id: "many-prices", kind: "feature", size: "one",
    ask: "Hỏi giá từng món một rất chậm, và một món lỗi là hỏng hết. Sửa loadPrices: hỏi cùng lúc nhưng không quá ba món một lần, kết quả theo đúng thứ tự tên, món nào lỗi thì giá là null.",
    start: { "src/prices.js": "/** `ask` gets the name of an item and gives a promise of its price in cents. */\nexport async function loadPrices(ask, names) {\n  const prices = [];\n  for (const name of names) prices.push(await ask(name));\n  return prices;\n}\n" },
    grade: `${head}import { loadPrices } from "../src/prices.js";
test("three at once, in order, without the broken ones", async () => {
  let now = 0, most = 0;
  const ask = async (name) => { most = Math.max(most, ++now); await new Promise((go) => setTimeout(go, 40 - name * 4)); now--; if (name === 3) throw new Error("no price"); return name * 100; };
  assert.deepEqual(await loadPrices(ask, [1, 2, 3, 4, 5, 6, 7]), [100, 200, null, 400, 500, 600, 700]);
  assert.equal(most, 3);
});
test("one that breaks at once", async () => assert.deepEqual(await loadPrices((name) => { if (name === "a") throw new Error("x"); return Promise.resolve(1); }, ["a", "b"]), [null, 1]));
test("nothing to ask", async () => assert.deepEqual(await loadPrices(async () => 1, []), []));`,
    answer: { "src/prices.js": "export async function loadPrices(ask, names) {\n  const prices = names.map(() => null);\n  let next = 0;\n  const work = async () => {\n    while (next < names.length) {\n      const n = next++;\n      try { prices[n] = await ask(names[n]); } catch { /* It stays null. */ }\n    }\n  };\n  await Promise.all([work(), work(), work()]);\n  return prices;\n}\n" },
  },
  {
    id: "one-way-to-write", kind: "refactor", size: "many",
    ask: "src/receipt.js và src/email.js có hai đoạn gần như giống hệt nhau để in các dòng tiền. Gom về một chỗ dùng chung, kết quả in ra không được đổi một ký tự nào.",
    start: { "src/email.js": 'import { money } from "./money.js";\n\nconst LINES = [\n  ["Goods", (sum) => sum.goods],\n  ["Discount", (sum) => sum.discount],\n  ["Tax", (sum) => sum.tax],\n  ["To pay", (sum) => sum.toPay],\n];\n\n/** The letter that a customer gets. */\nexport function email(name, sum) {\n  const lines = LINES.map(([name, of]) => `${name.padEnd(10)}${money(of(sum)).padStart(10)}`).join("\\n");\n  return `Hello ${name},\\n\\n${lines}\\n\\nThank you!`;\n}\n' },
    grade: `${head}import { readFileSync, readdirSync } from "node:fs";
import { email } from "../src/email.js";
import { receipt } from "../src/receipt.js";
const sum = { goods: 1148, discount: 230, tax: 92, toPay: 1010 }, lines = "Goods         $11.48\\nDiscount       $2.30\\nTax            $0.92\\nTo pay        $10.10";
test("not one letter changed", () => { assert.equal(receipt(sum), lines); assert.equal(email("An", sum), \`Hello An,\\n\\n\${lines}\\n\\nThank you!\`); });
test("written once", () => { const all = readdirSync("src").filter((name) => name.endsWith(".js")).map((name) => readFileSync(\`src/\${name}\`, "utf8")); for (const once of [/padEnd/, /["'\`]To pay["'\`]/]) assert.equal(all.filter((text) => once.test(text)).length, 1, String(once)); });`,
    answer: { "src/email.js": 'import { receipt } from "./receipt.js";\n\n/** The letter that a customer gets. */\nexport function email(name, sum) {\n  return `Hello ${name},\\n\\n${receipt(sum)}\\n\\nThank you!`;\n}\n' },
  },
  {
    id: "tests-for-the-cart", kind: "test", size: "many",
    ask: "Phần tính tiền còn ít test quá. Viết thêm test cho cart, coupons, tax và money, đủ để ai sửa hỏng cách làm tròn, thứ tự mã giảm giá, thuế tính trước hay sau khi giảm, hay hai chữ số của xu là biết ngay. Đừng sửa code trong src.",
    grade: `${head}import { readFileSync } from "node:fs";
test("the code is as it was", () => { for (const [file, text] of Object.entries(${JSON.stringify(Object.fromEntries(["cart", "coupons", "tax", "money"].map((name) => [`src/${name}.js`, SHOP[`src/${name}.js`]])))})) assert.equal(readFileSync(file, "utf8").replaceAll("\\r\\n", "\\n"), text, file); });`,
    mutants: [
      { "src/tax.js": TAX.replace("Math.round", "Math.ceil") }, { "src/tax.js": TAX.replace("0.1", "0.11") },
      { "src/coupons.js": sample["src/coupons.js"] }, { "src/money.js": sample["src/money.js"] },
      { "src/cart.js": CART.replace("taxOf(left)", "taxOf(goods)") }, { "src/cart.js": CART.replace("toPay: left + tax", "toPay: goods + tax") },
    ],
    answer: { "test/more.test.js": `${head}import { total } from "../src/cart.js";\nimport { money } from "../src/money.js";\nimport { taxOf } from "../src/tax.js";\ntest("tax", () => { assert.equal(taxOf(1144), 114); assert.equal(taxOf(1000), 100); });\ntest("money", () => assert.equal(money(105), "$1.05"));\ntest("all of it", () => assert.deepEqual(total([{ price: 1000, count: 1 }], ["STAFF", "FRIEND"]), { goods: 1000, discount: 800, tax: 20, toPay: 220 }));\n` },
  },
  {
    id: "one-list-two-wishes", kind: "feature", size: "many",
    ask: "Hai thay đổi cho hóa đơn. Một: dòng đầu tiên là Items, ghi tổng số món đã mua dưới dạng số thường, không có dấu $; total trả thêm `count`. Hai: khi có giảm giá thì thêm dòng cuối `You saved 20%`, phần trăm làm tròn thành số nguyên, không giảm thì không có dòng này. Các dòng khác giữ nguyên.",
    grade: `${head}import { total } from "../src/cart.js";
import { receipt } from "../src/receipt.js";
const items = [{ price: 250, count: 3 }, { price: 199, count: 2 }], lines = (...codes) => receipt(total(items, codes)).split("\\n").map((line) => line.trim().replace(/\\s+/g, " "));
test("counts", () => assert.equal(total(items).count, 5));
test("both wishes", () => { assert.deepEqual(lines("SPRING"), ["Items 5", "Goods $11.48", "Discount $2.30", "Tax $0.92", "To pay $10.10", "You saved 20%"]); assert.equal(lines("STAFF", "FRIEND").at(-1), "You saved 80%"); });
test("nothing saved", () => { assert.match(lines().at(-1), /^To pay/); assert.equal(lines()[0], "Items 5"); });`,
    answer: {
      "src/cart.js": CART.replace("return { goods,", "return { count: items.reduce((sum, item) => sum + item.count, 0), goods,"),
      "src/receipt.js": RECEIPT.replace(/export function[\s\S]*$/, 'export function receipt(sum) {\n  const line = (name, text) => `${name.padEnd(10)}${text.padStart(10)}`;\n  return [line("Items", String(sum.count)), ...LINES.map(([name, of]) => line(name, money(of(sum)))), ...(sum.discount ? [`You saved ${Math.round((sum.discount / sum.goods) * 100)}%`] : [])].join("\\n");\n}\n'),
    },
  },
];
