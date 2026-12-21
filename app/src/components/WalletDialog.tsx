import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useRef, useState } from "react";
import { explorerAccount } from "../lib/chain";
import { go, type Burner } from "../lib/hooks";

const OPEN_EVENT = "menko:wallet";
export const openWallet = () => window.dispatchEvent(new Event(OPEN_EVENT));

const here = () => encodeURIComponent(window.location.href);
const APPS = [
  { name: "Phantom", get: "https://phantom.com/download", app: () => `https://phantom.app/ul/browse/${here()}?ref=${encodeURIComponent(window.location.origin)}` },
  { name: "Solflare", get: "https://solflare.com/download", app: () => `https://solflare.com/ul/v1/browse/${here()}?ref=${encodeURIComponent(window.location.origin)}` },
];
/** Connecting is never the goal, playing is: go to the lobby unless they're already at a table. */
const toGame = () => {
  document.querySelector<HTMLDialogElement>("dialog.wallet-dlg")?.close();
  if (!window.location.hash.startsWith("#/b/")) go("/play");
};
const isPhone = /iPhone|iPad|Android/i.test(navigator.userAgent);

/** One dialog for everything about "who am I playing as". */
export function WalletDialog({ burner }: { burner: Burner }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { wallets, wallet, select, connect, disconnect, connecting, connected } = useWallet();
  const [picked, setPicked] = useState<string | null>(null);
  const [err, setErr] = useState("");
  /** The wallet hasn't answered for a while: usually it's locked and its window didn't open. */
  const [quiet, setQuiet] = useState(false);
  const found = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);

  useEffect(() => {
    const open = () => {
      setErr("");
      ref.current?.showModal();
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  // `select` takes effect on the next render, and some wallets then connect by themselves.
  // Either way, once the picked wallet is connected the player goes to a game.
  useEffect(() => {
    if (!picked || wallet?.adapter.name !== picked) return;
    if (connected) {
      setPicked(null);
      toGame();
    } else if (!connecting) {
      connect().catch((e) => {
        setPicked(null);
        setErr(
          /reject|denied|cancel|closed/i.test(`${e?.message} ${e?.error?.message}`)
            ? `You closed ${picked}'s request. Press ${picked} to try again.`
            : `${picked} didn't connect. Unlock it, then press ${picked} again.`,
        );
      });
    }
  }, [picked, wallet, connected, connecting, connect]);

  useEffect(() => {
    setQuiet(false);
    if (!picked) return;
    const t = setTimeout(() => setQuiet(true), 6000);
    return () => clearTimeout(t);
  }, [picked]);

  // The wallet library ignores a second connect while the first one hangs, so ask the wallet itself.
  // Once it says yes, a reload picks the connection up without another prompt.
  const askAgain = () => {
    const w = wallets.find((x) => x.adapter.name === picked)?.adapter as { wallet?: { features?: Record<string, { connect?: () => Promise<unknown> }> } } | undefined;
    const ask = w?.wallet?.features?.["standard:connect"]?.connect;
    if (!ask) return window.location.reload();
    ask().then(
      () => {
        toGame();
        setTimeout(() => window.location.reload(), 600);
      },
      () => setErr(`${picked} said no, or was closed. Try again, or pick another wallet.`),
    );
  };

  const fund = async () => {
    setErr("");
    if (!(await burner.fund())) setErr("The faucet is busy. Try again in a minute, or use faucet.solana.com.");
  };

  const isWallet = burner.kind === "wallet";
  return (
    <dialog ref={ref} className="wallet-dlg" aria-labelledby="wallet-title" onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="wallet-in">
        <header>
          <h2 id="wallet-title" className="h3">
            {isWallet ? "Playing with your wallet" : "You're playing as a guest"}
          </h2>
          <button className="x" onClick={() => ref.current?.close()} aria-label="Close">
            ×
          </button>
        </header>

        <div className="who">
          {burner.walletIcon ? <img src={burner.walletIcon} alt="" width={36} height={36} /> : <span className="who-stamp">M</span>}
          <div>
            <a href={explorerAccount(burner.address)} target="_blank" rel="noreferrer">
              {burner.address.slice(0, 6)}…{burner.address.slice(-6)} ↗
            </a>
            <span>{burner.sol === null ? "…" : burner.sol.toFixed(3)} test SOL</span>
          </div>
          <button className="btn ghost sm" onClick={fund} disabled={burner.funding || (burner.sol ?? 0) >= 0.055}>
            {burner.funding ? "Sending…" : (burner.sol ?? 0) >= 0.055 ? "Topped up" : "Get test SOL"}
          </button>
        </div>

        {isWallet ? (
          <>
            <p className="small">
              You approve <b>once per battle</b>, when you sit down. That also lets this browser slam for your seat, and nothing else. Winnings go straight
              to your wallet.
            </p>
            <button className="btn big" onClick={toGame}>
              Go to a battle
            </button>
            <button className="link" onClick={() => disconnect().catch(() => {})}>
              Disconnect and play as guest
            </button>
          </>
        ) : (
          <>
            <p className="small">Nothing to set up: a test key lives in this browser. Prefer your own wallet? Connect it here and you go straight to the lobby.</p>
            {found.length > 0 ? (
              <ul className="wallets">
                {found.map((w) => (
                  <li key={w.adapter.name}>
                    <button
                      onClick={() => {
                        setErr("");
                        if (picked === w.adapter.name) return askAgain();
                        select(w.adapter.name);
                        setPicked(w.adapter.name);
                      }}
                    >
                      <img src={w.adapter.icon} alt="" width={28} height={28} />
                      {w.adapter.name}
                      <span>{connecting && wallet?.adapter.name === w.adapter.name ? "Check your wallet…" : "Connect"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="wallets">
                {APPS.map((a) => (
                  <li key={a.name}>
                    <a href={isPhone ? a.app() : a.get} target={isPhone ? undefined : "_blank"} rel="noreferrer">
                      {a.name}
                      <span>{isPhone ? "Open in the app" : "Get the extension"}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {quiet && picked && !isWallet && (
          <div className="wallet-wait" role="status">
            <p>
              <b>{picked} hasn't answered yet.</b> Click its icon at the top of your browser, unlock it, and approve Menko there.
            </p>
            <button className="btn sm" onClick={askAgain}>
              Ask {picked} again
            </button>
          </div>
        )}
        {err && <p className="err">{err}</p>}
        <p className="devnet-note">
          <b>Devnet only.</b> Set your wallet's network to Devnet to see your balance there. Menko never asks for real money.
        </p>
      </div>
    </dialog>
  );
}
