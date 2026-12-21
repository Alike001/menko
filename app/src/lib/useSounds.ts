import { useEffect, useRef } from "react";
import { STATUS, me, type BattleView } from "./chain";
import { sound } from "./sound";

/** Plays the table's sounds as the battle moves; silent for whatever happened before you arrived. */
export function useSounds(b: BattleView | null) {
  const prev = useRef<{ round: number; slams: number; over: boolean } | null>(null);
  useEffect(() => {
    if (!b) return;
    const over = b.status === STATUS.DONE || b.status === STATUS.PAID;
    const slams = b.slams.filter((s, i) => s.dir && !b.isBot[i]).length;
    const p = prev.current;
    if (p) {
      if (b.round > p.round) {
        const r = b.round - 1;
        sound.flip(Math.max(...b.pulls.slice(0, b.seatCount).map((x) => b.items[x[r]]?.rarity ?? 0)));
      }
      if (slams > p.slams) sound.slam();
      if (over && !p.over) {
        sound.bell();
        const mine = b.seats.findIndex((s, i) => s === me.publicKey.toBase58() && !b.isBot[i]);
        if (mine >= 0 && b.winnerMask & (1 << mine)) sound.win();
      }
    }
    prev.current = { round: b.round, slams, over };
  }, [b]);
}
