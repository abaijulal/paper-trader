import {
  ApiError,
  callGemini,
  geminiText,
  hasApiKey,
  readJsonObject,
  respond,
} from "./gemini.js";
import { fetchJson } from "./http.js";
import {
  ChartError,
  errorResult,
  type JsonFetcher,
  type RouteResult,
  SYMBOL_PATTERN,
} from "./marketData.js";

export interface Headline {
  id: string;
  title: string;
  publisher: string;
  link: string;
  /** Seconds since 1970. */
  time: number;
  tickers: string[];
}

const MAX_SYMBOLS = 8;
const MAX_HEADLINES = 30;
const PER_SYMBOL = 8;

interface YahooNews {
  news?: Array<{
    uuid?: string;
    title?: string;
    publisher?: string;
    link?: string;
    providerPublishTime?: number;
    relatedTickers?: string[];
  }>;
}

/** Turns Yahoo search results into headlines, keeping only complete ones with https links. */
export function parseNews(json: unknown): Headline[] {
  return ((json as YahooNews).news ?? []).flatMap((item) =>
    item.uuid &&
    item.title &&
    item.link?.startsWith("https://") &&
    typeof item.providerPublishTime === "number"
      ? [
          {
            id: item.uuid,
            title: item.title,
            publisher: item.publisher ?? "",
            link: item.link,
            time: item.providerPublishTime,
            tickers: item.relatedTickers ?? [],
          },
        ]
      : [],
  );
}

/** Recent headlines about the given symbols, newest first, without duplicates. */
export async function handleNewsRequest(
  params: URLSearchParams,
  fetcher: JsonFetcher = fetchJson,
): Promise<RouteResult> {
  try {
    const symbols = (params.get("symbols") ?? "")
      .split(",")
      .map((symbol) => symbol.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, MAX_SYMBOLS);
    if (symbols.length === 0 || !symbols.every((s) => SYMBOL_PATTERN.test(s))) {
      throw new ChartError(400, "Ask for news about 1 or more ticker symbols.");
    }
    const results = await Promise.allSettled(
      symbols.map(async (symbol) =>
        parseNews(
          await fetcher(
            `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}` +
              `&newsCount=${PER_SYMBOL}&quotesCount=0`,
          ),
        ),
      ),
    );
    const byId = new Map<string, Headline>();
    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      for (const headline of result.value) byId.set(headline.id, headline);
    }
    if (byId.size === 0 && results.every((r) => r.status === "rejected")) {
      throw new Error("Every news request failed");
    }
    const headlines = [...byId.values()]
      .sort((a, b) => b.time - a.time)
      .slice(0, MAX_HEADLINES);
    return { status: 200, body: { headlines } };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------- AI scoring ----------

export type Mood = "bullish" | "bearish" | "neutral";

export interface NewsScores {
  mood: Mood;
  summary: string;
  scores: Array<{ id: string; mood: Mood; reason: string }>;
}

const MOOD = { type: "STRING", enum: ["bullish", "bearish", "neutral"] };

const SCORES_SCHEMA = {
  type: "OBJECT",
  properties: {
    mood: MOOD,
    summary: { type: "STRING" },
    scores: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          mood: MOOD,
          reason: { type: "STRING" },
        },
        required: ["id", "mood", "reason"],
      },
    },
  },
  required: ["mood", "summary", "scores"],
};

const INSTRUCTIONS = `You read stock market news headlines for a student learning to trade in a practice simulator.
For each headline, say whether it's bullish, bearish, or neutral for the stocks it's about, with a reason of at most 12 words.
Then give the overall mood of the headlines and a 2-sentence summary of what the news is mostly about today.
Judge only from the headlines given; don't add outside facts or predictions, and don't tell the student what to buy or sell.`;

export function readHeadlines(
  rawBody: string,
): Array<{ id: string; title: string }> {
  const { headlines } = readJsonObject(rawBody);
  if (!Array.isArray(headlines) || headlines.length === 0) {
    throw new ApiError("Send some headlines to score.", 400);
  }
  return headlines.slice(0, MAX_HEADLINES).map((headline) => {
    const { id, title } = (headline ?? {}) as { id?: unknown; title?: unknown };
    if (typeof id !== "string" || typeof title !== "string") {
      throw new ApiError("Each headline needs an id and a title.", 400);
    }
    return { id, title: title.slice(0, 300) };
  });
}

export function handleScoreNewsRequest(
  rawBody: string,
  apiKey: string | undefined,
): Promise<RouteResult> {
  return respond(async () => {
    const headlines = readHeadlines(rawBody);
    if (!hasApiKey(apiKey)) {
      throw new ApiError(
        "AI isn't connected yet: add a GEMINI_API_KEY (in .env on your computer, or in the host's environment variables online), then restart or redeploy.",
        503,
      );
    }
    const response = await callGemini(apiKey, {
      systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
      contents: [
        { role: "user", parts: [{ text: JSON.stringify(headlines) }] },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: SCORES_SCHEMA,
        temperature: 0.2,
      },
    });
    try {
      const scores = JSON.parse(geminiText(response) ?? "") as NewsScores;
      if (typeof scores.summary === "string" && Array.isArray(scores.scores)) {
        return scores;
      }
    } catch {
      // Fall through to the error below.
    }
    throw new ApiError("The AI's answer came back garbled. Try again.", 502);
  });
}
