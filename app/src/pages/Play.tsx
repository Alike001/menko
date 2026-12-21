import { useEffect, useState } from "react";
import { ASSETS, HOUSE_PACKS, RARITY, cardUsd, fmtQty, fmtUsd } from "../lib/assets";
import { createBattle, fetchPack, listBattles, type BattleView, type PackView } from "../lib/chain";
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

/** Create a battle, funding the burner first if needed. Shared by the landing CTA and the lobby. */
export async function startBattle(
  burner: Burner,
  opts: { pack: string; seats: number; rounds: number; crazy: boolean; teams: boolean; bots: number },
  entryLamports: number,
): Promise<string> {
  const need = (entryLamports * (1 + opts.bots)) / 1e9 + 0.012;
  if ((burner.sol ?? 0) < need && !(await burner.fund())) {
    throw new Error("The devnet faucet is busy. Try again in a minute.");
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
            <span className="sym" style={{ color: ASSETS[it.asset].ink }}>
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

function BattleRow({ b, packs, action }: { b: BattleView; packs: PackView[]; action: string }) {
  const pack = packs.find((p) => p.address === b.pack);
  return (
    <a className="brow" href={`#/b/${b.address}`}>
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
      setErr((e as Error).message.slice(0, 160));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <h1 className="h1">Pick a pack</h1>
      <p className="lede">Everyone at the table opens the same pack. Each card is an amount of a real coin, priced live.</p>
      <div className="packs">
        {packs.length === 0 && <p className="muted">Loading packs from Solana…</p>}
        {packs.map((p) => (
          <PackCard key={p.address} p={p} selected={p.address === pack} onPick={() => setPack(p.address)} />
        ))}
      </div>

      <div className="setup">
        <fieldset>
          <legend>Players</legend>
          {[2, 3, 4].map((n) => (
            <button key={n} className={`seg ${seats === n ? "on" : ""}`} onClick={() => setSeats(n)}>
              {n}
            </button>
          ))}
        </fieldset>
        <fieldset>
          <legend>Rounds</legend>
          {[3, 5].map((n) => (
            <button key={n} className={`seg ${rounds === n ? "on" : ""}`} onClick={() => setRounds(n)}>
              {n}
            </button>
          ))}
        </fieldset>
        <fieldset>
          <legend>Mode</legend>
          <button className={`seg ${!crazy ? "on" : ""}`} onClick={() => setCrazy(false)}>
            Highest wins
          </button>
          <button className={`seg ${crazy ? "on" : ""}`} onClick={() => setCrazy(true)} title="Lowest total at the bell wins">
            Crazy
          </button>
        </fieldset>
        {seats === 4 && (
          <fieldset>
            <legend>Teams</legend>
            <button className={`seg ${!teams ? "on" : ""}`} onClick={() => setTeams(false)}>
              Free for all
            </button>
            <button className={`seg ${teams ? "on" : ""}`} onClick={() => setTeams(true)}>
              2v2
            </button>
          </fieldset>
        )}
        <fieldset>
          <legend>Other seats</legend>
          <button className={`seg ${withBots ? "on" : ""}`} onClick={() => setWithBots(true)}>
            Fill with bots
          </button>
          <button className={`seg ${!withBots ? "on" : ""}`} onClick={() => setWithBots(false)}>
            Invite people
          </button>
        </fieldset>
        <div className="setup-go">
          <button className="btn big" onClick={create} disabled={busy || !chosen}>
            {busy ? "Setting the table…" : withBots ? "Start the battle" : "Open the table"}
          </button>
          <span className="muted small">
            {chosen ? `${(chosen.priceLamports * (1 + bots)) / 1e9} SOL from your burner (devnet, free)` : ""}
          </span>
          {err && <span className="err">{err}</span>}
        </div>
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
    </main>
  );
}
