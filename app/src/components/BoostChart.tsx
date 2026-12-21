import { useEffect, useRef, useState } from "react";
import { SLAM_MAX, slamFactor, toUsd } from "../lib/assets";
import type { Quote } from "../lib/chain";

const W = 520;
const H = 190;
const SPAN = 20_000;

/** The same live SOL price twice: as the market shows it, and as a slammed card feels it. */
export function BoostChart({ quote }: { quote?: Quote }) {
  const pts = useRef<{ t: number; p: number }[]>([]);
  const [, tick] = useState(0);
  const latest = useRef(quote);
  latest.current = quote;
  useEffect(() => {
    const t = setInterval(() => {
      if (!latest.current) return;
      const now = Date.now();
      pts.current = [...pts.current.filter((x) => now - x.t < SPAN), { t: now, p: latest.current.raw }];
      tick((x) => x + 1);
    }, 500);
    return () => clearInterval(t);
  }, []);

  const data = pts.current;
  const start = data[0]?.p ?? 0;
  const last = data[data.length - 1]?.p ?? 0;
  const t0 = data[0]?.t ?? 0;
  const x = (t: number) => ((t - t0) / SPAN) * W;
  const line = (y: (p: number) => number) => data.map((d, i) => `${i ? "L" : "M"}${x(d.t).toFixed(1)} ${y(d.p).toFixed(1)}`).join(" ");
  const flat = line((p) => H / 2 - ((p - start) / start) * 100 * (H / 2)); // axis: ±1%
  const boosted = line((p) => H - (slamFactor(1, start, p) / SLAM_MAX) * H); // axis: ×0 to ×3
  const pct = start ? ((last - start) / start) * 100 : 0;
  const f = start ? slamFactor(1, start, last) : 1;

  return (
    <div className="boost">
      <figure>
        <figcaption>
          <span>SOL on the market</span>
          <b>{pct >= 0 ? "+" : ""}{pct.toFixed(3)}%</b>
        </figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="SOL price over the last 20 seconds on a plus or minus one percent axis, almost flat">
          <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="grid" />
          <path d={flat} className="calm" />
        </svg>
        <small>Axis: ±1%. {last ? `$${toUsd(0, last).toFixed(3)} now` : "Loading…"}</small>
      </figure>
      <figure>
        <figcaption>
          <span>The same move on a card slammed up</span>
          <b className={f >= 1 ? "good" : "bad"}>×{f.toFixed(2)}</b>
        </figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Value of a SOL card slammed up, on an axis from zero to three times">
          <line x1="0" x2={W} y1={(H * 2) / 3} y2={(H * 2) / 3} className="grid" />
          <path d={boosted} className="wild" />
        </svg>
        <small>Axis: ×0 to ×3. Dashed line is ×1.</small>
      </figure>
    </div>
  );
}
