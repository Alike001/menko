import { useEffect, useMemo, useState } from "react";
import { ASSETS, fmtUsd } from "../lib/assets";
import {
  NO_PULL,
  STATUS,
  explorerAccount,
  explorerTx,
  fetchPack,
  canCancel,
  canFill,
  fillWithBots,
  cancelOrRefund,
  joinBattle,
  layerOf,
  mySeat as seatOf,
  react,
  slam,
  type BattleView,
  type PackView,
} from "../lib/chain";
import { go, useBattle, useChainNow, useQuotes, type Burner } from "../lib/hooks";
import { sayError } from "../lib/errors";
import { useReplay } from "../lib/replay";
import { useSounds } from "../lib/useSounds";
import { Steps, Why, coach } from "../components/Guide";
import { openWallet } from "../components/WalletDialog";
import { BestSlamNote, CheatPanel, Confetti, Invite } from "../components/Extras";
import { startBattle } from "./Play";
import { Table, leaders, seatName, seatValues } from "../components/Table";

const fmtSol = (v: number) => String(Number(v.toFixed(4)));
const EMOJI = ["🔥", "😱", "😂", "👏", "💎", "🪦"];

function phase(b: BattleView, nowSec: number, canSlam: boolean): { title: string; sub: string; clock?: number } {
  const S = STATUS;
  const pot = (b.entryLamports * b.seatCount) / 1e9;
  if (b.status === S.OPEN) {
    const left = b.seatCount - b.joined;
    return { title: "Waiting for players", sub: `${left} seat${left === 1 ? "" : "s"} left · pot ${pot} SOL` };
  }
  if (b.status === S.FULL && b.layer === "solana") return { title: "Table full", sub: b.sealed ? "Moving to a private MagicBlock rollup, so nobody can see anyone's slam…" : "Moving the table onto the fast lane (a MagicBlock Ephemeral Rollup)…" };
  if ((b.status === S.FULL || b.status === S.PULLING) && b.round < b.rounds) {
    if (b.vrfPending) return { title: `Round ${b.round + 1} of ${b.rounds}`, sub: "Tearing the packs open: MagicBlock VRF is drawing every seat's card" };
    const wait = Math.max(0, Math.ceil(b.nextAt - nowSec));
    return { title: `Round ${b.round + 1} of ${b.rounds}`, sub: wait ? `Next pull in ${wait}s` : "Pulling…" };
  }
  if (b.status === S.PULLED) return { title: "All cards out", sub: "Get ready to slam one of them" };
  if (b.status === S.MARKET) {
    const left = Math.max(0, b.bellAt - nowSec);
    return {
      title: canSlam ? "Slam one card" : "Waiting for the bell",
      sub:
        (canSlam
          ? "Call its price up or down. From then on its real move counts ×1000."
          : b.sealed
            ? "Slams are sealed. They all come out at the bell."
            : "Slammed cards move ×1000 with the live price.") + (b.mode === 1 ? " Crazy mode: the lowest hand wins." : ""),
      clock: left,
    };
  }
  if (b.status === S.DONE) return { title: "Bell!", sub: "Committing the result back to Solana…" };
  if (b.status === S.PAID) return { title: "Paid out", sub: `The ${pot} SOL pot has been sent out` };
  if (b.status === S.VOID) return { title: "Voided", sub: "The battle stalled; every entry is being refunded" };
  return { title: "Cancelled", sub: "Every entry was refunded" };
}

