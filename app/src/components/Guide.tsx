import { ASSETS, cardUsd, fmtUsd } from "../lib/assets";
import { NO_PULL, STATUS, type BattleView } from "../lib/chain";
import { seatName } from "./Table";

const isTeams = (b: BattleView) => b.teams === 1 && b.seatCount === 4;
const sideOf = (b: BattleView, s: number) => (isTeams(b) ? (s < 2 ? 0 : 1) : s);

/** Totals per side: a side is a seat, or a pair in 2 v 2. */
function sides(b: BattleView, values: number[]): number[] {
  const out: number[] = [];
  values.forEach((v, s) => (out[sideOf(b, s)] = (out[sideOf(b, s)] ?? 0) + v));
  return out;
}

const STEPS = ["Players sit", "Cards are dealt", "Everyone slams one card", "Winner gets paid"];

/** Where the battle is, in four steps. */
export function Steps({ b }: { b: BattleView }) {
  const S = STATUS;
  const at = b.status === S.OPEN ? 0 : b.status === S.FULL || b.status === S.PULLING || b.status === S.PULLED ? 1 : b.status === S.MARKET ? 2 : 3;
  if (b.status > S.PAID) return null;
  return (
    <ol className="stage">
      {STEPS.map((t, i) => (
        <li key={t} className={i < at || b.status === S.PAID ? "past" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}>
          <span>{i + 1}</span>
          {t}
        </li>
      ))}
    </ol>
  );
}

/** What the player should do right now and why, in plain words. */
export function coach(b: BattleView, seat: number, values: number[], canSlam: boolean): string | null {
  if (seat < 0) return null;
  const S = STATUS;
  const crazy = b.mode === 1;
  if (b.status === S.PULLING || (b.status === S.FULL && b.layer === "er"))
    return `Everyone gets ${b.rounds} random cards from the same pack. Each card is worth its coin's live price.`;
  if (b.status === S.PULLED) return "Get ready. You're about to pick one card and call its price.";
  if (b.status !== S.MARKET) return null;
  if (canSlam) {
    const all = sides(b, values);
    const mine = all[sideOf(b, seat)];
    const rivals = all.filter((_, i) => i !== sideOf(b, seat));
    const best = crazy ? Math.min(...rivals) : Math.max(...rivals);
    const gap = Math.abs(mine - best);
    const winning = crazy ? mine < best : mine > best;
    const who = isTeams(b) ? "Your team is" : "You're";
    const where = gap < 0.01 ? `${who} level.` : `${who} ${winning ? "winning" : "losing"} by ${fmtUsd(gap)}.`;
    return crazy
      ? `${where} The smallest hand wins, so pick a card and call its price wrong. A wrong call shrinks it.`
      : `${where} Pick one card. Will its price go up or down before the clock ends? A right call makes the card grow, a wrong one shrinks it.${b.sealed ? " Rivals can't see your pick." : ""}`;
  }
  const sl = b.slams[seat];
  if (!sl.dir) return "You didn't slam, so your cards count at their normal price.";
  if (sl.card < 0) return "Your slam is in. It's sealed, and it comes out at the bell.";
  const idx = b.pulls[seat][sl.card];
  const sym = ASSETS[b.items[idx].asset].symbol;
  const [good, bad] = sl.dir === 1 ? ["rises", "falls"] : ["falls", "rises"];
  const twin = Array.from({ length: b.seatCount }, (_, s) => s).find(
    (s) => sideOf(b, s) !== sideOf(b, seat) && b.slams[s].dir === sl.dir && b.pulls[s][b.slams[s].card] === idx,
  );
  const base = `You called ${sym} ${sl.dir === 1 ? "up" : "down"}. Every 0.01% it ${good} adds 10% to your card. Every 0.01% it ${bad} takes 10% off.`;
  if (b.sealed) return `${base} Nobody else can see your call until the bell.`;
  return twin === undefined ? base : `${base} ${seatName(b, twin)} made the same call on the same card, so those two nearly cancel out. The other cards decide it.`;
}

/** After the bell: where each total came from, and whether the cards or the slams decided it. */
export function Why({ b }: { b: BattleView }) {
  const rows = Array.from({ length: b.seatCount }, (_, s) => {
    const cards = b.pulls[s].slice(0, b.rounds).reduce((sum, idx) => (idx === NO_PULL ? sum : sum + cardUsd(b.items[idx].asset, b.items[idx].qtyNano, b.bellPrices[idx])), 0);
    const total = b.values[s] / 1e6;
    const sl = b.slams[s];
    return { s, cards, total, slam: total - cards, call: sl.dir ? `${ASSETS[b.items[b.pulls[s][sl.card]].asset].symbol} ${sl.dir === 1 ? "▲" : "▼"}` : "no slam" };
  });
  const better = (x: number, y: number) => (b.mode === 1 ? x < y : x > y);
  const pick = (vals: number[]) => {
    const all = sides(b, vals);
    return all.reduce((best, v, i) => (better(v, all[best]) ? i : best), 0);
  };
  const real = pick(rows.map((r) => r.total));
  const without = pick(rows.map((r) => r.cards));
  const name = (side: number) => (isTeams(b) ? (side === 0 ? "Team A" : "Team B") : seatName(b, side));
  const winners = b.winnerMask.toString(2).replace(/0/g, "").length;
  const tie = winners > (isTeams(b) ? 2 : 1);
  const smaller = b.mode === 1 ? "smaller" : "bigger";
  const line = tie
    ? "It ended level, so the pot was shared."
    : real === without
      ? `${name(real)} drew the ${smaller} cards, and the slams didn't change that.`
      : `The slams decided it. On cards alone, ${name(without)} would have won.`;
  return (
    <div className="why">
      <h2 className="h3">Why?</h2>
      <p>{line}</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th />
              <th>Cards</th>
              <th>Slam</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.s} className={b.winnerMask & (1 << r.s) ? "on" : ""}>
                <td>{seatName(b, r.s)}</td>
                <td>{fmtUsd(r.cards)}</td>
                <td>
                  <b className={r.slam >= 0 ? "up" : "down"}>
                    {r.slam >= 0 ? "+" : "−"}${Math.abs(r.slam).toFixed(2)}
                  </b>{" "}
                  <small>{r.call}</small>
                </td>
                <td>{fmtUsd(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
