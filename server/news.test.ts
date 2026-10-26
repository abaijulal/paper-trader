import { describe, expect, it } from "vitest";
import { handleNewsRequest, handleScoreNewsRequest, parseNews } from "./news";

const item = (
  uuid: string,
  time: number,
  link = `https://example.com/${uuid}`,
) => ({
  uuid,
  title: `Headline ${uuid}`,
  publisher: "Wire",
  link,
  providerPublishTime: time,
  relatedTickers: ["SPY"],
});

describe("market news", () => {
  it("keeps only complete headlines with https links", () => {
    const headlines = parseNews({
      news: [
        item("a", 1),
        item("b", 2, "http://insecure.example.com"),
        { uuid: "c" },
      ],
    });
    expect(headlines.map((h) => h.id)).toEqual(["a"]);
  });

  it("merges several symbols' news, newest first, without repeats", async () => {
    const result = await handleNewsRequest(
      new URLSearchParams({ symbols: "SPY,QQQ" }),
      async (url) =>
        url.includes("SPY")
          ? { news: [item("a", 1), item("b", 3)] }
          : { news: [item("b", 3), item("c", 2)] },
    );
    const { headlines } = result.body as { headlines: Array<{ id: string }> };
    expect(headlines.map((h) => h.id)).toEqual(["b", "c", "a"]);
  });

  it("explains how to connect the AI when there's no key", async () => {
    const result = await handleScoreNewsRequest(
      JSON.stringify({ headlines: [{ id: "a", title: "Stocks rally" }] }),
      undefined,
    );
    expect(result.status).toBe(503);
  });
});
