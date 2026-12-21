import { useEffect, useState } from "react";
import { ASSETS, HOUSE_PACKS, RARITY, cardUsd, fmtQty, fmtUsd } from "../lib/assets";
import { createBattle, fetchPack, listBattles, type BattleView, type PackView } from "../lib/chain";
import { slamFactor } from "../lib/assets";
import { sayError } from "../lib/errors";
import { go, useQuotes, type Burner } from "../lib/hooks";

export function usePacks(): PackView[] {
  const [packs, setPacks] = useState<PackView[]>([]);
  useEffect(() => {
    Promise.all(HOUSE_PACKS.map((p) => fetchPack(p.address).catch(() => null))).then((ps) =>
      setPacks(ps.filter((p): p is PackView => !!p)),
    );
  }, []);
  return packs;
}

/** Create a battle, topping the player up with test SOL first if needed. */
export async function startBattle(
  burner: Burner,
  opts: { pack: string; seats: number; rounds: number; crazy: boolean; teams: boolean; bots: number },
  entryLamports: number,
): Promise<string> {
  const need = (entryLamports * (1 + opts.bots)) / 1e9 + (burner.kind === "wallet" ? 0.018 : 0.012);
  if ((burner.sol ?? 0) < need && !(await burner.fund())) {
    throw new Error("The test-SOL faucet is busy. Try again in a minute.");
  }
  const { battle } = await createBattle(opts);
  burner.refresh();
  return battle;
}

function PackCard({ p, selected, onPick }: { p: PackView; selected: boolean; onPick: () => void }) {
  const quotes = useQuotes(p.items.map((i) => i.asset), 4000);
  const blurb = HOUSE_PACKS.find((h) => h.address === p.address)?.blurb;
  return (
    <button className={`pack ${selected ? "on" : ""}`} onClick={onPick} aria-pressed={selected}>
      <div className="pack-name">{p.name}</div>
      <div className="pack-blurb">{blurb}</div>
      <ul className="pack-items">
        {p.items.map((it, i) => (
          <li key={i} className={`r${it.rarity}`}>
            <img src={`/coins/${ASSETS[it.asset].symbol}.webp`} alt="" width={18} height={18} loading="lazy" />
            <span className="sym">
              {ASSETS[it.asset].symbol}
            </span>
            <span className="qty">{fmtQty(it.qtyNano)}</span>
            <span className="val">{quotes[it.asset] ? fmtUsd(cardUsd(it.asset, it.qtyNano, quotes[it.asset].raw)) : "…"}</span>
            <span className="odd">{((it.weight / p.totalWeight) * 100).toFixed(0)}%</span>
            <span className="rar">{RARITY[it.rarity]}</span>
          </li>
        ))}
      </ul>
      <div className="pack-price">{p.priceLamports / 1e9} SOL a seat</div>
    </button>
  );
}

type Rank = { who: string; played: number; won: number; hand: number; slam: number };

/** Built in the browser from the finished battles on devnet. Bots don't count. */
function rank(done: BattleView[]): Rank[] {
  const by = new Map<string, Rank>();
  for (const b of done) {
    const seen = new Set<string>();
    for (let s = 0; s < b.seatCount; s++) {
      if (b.isBot[s] || seen.has(b.seats[s])) continue;
      seen.add(b.seats[s]);
      const r = by.get(b.seats[s]) ?? { who: b.seats[s], played: 0, won: 0, hand: 0, slam: 0 };
      r.played++;
      if (b.winnerMask & (1 << s)) r.won++;
      r.hand = Math.max(r.hand, b.values[s] / 1e6);
      const sl = b.slams[s];
      if (sl.dir) r.slam = Math.max(r.slam, slamFactor(sl.dir, sl.price, b.bellPrices[b.pulls[s][sl.card]]));
      by.set(r.who, r);
    }
  }
  return [...by.values()].sort((x, y) => y.won - x.won || y.slam - x.slam).slice(0, 10);
}

