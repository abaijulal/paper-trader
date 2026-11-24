import {
  ApiError,
  callGemini,
  geminiText,
  hasApiKey,
  readJsonObject,
  respond,
} from "./gemini.js";
import type { RouteResult } from "./marketData.js";

/** The most closed trades sent for one analysis, newest kept. */
export const MAX_TRADES = 150;
/** Fewer than this and there's nothing worth analyzing yet. */
export const MIN_TRADES = 3;

export interface TradeAnalysis {
  summary: string;
  strategies: Array<{ name: string; evidence: string }>;
  patterns: Array<{
    finding: string;
    evidence: string;
    effect: "helping" | "hurting" | "neutral";
  }>;
  tryNext: string[];
}

const ANALYSIS_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    strategies: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          evidence: { type: "STRING" },
        },
        required: ["name", "evidence"],
      },
    },
    patterns: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          finding: { type: "STRING" },
          evidence: { type: "STRING" },
          effect: { type: "STRING", enum: ["helping", "hurting", "neutral"] },
        },
        required: ["finding", "evidence", "effect"],
      },
    },
    tryNext: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["summary", "strategies", "patterns", "tryNext"],
};

const INSTRUCTIONS = `You are a trading coach reviewing a student's PAPER trading account in a practice simulator (no real money).
You get their computed stats, their closed trades (oldest first), and what they still hold.

Write for the student in plain, friendly words, as "you":
- summary: 2-3 sentences on how their trading is going overall.
- strategies: the 1-4 strategies their trades suggest they're using (for example momentum day trading, buying dips, scalping, swing trading, buying short-dated calls, holding through expiration). Name each and give the evidence from their trades.
- patterns: 2-5 patterns in their wins and losses (time of day, hold time of winners vs losers, symbols, position size, stocks vs options, cutting winners early or letting losers run). Every pattern must cite numbers from the data. Mark each as helping, hurting, or neutral.
  Trades may carry the setup they tagged, their reason for buying, whether a stop loss was set, and how they exited (stop, target, limit, expired, or by hand). When present, compare setups by results, and say whether they set stops and stick to their exit plans or close trades by hand instead.
- tryNext: 2-3 short, specific habits to practice next, about their own behavior.

Rules: Use only the data given; never invent trades or numbers. If there are few trades, say the patterns are early guesses. Don't tell them to buy or sell any specific stock.`;

interface AnalysisRequest {
  stats: object;
  closedTrades: unknown[];
  openPositions: unknown[];
}

export function readAnalysisRequest(rawBody: string): AnalysisRequest {
  const body = readJsonObject(rawBody);
  const { stats, closedTrades, openPositions } = body;
  if (
    typeof stats !== "object" ||
    stats === null ||
    !Array.isArray(closedTrades)
  ) {
    throw new ApiError("Send stats and closedTrades.", 400);
  }
  if (closedTrades.length < MIN_TRADES) {
    throw new ApiError(
      `Close at least ${MIN_TRADES} trades first, so there's something to analyze.`,
      400,
    );
  }
  return {
    stats,
    closedTrades: closedTrades.slice(-MAX_TRADES),
    openPositions: Array.isArray(openPositions)
      ? openPositions.slice(0, 50)
      : [],
  };
}

function readAnalysis(text: string | null): TradeAnalysis {
  try {
    const parsed = JSON.parse(text ?? "") as TradeAnalysis;
    if (
      typeof parsed.summary === "string" &&
      Array.isArray(parsed.strategies) &&
      Array.isArray(parsed.patterns) &&
      Array.isArray(parsed.tryNext)
    ) {
      return parsed;
    }
  } catch {
    // Fall through to the error below.
  }
  throw new ApiError("The AI's answer came back garbled. Try again.", 502);
}

export function handleAnalyzeRequest(
  rawBody: string,
  apiKey: string | undefined,
): Promise<RouteResult> {
  return respond(async () => {
    const request = readAnalysisRequest(rawBody);
    if (!hasApiKey(apiKey)) {
      throw new ApiError(
        "AI isn't connected yet: add a GEMINI_API_KEY (in .env on your computer, or in the host's environment variables online), then restart or redeploy.",
        503,
      );
    }
    const response = await callGemini(apiKey, {
      systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(request) }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: ANALYSIS_SCHEMA,
        temperature: 0.4,
      },
    });
    return readAnalysis(geminiText(response));
  });
}
