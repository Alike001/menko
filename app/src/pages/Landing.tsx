import { useEffect, useState } from "react";
import { BoostChart } from "../components/BoostChart";
import { Card } from "../components/Card";
import { HeroSlam } from "../components/HeroSlam";
import { Table } from "../components/Table";
import { openWallet } from "../components/WalletDialog";
import { ASSETS, HOUSE_PACKS, toUsd } from "../lib/assets";
import { PROGRAM_ID, explorerAccount, fetchBattle, listBattles, type BattleView, type Item, type Quote } from "../lib/chain";
import { sayError } from "../lib/errors";
import { go, useQuotes, type Burner } from "../lib/hooks";
import { startBattle } from "./Play";

const ALL = ASSETS.map((_, i) => i);
const fmtPrice = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toPrecision(3));

function Ticker({ quotes }: { quotes: Record<number, Quote> }) {
  const row = (hidden: boolean) => (
    <div className="tape-row" aria-hidden={hidden}>
      {ASSETS.map((a, i) => (
        <span key={a.symbol} className="tick">
          <img src={`/coins/${a.symbol}.webp`} alt="" width={20} height={20} />
          <b>{a.symbol}</b>
          {quotes[i] ? `$${fmtPrice(toUsd(i, quotes[i].raw))}` : "…"}
        </span>
      ))}
    </div>
  );
  return (
    <div className="tape" aria-label="Live prices from the MagicBlock Pricing Oracle">
      <div className="tape-move">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/** Follows the newest battle on devnet: live if there is one, otherwise the last finished. */
function useShowcase() {
  const [b, setB] = useState<BattleView | null>(null);
  const [live, setLive] = useState(false);
  const [settled, setSettled] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    let addr: string | null = null;
    const pick = async () => {
      const l = await listBattles().catch(() => null);
      if (!l || !alive) return;
      if (l.settled) setSettled(l.settled);
      const next = l.live[0] ?? l.done[0];
      if (next) {
        addr = next.address;
        setLive(!!l.live[0]);
        setB(next);
      }
    };
    const follow = async () => {
      const nb = addr ? await fetchBattle(addr).catch(() => null) : null;
      if (nb && alive) setB(nb);
    };
    pick();
    const t1 = setInterval(pick, 12000);
    const t2 = setInterval(follow, 1500);
    return () => {
      alive = false;
      clearInterval(t1);
      clearInterval(t2);
    };
  }, []);
  return { b, live, settled };
}

const card = (asset: number, qty: number, rarity: number): Item => ({ asset, rarity, weight: 1, qtyNano: qty * 1e9 });

const FAQ: [string, string][] = [
  ["Do I need a wallet?", "No. Practice runs in your browser, and a guest battle uses a test key made for you. If you'd rather use Phantom, Solflare or another Solana wallet, connect it at the top right."],
  ["Is this real money?", "No. Menko runs on Solana devnet, where SOL is free and worth nothing. A mainnet version would first need a security audit and legal review."],
  ["Is it luck or skill?", "Both. The cards you pull are luck. Which card you slam, which way and when is your call, and it often decides the battle."],
  ["Can the bots cheat?", "No. A bot draws from the same random number as you, and even its slam comes from that draw. The battle page redoes the maths in front of you."],
  ["Can my rival see or copy my slam?", "No. They see that you slammed, but not which card or which way. Every slam comes out together at the bell. MagicBlock's private rollup keeps them hidden until then."],
  ["How many people can play?", "Two to four at a table. Share your table's five-character code with friends, and fill any empty seat with a bot."],
  ["What if something breaks mid-battle?", "If a battle stops moving for three minutes, anyone can void the battle and every entry goes back to its player."],
  ["Why does my wallet only ask once?", "When you sit down you approve one transaction. It pays your seat and lets this browser slam for that seat only. It can't move your funds."],
];

