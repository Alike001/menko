import { useEffect, useMemo, useState } from "react";
import { NO_PULL, STATUS, type BattleView, type Quote } from "./chain";

const ROUND = 1300;
const MARKET = 7000;
const START = 500;

/**
 * Plays a finished battle again from what the chain stored: every pull, slam, and the prices at the
 * window's open and at the bell. Prices in between weren't stored, so they move in a straight line.
 */
export function useReplay(b: BattleView | null, auto: boolean) {
  const finished = !!b && b.status === STATUS.PAID && b.openPrices.some((p) => p > 0);
  const [t0, setT0] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [autoDone, setAutoDone] = useState(false);
  const play = () => {
    setT0(Date.now());
    setNow(Date.now());
  };
  useEffect(() => {
    if (auto && finished && !autoDone) {
      setAutoDone(true);
      play();
    }
  }, [auto, finished, autoDone]);

  const length = b ? START + b.rounds * ROUND + 500 + MARKET : 0;
  const playing = t0 !== null && now - t0 < length;
  useEffect(() => {
    if (t0 === null) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - t0 > length) setT0(null);
    }, 100);
    return () => clearInterval(t);
  }, [t0, length]);

  const at = playing ? now - t0! : 0;
  const frame = Math.floor(at / 100);
  const out = useMemo(() => {
    if (!b || !playing) return null;
    const dealt = Math.min(b.rounds, Math.max(0, Math.floor((at - START) / ROUND) + (at > START + ROUND * 0.6 ? 1 : 0)));
    const m0 = START + b.rounds * ROUND + 500;
    const k = Math.min(1, Math.max(0, (at - m0) / MARKET));
    const market = at >= m0;
    const quotes: Record<number, Quote> = {};
    b.items.forEach((it, i) => {
      quotes[it.asset] = { raw: b.openPrices[i] + (b.bellPrices[i] - b.openPrices[i]) * k, publishTime: 0 };
    });
    const view: BattleView = {
      ...b,
      status: market ? STATUS.MARKET : STATUS.PULLING,
      round: dealt,
      vrfPending: dealt < b.rounds ? dealt + 1 : 0,
      pulls: b.pulls.map((p) => p.map((v, r) => (r < dealt ? v : NO_PULL))),
      // Bots slam as the window opens; people a moment later (the exact second isn't stored).
      slams: b.slams.map((s, i) => (market && (b.isBot[i] || k > 0.2) ? s : { card: 0, dir: 0, price: 0 })),
      winnerMask: 0,
    };
    return { view, quotes, left: market ? (1 - k) * 20 : undefined, dealt };
  }, [b, playing, frame]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...(out ?? { view: null, quotes: null, left: undefined, dealt: 0 }), playing, canPlay: finished, play, stop: () => setT0(null) };
}
