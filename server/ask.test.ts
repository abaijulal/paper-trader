import { describe, expect, it } from "vitest";
import { handleAskRequest, readQuestion, sampleAnswer } from "./ask";

const entries = [
  { day: "Mon, Oct 12", text: "Gym at 7, then homework.", rating: 8 },
  { day: "Sat, Oct 10", text: "Stressed about applications.", rating: 4 },
  { day: "Fri, Oct 9", text: "Good workout at the gym.", rating: 7 },
];

describe("ask API", () => {
  it("finds the best day in sample mode", () => {
    expect(sampleAnswer("When was my best day?", entries).answer).toContain(
      "Mon, Oct 12 (8/10)",
    );
  });

  it("counts entries that mention a word", () => {
    expect(sampleAnswer("Am I happier on gym days?", entries).answer).toBe(
      '2 of your 3 entries mention "gym". The most recent was Mon, Oct 12 (8/10).',
    );
  });

  it("refuses a question with no entries to answer from", () => {
    expect(() =>
      readQuestion(JSON.stringify({ question: "Hi?", entries: [] })),
    ).toThrow("Your journal is empty. Write a few entries first.");
  });

  it("answers with a labeled sample when no key is set up", async () => {
    const result = await handleAskRequest(
      JSON.stringify({ question: "How was the gym?", entries }),
      undefined,
    );
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ isSample: true });
  });
});
