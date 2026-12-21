import { useCallback, useEffect, useRef, useState } from "react";
import { HOUSE_PACKS, cardUsd, fmtUsd, slamFactor } from "../lib/assets";
import { NO_PULL, STATUS, me, type BattleView, type Item, type Quote } from "../lib/chain";
import { go, useNow, useQuotes, type Burner } from "../lib/hooks";
import { useSounds } from "../lib/useSounds";
import { Why } from "../components/Guide";
import { BestSlamNote, Confetti } from "../components/Extras";
import { Table, seatValues } from "../components/Table";
import { sayError } from "../lib/errors";
import { startBattle } from "./Play";

// Same cards and odds as the on-chain Market Mix pack.
const ITEMS: Item[] = [
  { asset: 0, rarity: 0, weight: 45, qtyNano: 0.25e9 },
  { asset: 3, rarity: 0, weight: 30, qtyNano: 60e9 },
  { asset: 4, rarity: 1, weight: 15, qtyNano: 5e6 * 1e9 },
  { asset: 2, rarity: 2, weight: 8, qtyNano: 0.025e9 },
  { asset: 1, rarity: 3, weight: 2, qtyNano: 0.002e9 },
];
const ASSET_IDS = ITEMS.map((i) => i.asset);
const ROUNDS = 3;
const WINDOW = 15;

const rand = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
function draw(): number {
  let roll = rand(100);
  for (let i = 0; i < ITEMS.length; i++) {
    if (roll < ITEMS[i].weight) return i;
    roll -= ITEMS[i].weight;
  }
  return 0;
}

const fresh = (): BattleView => ({
  address: "practice", layer: "er", sealed: false, seed: "0", creator: "", pack: HOUSE_PACKS[0].address, entryLamports: 0,
  mode: 0, teams: 0, seatCount: 2, rounds: ROUNDS, joined: 2, status: STATUS.PULLING,
  seats: [me.publicKey.toBase58(), "bot"], isBot: [false, true], items: ITEMS, totalWeight: 100,
  pulls: [Array(5).fill(NO_PULL), Array(5).fill(NO_PULL)], round: 0, vrfPending: 0, vrfRequestedAt: 0, randomness: [],
  nextAt: 0, bellAt: 0, openPrices: [], bellPrices: [], values: [0, 0], winnerMask: 0, reactions: [], reactionSeq: 0,
  createdAt: 0, lastProgressAt: 0,
  sessions: ["", ""],
  slams: [{ card: 0, dir: 0, price: 0 }, { card: 0, dir: 0, price: 0 }],
});

/**
 * A full battle in the browser: no wallet, no SOL, no waiting. Cards are drawn locally and nothing
 * goes on chain, but the prices are the real ones, streamed from the rollup.
 */
