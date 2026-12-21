import { useCallback, useEffect, useState } from "react";
import { ASSETS, HOUSE_PACKS, RARITY, cardUsd, fmtQty, fmtUsd } from "../lib/assets";
import { canCancel, cancelOrRefund, createBattle, fetchPack, isStale, listBattles, type BattleView, type PackView } from "../lib/chain";
import { slamFactor } from "../lib/assets";
import { useWallet } from "@solana/wallet-adapter-react";
import { openWallet } from "../components/WalletDialog";
import { cleanCode, findByCode, isCode, tableCode } from "../lib/code";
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

/** Every finished battle this player sat in, newest first, with what it paid them. */
function History({ done, me }: { done: BattleView[]; me: string }) {
  const mine = done.filter((b) => b.seats.slice(0, b.seatCount).some((s, i) => s === me && !b.isBot[i]));
  if (!mine.length) return null;
  return (
    <section className="history">
      <h2 className="h3">Your battles</h2>
      <p className="muted small">Every pot is paid straight to the winner's wallet. Open one to see its payout on Solana.</p>
      <ol>
        {mine.slice(0, 12).map((b) => {
          const winners = Array.from({ length: b.seatCount }, (_, i) => i).filter((i) => b.winnerMask & (1 << i));
          const pot = (b.entryLamports * b.seatCount) / 1e9;
          const ownWins = winners.filter((w) => b.seats[w] === me);
          const human = ownWins.some((w) => !b.isBot[w]);
          const got = winners.length ? (pot * ownWins.length) / winners.length : 0;
          return (
            <li key={b.address}>
              <a href={`#/b/${b.address}`}>
                <span className="muted small">{new Date(b.createdAt * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                <span className={human ? "won" : ""}>{human ? "You won" : got ? "Bot won, pot back to you" : "You lost"}</span>
                <span className="got">{got ? `+${Number(got.toFixed(4))} SOL` : `−${b.entryLamports / 1e9} SOL`}</span>
                <span className="brow-go">See it →</span>
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );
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
      <span className="brow-pack">
        {pack?.name ?? "Pack"}
        {(action === "Join" || action === "Open") && <code>{tableCode(b.address)}</code>}
      </span>
      <span className="muted">
        {b.joined}/{b.seatCount} players · {b.rounds} cards{b.mode === 1 ? " · Crazy" : ""}
        {b.teams === 1 ? " · 2v2" : ""}
      </span>
      <span className="brow-pot">{(b.entryLamports * b.seatCount) / 1e9} SOL</span>
      <span className="brow-go">{action} →</span>
    </a>
  );
}

/** An open table. Its owner can close it any time; one that nobody came to can be closed by anyone. */
function OpenRow({ b, packs, burner, onClosed }: { b: BattleView; packs: PackView[]; burner: Burner; onClosed: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const mine = canCancel(b);
  const close = async () => {
    setErr("");
    setBusy(true);
    try {
      if ((burner.keySol ?? 0) < 0.0001 && burner.kind === "guest") await burner.fund();
      await cancelOrRefund(b);
      burner.refresh();
      onClosed();
    } catch (e) {
      setErr(sayError(e));
      setBusy(false);
    }
  };
  return (
    <div className="open-row">
      <BattleRow b={b} packs={packs} action={mine ? "Open" : "Join"} />
      {(mine || isStale(b)) && (
        <p className="small">
          {err ? <span className="err">{err}</span> : mine ? "Your table." : "Nobody came. Entries go back to their players."}{" "}
          <button className="btn ghost sm" onClick={close} disabled={busy}>
            {busy ? "Closing…" : "Close and refund"}
          </button>
        </p>
      )}
    </div>
  );
}

/** Type a friend's code, or paste their link. */
function JoinBox({ initial }: { initial?: string }) {
  const [code, setCode] = useState(cleanCode(initial ?? ""));
  const [state, setState] = useState<"" | "busy" | "none" | "offline">("");
  const find = async (c: string) => {
    if (!isCode(c)) return;
    setState("busy");
    try {
      const b = await findByCode(c);
      if (b) go(`/b/${b.address}`);
      else setState("none");
    } catch {
      setState("offline");
    }
  };
  useEffect(() => {
    if (initial) find(cleanCode(initial));
  }, [initial]);
  return (
    <form
      className="joinbox"
      onSubmit={(e) => {
        e.preventDefault();
        find(code);
      }}
    >
      <label htmlFor="join-code">Got a friend's code?</label>
      <div>
        <input
          id="join-code"
          value={code}
          placeholder="ABC23"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(e) => {
            const pasted = e.target.value;
            const battle = pasted.match(/#\/b\/([1-9A-HJ-NP-Za-km-z]{32,44})/)?.[1];
            if (battle) return go(`/b/${battle}`);
            setState("");
            setCode(cleanCode(pasted.split("/join/").pop() ?? ""));
          }}
        />
        <button className="btn" disabled={!isCode(code) || state === "busy"}>
          {state === "busy" ? "Looking…" : "Join"}
        </button>
      </div>
      <p role="status">{state === "none"
          ? "No table has that code. Check it with your friend."
          : state === "offline"
            ? "Couldn't reach Solana just now. Press Join to try again."
            : "Five letters or numbers, like ABC23."}</p>
    </form>
  );
}

type Mode = "classic" | "crazy" | "teams";
const MODES: { id: Mode; name: string; line: string; tag: string }[] = [
  { id: "classic", name: "Classic", line: "The biggest hand wins the pot.", tag: "Start here" },
  { id: "crazy", name: "Crazy", line: "The smallest hand wins. You want your slam to go wrong.", tag: "Upside down" },
  { id: "teams", name: "2 v 2", line: "Four players, two teams. Each pair adds its hands together.", tag: "4 players" },
];

export function Play({ burner, code }: { burner: Burner; code?: string }) {
  const packs = usePacks();
  const { disconnect } = useWallet();
  const [pack, setPack] = useState(HOUSE_PACKS[0].address);
  const [mode, setMode] = useState<Mode>("classic");
  const [seatsPicked, setSeats] = useState(2);
  const [rounds, setRounds] = useState(3);
  const [withBots, setWithBots] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lists, setLists] = useState<{ open: BattleView[]; live: BattleView[]; done: BattleView[] } | null>(null);

  const load = useCallback(() => void (!document.hidden && listBattles().then(setLists).catch(() => {})), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);
  // A message about the wallet makes no sense once you've switched to guest, or the other way round.
  useEffect(() => setErr(""), [burner.kind]);

  const chosen = packs.find((p) => p.address === pack);
  const seats = mode === "teams" ? 4 : seatsPicked;
  const bots = withBots ? seats - 1 : 0;
  const isWallet = burner.kind === "wallet";

  const create = async () => {
    if (!chosen) return;
    setErr("");
    setBusy(true);
    try {
      const battle = await startBattle(burner, { pack, seats, rounds, crazy: mode === "crazy", teams: mode === "teams", bots }, chosen.priceLamports);
      go(`/b/${battle}`);
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page lobby">
      <div className="lobby-top">
        <div>
          <h1 className="h1">Set up your battle</h1>
          <ol className="howto">
            <li>
              <b>You get cards.</b> Each one is a real coin, worth its live price.
            </li>
            <li>
              <b>You slam one.</b> Say if its price will go up or down in 20 seconds. Right, and it grows. Wrong, and it shrinks.
            </li>
            <li>
              <b>The biggest total wins the pot.</b>
            </li>
          </ol>
          <a href="#/practice">Try a practice round first</a>
        </div>
        <JoinBox key={code} initial={code} />
      </div>

      <section className="pick">
        <h2 className="h3">
          <span>1</span> Choose a game
        </h2>
        <div className="modes">
          {MODES.map((m) => (
            <button key={m.id} className={`mode ${m.id} ${mode === m.id ? "on" : ""}`} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
              <small>{m.tag}</small>
              <b>{m.name}</b>
              <span>{m.line}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="pick">
        <h2 className="h3">
          <span>2</span> Choose a pack <small>These are the cards you can get. The % is your chance on each card.</small>
        </h2>
        <div className="packs">
          {packs.length === 0 && <p className="muted">Loading packs from Solana…</p>}
          {packs.map((p) => (
            <PackCard key={p.address} p={p} selected={p.address === pack} onPick={() => setPack(p.address)} />
          ))}
        </div>
      </section>

      <div className="pick two">
        <section>
          <h2 className="h3">
            <span>3</span> Who's playing?
          </h2>
          <div className="versus">
            <button className={`vs-opt ${withBots ? "on" : ""}`} aria-pressed={withBots} onClick={() => setWithBots(true)}>
              <b>Me against bots</b>
              <span>Starts right away</span>
            </button>
            <button className={`vs-opt ${!withBots ? "on" : ""}`} aria-pressed={!withBots} onClick={() => setWithBots(false)}>
              <b>Me and friends</b>
              <span>You get a code to share</span>
            </button>
          </div>
          <div className="counts">
            <fieldset disabled={mode === "teams"}>
              <legend>Players, you included</legend>
              {[2, 3, 4].map((n) => (
                <button key={n} className={`seg ${seats === n ? "on" : ""}`} aria-pressed={seats === n} onClick={() => setSeats(n)}>
                  {n}
                </button>
              ))}
            </fieldset>
            <fieldset>
              <legend>Cards each</legend>
              {[3, 5].map((n) => (
                <button key={n} className={`seg ${rounds === n ? "on" : ""}`} aria-pressed={rounds === n} onClick={() => setRounds(n)}>
                  {n}
                </button>
              ))}
            </fieldset>
          </div>
        </section>
        <section>
          <h2 className="h3">
            <span>4</span> Play as
          </h2>
          <div className="versus">
            <button className={`vs-opt ${!isWallet ? "on" : ""}`} aria-pressed={!isWallet} onClick={() => isWallet && disconnect().catch(() => {})}>
              <b>Guest</b>
              <span>Free test SOL, no pop-ups</span>
            </button>
            <button className={`vs-opt ${isWallet ? "on" : ""}`} aria-pressed={isWallet} onClick={openWallet}>
              <b>{isWallet ? burner.walletName : "My wallet"}</b>
              <span>{isWallet ? `${burner.address.slice(0, 4)}…${burner.address.slice(-4)} · ${(burner.sol ?? 0).toFixed(2)} test SOL` : "Phantom, Solflare and others"}</span>
            </button>
          </div>
          <p className="small">
            {isWallet
              ? "Your wallet will open once to approve the entry. After that you slam with no pop-ups, and winnings go to your wallet."
              : "It's a real battle on Solana's test network. This browser holds a test wallet for you, so nothing pops up."}
          </p>
          {isWallet && (
            <p className="devnet-tip">
              <b>First, switch {burner.walletName ?? "your wallet"} to Devnet.</b>{" "}
              {burner.walletName === "Phantom"
                ? "In Phantom: Settings → Developer Settings → Testnet Mode, then Solana Devnet."
                : "Look for Network or Developer settings in your wallet."}{" "}
              Otherwise it can't check the battle and warns you before signing.
            </p>
          )}
        </section>
      </div>

      <div className="startbar">
        <div>
          <b>
            {MODES.find((m) => m.id === mode)!.name} · {chosen?.name ?? "…"}
          </b>
          <span>
            {seats} players · {rounds} cards each<span className="opt"> · {isWallet ? `playing with ${burner.walletName}` : "playing as a guest"}</span> ·{" "}
            {chosen ? `${(chosen.priceLamports * (1 + bots)) / 1e9} test SOL` : "…"}
          </span>
        </div>
        {err && (
          <span className="err" role="alert">
            {err}
          </span>
        )}
        <button className="btn big" onClick={create} disabled={busy || !chosen}>
          {busy ? (isWallet ? "Approve once in your wallet…" : "Setting the table…") : withBots ? "Start the battle" : "Open the table"}
        </button>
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
            [...lists.open]
              .sort((x, y) => +canCancel(y) - +canCancel(x))
              .slice(0, 8)
              .map((b) => (
                <OpenRow
                  key={b.address}
                  b={b}
                  packs={packs}
                  burner={burner}
                  onClosed={() => setLists((l) => l && { ...l, open: l.open.filter((o) => o.address !== b.address) })}
                />
              ))
          ) : (
            <p className="muted small">{lists ? "No open tables. Open one and share its code." : "Looking…"}</p>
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
      {lists && <History done={lists.done} me={burner.address} />}
      {lists && <Leaderboard done={lists.done} me={burner.address} />}
    </main>
  );
}
