const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatMoney(amount: number): string {
  return money.format(amount);
}

/** "+$12.30" or "−$4.00", for profit and loss. */
export function formatSignedMoney(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (rounded === 0) return money.format(0);
  return `${rounded > 0 ? "+" : "−"}${money.format(Math.abs(rounded))}`;
}

export function formatPercent(fraction: number): string {
  const percent = Math.round(fraction * 10_000) / 100;
  if (percent === 0) return "0.00%";
  return `${percent > 0 ? "+" : "−"}${Math.abs(percent).toFixed(2)}%`;
}

/** "up", "down", or "flat", used as a CSS class to color numbers. */
export function direction(amount: number): "up" | "down" | "flat" {
  const rounded = Math.round(amount * 100);
  return rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
}