export function Landing({ burner }: { burner: Burner }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const quotes = useQuotes(ALL, 600);
  const { b, live, settled } = useShowcase();
  const quick = async () => {
    setErr("");
    setBusy(true);
    try {
      const opts = { pack: HOUSE_PACKS[0].address, seats: 2, rounds: 3, crazy: false, teams: false, bots: 1 };
      go(`/b/${await startBattle(burner, opts, 10_000_000)}`);
    } catch (e) {
      setErr(sayError(e));
    } finally {
      setBusy(false);
    }
  };
  const raw = (a: number) => quotes[a]?.raw;
  const demo = (dir: number, a: number) => ({ card: 0, dir, price: (raw(a) ?? 1) * (dir === 1 ? 0.99962 : 1.0004) });

  return (
    <main className="land">
      <section className="hero-red">
        <div className="rays" aria-hidden />
        <div className="wrap hero-grid">
          <div>
            <h1 className="mega">
              Slam a card.
              <br />
              The market picks the winner.
            </h1>
            <p className="hero-lede">
              You and a rival open the same pack. Every card is real crypto at its live price. Pick one, call it up or down, and the biggest hand takes the pot.
            </p>
            <div className="hero-btns">
              <a className="btn cream big" href="#/practice">
                Play now
              </a>
              <button className="btn line big" onClick={quick} disabled={busy}>
                {busy ? "Setting the table…" : "Play a real battle"}
              </button>
            </div>
            <p className="hero-note">Both are free and need no wallet. "Play now" is a 30-second practice round.</p>
            {err && (
              <p className="hero-err" role="alert">
                {err}
              </p>
            )}
          </div>
          <HeroSlam quotes={quotes} />
        </div>
      </section>

      <Ticker quotes={quotes} />

      <section className="wrap band">
        <h2 className="big-h">One battle, under a minute</h2>
        <ol className="story">
          <li>
            <div className="ill sit" aria-hidden>
              <span className="chair you">You</span>
              <span className="vault">
                <small>Pot</small>0.02 SOL
              </span>
              <span className="chair">Rival</span>
            </div>
            <h3>Sit down</h3>
            <p>Everyone pays the same entry. It waits in a vault on Solana that no player, bot or server can touch.</p>
          </li>
          <li>
            <div className="ill" aria-hidden>
              <Card size="sm" item={card(3, 60, 0)} price={raw(3)} />
              <Card size="sm" state="tearing" />
              <Card size="sm" state="hidden" />
            </div>
            <h3>Pull</h3>
            <p>Each round deals one card to every seat at the same moment, from one random draw nobody can steer.</p>
          </li>
          <li>
            <div className="ill" aria-hidden>
              <Card size="sm" item={card(0, 0.25, 0)} price={raw(0)} slam={demo(1, 0)} />
              <Card size="sm" item={card(4, 5e6, 1)} price={raw(4)} />
            </div>
            <h3>Slam</h3>
            <p>You get 20 seconds and one move. Slam a card, call it up or down, and its real price move counts ×1000. Nobody sees your pick.</p>
          </li>
          <li>
            <div className="ill" aria-hidden>
              <Card size="sm" item={card(2, 0.025, 2)} price={raw(2)} />
              <Card size="sm" item={card(1, 0.002, 3)} price={raw(1)} />
              <div className="hanko">勝 WIN</div>
            </div>
            <h3>Bell</h3>
            <p>Hands are valued at the live price. The biggest one gets the whole pot, paid by the program itself.</p>
          </li>
        </ol>
      </section>

      <section className="night">
        <div className="wrap band">
          <h2 className="big-h">A tiny tick becomes a big swing</h2>
          <p className="band-lede">
            In 20 seconds SOL usually moves about 0.02%. You'd never notice. Slam a SOL card and that same move is worth about 20%. Both charts below are the
            same live price.
          </p>
          <BoostChart quote={quotes[0]} />
          <p className="small">
            A slammed card can't fall below zero or go above ×3. <a href="#/docs/slam">Try the maths in the docs</a>
          </p>
        </div>
      </section>

      <section className="wrap band">
        <h2 className="big-h">Nobody can copy your slam</h2>
        <p className="band-lede">
          Your pick goes into a sealed box on MagicBlock's private rollup. Your rival can't open it, and neither can this website. The bell opens it for everyone at once.
        </p>
        <div className="secret">
          <figure>
            <div className="ill" aria-hidden>
              <Card size="sm" item={card(0, 0.25, 0)} price={raw(0)} slam={demo(1, 0)} />
              <Card size="sm" item={card(3, 60, 0)} price={raw(3)} />
            </div>
            <figcaption>
              <b>What you see</b> Your slam, and which way you called it.
            </figcaption>
          </figure>
          <figure>
            <div className="ill" aria-hidden>
              <Card size="sm" item={card(0, 0.25, 0)} price={raw(0)} />
              <Card size="sm" item={card(3, 60, 0)} price={raw(3)} />
              <span className="seat-sealed">slam sealed</span>
            </div>
            <figcaption>
              <b>What your rival sees</b> Your cards, and that you've slammed one of them.
            </figcaption>
          </figure>
          <figure>
            <div className="ill" aria-hidden>
              <Card size="sm" item={card(0, 0.25, 0)} price={raw(0)} slam={demo(1, 0)} />
              <Card size="sm" item={card(4, 5e6, 1)} price={raw(4)} slam={demo(2, 4)} />
            </div>
            <figcaption>
              <b>At the bell</b> Every slam comes out, and anyone can check it.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="wrap band split">
        <div>
          <h2 className="big-h">{live ? "Someone is playing right now" : "The last table on devnet"}</h2>
          <p className="band-lede">
            This isn't a mock-up. It's read from the chain as you look at it. Open it to see every transaction and check every card.
          </p>
          {settled !== null && (
            <p className="count">
              <b>{settled}</b> battles paid out on devnet so far
            </p>
          )}
          <div className="cta">
            {b && (
              <a className="btn" href={`#/b/${b.address}`}>
                Open this table
              </a>
            )}
            <a className="btn ghost" href="#/play">
              See all tables
            </a>
          </div>
        </div>
        {b ? (
          <a className="show" href={`#/b/${b.address}`} aria-label="Open this battle">
            <Table b={b} quotes={quotes} compact />
          </a>
        ) : (
          <div className="show-empty">Reading the chain…</div>
        )}
      </section>

      <section className="wrap band">
        <h2 className="big-h">Three ways in</h2>
        <div className="ways">
          <a href="#/practice" className="way">
            <h3>Practice</h3>
            <p>Runs in your browser with live prices. Nothing goes on chain.</p>
            <span className="way-go">Start in one tap</span>
          </a>
          <button className="way main" onClick={quick} disabled={busy}>
            <h3>Guest</h3>
            <p>A real on-chain battle. We make a test key in your browser and fill it with free test SOL.</p>
            <span className="way-go">{busy ? "Setting the table…" : "Play a real battle"}</span>
          </button>
          <button className="way" onClick={() => (burner.kind === "wallet" ? go("/play") : openWallet())}>
            <h3>Your wallet</h3>
            <p>Phantom, Solflare, Backpack and others. Approve once when you sit down; winnings land in your wallet.</p>
            <span className="way-go">{burner.kind === "wallet" ? "Connected. Go to the lobby" : "Connect wallet"}</span>
          </button>
        </div>
      </section>

      <section className="paper2">
        <div className="wrap band">
          <h2 className="big-h">Players don't trust pack sites. They have reasons.</h2>
          <p className="band-lede">On most pack-battle sites the company runs the bots, the odds and your balance. Here, a public program does.</p>
          <div className="gripes">
            {[
              ["The 'pack bots' will win every time if you do battle mode", "PackDraw review, Trustpilot", "Bots are labelled and draw from the same random number as you."],
              ["Provability fairness is complete lie", "PackDraw review, Trustpilot", "Odds are locked when the battle starts, and the page recomputes every card."],
              ["When I win I get like AT MOST 3/4 of the battle value back", "PackDraw review, Trustpilot", "The winner gets the whole pot. There is no cut."],
            ].map(([q, who, a]) => (
              <figure key={q}>
                <blockquote>“{q}”</blockquote>
                <figcaption>{who}</figcaption>
                <p>{a}</p>
              </figure>
            ))}
          </div>
          <div className="dare">
            <div>
              <h3>Still not sure? Try to cheat.</h3>
              <p>
                During a real battle you can press a button to peek at the slams, slam twice, slam a rival's card or ring the bell early. You get refused
                every time, and you see the answer. Afterwards, replay the whole battle from what Solana stored.
              </p>
            </div>
            <a className="btn big" href="#/play">
              Start a battle
            </a>
          </div>
        </div>
      </section>

      <section className="wrap band">
        <h2 className="big-h">Fast where you play, safe where it pays</h2>
        <p className="band-lede">
          Solana holds the money. MagicBlock's private rollup runs the table, so slams stay secret and land in about two seconds, with no fees and no pop-ups.
        </p>
        <div className="flow">
          <div className="lane">
            <h3>Solana</h3>
            <p>Entries go into the vault</p>
          </div>
          <span className="pipe" aria-hidden />
          <div className="lane hot">
            <h3>Private rollup</h3>
            <ul>
              <li>
                <b>VRF</b> deals every card
              </li>
              <li>
                <b>Your slam</b> is sealed until the bell
              </li>
              <li>
                <b>Pricing Oracle</b> values the hands
              </li>
            </ul>
          </div>
          <span className="pipe" aria-hidden />
          <div className="lane">
            <h3>Solana</h3>
            <p>Result is written back, vault pays the winner</p>
          </div>
        </div>
        <p className="small">
          <a href="#/docs/architecture">How it's built</a> ·{" "}
          <a href={explorerAccount(PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
            Program on Solana Explorer ↗
          </a>{" "}
          ·{" "}
          <a href="https://github.com/Alike001/menko" target="_blank" rel="noreferrer">
            Source code ↗
          </a>
        </p>
      </section>

      <section className="wrap band faq">
        <h2 className="big-h">Questions people ask</h2>
        <div>
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="hero-red end">
        <div className="rays" aria-hidden />
        <div className="wrap">
          <h2 className="mega">Your move.</h2>
          <div className="hero-btns">
            <a className="btn cream big" href="#/practice">
              Play now
            </a>
            <a className="btn line big" href="#/docs">
              Read the docs
            </a>
          </div>
          <p className="hero-note">
            Menko is a Japanese playground game: slam your card down, flip your friend's, keep it. We swapped the wind for the market.
          </p>
        </div>
      </section>
    </main>
  );
}
