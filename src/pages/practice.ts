import type { UTCTimestamp } from "lightweight-charts";
import { createCandleHelp } from "../candleHelp";
import { renderCheatSheet } from "../candleCheatSheet";
import {
  choicesFor,
  CONTEXT,
  PATTERN_STATS_KEY,
  patternMeaning,
  pickQuestion,
} from "../patternQuiz";
import type { CandlePattern } from "../patterns";
import {
  type DailyResult,
  dailyDay,
  dailyNumber,
  dailyPick,
  dailyStats,
  loadDailyResults,
  newYorkToday,
  saveDailyResults,
  shareText,
} from "../dailyChart";
import { type CandleChart, createCandleChart } from "../chartView";
import {
  candleDate,
  chartClues,
  clueSummary,
  marketBackground,
} from "../guessReview";
import { element, type Page } from "../dom";
import { formatPercent } from "../format";
import {
  AHEAD,
  GAME_STOCKS,
  type Guess,
  judge,
  loadStats,
  NEW_STATS,
  pickDay,
  recordGuess,
  saveStats,
  SHOWN,
} from "../guessGame";
import { type Candle, type ChartData, fetchChart } from "../marketApi";

const monthYear = new Intl.DateTimeFormat(undefined, {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** Prices scaled so the last shown close is 100, so the price can't give the stock away. */
function rebase(candles: Candle[], base: number): Candle[] {
  const scale = 100 / base;
  return candles.map((candle) => ({
    ...candle,
    open: candle.open * scale,
    high: candle.high * scale,
    low: candle.low * scale,
    close: candle.close * scale,
  }));
}

type Mode = "daily" | "endless" | "patterns";
const MODE_KEY = "paper-practice-mode-v1";

/** The Practice page: guess whether a mystery chart goes up or down next. */
export function createPracticePage(): Page {
  let stats = loadStats(localStorage);
  let dailyResults = loadDailyResults(localStorage);
  let mode: Mode = "daily";
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === "endless" || saved === "patterns") mode = saved;
  } catch {
    // Start on Daily.
  }
  /** Today's date for the daily round now on screen. */
  let dailyDate = "";
  let chart: CandleChart | null = null;
  const cache = new Map<string, ChartData>();
  let round: { data: ChartData; day: number } | null = null;
  let patternStats = loadStats(localStorage, PATTERN_STATS_KEY);
  /** The pattern question on screen, or null once answered. */
  let quiz: { data: ChartData; pattern: CandlePattern } | null = null;
  const choiceButtons = element("game-choices");
  let loading = false;
  const status = element("game-status");
  const breakdown = element("game-breakdown");
  /** SPY and the VIX over 5 years, loaded once, for the market background. */
  let background: Promise<{
    spy: Candle[] | null;
    vix: Candle[] | null;
  }> | null = null;
  const loadBackground = () =>
    (background ??= Promise.all(
      ["SPY", "^VIX"].map((symbol) =>
        fetchChart(symbol, "5Y")
          .then((chart) => chart.candles)
          .catch(() => null),
      ),
    ).then(([spy, vix]) => ({ spy, vix })));

  function listItem(text: string, className = ""): HTMLLIElement {
    const item = document.createElement("li");
    item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function renderBreakdown(data: ChartData, day: number, change: number) {
    const clues = chartClues(data.symbol, data.candles, day, change);
    element("game-clues").replaceChildren(
      ...clues.map((clue) => {
        const item = document.createElement("li");
        const mark = document.createElement("span");
        mark.className = `clue-mark ${clue.agreed === null ? "muted" : clue.agreed ? "up" : "down"}`;
        mark.textContent = clue.agreed === null ? "•" : clue.agreed ? "✓" : "✗";
        mark.title =
          clue.agreed === null
            ? "Didn't point either way"
            : clue.agreed
              ? "Pointed the right way"
              : "Pointed the wrong way";
        const text = document.createElement("span");
        text.textContent = clue.text;
        const lean = document.createElement("span");
        lean.className = `cheat-lean lean-${clue.lean === "up" ? "bullish" : clue.lean === "down" ? "bearish" : "neutral"}`;
        lean.textContent =
          clue.lean === "up" ? "Up" : clue.lean === "down" ? "Down" : "Neutral";
        item.append(mark, text, lean);
        return item;
      }),
    );
    element("game-clue-summary").textContent = clueSummary(clues, change);
    const market = element("game-market");
    market.replaceChildren(listItem("Loading the market for that week…"));
    breakdown.hidden = false;
    const date = candleDate(data.candles[day]);
    const shownRound = ++breakdownVersion;
    void loadBackground().then(({ spy, vix }) => {
      if (shownRound !== breakdownVersion) return; // A newer answer is showing.
      const lines = marketBackground(date, data.symbol === "SPY", spy, vix);
      market.replaceChildren(
        ...(lines.length
          ? lines
          : ["Couldn't load the market for that week."]
        ).map((line) => listItem(line)),
        listItem(
          "Headlines from that day aren't available here, so the market's own move and the fear gauge stand in for the news.",
          "muted",
        ),
      );
    });
  }
  let breakdownVersion = 0;
  const guessButtons = element("game-guess");
  const result = element("game-result");

  function renderScore() {
    element("game-mode-daily").setAttribute(
      "aria-pressed",
      String(mode === "daily"),
    );
    element("game-mode-endless").setAttribute(
      "aria-pressed",
      String(mode === "endless"),
    );
    element("game-mode-patterns").setAttribute(
      "aria-pressed",
      String(mode === "patterns"),
    );
    element("game-reset").hidden = mode === "daily";
    element("game-title").textContent =
      mode === "patterns" ? "Spot the pattern" : "Guess the next candle";
    element("game-intro").textContent =
      mode === "patterns"
        ? "A real chart from the last 5 years with one candle marked. Name the pattern, then see whether it worked."
        : "A real chart from the last 5 years, with the name and dates hidden. Will it be higher or lower 5 trading days later?";
    if (mode === "daily") {
      const daily = dailyStats(dailyResults);
      element("game-score-label").textContent = "Days right";
      element("game-score").textContent = `${daily.right} / ${daily.played}`;
      element("game-streak-label").textContent = "Daily streak";
      element("game-streak").textContent = String(daily.streak);
      element("game-best-label").textContent = "Today";
      element("game-best").textContent =
        `#${dailyNumber(newYorkToday(Date.now()))}`;
      return;
    }
    const shown = mode === "patterns" ? patternStats : stats;
    element("game-score-label").textContent = "Score";
    element("game-score").textContent = shown.played
      ? `${shown.correct} / ${shown.played} (${Math.round((shown.correct / shown.played) * 100)}%)`
      : "0 / 0";
    element("game-streak-label").textContent = "Streak";
    element("game-streak").textContent = String(shown.streak);
    element("game-best-label").textContent = "Best streak";
    element("game-best").textContent = String(shown.bestStreak);
  }

  function setMode(next: Mode) {
    mode = next;
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // The mode lasts until the page closes.
    }
    round = null;
    quiz = null;
    renderScore();
    void newRound();
  }

  const todaysResult = () =>
    dailyResults.find((result) => result.date === dailyDate);

  async function newRound() {
    if (loading) return;
    loading = true;
    result.hidden = true;
    breakdown.hidden = true;
    breakdownVersion++;
    guessButtons.hidden = true;
    choiceButtons.hidden = true;
    if (mode === "patterns") {
      await newPatternQuestion();
      loading = false;
      return;
    }
    status.textContent = "Picking a mystery chart…";
    void loadBackground();
    dailyDate = newYorkToday(Date.now());
    const pick = mode === "daily" ? dailyPick(dailyDate) : null;
    const symbol =
      pick?.symbol ??
      GAME_STOCKS[Math.floor(Math.random() * GAME_STOCKS.length)];
    try {
      const data = cache.get(symbol) ?? (await fetchChart(symbol, "5Y"));
      cache.set(symbol, data);
      const day = pick
        ? dailyDay(data.candles, pick.target)
        : pickDay(data.candles.length);
      round = { data, day };
      chart ??= createCandleChart(element("game-chart"), { hideTimes: true });
      const base = data.candles[day].close;
      chart.show(rebase(data.candles.slice(day - SHOWN + 1, day + 1), base));
      chart.setMarkers([]);
      const already = mode === "daily" ? todaysResult() : undefined;
      if (already) {
        // One guess a day: show today's answer again.
        reveal(already.guess);
        return;
      }
      status.textContent =
        (mode === "daily"
          ? `Daily #${dailyNumber(dailyDate)}: everyone gets this same chart today. `
          : "") +
        `The last ${SHOWN} trading days, scaled so the last close is 100. Higher or lower ${AHEAD} trading days from now?`;
      guessButtons.hidden = false;
    } catch (error) {
      status.textContent = `Couldn't load a chart: ${(error as Error).message}`;
      result.hidden = false;
      element("game-answer").textContent = "";
      element("game-next").textContent = "Try again";
    } finally {
      loading = false;
    }
  }

  function answer(guess: Guess) {
    if (!round) return;
    const { data, day } = round;
    const outcome = judge(data.candles, day, guess);
    if (mode === "daily") {
      if (!todaysResult()) {
        const result: DailyResult = {
          date: dailyDate,
          guess,
          correct: outcome.correct,
        };
        dailyResults = [...dailyResults, result];
        saveDailyResults(localStorage, dailyResults);
      }
    } else {
      stats = recordGuess(stats, outcome.correct);
      saveStats(localStorage, stats);
    }
    renderScore();
    reveal(guess);
  }

  /** Shows what happened after the guess: the next candles, the answer, and the clues. */
  function reveal(guess: Guess) {
    if (!round) return;
    const { data, day } = round;
    const outcome = judge(data.candles, day, guess);
    const base = data.candles[day].close;
    chart?.show(
      rebase(data.candles.slice(day - SHOWN + 1, day + AHEAD + 1), base),
    );
    chart?.setMarkers([
      {
        time: data.candles[day].time as UTCTimestamp,
        position: "aboveBar",
        shape: "arrowDown",
        color: "#f0b90b",
        text: "You guessed here",
      },
    ]);
    guessButtons.hidden = true;
    const moved =
      outcome.change > 0
        ? "went up"
        : outcome.change < 0
          ? "went down"
          : "stayed flat";
    element("game-answer").textContent =
      `${outcome.correct ? "✓ Right!" : "✗ Not this time."} It was ${data.symbol} (${data.name}) on ${monthYear.format(data.candles[day].time * 1000)}. Over the next ${AHEAD} trading days it ${moved} ${formatPercent(outcome.change)}.`;
    element("game-answer").className = outcome.correct ? "up" : "down";
    element("game-next").textContent =
      mode === "daily" ? "Play endless" : "Next chart";
    element("game-share").hidden = mode !== "daily";
    element("game-share-status").textContent =
      mode === "daily" ? "A new daily chart comes out tomorrow." : "";
    status.textContent =
      (mode === "daily" ? `Daily #${dailyNumber(dailyDate)}. ` : "") +
      `The last ${AHEAD} candles on the right are what happened next.`;
    result.hidden = false;
    round = null;
    renderBreakdown(data, day, outcome.change);
  }

  /** Finds a real chart with a pattern and asks which one it is. */
  async function newPatternQuestion() {
    status.textContent = "Finding a pattern on a real chart…";
    try {
      // Most charts have patterns; try a few stocks in case one doesn't.
      for (let attempt = 0; attempt < 5; attempt++) {
        const symbol =
          GAME_STOCKS[Math.floor(Math.random() * GAME_STOCKS.length)];
        const data = cache.get(symbol) ?? (await fetchChart(symbol, "5Y"));
        cache.set(symbol, data);
        const pattern = pickQuestion(data.candles);
        if (!pattern) continue;
        quiz = { data, pattern };
        const { index } = pattern;
        chart ??= createCandleChart(element("game-chart"), {
          hideTimes: true,
        });
        const base = data.candles[index].close;
        chart.show(
          rebase(data.candles.slice(index - CONTEXT, index + 1), base),
        );
        chart.setMarkers([
          {
            time: data.candles[index].time as UTCTimestamp,
            position: "aboveBar",
            shape: "arrowDown",
            color: "#f0b90b",
            text: "?",
          },
        ]);
        choiceButtons.replaceChildren(
          ...choicesFor(pattern.name).map((name) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "ghost-button";
            button.textContent = name;
            button.addEventListener("click", () => answerPattern(name));
            return button;
          }),
        );
        choiceButtons.hidden = false;
        status.textContent =
          "Which pattern is the marked candle? Two-candle patterns use the candle before it too. The cheat sheet can help.";
        return;
      }
      throw new Error("no patterns found; try again");
    } catch (error) {
      status.textContent = `Couldn't load a chart: ${(error as Error).message}`;
      result.hidden = false;
      element("game-answer").textContent = "";
      element("game-next").textContent = "Try again";
      element("game-share").hidden = true;
    }
  }

  function answerPattern(name: string) {
    if (!quiz) return;
    const { data, pattern } = quiz;
    const correct = name === pattern.name;
    patternStats = recordGuess(patternStats, correct);
    saveStats(localStorage, patternStats, PATTERN_STATS_KEY);
    renderScore();
    const { index } = pattern;
    const base = data.candles[index].close;
    chart?.show(
      rebase(data.candles.slice(index - CONTEXT, index + AHEAD + 1), base),
    );
    chart?.setMarkers([
      {
        time: data.candles[index].time as UTCTimestamp,
        position: "aboveBar",
        shape: "arrowDown",
        color: "#f0b90b",
        text: pattern.name,
      },
    ]);
    choiceButtons.hidden = true;
    const change =
      data.candles[index + AHEAD].close / data.candles[index].close - 1;
    const moved =
      change > 0 ? "went up" : change < 0 ? "went down" : "stayed flat";
    const worked =
      pattern.bias === "neutral"
        ? ""
        : (pattern.bias === "bullish") === change > 0
          ? " This time the pattern worked."
          : " This time the pattern didn't work, which happens often.";
    element("game-answer").textContent =
      `${correct ? "✓ Right!" : `✗ You picked ${name}.`} It was a ${pattern.name.toLowerCase()}: ${patternMeaning(pattern.name)} It was ${data.symbol} on ${monthYear.format(data.candles[index].time * 1000)}, and over the next ${AHEAD} trading days it ${moved} ${formatPercent(change)}.${worked}`;
    element("game-answer").className = correct ? "up" : "down";
    element("game-next").textContent = "Next pattern";
    element("game-share").hidden = true;
    element("game-share-status").textContent = "";
    status.textContent = `The last ${AHEAD} candles on the right are what happened next.`;
    result.hidden = false;
    quiz = null;
  }

  // Reset needs a second click, so one stray click can't wipe a streak.
  const resetButton = element("game-reset");
  let resetArmed = false;
  resetButton.addEventListener("click", () => {
    if (!resetArmed) {
      resetArmed = true;
      resetButton.textContent = "Click again to reset";
      setTimeout(() => {
        resetArmed = false;
        resetButton.textContent = "Reset score";
      }, 4000);
      return;
    }
    resetArmed = false;
    resetButton.textContent = "Score reset";
    if (mode === "patterns") {
      patternStats = { ...NEW_STATS };
      saveStats(localStorage, patternStats, PATTERN_STATS_KEY);
    } else {
      stats = { ...NEW_STATS };
      saveStats(localStorage, stats);
    }
    renderScore();
    setTimeout(() => (resetButton.textContent = "Reset score"), 2000);
  });

  const cheatSheet = element("cheat-sheet");
  const cheatToggle = element("cheat-toggle");
  const CHEAT_KEY = "paper-cheat-sheet-open-v1";
  function showCheatSheet(open: boolean) {
    cheatSheet.hidden = !open;
    cheatToggle.setAttribute("aria-expanded", String(open));
    cheatToggle.textContent = open ? "Hide cheat sheet" : "Candle cheat sheet";
    try {
      localStorage.setItem(CHEAT_KEY, open ? "yes" : "no");
    } catch {
      // Without storage, the panel starts closed next time.
    }
  }
  renderCheatSheet(element("cheat-body"));
  cheatToggle.addEventListener("click", () =>
    showCheatSheet(cheatSheet.hidden),
  );
  element("cheat-close").addEventListener("click", () => showCheatSheet(false));
  try {
    showCheatSheet(localStorage.getItem(CHEAT_KEY) === "yes");
  } catch {
    showCheatSheet(false);
  }

  element("game-up").addEventListener("click", () => answer("up"));
  element("game-down").addEventListener("click", () => answer("down"));
  element("game-next").addEventListener("click", () => {
    if (mode === "daily") setMode("endless");
    else void newRound();
  });
  element("game-mode-daily").addEventListener("click", () => setMode("daily"));
  element("game-mode-endless").addEventListener("click", () =>
    setMode("endless"),
  );
  element("game-mode-patterns").addEventListener("click", () =>
    setMode("patterns"),
  );
  element("game-share").addEventListener("click", () => {
    const today = todaysResult();
    if (!today) return;
    const text = shareText(today, dailyStats(dailyResults).streak);
    const note = element("game-share-status");
    navigator.clipboard.writeText(text).then(
      () => {
        note.textContent = "Copied! Paste it in a group chat.";
      },
      () => {
        // Some browsers block the clipboard; show the text to copy by hand.
        note.textContent = `Copying was blocked. Copy this: ${text.replace("\n", " · ")}`;
      },
    );
  });

  renderScore();
  const candleHelp = createCandleHelp();

  return {
    show() {
      candleHelp.openFirstTime();
      renderScore();
      if (!round && !quiz && result.hidden) void newRound();
    },
    hide() {
      // Nothing to stop: the game has no live prices.
    },
  };
}
