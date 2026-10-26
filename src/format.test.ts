import { describe, expect, it } from "vitest";
import { formatPercent, formatSignedMoney } from "./format";

describe("number formatting", () => {
  it("signs profit and loss", () => {
    expect(formatSignedMoney(12.3)).toBe("+$12.30");
    expect(formatSignedMoney(-4)).toBe("−$4.00");
  });

  it("shows a tiny loss as zero, not −0.00%", () => {
    expect(formatPercent(-0.000005)).toBe("0.00%");
    expect(formatPercent(0.0718)).toBe("+7.18%");
    expect(formatPercent(-0.0026)).toBe("−0.26%");
  });
});
