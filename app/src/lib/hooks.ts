import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  balance,
  chainNow,
  fetchBattle,
  fetchQuotes,
  fundPlayer,
  isEarlier,
  me,
  nextStep,
  runStep,
  setOwner,
  syncClock,
  watchEr,
  type BattleView,
  type Quote,
  type Sent,
  type Step,
} from "./chain";
import { WalletSaidNo } from "./errors";

/** Hash router: #/, #/play, #/practice, #/b/<address>, #/docs/<page> */
export function useRoute(): string[] {
  const read = () => (window.location.hash.replace(/^#\/?/, "") || "").split("/").filter(Boolean);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => {
      setParts(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return parts;
}
export const go = (path: string) => {
  window.location.hash = path;
};

export function useNow(ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Live oracle quotes for a set of assets, refreshed every second from the ER. */
export function useQuotes(assets: number[], ms = 1000): Record<number, Quote> {
  const key = [...new Set(assets)].sort((a, b) => a - b).join(",");
  const [quotes, setQuotes] = useState<Record<number, Quote>>({});
  useEffect(() => {
    if (!key) return;
    const list = key.split(",").map(Number);
    let alive = true;
    const tick = () =>
      fetchQuotes(list)
        .then((q) => alive && setQuotes((old) => ({ ...old, ...q })))
        .catch(() => {});
    tick();
    const t = setInterval(tick, ms);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [key, ms]);
  return quotes;
}

/** Seconds on the rollup's clock, re-rendering every `ms`. */
export function useChainNow(ms = 200): number {
  const [now, setNow] = useState(chainNow);
  useEffect(() => {
    syncClock().catch(() => {});
    const s = setInterval(() => syncClock().catch(() => {}), 15000);
    const t = setInterval(() => setNow(chainNow()), ms);
    return () => {
      clearInterval(s);
      clearInterval(t);
    };
  }, [ms]);
  return now;
}

/** The player as the UI sees them: a guest key in this browser, or a connected wallet. */
export type Burner = {
  address: string;
  kind: "guest" | "wallet";
  walletName?: string;
  walletIcon?: string;
  /** The player's devnet balance. */
  sol: number | null;
  /** The browser key's balance: it pays the tiny fees that keep a table moving. */
  keySol: number | null;
  funding: boolean;
  fund: () => Promise<boolean>;
  refresh: () => void;
};

const SIGN = "solana:signTransaction";

export function useBurner(): Burner {
  const { wallet, publicKey, signTransaction } = useWallet();
  const [sol, setSol] = useState<number | null>(null);
  const [keySol, setKeySol] = useState<number | null>(null);
  const [funding, setFunding] = useState(false);
  const key = publicKey?.toBase58();

  // Set during render, so the first click after connecting already uses the wallet.
  useMemo(() => {
    if (!publicKey || !signTransaction) return setOwner(null);
    const sign = async (tx: Transaction) => {
        // Wallet Standard lets us name the network, so the wallet previews against devnet.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const std = (wallet?.adapter as any)?.wallet;
        const account = std?.accounts?.find((a: { address: string }) => a.address === publicKey.toBase58());
        if (std?.features?.[SIGN] && account) {
          const [out] = await std.features[SIGN].signTransaction({
            account,
            transaction: tx.serialize({ requireAllSignatures: false }),
            chain: "solana:devnet",
          });
          return Transaction.from(out.signedTransaction);
        }
        return signTransaction(tx);
    };
    setOwner({
      publicKey,
      sign: (tx) =>
        sign(tx).catch((e) => {
          throw /reject|denied|cancel|declin|closed/i.test(`${e?.message} ${e?.error?.message}`) ? new WalletSaidNo(e.message) : e;
        }),
    });
  }, [key, signTransaction, wallet]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => {
    balance(me.publicKey)
      .then((v) => {
        setKeySol(v);
        if (!key) setSol(v);
      })
      .catch(() => {});
    if (key) balance(new PublicKey(key)).then(setSol).catch(() => {});
  }, [key]);
  useEffect(() => {
    setSol(null);
    refresh();
    const t = setInterval(refresh, 8000);
    return () => clearInterval(t);
  }, [refresh]);
  const fund = useCallback(async () => {
    setFunding(true);
    try {
      const r = await fundPlayer(key ? new PublicKey(key) : me.publicKey);
      refresh();
      return r === "ok";
    } finally {
      setFunding(false);
    }
  }, [refresh, key]);
  return {
    address: key ?? me.publicKey.toBase58(),
    kind: key ? "wallet" : "guest",
    walletName: key ? wallet?.adapter.name : undefined,
    walletIcon: key ? wallet?.adapter.icon : undefined,
    sol,
    keySol,
    funding,
    fund,
    refresh,
  };
}

export type LogLine = { at: number; text: string; sent?: Sent };

/**
 * Follows one battle wherever it lives (Solana or the ER) and, when `drive` is on,
 * pushes it forward: any visitor with a funded burner can run the next due step.
 */
export function useBattle(address: string, drive: boolean) {
  const [battle, setBattle] = useState<BattleView | null>(null);
  const [missing, setMissing] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);
  const busy = useRef(false);
  const lastTry = useRef<{ step: Step; at: number } | null>(null);
  const battleRef = useRef<BattleView | null>(null);
  battleRef.current = battle;

  const note = useCallback((text: string, sent?: Sent) => setLog((l) => [{ at: Date.now(), text, sent }, ...l].slice(0, 40)), []);

  // Never step back to an older copy of the battle.
  const take = useCallback((b: BattleView) => setBattle((old) => (old && isEarlier(b, old) ? old : b)), []);

  const refresh = useCallback(async () => {
    try {
      const b = await fetchBattle(address);
      if (!b) {
        // Between Solana and the rollup it can be unreadable for a moment.
        if (!battleRef.current) setMissing(true);
        return;
      }
      setMissing(false);
      take(b);
    } catch {
      /* keep last */
    }
  }, [address, take]);

  // Poll (fallback) + rollup websocket (fast path).
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [address, refresh]);
  const sealed = battle?.sealed;
  useEffect(() => (sealed === undefined ? undefined : watchEr(address, sealed, take)), [address, sealed, take]);

  // Driver.
  useEffect(() => {
    if (!drive) return;
    const t = setInterval(async () => {
      const b = battleRef.current;
      if (!b || busy.current) return;
      const step = nextStep(b, chainNow() - 0.3);
      if (!step) return;
      // Back off if the same step just ran or failed. Settle needs longer: the rollup's copy
      // still says "done" until Solana has the result.
      if (lastTry.current && lastTry.current.step === step && Date.now() - lastTry.current.at < (step === "settle" ? 8000 : 900)) return;
      busy.current = true;
      lastTry.current = { step, at: Date.now() };
      try {
        const sent = await runStep(step, b);
        note(STEP_TEXT[step](b), sent);
        await refresh();
      } catch (e) {
        // Another player's browser often runs the step first; the program rejects the second one.
        const msg = (e as Error).message ?? "";
        if (!/already|Unknown action|WrongStage|TooEarly|DrawInFlight|600[678]|3007|0x177[678]/.test(msg)) console.warn(step, msg);
      } finally {
        busy.current = false;
      }
    }, 400);
    return () => clearInterval(t);
  }, [drive, note, refresh]);

  return { battle, missing, log, note, refresh };
}

const STEP_TEXT: Record<Step, (b: BattleView) => string> = {
  delegate: (b) => (b.sealed ? "Battle moved into the private rollup" : "Battle moved into the rollup"),
  request_round: (b) => (b.sealed && b.round === 0 ? "Locked the slam box and asked VRF for round 1" : `Asked VRF for round ${b.round + 1}`),
  open_market: () => "Slam window opened at live prices",
  ring_bell: (b) => (b.sealed ? "Bell rung: the box opened and every slam came out" : "Bell rung: cards valued at live prices"),
  settle: () => "Result committed back to Solana",
  payout: () => "Pot paid out from the vault",
  refund: () => "Entries refunded",
  abandon: () => "Battle voided after stalling",
};