function Leaderboard({ done, me }: { done: BattleView[]; me: string }) {
  const rows = rank(done);
  if (!rows.length) return null;
  return (
    <section className="ranks">
      <h2 className="h3">Leaderboard</h2>
      <p className="muted small">Counted from the finished battles on devnet. Bots are left out.</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>Wins</th>
              <th>Battles</th>
              <th>Best hand</th>
              <th>Best slam</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.who} className={r.who === me ? "on" : ""}>
                <td>{i + 1}</td>
                <td>{r.who === me ? "You" : `${r.who.slice(0, 4)}…${r.who.slice(-4)}`}</td>
                <td>{r.won}</td>
                <td>{r.played}</td>
                <td>{fmtUsd(r.hand)}</td>
                <td>{r.slam ? `×${r.slam.toFixed(2)}` : "none"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function BattleRow({ b, packs, action }: { b: BattleView; packs: PackView[]; action: string }) {
  const pack = packs.find((p) => p.address === b.pack);
  return (
    <a className="brow" href={`#/b/${b.address}${action === "Replay" ? "/replay" : ""}`}>
      <span className="brow-pack">{pack?.name ?? "Pack"}</span>
      <span className="muted">
        {b.joined}/{b.seatCount} seats · {b.rounds} rounds{b.mode === 1 ? " · Crazy" : ""}
        {b.teams === 1 ? " · 2v2" : ""}
      </span>
      <span className="brow-pot">{(b.entryLamports * b.seatCount) / 1e9} SOL</span>
      <span className="brow-go">{action} →</span>
    </a>
  );
}

export function Play({ burner }: { burner: Burner }) {
  const packs = usePacks();
  const [pack, setPack] = useState(HOUSE_PACKS[0].address);
  const [seats, setSeats] = useState(2);
  const [rounds, setRounds] = useState(3);
  const [crazy, setCrazy] = useState(false);
  const [teams, setTeams] = useState(false);
  const [withBots, setWithBots] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lists, setLists] = useState<{ open: BattleView[]; live: BattleView[]; done: BattleView[] } | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => listBattles().then((l) => alive && setLists(l)).catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const chosen = packs.find((p) => p.address === pack);
  const bots = withBots ? seats - 1 : 0;

  const create = async () => {
    if (!chosen) return;
    setErr("");
    setBusy(true);
    try {
      const battle = await startBattle(burner, { pack, seats, rounds, crazy, teams: teams && seats === 4, bots }, chosen.priceLamports);
      go(`/b/${battle}`);
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      {burner.kind === "wallet" && (
        <p className="hello">
          {burner.walletIcon && <img src={burner.walletIcon} alt="" width={22} height={22} />}
          <span>
            {burner.walletName} is connected. Pick a pack, press <b>Start the battle</b>, approve once, and you're in.
          </span>
        </p>
      )}
      <h1 className="h1">Pick a pack, start a battle</h1>
      <p className="lede">Everyone at the table opens the same pack. New here? <a href="#/practice">Play a 30-second practice round first</a>.</p>
      <div className="packs">
        {packs.length === 0 && <p className="muted">Loading packs from Solana…</p>}
        {packs.map((p) => (
          <PackCard key={p.address} p={p} selected={p.address === pack} onPick={() => setPack(p.address)} />
        ))}
      </div>

      <div className="setup">
        <div className="versus" role="group" aria-label="Who are you playing?">
          <button className={`vs-opt ${withBots ? "on" : ""}`} aria-pressed={withBots} onClick={() => setWithBots(true)}>
            <b>Play a bot</b>
            <span>Starts right away</span>
          </button>
          <button className={`vs-opt ${!withBots ? "on" : ""}`} aria-pressed={!withBots} onClick={() => setWithBots(false)}>
            <b>Invite people</b>
            <span>Get a link to share</span>
          </button>
        </div>
        <div className="setup-go">
          <button className="btn big" onClick={create} disabled={busy || !chosen}>
            {busy ? (burner.kind === "wallet" ? "Approve once in your wallet…" : "Setting the table…") : withBots ? "Start the battle" : "Open the table"}
          </button>
          <span className="muted small">
            {chosen ? `${(chosen.priceLamports * (1 + bots)) / 1e9} test SOL · ${burner.kind === "wallet" ? "one approval, then no pop-ups" : "free, no wallet needed"}` : ""}
          </span>
          {err && <span className="err" role="alert">{err}</span>}
        </div>
        <details className="more">
          <summary>
            Table options <span className="muted">{seats} players · {rounds} rounds{crazy ? " · Crazy" : ""}{teams && seats === 4 ? " · 2v2" : ""}</span>
          </summary>
          <div className="more-in">
            <fieldset>
              <legend>Players</legend>
              {[2, 3, 4].map((n) => (
                <button key={n} className={`seg ${seats === n ? "on" : ""}`} aria-pressed={seats === n} onClick={() => setSeats(n)}>
                  {n}
                </button>
              ))}
            </fieldset>
            <fieldset>
              <legend>Rounds</legend>
              {[3, 5].map((n) => (
                <button key={n} className={`seg ${rounds === n ? "on" : ""}`} aria-pressed={rounds === n} onClick={() => setRounds(n)}>
                  {n}
                </button>
              ))}
            </fieldset>
            <fieldset>
              <legend>Who wins</legend>
              <button className={`seg ${!crazy ? "on" : ""}`} aria-pressed={!crazy} onClick={() => setCrazy(false)}>
              Biggest hand
            </button>
              <button className={`seg ${crazy ? "on" : ""}`} aria-pressed={crazy} onClick={() => setCrazy(true)}>
              Smallest hand (Crazy)
            </button>
            </fieldset>
            {seats === 4 && (
              <fieldset>
                <legend>Teams</legend>
                <button className={`seg ${!teams ? "on" : ""}`} aria-pressed={!teams} onClick={() => setTeams(false)}>
              Everyone for themselves
            </button>
                <button className={`seg ${teams ? "on" : ""}`} aria-pressed={teams} onClick={() => setTeams(true)}>
              2 v 2
            </button>
              </fieldset>
            )}
          </div>
        </details>
      </div>

      <div className="lists">
        <section>
          <h2 className="h3">Playing now</h2>
          {lists?.live.length ? (
            lists.live.slice(0, 8).map((b) => <BattleRow key={b.address} b={b} packs={packs} action="Watch" />)
          ) : (
            <p className="muted small">{lists ? "Nothing live right now. Start one." : "Looking…"}</p>
          )}
        </section>
        <section>
          <h2 className="h3">Open seats</h2>
          {lists?.open.length ? (
            lists.open.slice(0, 8).map((b) => <BattleRow key={b.address} b={b} packs={packs} action="Join" />)
          ) : (
            <p className="muted small">{lists ? "No open tables. Open one and share the link." : "Looking…"}</p>
          )}
        </section>
        <section>
          <h2 className="h3">Just finished</h2>
          {lists?.done.length ? (
            lists.done.slice(0, 6).map((b) => <BattleRow key={b.address} b={b} packs={packs} action="Replay" />)
          ) : (
            <p className="muted small">{lists ? "None yet." : "Looking…"}</p>
          )}
        </section>
      </div>
      {lists && <Leaderboard done={lists.done} me={burner.address} />}
    </main>
  );
}
