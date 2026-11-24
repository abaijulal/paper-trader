import { describe, expect, it } from "vitest";
import { handleAnalyzeRequest, readAnalysisRequest } from "./analysis";

const closedTrade = { label: "AAPL", pnl: 10 };

describe("trade analysis route", () => {
  it("needs a few closed trades before analyzing", () => {
    expect(() =>
      readAnalysisRequest(
        JSON.stringify({ stats: {}, closedTrades: [closedTrade] }),
      ),
    ).toThrow("Close at least 3 trades first");
  });

  it("keeps only the newest trades when there are many", () => {
    const many = Array.from({ length: 400 }, (_, index) => ({ id: index }));
    const request = readAnalysisRequest(
      JSON.stringify({ stats: {}, closedTrades: many }),
    );
    expect(request.closedTrades).toHaveLength(150);
    expect(request.closedTrades[149]).toEqual({ id: 399 });
  });

  it("explains how to connect the AI when there's no key", async () => {
    const result = await handleAnalyzeRequest(
      JSON.stringify({
        stats: {},
        closedTrades: [closedTrade, closedTrade, closedTrade],
      }),
      "",
    );
    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      error:
        "AI isn't connected yet: add a GEMINI_API_KEY (in .env on your computer, or in the host's environment variables online), then restart or redeploy.",
    });
  });
});
