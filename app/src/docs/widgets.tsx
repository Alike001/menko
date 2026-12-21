import { useState } from "react";
import { Card } from "../components/Card";
import { ASSETS, RARITY, cardUsd, fmtQty, fmtUsd, slamFactor } from "../lib/assets";
import { useQuotes } from "../lib/hooks";
import { usePacks } from "../pages/Play";

/** The house packs, read from chain, valued at live prices. */
export function PackOdds() {
  const packs = usePacks();
  const quotes = useQuotes(packs.flatMap((p) => p.items.map((i) => i.asset)), 4000);
  if (!packs.length) return <p className="muted">Reading the packs from Solana…</p>;
  return (
    <>
      {packs.map((p) => (
        <div className="scroll" key={p.address}>
          <table>
            <thead>
              <tr>
                <th>{p.name}</th>
                <th>Rarity</th>
                <th>Odds</th>
                <th>Worth now</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((it, i) => (
                <tr key={i}>
                  <td>
                    {fmtQty(it.qtyNano)} {ASSETS[it.asset].symbol}
                  </td>
                  <td>{RARITY[it.rarity]}</td>
                  <td>{((it.weight / p.totalWeight) * 100).toFixed(0)}%</td>
                  <td>{quotes[it.asset] ? fmtUsd(cardUsd(it.asset, it.qtyNano, quotes[it.asset].raw)) : "…"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}

const START = 1_000_000_000;

/** Drag the price, see what the slam does to the card. */
export function SlamCalc() {
  const [move, setMove] = useState(0.03);
  const [dir, setDir] = useState<1 | 2>(1);
  const quotes = useQuotes([0], 5000);
  const now = quotes[0]?.raw ?? START;
  const start = now / (1 + move / 100);
  return (
    <div className="calc">
      <Card item={{ asset: 0, rarity: 0, weight: 1, qtyNano: 0.25e9 }} price={now} slam={{ card: 0, dir, price: start }} />
      <div className="calc-ctl">
        <div className="hero-btns">
          <button className={`seg ${dir === 1 ? "on" : ""}`} aria-pressed={dir === 1} onClick={() => setDir(1)}>
            ▲ I called up
          </button>
          <button className={`seg ${dir === 2 ? "on" : ""}`} aria-pressed={dir === 2} onClick={() => setDir(2)}>
            ▼ I called down
          </button>
        </div>
        <label>
          <output>
            SOL {move >= 0 ? "+" : ""}
            {move.toFixed(3)}% → card ×{slamFactor(dir, start, now).toFixed(2)}
          </output>
          <input type="range" min={-0.25} max={0.25} step={0.005} value={move} onChange={(e) => setMove(+e.target.value)} aria-label="SOL price move" />
        </label>
      </div>
    </div>
  );
}
