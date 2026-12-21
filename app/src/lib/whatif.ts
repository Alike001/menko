import { ASSETS, cardUsd, slamFactor } from "./assets";
import type { BattleView } from "./chain";

export type BestSlam = {
  card: number;
  dir: 1 | 2;
  symbol: string;
  /** The seat's hand with that slam, in USD. */
  total: number;
  /** Would the seat (or its team) have won, or shared the win, with it? */
  wins: boolean;
  /** The player already did at least this well. */
  alreadyBest: boolean;
};

/**
 * After the bell: the best slam this seat could have made as the window opened, worked out from
 * the open and bell prices stored in the battle.
 */
export function bestSlam(b: BattleView, seat: number): BestSlam | null {
  const crazy = b.mode === 1;
  const better = (x: number, y: number) => (crazy ? x < y : x > y);
  const hand = b.pulls[seat].slice(0, b.rounds).map((idx) => {
    const it = b.items[idx];
    return { idx, asset: it.asset, plain: cardUsd(it.asset, it.qtyNano, b.bellPrices[idx]) };
  });
  const plain = hand.reduce((s, c) => s + c.plain, 0);
  let best: { card: number; dir: 1 | 2; total: number } | null = null;
  hand.forEach((c, card) => {
    if (!b.openPrices[c.idx]) return;
    for (const dir of [1, 2] as const) {
      const total = plain + c.plain * (slamFactor(dir, b.openPrices[c.idx], b.bellPrices[c.idx]) - 1);
      if (!best || better(total, best.total)) best = { card, dir, total };
    }
  });
  if (!best) return null;
  const { card, dir, total } = best as { card: number; dir: 1 | 2; total: number };

  const usd = b.values.slice(0, b.seatCount).map((v) => v / 1e6);
  const mine = usd[seat];
  const teams = b.teams === 1 && b.seatCount === 4;
  const side = (i: number) => (teams ? (i < 2 ? 0 : 1) : i);
  const sums = new Map<number, number>();
  usd.forEach((v, i) => sums.set(side(i), (sums.get(side(i)) ?? 0) + (i === seat ? total : v)));
  const ours = sums.get(side(seat))!;
  const wins = [...sums].every(([s, v]) => s === side(seat) || !better(v, ours));
  return { card, dir, symbol: ASSETS[hand[card].asset].symbol, total, wins, alreadyBest: !better(total, mine) || Math.abs(total - mine) < 0.01 };
}
