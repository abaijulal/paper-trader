import { describe, expect, it } from "vitest";
import {
  advanceChallenge,
  type Challenge,
  challengeProgress,
  giveUp,
  loadChallenges,
  localDay,
  saveChallenges,
  startChallenge,
} from "./challenge";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Noon local time on Mon, Nov 2, 2026, so hours added stay on the same day. */
const START = new Date(2026, 10, 2, 12).getTime();
const at = (days: number, hours = 0) => START + days * DAY + hours * HOUR;
const point = (time: number, value: number) => ({ time, value });

const standard = () => startChallenge("standard", 100_000, START);

describe("advanceChallenge", () => {
  it("passes the moment the account reaches the target", () => {
    const done = advanceChallenge(
      standard(),
      [point(at(1), 104_000), point(at(2), 108_000), point(at(3), 90_000)],
      at(3),
    );
    expect(done.outcome).toBe("passed");
    expect(done.endedAt).toBe(at(2));
    expect(done.reason).toBe("Reached +8.0%, past the +8.0% target.");
    // Later values don't change a finished challenge.
    expect(advanceChallenge(done, [point(at(4), 50_000)], at(4))).toBe(done);
  });

  it("fails on a 5% drop from the highest value, even while up overall", () => {
    const done = advanceChallenge(
      standard(),
      [
        point(at(1), 106_000),
        point(at(2), 104_000),
        point(at(3), 100_700), // 5.0% below 106,000
      ],
      at(3),
    );
    expect(done.outcome).toBe("failed");
    expect(done.peak).toBe(106_000);
    expect(done.reason).toBe(
      "Fell 5.0% from your high of $106,000; the limit is 5.0%.",
    );
  });

  it("fails on a 2% loss within one day, measured from that day's start", () => {
    const challenge = advanceChallenge(
      standard(),
      [point(at(1), 103_000), point(at(2), 102_000)],
      at(2),
    );
    expect(challenge.outcome).toBeUndefined();
    expect(challenge.dayStartValue).toBe(103_000);
    // Same day: 102,000 → 100,900 is −1.1%, then 100,900 is 2.04% below 103,000.
    const done = advanceChallenge(
      challenge,
      [point(at(2, 2), 100_900)],
      at(2, 2),
    );
    expect(done.outcome).toBe("failed");
    expect(done.reason).toBe("Lost 2.0% in one day; the limit is 2.0%.");
  });

  it("starts each day's limit fresh", () => {
    // −1.5% on each of three days is fine: no single day loses 2%, and the
    // total (4.4% below the start) is still inside the 5% drawdown.
    const three = advanceChallenge(
      standard(),
      [point(at(1), 98_500), point(at(2), 97_022), point(at(3), 95_567)],
      at(3),
    );
    expect(three.outcome).toBeUndefined();
    expect(three.dayStartValue).toBe(97_022);
    // A fourth −1.5% day takes it 5.9% below the high.
    const four = advanceChallenge(three, [point(at(4), 94_133)], at(4));
    expect(four.outcome).toBe("failed");
    expect(four.reason).toContain("from your high");
  });

  it("checks rules in time order: whichever is reached first decides", () => {
    const done = advanceChallenge(
      standard(),
      [point(at(1, 5), 108_500), point(at(1), 97_900)],
      at(2),
    );
    // 97,900 came first (a 2.1% daily loss), so it failed before the gain.
    expect(done.outcome).toBe("failed");
    expect(done.endedAt).toBe(at(1));
  });

  it("checks each value only once", () => {
    const once = advanceChallenge(standard(), [point(at(1), 103_000)], at(1));
    const twice = advanceChallenge(once, [point(at(1), 103_000)], at(1));
    expect(twice).toEqual(once);
    expect(once.checkedThrough).toBe(at(1));
  });

  it("runs out of time on the last day without the target", () => {
    const done = advanceChallenge(
      standard(),
      [point(at(10), 103_000), point(at(31), 120_000)],
      at(31),
    );
    expect(done.outcome).toBe("failed");
    expect(done.endedAt).toBe(at(30));
    expect(done.reason).toBe(
      "Time ran out at +3.0%, short of the +8.0% target.",
    );
  });

  it("uses each level's own rules", () => {
    const hard = startChallenge("hard", 100_000, START);
    expect(advanceChallenge(hard, [point(at(1), 96_000)], at(1)).reason).toBe(
      "Fell 4.0% from your high of $100,000; the limit is 4.0%.",
    );
    const easy = startChallenge("easy", 100_000, START);
    expect(advanceChallenge(easy, [point(at(1), 106_000)], at(1)).outcome).toBe(
      "passed",
    );
    expect(advanceChallenge(hard, [], at(20)).outcome).toBe("failed");
    expect(advanceChallenge(easy, [], at(20)).outcome).toBeUndefined();
  });

  it("can be ended early", () => {
    const done = giveUp(standard(), at(3));
    expect(done.outcome).toBe("failed");
    expect(done.reason).toBe("You ended it early.");
    expect(giveUp(done, at(4))).toBe(done);
  });
});

describe("challengeProgress", () => {
  it("measures each rule as a share of its limit", () => {
    const challenge = advanceChallenge(
      standard(),
      [point(at(1), 104_000), point(at(2), 103_000), point(at(2, 1), 102_480)],
      at(2, 1),
    );
    const progress = challengeProgress(challenge, at(2, 1));
    expect(progress.gain).toBeCloseTo(0.0248);
    expect(progress.toTarget).toBeCloseTo(0.31);
    expect(progress.drawdown).toBeCloseTo(0.0146, 3); // from 104,000
    expect(progress.toDrawdownLimit).toBeCloseTo(0.292, 2);
    expect(progress.dayLoss).toBeCloseTo(0.0148, 3); // from 104,000 at day start
    expect(progress.day).toBe(3);
    expect(progress.daysLeft).toBe(28);
  });

  it("shows no loss for today when the last value was on an earlier day", () => {
    const challenge = advanceChallenge(
      standard(),
      [point(at(1), 99_000)],
      at(1),
    );
    expect(challengeProgress(challenge, at(2)).dayLoss).toBe(0);
    expect(challengeProgress(challenge, at(1)).dayLoss).toBeCloseTo(0.01);
  });

  it("never shows a negative share toward the target", () => {
    const challenge = advanceChallenge(
      standard(),
      [point(at(1), 99_000)],
      at(1),
    );
    expect(challengeProgress(challenge, at(1)).toTarget).toBe(0);
  });
});

describe("saving", () => {
  function memory() {
    const items = new Map<string, string>();
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    };
  }

  it("survives a reload and drops damaged entries", () => {
    const storage = memory();
    const list: Challenge[] = [standard(), giveUp(standard(), at(1))];
    saveChallenges(storage, list);
    expect(loadChallenges(storage)).toEqual(list);
    storage.setItem("paper-challenge-v1", '[{"level":"impossible"}]');
    expect(loadChallenges(storage)).toEqual([]);
    storage.setItem("paper-challenge-v1", "nope");
    expect(loadChallenges(storage)).toEqual([]);
  });

  it("names days by the local calendar", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe("2026-01-05");
  });
});
