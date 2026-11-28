import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runTool, soloTool } from "./tools.ts";

describe("desk tools", () => {
  it("calculates without eval", () => {
    assert.equal(runTool("calc", "(2+3)*4"), "20");
    assert.equal(runTool("calc", "2^3"), "8");
    assert.equal(soloTool("= 10/4"), "2.5");
  });

  it("converts units and temperature", () => {
    assert.equal(runTool("units", "10 km to m"), "10 km = 10000 m");
    assert.equal(runTool("units", "32 F to C"), "32 F = 0 C");
  });

  it("outlines json", () => {
    assert.match(runTool("json", '{"a":[1,true]}'), /a: array\(2\)/);
  });

  it("leaves ordinary sentences to the model", () => {
    assert.equal(soloTool("What is a ledger?"), null);
  });
});
