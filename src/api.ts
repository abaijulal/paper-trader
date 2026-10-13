import {
  type JournalAnswer,
  parseJournalAnswer,
  type QuestionEntry,
} from "./journalQuestion";
import { parseReflection, type Reflection } from "./reflection";

function errorMessageFrom(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { error } = body as Record<string, unknown>;
  return typeof error === "string" ? error : null;
}

/** Posts to one of the app's /api routes. Throws with a readable message on failure. */
async function postToApi(path: string, payload: object): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Couldn't reach the AI. Check your connection and try again.",
    );
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      errorMessageFrom(body) ?? "The AI couldn't respond right now.",
    );
  }
  return body;
}

/** Asks for the AI's rating, summary, and reply for one entry. */
export async function fetchReflection(entryText: string): Promise<Reflection> {
  const reflection = parseReflection(
    await postToApi("/api/reflect", { text: entryText }),
  );
  if (reflection === null) {
    throw new Error("The AI sent back something unexpected. Try again.");
  }
  return reflection;
}

/** Asks the AI a question about the journal, sending the entries it should answer from. */
export async function askJournal(
  question: string,
  entries: QuestionEntry[],
): Promise<JournalAnswer> {
  const answer = parseJournalAnswer(
    await postToApi("/api/ask", { question, entries }),
  );
  if (answer === null) {
    throw new Error("The AI sent back something unexpected. Try again.");
  }
  return answer;
}
