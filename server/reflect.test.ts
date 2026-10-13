import { describe, expect, it } from "vitest";
import {
  handleReflectRequest,
  readEntryText,
  readGeminiReflection,
  sampleReflection,
} from "./reflect";

function geminiResponseWith(modelText: string): unknown {
  return { candidates: [{ content: { parts: [{ text: modelText }] } }] };
}

describe("reflect API", () => {
  it("reads the AI's rating, summary, and reply", () => {
    const reflection = readGeminiReflection(
      geminiResponseWith(
        JSON.stringify({
          rating: 8,
          summary: " You hit the gym. ",
          reply: "Great job.",
        }),
      ),
    );
    expect(reflection).toEqual({
      rating: 8,
      summary: "You hit the gym.",
      reply: "Great job.",
    });
  });

  it("rejects a rating outside 1 to 10", () => {
    expect(() =>
      readGeminiReflection(
        geminiResponseWith(
          JSON.stringify({ rating: 11, summary: "x", reply: "y" }),
        ),
      ),
    ).toThrow();
  });

  it("rejects a response with no answer, such as a blocked one", () => {
    expect(() => readGeminiReflection({ candidates: [] })).toThrow();
  });

  it("refuses a blank entry", () => {
    expect(() => readEntryText(JSON.stringify({ text: "   " }))).toThrow(
      "The entry is empty.",
    );
  });

  it("gives a labeled sample response when no key is set up", async () => {
    const result = await handleReflectRequest(
      JSON.stringify({ text: "Great gym session. Productive afternoon." }),
      undefined,
    );
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ rating: 9, isSample: true });
  });

  it("rates a rough day lower in sample responses", () => {
    const reflection = sampleReflection(
      "Exhausted and stressed, skipped the gym.",
    );
    expect(reflection.rating).toBeLessThan(5);
  });
});
