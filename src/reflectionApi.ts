import { parseReflection, type Reflection } from "./reflection";

function errorMessageFrom(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { error } = body as Record<string, unknown>;
  return typeof error === "string" ? error : null;
}

/** Asks the app's server for an AI reflection on an entry. Throws with a readable message on failure. */
export async function fetchReflection(entryText: string): Promise<Reflection> {
  let response: Response;
  try {
    response = await fetch("/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: entryText }),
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
  const reflection = parseReflection(body);
  if (reflection === null) {
    throw new Error("The AI sent back something unexpected. Try again.");
  }
  return reflection;
}
