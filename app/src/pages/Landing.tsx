import { useEffect, useState } from "react";
import { ASSETS, HOUSE_PACKS, toUsd } from "../lib/assets";
import { PROGRAM_ID, explorerAccount, fetchBattle, listBattles, type BattleView } from "../lib/chain";
import { go, useQuotes, type Burner } from "../lib/hooks";
import { Table } from "../components/Table";
import { startBattle } from "./Play";

const TICKER = ASSETS.map((_, i) => i);

function Ticker() {
  const quotes = useQuotes(TICKER, 1000);
  return (
    <div className="ticker" aria-label="Live prices from the MagicBlock Pricing Oracle">
      <span className="ticker-label">Live on the rollup</span>
      <div className="ticker-row">
        {ASSETS.map((a, i) => (
          <span key={a.symbol} className="tick">
            <b>{a.symbol}</b>
            {quotes[i] ? `$${fmtPrice(toUsd(i, quotes[i].raw))}` : "…"}
          </span>
        ))}
      </div>
    </div>
  );
}

const fmtPrice = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toPrecision(3));

/** The newest live battle, or the newest finished one, shown as it is on chain. */
function ShowTable() {
  const [b, setB] = useState<BattleView | null>(null);
  const [kind, setKind] = useState<"live" | "done">("done");
  useEffect(() => {
    let alive = true;
    let addr: string | null = null;
    const pick = async () => {
      const l = await listBattles().catch(() => null);
      if (!l || !alive) return;
      const next = l.live[0] ?? l.done[0];
      if (next) {
        addr = next.address;
        setKind(l.live[0] ? "live" : "done");
        setB(next);
      }
    };
    const follow = async () => {
      if (!addr) return;
      const nb = await fetchBattle(addr).catch(() => null);
      if (nb && alive) setB(nb);
    };
    pick();
    const t1 = setInterval(pick, 12000);
    const t2 = setInterval(follow, 1200);
    return () => {
      alive = false;
      clearInterval(t1);
      clearInterval(t2);
    };
  }, []);
  const quotes = useQuotes(b ? b.items.map((i) => i.asset) : [], 1000);
  if (!b) return <div className="show-empty">Setting the table…</div>;
  return (
    <a className="show" href={`#/b/${b.address}`}>
      <div className="show-label">
        <span className={`dot ${kind === "live" ? "live" : ""}`} />
        {kind === "live" ? "A battle happening right now" : "The last battle on devnet"} · open it →
      </div>
      <Table b={b} quotes={quotes} compact />
    </a>
  );
}

export function Landing({ burner }: { burner: Burner }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const quick = async () => {
    setErr("");
    setBusy(true);
    try {
      const battle = await startBattle(
        burner,
        { pack: HOUSE_PACKS[0].address, seats: 2, rounds: 3, crazy: false, teams: false, bots: 1 },
        10_000_000,
      );
      go(`/b/${battle}`);
    } catch (e) {
      setErr((e as Error).message.slice(0, 160));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Pack battles · Solana devnet · MagicBlock</div>
          <h1 className="display">
            Open the same pack.
            <br />
            <em>The market</em> picks the winner.
          </h1>
          <p className="lede">
            Every card is a real amount of a real coin: 0.25 SOL, 5M BONK, a sliver of BTC. You and your rivals pull at the same time, then <b>slam</b> one
            card and call its price up or down: its real move counts ×1000 until the bell. The biggest hand takes the whole pot.
          </p>
          <div className="cta">
            <a className="btn big" href="#/practice">
              Try it now, 30 seconds
            </a>
            <button className="btn ghost big" onClick={quick} disabled={busy}>
              {busy ? "Setting the table…" : "Skip to a real battle"}
            </button>
          </div>
          <p className="muted small">
            No wallet and no sign-up for either. Real battles run on Solana devnet with free test SOL.
          </p>
          {err && <p className="err">{err}</p>}
        </div>
        <ShowTable />
      </section>

      <Ticker />

      <section className="steps">
        <h2 className="h2">One battle, under a minute</h2>
        <ol>
          <li>
            <b>Sit down</b>
            <span>Each seat pays the same entry. It goes into a vault on Solana that never leaves the main chain.</span>
          </li>
          <li>
            <b>Pull</b>
            <span>The table moves into a MagicBlock Ephemeral Rollup. Each round, MagicBlock VRF draws one card for every seat at once.</span>
          </li>
          <li>
            <b>Slam</b>
            <span>You get one move and 20 seconds. Pick a card, call it up or down, and its live oracle price move counts ×1000.</span>
          </li>
          <li>
            <b>Bell</b>
            <span>Cards are valued at the bell price, the result is committed back to Solana, and the vault pays the winner.</span>
          </li>
        </ol>
      </section>

      <section className="fair">
        <h2 className="h2">Built for the complaints about pack sites</h2>
        <table className="vs">
          <thead>
            <tr>
              <th>What players say about pack-battle sites</th>
              <th>What Menko does</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>"The 'pack bots' will win every time if you do battle mode."<small>PackDraw review, Trustpilot</small></td>
              <td>Bots are labelled, paid for by whoever adds them, and draw from the same VRF output as you. Check any round yourself.</td>
            </tr>
            <tr>
              <td>"Provability fairness is complete lie."<small>PackDraw review, Trustpilot</small></td>
              <td>The odds are copied into the battle when it's created. The draw comes from MagicBlock VRF, and the page recomputes every card from it.</td>
            </tr>
            <tr>
              <td>"When I win I get like AT MOST 3/4 of the battle value back."<small>PackDraw review, Trustpilot</small></td>
              <td>The winner gets the whole pot, with no cut taken. Card values are the oracle price at the bell, readable by anyone.</td>
            </tr>
            <tr>
              <td>Withdrawals reversed, funds "taken back".<small>fairness.gg review</small></td>
              <td>There is nothing to withdraw. The program pays the winner straight from the vault as soon as the result lands on Solana.</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="stack">
        <h2 className="h2">Under the table</h2>
        <div className="stack-grid">
          <div>
            <b>Ephemeral Rollups</b>
            <span>The whole battle runs in a rollup: pulls, slams, reactions and the bell have no fees and no pop-ups.</span>
          </div>
          <div>
            <b>VRF</b>
            <span>Every card is drawn by MagicBlock VRF inside the rollup, with the callback bound to the round that asked for it.</span>
          </div>
          <div>
            <b>Pricing Oracle</b>
            <span>13 live Pyth Lazer feeds, read on the rollup with owner, freshness and feed-id checks.</span>
          </div>
          <div>
            <b>Commit to Solana</b>
            <span>The finished battle is committed and undelegated; only then can the vault pay out.</span>
          </div>
        </div>
        <p className="small">
          Program{" "}
          <a href={explorerAccount(PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
            {PROGRAM_ID.toBase58()} ↗
          </a>{" "}
          · <a href="#/how">How it works, in detail</a>
        </p>
      </section>
    </main>
  );
}
