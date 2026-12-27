import { total } from "./cart.js";
import { receipt } from "./receipt.js";

const basket = [
  { name: "Bánh mì", price: 250, count: 3 },
  { name: "Cà phê sữa", price: 199, count: 2 },
];

console.log(receipt(total(basket, ["SPRING"])));
