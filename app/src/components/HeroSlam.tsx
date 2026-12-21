import { useEffect, useRef, useState } from "react";
import { slamFactor } from "../lib/assets";
import type { Item, Quote, SlamView } from "../lib/chain";
import { useNow } from "../lib/hooks";
import { sound } from "../lib/sound";
import { Card } from "./Card";

const CARDS: Item[] = [
  { asset: 1, rarity: 3, weight: 1, qtyNano: 0.001e9 },
  { asset: 0, rarity: 1, weight: 1, qtyNano: 0.5e9 },
  { asset: 2, rarity: 2, weight: 1, qtyNano: 0.02e9 },
];
const SECONDS = 10;

/** The game's one move, playable before you've read a word. Real prices, nothing on chain. */
export function HeroSlam({ quotes }: { quotes: Record<number, Quote> }) {
  const [pick, setPick] = useState(1);
  const [slam, setSlam] = useState<(SlamView & { until: number }) | null>(null);
  const [bell, setBell] = useState<number | null>(null);
  const now = useNow(100);
  const item = CARDS[pick];
  const live = quotes[item.asset]?.raw;
  const left = slam ? Math.max(0, (slam.until - now) / 1000) : SECONDS;
  const liveRef = useRef(live);
  liveRef.current = live;

  const ring = !!slam && bell === null && left === 0;
  useEffect(() => {
    if (!ring) return;
    setBell(liveRef.current ?? null);
    sound.bell();
  }, [ring]);

  const go = (dir: 1 | 2) => {
    if (!live) return;
    sound.slam();
    setBell(null);
    setSlam({ card: pick, dir, price: live, until: Date.now() + SECONDS * 1000 });
  };
  const reset = () => {
    setSlam(null);
    setBell(null);
  };

  const price = bell ?? live;
  const factor = slam && price ? slamFactor(slam.dir, slam.price, price) : 1;
  const move = slam && price ? ((price - slam.price) / slam.price) * 100 : 0;
  const over = bell !== null;

  return (
    <div className="hero-slam">
      <div className={`fan ${slam ? "locked" : ""}`}>
        {CARDS.map((c, i) => {
          const off = ((i - pick + 4) % 3) - 1; // -1 left, 0 centre, 1 right
          return (
            <button
              key={i}
              className={`fan-card off${off}`}
              onClick={() => !slam && setPick(i)}
              tabIndex={slam || off === 0 ? -1 : 0}
              aria-label={off === 0 ? "Chosen card" : "Choose this card"}
            >
              <Card item={c} size="lg" price={off === 0 ? price : quotes[c.asset]?.raw} slam={slam && off === 0 ? slam : undefined} />
            </button>
          );
        })}
      </div>
      <div className="hero-move" aria-live="polite">
        {!slam ? (
          <>
            <p>Will it go up or down in the next {SECONDS} seconds?</p>
            <div className="hero-btns">
              <button className="slam-up" onClick={() => go(1)} disabled={!live}>
                ▲ Slam it up
              </button>
              <button className="slam-down" onClick={() => go(2)} disabled={!live}>
                ▼ Slam it down
              </button>
            </div>
          </>
        ) : !over ? (
          <>
            <p>
              You called it <b>{slam.dir === 1 ? "up" : "down"}</b>. Real move <b>{fmtMove(move)}</b>, your card <b>×{factor.toFixed(2)}</b>
            </p>
            <div className="hero-bar">
              <i style={{ width: `${(left / SECONDS) * 100}%` }} />
              <span>{left.toFixed(1)}s to the bell</span>
            </div>
          </>
        ) : (
          <>
            <p>
              {factor > 1.001 ? "Good call!" : factor < 0.999 ? "Ouch." : "The price held still."} The market moved <b>{fmtMove(move)}</b> and your card became{" "}
              <b>×{factor.toFixed(2)}</b>.
            </p>
            <div className="hero-btns">
              <a className="btn cream" href="#/practice">
                Play a full round
              </a>
              <button className="btn line" onClick={reset}>
                Slam again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const fmtMove = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(3)}%`;
