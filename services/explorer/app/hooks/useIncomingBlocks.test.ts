import { describe, expect, it } from "vitest";
import { getOutputAmount } from "./useIncomingBlocks";

describe("getOutputAmount", () => {
  it("reads numeric amounts from the Socket.IO output object", () => {
    expect(getOutputAmount({ address: "kaspadev:example", amount: 123, isStealth: false })).toBe(123);
  });

  it("reads string amounts from the Socket.IO output object", () => {
    expect(getOutputAmount({ address: null, amount: "456", isStealth: true })).toBe(456);
  });

  it("treats invalid amounts as zero", () => {
    expect(getOutputAmount({ address: null, amount: "invalid", isStealth: false })).toBe(0);
  });
});
