import { cardUsd, fmtUsd, slamFactor } from "../lib/assets";
import { NO_PULL, STATUS, mySeat, type BattleView } from "../lib/chain";
import type { Quote } from "../lib/chain";
import { Card } from "./Card";

export const seatName = (b: BattleView, i: number) => {
  const s = b.seats[i];
  if (s === "11111111111111111111111111111111") return "Empty seat";
  if (b.isBot[i]) return `Bot ${i + 1}`;
  if (i === mySeat(b)) return "You";
  return `Player ${i + 1}`;
};

export const isEmpty = (b: BattleView, i: number) => b.seats[i] === "11111111111111111111111111111111";

/** Value of each seat: final (on-chain) after the bell, otherwise at live prices. */
export function seatValues(b: BattleView, quotes: Record<number, Quote>): number[] {
  const final = b.status === STATUS.DONE || b.status === STATUS.PAID;
  return Array.from({ length: b.seatCount }, (_, s) => {
    if (final) return b.values[s] / 1e6;
    let v = 0;
    for (let r = 0; r < b.rounds; r++) {
      const idx = b.pulls[s][r];
      if (idx === NO_PULL) continue;
      const it = b.items[idx];
      const q = quotes[it.asset];
      const sl = b.slams[s];
      const f = sl.dir && sl.card === r && q ? slamFactor(sl.dir, sl.price, q.raw) : 1;
      if (q) v += cardUsd(it.asset, it.qtyNano, q.raw) * f;
    }
    return v;
  });
}

export function leaders(b: BattleView, values: number[]): number {
  const crazy = b.mode === 1;
  if (b.status === STATUS.DONE || b.status === STATUS.PAID) return b.winnerMask;
  const anyPull = b.pulls.some((p) => p.some((x) => x !== NO_PULL));
  if (!anyPull) return 0;
  if (b.teams === 1 && b.seatCount === 4) {
    const a = values[0] + values[1];
    const c = values[2] + values[3];
    if (Math.abs(a - c) < 1e-9) return 0b1111;
    return (crazy ? a < c : a > c) ? 0b0011 : 0b1100;
  }
  let best = values[0];
  values.forEach((v) => {
    if (crazy ? v < best : v > best) best = v;
  });
  return values.reduce((m, v, i) => (Math.abs(v - best) < 1e-9 ? m | (1 << i) : m), 0);
}

type Props = { b: BattleView; quotes: Record<number, Quote>; compact?: boolean; onJoin?: (seat: number) => void;
  /** Present while the viewer can still slam. */
  onSlam?: (seat: number, card: number, dir: 1 | 2) => void;
};

export function Table({ b, quotes, compact, onJoin, onSlam }: Props) {
  const values = seatValues(b, quotes);
  const lead = leaders(b, values);
  const final = b.status === STATUS.DONE || b.status === STATUS.PAID;
  const priceFor = (r: number, s: number) => {
    const idx = b.pulls[s][r];
    if (idx === NO_PULL) return { item: undefined, price: undefined };
    const item = b.items[idx];
    const price = final ? b.bellPrices[idx] : quotes[item.asset]?.raw;
    return { item, price };
  };
  const you = mySeat(b);
  const maxVal = Math.max(1, ...values);

  return (
    <div className={`table seats-${b.seatCount} ${compact ? "compact" : ""} ${b.teams === 1 ? "teams" : ""}`}>
      {Array.from({ length: b.seatCount }, (_, s) => {
        const winner = final && (b.winnerMask & (1 << s)) !== 0;
        const ahead = !final && (lead & (1 << s)) !== 0;
        const mine = s === you;
        return (
          <section key={s} className={`seat ${winner ? "won" : ""} ${final && !winner ? "lost" : ""} ${mine ? "mine" : ""}`}>
            {b.teams === 1 && <div className="team-tag">{s < 2 ? "Team A" : "Team B"}</div>}
            <header className="seat-head">
              <span className="seat-name">{seatName(b, s)}</span>
              {!final && b.slams[s].dir !== 0 && b.sealed && <span className="seat-sealed">{mine ? "slammed" : "slam sealed"}</span>}
              {ahead && <span className="seat-lead">{b.mode === 1 ? "lowest" : "ahead"}</span>}
            </header>
            <div className="seat-total" aria-live="polite">
              {fmtUsd(values[s])}
            </div>
            <div className="seat-bar">
              <i style={{ width: `${(values[s] / maxVal) * 100}%` }} />
            </div>
            {isEmpty(b, s) ? (
              <div className="seat-empty">
                {onJoin ? (
                  <button className="btn" onClick={() => onJoin(s)}>
                    Take this seat
                  </button>
                ) : (
                  <span>Waiting for a player</span>
                )}
              </div>
            ) : (
              <div className="cards">
                {Array.from({ length: b.rounds }, (_, r) => {
                  const { item, price } = priceFor(r, s);
                  const sl = b.slams[s];
                  const tearing = !item && b.vrfPending === r + 1;
                  return (
                    <Card
                      key={r}
                      item={item}
                      price={price}
                      slam={sl.dir && sl.card === r ? sl : undefined}
                      onSlam={onSlam && mine && !sl.dir ? (d) => onSlam(s, r, d) : undefined}
                      state={item ? "shown" : tearing ? "tearing" : "hidden"}
                      size={compact ? "sm" : "md"}
                    />
                  );
                })}
              </div>
            )}
            {winner && <div className="hanko">勝 WIN</div>}
          </section>
        );
      })}
    </div>
  );
}
