import { describe, expect, it } from "vitest";
import { type Rect, treemap } from "./treemap";

const box: Rect = { x: 0, y: 0, width: 600, height: 400 };
const area = (rect: Rect) => rect.width * rect.height;
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width - 1e-6 &&
  b.x < a.x + a.width - 1e-6 &&
  a.y < b.y + b.height - 1e-6 &&
  b.y < a.y + a.height - 1e-6;

describe("treemap", () => {
  const weights = [6, 6, 4, 3, 2, 2, 1];
  const rects = treemap(weights, box);

  it("gives each weight its share of the area", () => {
    const total = weights.reduce((sum, w) => sum + w, 0);
    rects.forEach((rect, i) =>
      expect(area(rect)).toBeCloseTo((weights[i] / total) * 240_000, 3),
    );
  });

  it("fills the box without overlaps or spilling out", () => {
    for (const [i, a] of rects.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(-1e-6);
      expect(a.x + a.width).toBeLessThanOrEqual(600 + 1e-6);
      expect(a.y + a.height).toBeLessThanOrEqual(400 + 1e-6);
      for (const b of rects.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
    }
  });

  it("keeps tiles close to square", () => {
    for (const rect of rects) {
      const ratio =
        Math.max(rect.width, rect.height) / Math.min(rect.width, rect.height);
      expect(ratio).toBeLessThan(3);
    }
  });

  it("keeps the input order and gives no room to zero weights", () => {
    const [big, none, small] = treemap([3, 0, 1], box);
    expect(area(big)).toBeCloseTo(180_000);
    expect(area(none)).toBe(0);
    expect(area(small)).toBeCloseTo(60_000);
    expect(treemap([0, 0], box).every((rect) => area(rect) === 0)).toBe(true);
  });
});