export function Practice({ burner }: { burner: Burner }) {
  const [b, setB] = useState<BattleView>(fresh);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const quotes = useQuotes(ASSET_IDS, 500);
  const quotesRef = useRef<Record<number, Quote>>(quotes);
  quotesRef.current = quotes;
  const now = useNow(100) / 1000;
  const ready = ASSET_IDS.every((a) => quotes[a]);
  useSounds(b);

  // Deal the rounds, then open the slam window.
  useEffect(() => {
    if (!started) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    for (let r = 0; r < ROUNDS; r++) {
      at(300 + r * 1700, () => setB((x) => ({ ...x, vrfPending: r + 1 })));
      at(1200 + r * 1700, () =>
        setB((x) => ({ ...x, vrfPending: 0, round: r + 1, pulls: x.pulls.map((p) => p.map((v, i) => (i === r ? draw() : v))) })),
      );
    }
    at(1200 + ROUNDS * 1700, () =>
      setB((x) => {
        const card = rand(ROUNDS);
        const price = quotesRef.current[ITEMS[x.pulls[1][card]].asset].raw;
        return {
          ...x,
          status: STATUS.MARKET,
          openPrices: ITEMS.map((i) => quotesRef.current[i.asset].raw),
          bellAt: Date.now() / 1000 + WINDOW,
          slams: [x.slams[0], { card, dir: 1 + rand(2), price }],
        };
      }),
    );
    return () => timers.forEach(clearTimeout);
  }, [started]);

  // Ring the bell.
  const ringing = b.status === STATUS.MARKET && now >= b.bellAt;
  useEffect(() => {
    if (!ringing) return;
    setB((x) => {
      const q = quotesRef.current;
      const values = seatValues(x, q).map((v) => Math.round(v * 1e6));
      const best = Math.max(...values);
      return {
        ...x,
        status: STATUS.DONE,
        bellPrices: ITEMS.map((i) => q[i.asset].raw),
        values,
        winnerMask: values.reduce((m, v, i) => (v === best ? m | (1 << i) : m), 0),
      };
    });
  }, [ringing]);

  const slam = useCallback((_seat: number, card: number, dir: 1 | 2) => {
    setB((x) => {
      const price = quotesRef.current[ITEMS[x.pulls[0][card]].asset].raw;
      return { ...x, slams: [{ card, dir, price }, x.slams[1]] };
    });
  }, []);

  const again = () => {
    setStarted(false);
    setB(fresh());
    setTimeout(() => setStarted(true), 50);
  };

  const real = async () => {
    setErr("");
    setBusy(true);
    try {
      const battle = await startBattle(burner, { pack: HOUSE_PACKS[0].address, seats: 2, rounds: 3, crazy: false, teams: false, bots: 1 }, 10_000_000);
      go(`/b/${battle}`);
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy(false);
    }
  };

  const done = b.status === STATUS.DONE;
  const market = b.status === STATUS.MARKET;
  const slammed = b.slams[0].dir !== 0;
  const won = (b.winnerMask & 1) !== 0;
  const left = Math.max(0, b.bellAt - now);

  // What your slam did, in dollars.
  let effect = 0;
  if (done && slammed) {
    const it = ITEMS[b.pulls[0][b.slams[0].card]];
    const bell = b.bellPrices[b.pulls[0][b.slams[0].card]];
    const plain = cardUsd(it.asset, it.qtyNano, bell);
    effect = plain * (slamFactor(b.slams[0].dir, b.slams[0].price, bell) - 1);
  }

  const [step, title, text] = !started
    ? [1, "You and a bot open the same pack", "Three rounds, one card each per round. Every card is an amount of a real coin at its real price."]
    : done
      ? [4, won ? "Bell! You win" : "Bell! The bot wins", slammed ? `Your slam ${effect >= 0 ? "added" : "cost you"} ${fmtUsd(Math.abs(effect))}. Biggest hand takes the pot.` : "You didn't slam a card this time. That's your one move, so use it."]
      : market
        ? slammed
          ? [3, "Slammed. Now sweat it", "Your card's price move counts ×1000 until the bell."]
          : [3, "Your move: slam one card", "Pick a card and call its price up or down. From then on, its real move counts ×1000."]
        : [2, `Round ${Math.min(b.round + 1, ROUNDS)} of ${ROUNDS}`, "Both seats pull at the same moment."];

  return (
    <main className="page battle">
      <div className="back-row">
        <a className="back" href="#/play">
          <span aria-hidden>←</span> All games
        </a>
        {!done && <a href="#/play">Skip practice, play a real battle</a>}
      </div>
      <div className="eyebrow">Practice · nothing on chain · real live prices</div>
      <div className={`coach ${market && !slammed ? "urgent" : ""}`} aria-live="polite">
        <span className="coach-step">{step}/4</span>
        <div>
          <h1 className="h1 phase-title">
            {title}
            {market && <span className="clock">{left.toFixed(1)}s</span>}
          </h1>
          <p className="phase-sub">{text}</p>
        </div>
        {!started && (
          <button className="btn big" onClick={() => setStarted(true)} disabled={!ready}>
            {ready ? "Open the packs" : "Loading live prices…"}
          </button>
        )}
      </div>
      {market && (
        <div className="bell-bar" aria-hidden>
          <i style={{ width: `${(left / WINDOW) * 100}%` }} />
        </div>
      )}
      <Table b={b} quotes={quotes} onSlam={market && left > 0 ? slam : undefined} />
      {done && <Why b={b} />}
      {done && <BestSlamNote b={b} seat={0} won={won} />}
      {done && won && <Confetti />}
      {done && (
        <div className="next">
          <div>
            <b>That's the whole game.</b> Now play it for real: the draw, the prices and the payout all happen on Solana devnet. Still no
            wallet needed.
          </div>
          <div className="cta">
            <button className="btn big" onClick={real} disabled={busy}>
              {busy ? "Setting the table…" : "Play it for real"}
            </button>
            <button className="btn ghost big" onClick={again}>
              Practice again
            </button>
          </div>
          {err && <p className="err">{err}</p>}
        </div>
      )}
    </main>
  );
}
