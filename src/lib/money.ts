/**
 * The escrow arithmetic, with no database in sight so it can be tested on its
 * own (money.test.ts). Every stored amount is a whole number of dollars.
 */

/** OneRaise's cut of each stage it releases, or of each donation when there's no escrow. */
export const PLATFORM_FEE = 0.025;

/** A donation's slice of the campaign's releases, and what is still held for it. */
export function pledgeShares(amount: number, refunded: number, c: { raised: number; released: number }) {
  const released = c.raised > 0 ? (amount * c.released) / c.raised : 0;
  return { released, refunded, inEscrow: Math.max(0, amount - released - refunded) };
}

/** Escrow a campaign still holds: raised, less what's been released or refunded. */
export const escrowAvailable = (c: { raised: number; released: number; refunded_total: number }) =>
  Math.max(0, c.raised - c.released - c.refunded_total);

/** Releasing a stage pays its amount, or whatever escrow is left if that's less, minus the fee. */
export function releaseBreakdown(stageAmount: number, available: number) {
  const gross = Math.min(stageAmount, available);
  const fee = Math.round(gross * PLATFORM_FEE);
  return { gross, fee, net: gross - fee };
}

/**
 * Split a refund across donations in proportion to what each still has held,
 * in whole dollars. Rounding down leaves a few dollars over; they go one each
 * to the donations whose exact share lost the most to rounding (the largest
 * remainder method), so the parts add up to the total and no donation is more
 * than a dollar from its exact share. The total is the amount asked for or
 * everything held, whichever is less.
 *
 * Holdings are fractional once stages have been released pro rata, so over
 * several refunds one donor can drift a little from their exact share; only
 * storing cents would remove that.
 */
export function splitRefund(held: { id: number; held: number }[], amount: number) {
  const totalHeld = held.reduce((s, p) => s + p.held, 0);
  const total = Math.min(Math.round(amount), Math.floor(totalHeld));
  if (total <= 0) return { total: 0, shares: [] };
  const exact = held.map((p) => ({ id: p.id, exact: (p.held * total) / totalHeld }));
  const shares = exact.map((p) => ({ id: p.id, share: Math.floor(p.exact) }));
  let remainder = total - shares.reduce((s, p) => s + p.share, 0);
  const byRemainder = exact.map((p, i) => ({ i, rest: p.exact - shares[i].share })).sort((a, b) => b.rest - a.rest);
  for (const { i } of byRemainder) {
    if (remainder <= 0) break;
    shares[i].share += 1;
    remainder -= 1;
  }
  return { total, shares };
}

/**
 * What a campaign without escrow has paid its creator, a line per day. Takes
 * its donations oldest first. The fee is worked out on the running total and
 * each day carries the difference: rounding every small donation to a whole
 * dollar instead would charge well over 2.5%.
 */
export function directPayouts(donations: { day: string; amount: number }[]) {
  const days: { day: string; donations: number; gross: number; fee: number; net: number }[] = [];
  let raised = 0;
  let charged = 0;
  for (const { day, amount } of donations) {
    let line = days.at(-1);
    if (line?.day !== day) days.push((line = { day, donations: 0, gross: 0, fee: 0, net: 0 }));
    raised += amount;
    const fee = Math.round(raised * PLATFORM_FEE) - charged;
    charged += fee;
    line.donations += 1;
    line.gross += amount;
    line.fee += fee;
    line.net = line.gross - line.fee;
  }
  return days;
}