/** Re-derives every pull from the VRF output, exactly as the program does. */
function verifyRound(b: BattleView, r: number): { seat: number; word: number; roll: number; pick: number; ok: boolean }[] {
  const hex = b.randomness[r];
  const bytes = hex.match(/../g)!.map((h) => parseInt(h, 16));
  return Array.from({ length: b.seatCount }, (_, s) => {
    const o = s * 4;
    const word = (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
    const roll = word % b.totalWeight;
    let acc = roll;
    let pick = b.items.length - 1;
    for (let i = 0; i < b.items.length; i++) {
      if (acc < b.items[i].weight) {
        pick = i;
        break;
      }
      acc -= b.items[i].weight;
    }
    return { seat: s, word, roll, pick, ok: pick === b.pulls[s][r] };
  });
}

export function BattlePage({ address, replay: autoReplay, burner }: { address: string; replay: boolean; burner: Burner }) {
  const funded = (burner.keySol ?? 0) >= 0.0015;
  const { battle: b, missing, log, note, refresh } = useBattle(address, funded);
  const now = useChainNow(100);
  const re = useReplay(b, autoReplay);
  useSounds(re.view ?? b);
  const assets = useMemo(() => (b ? b.items.map((i) => i.asset) : []), [b?.items.length, b?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = !!b && b.status !== STATUS.PAID && b.status !== STATUS.DONE;
  const quotes = useQuotes(live ? assets : [], 500);
  const [pack, setPack] = useState<PackView | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [floating, setFloating] = useState<{ id: number; e: string; x: number }[]>([]);
  const [lastSeq, setLastSeq] = useState<number | null>(null);

  useEffect(() => {
    if (b && !pack) fetchPack(b.pack).then(setPack).catch(() => {});
  }, [b, pack]);

  // The clock is short, so make sure the slam buttons are on screen when it starts.
  const slamOpen = !!b && b.status === STATUS.MARKET && seatOf(b) >= 0 && b.slams[seatOf(b)].dir === 0;
  useEffect(() => {
    if (slamOpen) document.querySelector(".mine .cards > :last-child .slam-btns, .mine .slam-btns:last-of-type")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [slamOpen]);

  // Float new reactions (from anyone) up the table.
  useEffect(() => {
    if (!b) return;
    if (lastSeq === null) {
      setLastSeq(b.reactionSeq);
      return;
    }
    if (b.reactionSeq > lastSeq) {
      const fresh: { id: number; e: string; x: number }[] = [];
      for (let s = lastSeq; s < b.reactionSeq && fresh.length < 8; s++) {
        const r = b.reactions[s % 8];
        fresh.push({ id: s, e: EMOJI[r.emoji] ?? "✨", x: 10 + Math.random() * 80 });
      }
      setFloating((f) => [...f, ...fresh].slice(-12));
      setLastSeq(b.reactionSeq);
      setTimeout(() => setFloating((f) => f.filter((x) => !fresh.some((y) => y.id === x.id))), 2600);
    }
  }, [b, lastSeq]);

  if (missing) return <main className="page narrow"><h1 className="h1">No battle here</h1><p>That address is not a Menko battle. <a href="#/play">Find one to play →</a></p></main>;
  if (!b) return <main className="page narrow"><p className="muted">Loading the table…</p></main>;

  const mySeat = seatOf(b);
  const mine = mySeat >= 0;
  const canSlam = mine && b.status === STATUS.MARKET && b.slams[mySeat].dir === 0 && now < b.bellAt;
  const ph = phase(b, now, canSlam);
  const pot = (b.entryLamports * b.seatCount) / 1e9;
  const values = seatValues(b, quotes);
  const lead = leaders(b, values);
  const winners = Array.from({ length: b.seatCount }, (_, i) => i).filter((i) => lead & (1 << i));

  const join = async (seat: number) => {
    setErr("");
    setBusy(burner.kind === "wallet" ? "Approve once in your wallet…" : "Taking your seat…");
    try {
      if ((burner.sol ?? 0) < b.entryLamports / 1e9 + (burner.kind === "wallet" ? 0.006 : 0.003) && !(await burner.fund())) {
        throw new Error("The test-SOL faucet is busy. Try again in a minute.");
      }
      const sent = await joinBattle(b, seat);
      note(`You took seat ${seat + 1} (entry ${b.entryLamports / 1e9} SOL into the vault)`, sent);
      burner.refresh();
      await refresh();
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy("");
    }
  };

  const sendReaction = async (i: number) => {
    if (b.layer !== "er" || !funded) return;
    setFloating((f) => [...f, { id: -Date.now(), e: EMOJI[i], x: 10 + Math.random() * 80 }]);
    react(b, i).catch(() => {});
  };

  const doSlam = async (seat: number, card: number, dir: 1 | 2) => {
    setErr("");
    setBusy("Slamming…");
    try {
      const sent = await slam(b, seat, card, dir, quotes[b.items[b.pulls[seat][card]].asset]?.raw);
      note(`You slammed ${ASSETS[b.items[b.pulls[seat][card]].asset].symbol}, calling it ${dir === 1 ? "up" : "down"}`, sent);
      await refresh();
    } catch {
      setErr("That slam didn't land in time.");
    } finally {
      setBusy("");
    }
  };

  const cancel = async () => {
    setErr("");
    setBusy(burner.kind === "wallet" ? "Approve in your wallet…" : "Refunding…");
    try {
      note("You closed the table; every entry was refunded", await cancelOrRefund(b));
      await refresh();
      burner.refresh();
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy("");
    }
  };

  const bots = b.isBot.slice(0, b.seatCount).filter(Boolean).length;
  const onlyBots = bots === b.seatCount - 1;
  const rematch = async () => {
    setErr("");
    setBusy(burner.kind === "wallet" ? "Approve once in your wallet…" : "Setting the table…");
    try {
      const opts = { pack: b.pack, seats: b.seatCount, rounds: b.rounds, crazy: b.mode === 1, teams: b.teams === 1, bots };
      go(`/b/${await startBattle(burner, opts, b.entryLamports)}`);
    } catch (e) {
      setErr(sayError(e));
      setBusy("");
    }
  };

  const fill = async () => {
    setErr("");
    setBusy(burner.kind === "wallet" ? "Approve in your wallet…" : "Seating the bots…");
    try {
      const cost = ((b.seatCount - b.joined) * b.entryLamports) / 1e9 + 0.001;
      if ((burner.sol ?? 0) < cost && !(await burner.fund())) throw new Error("The test-SOL faucet is busy. Try again in a minute.");
      note("You filled the empty seats with bots", await fillWithBots(b));
      burner.refresh();
      await refresh();
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy("");
    }
  };

  const final = b.status === STATUS.DONE || b.status === STATUS.PAID;
  const drawn = b.round;
  // The program pays the owner of each winning seat directly. A bot's share goes to whoever paid for it.
  const prize = final && mine && winners.length ? (pot * winners.filter((w) => b.seats[w] === b.seats[mySeat]).length) / winners.length : 0;
  const clock = re.playing ? re.left : ph.clock;

  return (
    <main className="page battle">
      <a className="back" href="#/play">
        <span aria-hidden>←</span> All games
      </a>
      <div className="battle-head">
        <div>
          <div className="eyebrow">
            {pack?.name ?? "Pack"} · {b.rounds} rounds · {b.mode === 1 ? "Crazy mode (lowest wins)" : "Highest wins"}
            {b.teams === 1 ? " · 2v2" : ""}
          </div>
          <h1 className="h1 phase-title">
            {re.playing ? "Replay" : ph.title}
            {clock !== undefined && <span className="clock">{clock.toFixed(1)}s</span>}
          </h1>
          <p className="phase-sub">
            {!re.playing
              ? (coach(b, mySeat, values, canSlam) ?? ph.sub)
              : re.left === undefined
                ? `Round ${Math.min(b.rounds, re.dealt + 1)} of ${b.rounds}, as it was dealt on chain`
                : "Sped up. Slams, start and end prices are from the chain; the line between them is drawn straight."}
          </p>
        </div>
        <div className="pot">
          <span>Pot</span>
          <b>{pot} SOL</b>
          <small>{b.status === STATUS.CANCELLED || b.status === STATUS.VOID ? "Refunded" : b.layer === "er" ? (b.sealed ? "Slams are sealed" : "Playing on the rollup") : "On Solana"}</small>
        </div>
      </div>

      {!re.playing && <Steps b={b} />}
      {clock !== undefined && (
        <div className="bell-bar" aria-hidden>
          <i style={{ width: `${Math.max(0, Math.min(1, clock / 20)) * 100}%` }} />
        </div>
      )}

      {final && !re.playing && winners.length > 0 && (
        <div className="result">
          <b>{winners.map((w) => seatName(b, w)).join(" & ")}</b>{" "}
          {winners.length > 1 ? "split" : winners[0] === mySeat ? "win" : "wins"} the {pot} SOL pot
          {" · "}
          {winners.map((w) => fmtUsd(values[w])).join(" / ")} at the bell
          {winners.some((w) => b.isBot[w]) && (
            <small className="bot-note">
              {mine && winners.every((w) => !b.isBot[w] || b.seats[w] === b.seats[mySeat])
                ? "You paid for the bot's seat, so its winnings come back to you."
                : "A bot's winnings go to the player who paid for its seat."}
            </small>
          )}
          {prize > 0 && (
            <small className="prize" role="status">
              {b.status === STATUS.PAID ? "✓" : "…"} {fmtSol(prize)} SOL {b.status === STATUS.PAID ? "is now in" : "is on its way to"} your {burner.kind === "wallet" ? (burner.walletName ?? "wallet") : "guest wallet"}{" "}
              <a href={explorerAccount(b.seats[mySeat])} target="_blank" rel="noreferrer">
                {b.seats[mySeat].slice(0, 4)}…{b.seats[mySeat].slice(-4)} ↗
              </a>
            </small>
          )}
        </div>
      )}

      {b.status === STATUS.OPEN && mine && (
        <Invite b={b}>
          <div className="invite-more">
            {canFill(b) && (
              <button className="btn ghost sm" onClick={fill} disabled={!!busy}>
                Fill empty seats with bots
              </button>
            )}
            {canCancel(b) && (
              <button className="link" onClick={cancel} disabled={!!busy}>
                Close the table and refund
              </button>
            )}
          </div>
        </Invite>
      )}
      {b.status === STATUS.CANCELLED ? (
        <div className="cancelled-note">
          <p>
            <b>This table closed before the cards were dealt.</b> {b.joined === 1 ? "Only one player sat down, and their" : `All ${b.joined} players got their`}{" "}
            {b.entryLamports / 1e9} SOL entry {b.joined === 1 ? "went back to them" : "back"}. No pot was played for.
          </p>
          <div>
            <a className="btn" href="#/play">
              Start a new battle
            </a>
            <a className="btn ghost" href={explorerAccount(b.address)} target="_blank" rel="noreferrer">
              See the refund on Solana ↗
            </a>
          </div>
        </div>
      ) : (
      <div className="table-wrap">
        <Table b={re.view ?? b} quotes={re.quotes ?? quotes} onJoin={b.status === STATUS.OPEN && !mine ? join : undefined} onSlam={canSlam && !busy ? doSlam : undefined} />
        <div className="floaters" aria-hidden>
          {floating.map((f) => (
            <span key={f.id} style={{ left: `${f.x}%` }}>
              {f.e}
            </span>
          ))}
        </div>
      </div>
      )}

      {mine && b.status === STATUS.MARKET && b.slams[mySeat].dir !== 0 && now < b.bellAt - 1 && <CheatPanel b={b} seat={mySeat} />}
      {final && !re.playing && <Why b={b} />}
      {final && mine && !re.playing && <BestSlamNote b={b} seat={mySeat} won={winners.includes(mySeat)} />}
      {final && mine && !re.playing && !autoReplay && winners.includes(mySeat) && <Confetti />}
      {b.status === STATUS.OPEN && !mine && (
        <p className="join-as">
          You'll join {burner.kind === "wallet" ? <b>with {burner.walletName}</b> : <b>as a guest, free, no wallet needed</b>}.{" "}
          <button className="link" onClick={openWallet}>
            {burner.kind === "wallet" ? "Change" : "Use my wallet instead"}
          </button>
        </p>
      )}

      {b.layer === "er" && !final && (
        <div className="reactions" role="group" aria-label="React">
          {EMOJI.map((e, i) => (
            <button key={e} onClick={() => sendReaction(i)} disabled={!funded} title="Reactions are free: they live in the rollup">
              {e}
            </button>
          ))}
        </div>
      )}
      <div className="battle-actions">
        {final && (
          <>
            {mine && (
              <button className="btn" onClick={rematch} disabled={!!busy}>
                {onlyBots ? "Rematch" : "New table, same rules"}
              </button>
            )}
            {/* Always here, so the row doesn't move when the payout lands a few seconds later. */}
            <button className={mine ? "btn ghost" : "btn"} onClick={re.playing ? re.stop : re.play} disabled={!re.canPlay}>
              {re.playing ? "Skip to the result" : "Watch the replay"}
            </button>
            <a className="btn ghost" href="#/play">
              {mine ? "Choose another game" : "Play your own"}
            </a>
            <a
              className="btn ghost"
              target="_blank"
              rel="noreferrer"
              href={`https://x.com/intent/post?text=${encodeURIComponent(
                mine && winners.includes(mySeat)
                  ? `I just won a pack battle on Menko with a ${fmtUsd(values[mySeat])} hand. Every card is real crypto, priced live on @magicblock.`
                  : `Watch this pack battle on Menko: every card is real crypto, priced live on @magicblock.`,
              )}&url=${encodeURIComponent(`${window.location.origin}/#/b/${b.address}/replay`)}`}
            >
              Share on X
            </a>
          </>
        )}
        {busy && <span className="muted">{busy}</span>}
        {err && <span className="err">{err}</span>}
        {!funded && b.status !== STATUS.PAID && b.status !== STATUS.CANCELLED && (
          <button className="btn ghost" onClick={() => burner.fund()} disabled={burner.funding}>
            {burner.funding ? "Getting devnet SOL…" : b.status === STATUS.DONE ? "Pay out the winner (free)" : "Get free test SOL to join in"}
          </button>
        )}
      </div>

      <div className="below">
        <section className="panel">
          <h2 className="h3">What just happened</h2>
          {log.length === 0 && <p className="muted small">Moves made from this browser appear here, each with its transaction.</p>}
          <ol className="log">
            {log.map((l) => (
              <li key={l.at + l.text}>
                <span>{l.text}</span>
                {l.sent?.shut && <span className="muted">private</span>}
                {l.sent && !l.sent.shut && (
                  <a href={explorerTx(l.sent.sig, l.sent.layer)} target="_blank" rel="noreferrer">
                    {l.sent.layer === "solana" ? "solana tx" : "rollup tx"} ↗
                  </a>
                )}
              </li>
            ))}
          </ol>
          <p className="small">
            Battle account:{" "}
            <a href={explorerAccount(b.address, b.layer === "solana" ? "solana" : layerOf(b))} target="_blank" rel="noreferrer">
              {b.address.slice(0, 6)}…{b.address.slice(-6)} ↗
            </a>
          </p>
        </section>

        {b.status !== STATUS.CANCELLED && (
        <section className="panel">
          <h2 className="h3">Check the draw yourself</h2>
          {drawn === 0 ? (
            <p className="muted small">Each round's VRF output shows up here, and this page re-derives every card from it.</p>
          ) : (
            <div className="verify">
              {Array.from({ length: drawn }, (_, r) => {
                const rows = verifyRound(b, r);
                return (
                  <div key={r} className="vround">
                    <div className="vhead">
                      Round {r + 1} <code title={b.randomness[r]}>{b.randomness[r].slice(0, 16)}…</code>
                      <span className={rows.every((x) => x.ok) ? "ok" : "bad"}>{rows.every((x) => x.ok) ? "✓ matches" : "✗ mismatch"}</span>
                    </div>
                    {rows.map((x) => (
                      <div key={x.seat} className="vrow small">
                        {seatName(b, x.seat)}: bytes {x.seat * 4}–{x.seat * 4 + 3} → {x.word} mod {b.totalWeight} = {x.roll} →{" "}
                        {b.pulls[x.seat][r] === NO_PULL ? "—" : ASSETS[b.items[x.pick].asset].symbol}
                      </div>
                    ))}
                  </div>
                );
              })}
              <p className="muted small">
                Odds are copied from the pack when the battle is created and can't change mid-game. Bots draw from the same VRF output as
                everyone else.
              </p>
            </div>
          )}
        </section>
        )}

        {pack && (
          <section className="panel">
            <h2 className="h3">The pack: {pack.name}</h2>
            <table className="odds">
              <tbody>
                {pack.items.map((it, i) => (
                  <tr key={i}>
                    <td>
                      <b>{ASSETS[it.asset].symbol}</b>
                    </td>
                    <td className="muted">{["Common", "Rare", "Epic", "Legendary"][it.rarity]}</td>
                    <td className="num">{((it.weight / pack.totalWeight) * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </main>
  );
}
