import { cardUsd, fmtUsd } from "../lib/assets";
import { NO_PULL, STATUS, me, type BattleView } from "../lib/chain";
import type { Quote } from "../lib/chain";
import { Card } from "./Card";

export const seatName = (b: BattleView, i: number) => {
  const s = b.seats[i];
  if (s === "11111111111111111111111111111111") return "Empty seat";
  if (b.isBot[i]) return `Bot ${i + 1}`;
  if (s === me.publicKey.toBase58()) return "You";
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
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
      if (q) v += cardUsd(it.asset, it.qtyNano, q.raw);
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

type Props = { b: BattleView; quotes: Record<number, Quote>; compact?: boolean; onJoin?: (seat: number) => void };

export function Table({ b, quotes, compact, onJoin }: Props) {
  const values = seatValues(b, quotes);
  const lead = leaders(b, values);
  const final = b.status === STATUS.DONE || b.status === STATUS.PAID;
  const market = b.status === STATUS.MARKET;
  const priceFor = (r: number, s: number) => {
    const idx = b.pulls[s][r];
    if (idx === NO_PULL) return { item: undefined, price: undefined, open: undefined };
    const item = b.items[idx];
    const price = final ? b.bellPrices[idx] : quotes[item.asset]?.raw;
    const open = market || final ? b.openPrices[idx] || undefined : undefined;
    return { item, price, open };
  };
  const maxVal = Math.max(1, ...values);

  return (
    <div className={`table seats-${b.seatCount} ${compact ? "compact" : ""} ${b.teams === 1 ? "teams" : ""}`}>
      {Array.from({ length: b.seatCount }, (_, s) => {
        const winner = final && (b.winnerMask & (1 << s)) !== 0;
        const ahead = !final && (lead & (1 << s)) !== 0;
        const mine = b.seats[s] === me.publicKey.toBase58() && !b.isBot[s];
        return (
          <section key={s} className={`seat ${winner ? "won" : ""} ${final && !winner ? "lost" : ""} ${mine ? "mine" : ""}`}>
            {b.teams === 1 && <div className="team-tag">{s < 2 ? "Team A" : "Team B"}</div>}
            <header className="seat-head">
              <span className="seat-name">{seatName(b, s)}</span>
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
                  const { item, price, open } = priceFor(r, s);
                  const tearing = !item && b.vrfPending === r + 1;
                  return (
                    <Card
                      key={r}
                      item={item}
                      price={price}
                      openPrice={open}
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
