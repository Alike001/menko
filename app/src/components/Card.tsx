import { ASSETS, RARITY, cardUsd, fmtQty, fmtUsd, slamFactor } from "../lib/assets";
import type { Item, SlamView } from "../lib/chain";

type Props = {
  item?: Item;
  /** Live (or bell) price, raw, scaled by 10^expo. */
  price?: number;
  /** Set when this card is the one its player slammed. */
  slam?: SlamView;
  /** Shown as ▲ ▼ buttons when the viewer can slam this card now. */
  onSlam?: (dir: 1 | 2) => void;
  state?: "hidden" | "tearing" | "shown";
  size?: "lg" | "md" | "sm";
};

export function Card({ item, price, slam, onSlam, state = "shown", size = "md" }: Props) {
  if (!item || state !== "shown") {
    return (
      <div className={`card card-back ${size} ${state === "tearing" ? "tearing" : ""}`} aria-label="Unopened card">
        <span className="card-back-mark">め</span>
      </div>
    );
  }
  const a = ASSETS[item.asset];
  const factor = slam && price ? slamFactor(slam.dir, slam.price, price) : 1;
  const value = price ? cardUsd(item.asset, item.qtyNano, price) * factor : null;
  return (
    <div className="card-slot">
      <div
        className={`card r${item.rarity} ${size} reveal ${slam ? "slammed" : ""}`}
        style={{ ["--coin" as string]: a.ink }}
      >
        <div className="card-top">
          <span className="card-rarity">{RARITY[item.rarity]}</span>
        </div>
        <img className="card-coin" src={`/coins/${a.symbol}.webp`} alt="" draggable={false} />
        <div className={`card-sym ${a.symbol.length > 4 ? "long" : ""}`}>{a.symbol}</div>
        <div className="card-qty">{fmtQty(item.qtyNano)}</div>
        <div className="card-val">{value === null ? "—" : fmtUsd(value)}</div>
        {slam && (
          <div className={`slam-tag ${factor >= 1 ? "good" : "bad"}`}>
            {slam.dir === 1 ? "▲" : "▼"} ×{factor.toFixed(2)}
          </div>
        )}
      </div>
      {onSlam && (
        <div className="slam-btns">
          <button onClick={() => onSlam(1)} aria-label={`Slam ${a.symbol}, call it up`}>
            ▲ Up
          </button>
          <button onClick={() => onSlam(2)} aria-label={`Slam ${a.symbol}, call it down`}>
            ▼ Down
          </button>
        </div>
      )}
    </div>
  );
}
