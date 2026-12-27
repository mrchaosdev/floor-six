import assert from "node:assert/strict";
import { test } from "node:test";
import { taxOf } from "../src/tax.js";

test("ten percent", () => {
  assert.equal(taxOf(1000), 100);
});

test("rounds to the nearest cent", () => {
  assert.equal(taxOf(1148), 115);
});
