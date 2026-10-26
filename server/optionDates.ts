/** Option expiration timing, shared by the server and the browser (so no Node imports here). */

const SECONDS_PER_YEAR = 365 * 24 * 3600;
/** US options stop trading at 4 PM New York time, about 20:00 UTC on the expiration date. */
const CLOSE_OFFSET_SECONDS = 20 * 3600;

/** Years left until an expiration (midnight UTC of its date), at least an hour so the math never divides by zero. */
export function yearsUntil(expiration: number, nowSeconds: number): number {
  return (
    Math.max(expiration + CLOSE_OFFSET_SECONDS - nowSeconds, 3600) /
    SECONDS_PER_YEAR
  );
}

/** Whether a contract has finished trading. */
export function hasExpired(expiration: number, nowSeconds: number): boolean {
  return nowSeconds >= expiration + CLOSE_OFFSET_SECONDS;
}

/** "Oct 30" (or "Oct 30 '27" in another year), read in UTC because expirations are UTC dates. */
export function formatExpiration(
  expiration: number,
  nowSeconds: number,
): string {
  const date = new Date(expiration * 1000);
  const sameYear =
    date.getUTCFullYear() === new Date(nowSeconds * 1000).getUTCFullYear();
  const text = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return sameYear ? text : `${text} '${String(date.getUTCFullYear()).slice(2)}`;
}

/** Calendar days until expiration, counting today's expiration as 0. */
export function daysUntil(expiration: number, nowSeconds: number): number {
  const today = new Date(nowSeconds * 1000);
  today.setUTCHours(0, 0, 0, 0);
  return Math.round((expiration * 1000 - today.getTime()) / 86_400_000);
}
