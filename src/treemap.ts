/**
 * Treemap layout: splits a box into one rectangle per weight, each with an
 * area in proportion to its weight. Uses the "squarified" method (Bruls,
 * Huizing and van Wijk, 2000): tiles are laid in strips along the box's
 * shorter side, and a strip takes another tile only while that keeps its
 * tiles closer to square, so labels stay readable.
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How far from square the worst tile in a strip would be (1 is a square). */
function worstRatio(areas: number[], side: number): number {
  const total = areas.reduce((sum, area) => sum + area, 0);
  const largest = Math.max(...areas);
  const smallest = Math.min(...areas);
  return Math.max(
    (side * side * largest) / (total * total),
    (total * total) / (side * side * smallest),
  );
}

/**
 * One rectangle per weight, in the same order as `weights`. Weights that
 * aren't positive get no room (a zero-size rectangle at the box's corner).
 */
export function treemap(weights: number[], box: Rect): Rect[] {
  const result: Rect[] = weights.map(() => ({
    x: box.x,
    y: box.y,
    width: 0,
    height: 0,
  }));
  const total = weights.reduce((sum, w) => sum + (w > 0 ? w : 0), 0);
  if (total === 0 || box.width <= 0 || box.height <= 0) return result;
  const scale = (box.width * box.height) / total;
  const order = weights
    .map((weight, index) => ({ index, area: weight * scale }))
    .filter((item) => item.area > 0)
    .sort((a, b) => b.area - a.area);

  const free = { ...box };
  /** Places a strip along the free space's shorter side, then shrinks it. */
  function placeStrip(strip: typeof order) {
    const area = strip.reduce((sum, item) => sum + item.area, 0);
    if (free.width >= free.height) {
      // A column on the left.
      const width = area / free.height;
      let y = free.y;
      for (const item of strip) {
        const height = item.area / width;
        result[item.index] = { x: free.x, y, width, height };
        y += height;
      }
      free.x += width;
      free.width -= width;
    } else {
      // A row along the top.
      const height = area / free.width;
      let x = free.x;
      for (const item of strip) {
        const width = item.area / height;
        result[item.index] = { x, y: free.y, width, height };
        x += width;
      }
      free.y += height;
      free.height -= height;
    }
  }

  let strip: typeof order = [];
  for (const item of order) {
    const side = Math.min(free.width, free.height);
    const areas = strip.map((s) => s.area);
    if (
      strip.length === 0 ||
      worstRatio([...areas, item.area], side) <= worstRatio(areas, side)
    ) {
      strip.push(item);
    } else {
      placeStrip(strip);
      strip = [item];
    }
  }
  if (strip.length > 0) placeStrip(strip);
  return result;
}
