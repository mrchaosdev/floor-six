import assert from "node:assert/strict";
import { test } from "node:test";
import { money } from "../src/money.js";

test("writes dollars and cents", () => {
  assert.equal(money(1250), "$12.50");
});
