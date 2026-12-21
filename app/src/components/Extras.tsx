import { useMemo, useState, type ReactNode } from "react";
import { renderSVG } from "uqr";
import { fmtUsd } from "../lib/assets";
import { explorerTx, layerOf, tryCheat, type BattleView, type Cheat, type CheatResult } from "../lib/chain";
import { tableCode } from "../lib/code";
import { bestSlam } from "../lib/whatif";

/** After the bell: the slam that would have been best, and whether it changes the result. */
export function BestSlamNote({ b, seat, won }: { b: BattleView; seat: number; won: boolean }) {
  const best = useMemo(() => bestSlam(b, seat), [b, seat]);
  if (!best) return null;
  const call = (
    <b>
      {best.symbol} {best.dir === 1 ? "▲ up" : "▼ down"}
    </b>
  );
  return (
    <div className="whatif">
      <h2 className="h3">{best.alreadyBest ? "Perfect slam" : won ? "Could it be better?" : best.wins ? "The slam that would have won" : "Tough cards"}</h2>
      {best.alreadyBest ? (
        <p>No other slam at the start of the window would have beaten yours.</p>
      ) : (
        <p>
          Slamming {call} as the window opened would have made your hand {fmtUsd(best.total)} instead of {fmtUsd(b.values[seat] / 1e6)}.{" "}
          {won ? "You won anyway." : best.wins ? "That wins the pot. So close." : "Still not enough this time. The draw was against you."}
        </p>
      )}
    </div>
  );
}

const CHEATS: [Cheat, string][] = [
  ["peek", "Peek at the slams"],
  ["twice", "Slam a second time"],
  ["rival", "Slam a rival's card"],
  ["bell", "Ring the bell early"],
];

/** Something to do while you wait: send real cheating transactions and watch the program refuse them. */
export function CheatPanel({ b, seat }: { b: BattleView; seat: number }) {
  const [out, setOut] = useState<Partial<Record<Cheat, CheatResult | "busy">>>({});
  const run = async (c: Cheat) => {
    setOut((o) => ({ ...o, [c]: "busy" }));
    const r = await tryCheat(c, b, seat).catch((): CheatResult => ({ blocked: false, text: "Couldn't reach the rollup. Try again." }));
    setOut((o) => ({ ...o, [c]: r }));
  };
  return (
    <section className="cheats" aria-label="Try to cheat">
      <div>
        <h2 className="h3">While you wait, try to cheat</h2>
        <p>Just for fun, and safe: your slam stays as it is. Each button makes a real attempt, and it should be refused.</p>
      </div>
      <ul>
        {CHEATS.filter(([c]) => b.sealed || c !== "peek").map(([c, label]) => {
          const r = out[c];
          return (
            <li key={c}>
              <button className="seg" onClick={() => run(c)} disabled={r === "busy"}>
                {label}
              </button>
              <span aria-live="polite">
                {r === "busy" && "Sending…"}
                {r && r !== "busy" && (
                  <>
                    {r.blocked && <b>Blocked. </b>}
                    {r.text}{" "}
                    {r.sig && (
                      <a href={explorerTx(r.sig, layerOf(b))} target="_blank" rel="noreferrer">
                        See it ↗
                      </a>
                    )}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Everything needed to get friends to the table: a code to say, a link to send, a QR to scan. */
export function Invite({ b, children }: { b: BattleView; children?: ReactNode }) {
  const code = tableCode(b.address);
  const url = `${window.location.origin}/#/join/${code}`;
  const [copied, setCopied] = useState("");
  const copy = (what: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => setCopied(what), () => {});
    setTimeout(() => setCopied(""), 1500);
  };
  const left = b.seatCount - b.joined;
  return (
    <section className="invite" aria-label="Invite friends">
      <InviteQr url={url} />
      <div className="invite-code">
        <span>Table code</span>
        <b>{code}</b>
        <div>
          <button className="btn sm" onClick={() => copy("code", code)}>
            {copied === "code" ? "Copied" : "Copy code"}
          </button>
          <button className="btn ghost sm" onClick={() => copy("link", url)}>
            {copied === "link" ? "Copied" : "Copy invite link"}
          </button>
        </div>
      </div>
      <div className="invite-how">
        <h2 className="h3">
          {left} more player{left === 1 ? "" : "s"} can join
        </h2>
        <p>
          Friends type the code on the Play page, open the link or scan the square. They don't need a wallet. The battle starts by itself when all{" "}
          {b.seatCount} seats are taken.
        </p>
        {children}
      </div>
    </section>
  );
}

function InviteQr({ url }: { url: string }) {
  const svg = useMemo(() => renderSVG(url, { border: 1, blackColor: "#1d1b17", whiteColor: "#fbf7ee" }), [url]);
  return (
    <figure className="qr">
      <div role="img" aria-label="QR code for this table" dangerouslySetInnerHTML={{ __html: svg }} />
    </figure>
  );
}

const BITS = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 13) % 10) / 14,
  turn: (i % 2 ? 1 : -1) * (300 + ((i * 53) % 400)),
  color: ["#b8341d", "#f0bd4a", "#2c3a66", "#2f7a4f"][i % 4],
}));

/** Little paper cards, once, when you win. */
export function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {BITS.map((x, i) => (
        <i key={i} style={{ left: `${x.left}%`, animationDelay: `${x.delay}s`, background: x.color, ["--turn" as string]: `${x.turn}deg` }} />
      ))}
    </div>
  );
}
