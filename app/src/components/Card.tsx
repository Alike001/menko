import { ASSETS, RARITY, cardUsd, fmtQty, fmtUsd } from "../lib/assets";
import type { Item } from "../lib/chain";

type Props = {
  item?: Item;
  /** Live price (raw, scaled by 10^expo). */
  price?: number;
  /** Price when the market minute opened, to show the move. */
  openPrice?: number;
  state?: "hidden" | "tearing" | "shown";
  size?: "md" | "sm";
};

export function Card({ item, price, openPrice, state = "shown", size = "md" }: Props) {
  if (!item || state !== "shown") {
    return (
      <div className={`card card-back ${size} ${state === "tearing" ? "tearing" : ""}`} aria-label="Unopened card">
        <span className="card-back-mark">め</span>
      </div>
    );
  }
  const a = ASSETS[item.asset];
  const value = price ? cardUsd(item.asset, item.qtyNano, price) : null;
  const move = price && openPrice ? (price - openPrice) / openPrice : null;
  return (
    <div className={`card r${item.rarity} ${size} reveal`} style={{ ["--coin" as string]: a.ink }}>
      <div className="card-top">
        <span className="card-rarity">{RARITY[item.rarity]}</span>
      </div>
      <div className="card-sym">{a.symbol}</div>
      <div className="card-qty">{fmtQty(item.qtyNano)}</div>
      <div className="card-val">
        {value === null ? "—" : fmtUsd(value)}
        {move !== null && Math.abs(move) >= 0.00005 && (
          <span className={`card-move ${move > 0 ? "up" : "down"}`}>
            {move > 0 ? "▲" : "▼"}
            {Math.abs(move * 100).toFixed(2)}%
          </span>
        )}
      </div>
    </div>
  );
}
