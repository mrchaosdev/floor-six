import assert from "node:assert/strict";
import { test } from "node:test";
import { total } from "../src/cart.js";

test("adds up the goods", () => {
  assert.equal(total([{ price: 250, count: 3 }]).goods, 750);
});

test("takes one coupon off", () => {
  assert.equal(total([{ price: 1000, count: 1 }], ["SPRING"]).discount, 200);
});
