import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SYSVAR_CLOCK_PUBKEY,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
  VersionedTransaction,
  type AccountMeta,
} from "@solana/web3.js";
import bs58 from "bs58";
import idl from "../idl/menko.json";
import { ASSETS } from "./assets";

export const PROGRAM_ID = new PublicKey(idl.address);
export const DELEGATION_PROGRAM = new PublicKey("DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh");
const EPHEMERAL_VRF_QUEUE = new PublicKey("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");

export const BASE_RPC = import.meta.env.VITE_BASE_RPC ?? "https://rpc.magicblock.app/devnet";
export const ER_RPC = import.meta.env.VITE_ER_RPC ?? "https://devnet-eu.magicblock.app";
export const ER_VALIDATOR = new PublicKey(import.meta.env.VITE_ER_VALIDATOR ?? "MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e");

/** If the usual server is slow, down or says "too many requests", ask Solana's own devnet server instead. */
const BACKUP_RPC = "https://api.devnet.solana.com";
const withBackup: typeof fetch = async (url, init) => {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(7000) });
    if (r.status !== 429 && r.status < 500) return r;
  } catch {
    // slow or unreachable: fall through to the backup
  }
  return fetch(BACKUP_RPC, { ...init, signal: AbortSignal.timeout(15000) });
};

export const base = new Connection(BASE_RPC, { commitment: "confirmed", fetch: withBackup });
export const er = new Connection(ER_RPC, { commitment: "confirmed", wsEndpoint: ER_RPC.replace("https", "wss") });

export const explorerTx = (sig: string, layer: "solana" | "er") =>
  layer === "solana"
    ? `https://explorer.solana.com/tx/${sig}?cluster=devnet`
    : `https://explorer.solana.com/tx/${sig}?cluster=custom&customUrl=${encodeURIComponent(ER_RPC)}`;
export const explorerAccount = (a: string, layer: "solana" | "er" = "solana") =>
  layer === "solana"
    ? `https://explorer.solana.com/address/${a}?cluster=devnet`
    : `https://explorer.solana.com/address/${a}?cluster=custom&customUrl=${encodeURIComponent(ER_RPC)}`;

// ───────────────────────── chain clock ─────────────────────────
// Timers follow the rollup's clock, so a visitor's wrong system clock can't break a battle.
let skewMs = 0;
export async function syncClock(): Promise<void> {
  const t0 = Date.now();
  const info = await er.getAccountInfo(SYSVAR_CLOCK_PUBKEY, "confirmed");
  if (!info) return;
  const chainMs = Number((info.data as Buffer).readBigInt64LE(32)) * 1000;
  // The sysvar has whole seconds; aim for the middle of that second.
  skewMs = chainMs + 500 - (t0 + Date.now()) / 2;
}
export const chainNow = () => (Date.now() + skewMs) / 1000;

// ───────────────────────── burner wallet ─────────────────────────
// A throwaway devnet key kept in this browser. No extension, no popups.
const BURNER_KEY = "menko.burner.v1";
function loadBurner(): Keypair {
  const saved = localStorage.getItem(BURNER_KEY);
  if (saved) {
    try {
      return Keypair.fromSecretKey(bs58.decode(saved));
    } catch {
      /* fall through */
    }
  }
  const kp = Keypair.generate();
  localStorage.setItem(BURNER_KEY, bs58.encode(kp.secretKey));
  return kp;
}
export const me = loadBurner();

// ───────────────────────── connected wallet (optional) ─────────────────────────
// With a wallet, the wallet owns the seat, pays the entry and receives the winnings. It signs
// once per battle; the browser key above becomes that seat's session key and can only slam.
export type Owner = { publicKey: PublicKey; sign: (tx: Transaction) => Promise<Transaction> };
let owner: Owner | null = null;
export const setOwner = (o: Owner | null) => {
  owner = o;
};
/** Who sits down: the connected wallet, or this browser's guest key. */
export const player = (): PublicKey => owner?.publicKey ?? me.publicKey;
const isMine = (k: string) => k === me.publicKey.toBase58() || k === owner?.publicKey.toBase58();

/** The viewer's seat in a battle, or -1. */
export const mySeat = (b: Pick<BattleView, "seats" | "sessions" | "isBot" | "seatCount">): number =>
  b.seats
    .slice(0, b.seatCount)
    .findIndex((s, i) => !b.isBot[i] && (isMine(s) || b.sessions[i] === me.publicKey.toBase58()));

/** Sends a Solana transaction paid for by the player: silent as a guest, one approval with a wallet. */
async function sendAsPlayer(ixs: TransactionInstruction[]): Promise<string> {
  if (!owner) return baseProgram.provider.sendAndConfirm!(new Transaction().add(...ixs));
  const { blockhash, lastValidBlockHeight } = await base.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: owner.publicKey, blockhash, lastValidBlockHeight }).add(...ixs);
  const signed = await owner.sign(tx);
  const sig = await base.sendRawTransaction(signed.serialize());
  const res = await base.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  if (res.value.err) throw new Error(`Solana rejected it: ${JSON.stringify(res.value.err)}`);
  return sig;
}

/** Names the browser key as the seat's session key, with a little SOL for its fees if it has none. */
async function sessionIxs(battle: PublicKey, seat: number): Promise<TransactionInstruction[]> {
  if (!owner) return [];
  const ixs = [
    await baseProgram.methods.setSession(seat, me.publicKey).accountsPartial({ owner: owner.publicKey, battle }).instruction(),
  ];
  if ((await base.getBalance(me.publicKey, "confirmed")) < SESSION_FEES / 2) {
    ixs.push(SystemProgram.transfer({ fromPubkey: owner.publicKey, toPubkey: me.publicKey, lamports: SESSION_FEES }));
  }
  return ixs;
}
const SESSION_FEES = 4_000_000;

const wallet = {
  publicKey: me.publicKey,
  payer: me,
  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (tx instanceof VersionedTransaction) tx.sign([me]);
    else tx.partialSign(me);
    return tx;
  },
  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    for (const t of txs) await wallet.signTransaction(t);
    return txs;
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProgram = Program<any>;
const baseProgram: AnyProgram = new Program(idl as never, new AnchorProvider(base, wallet, { commitment: "confirmed" }));
const erProgram: AnyProgram = new Program(
  idl as never,
  new AnchorProvider(er, wallet, { commitment: "confirmed", skipPreflight: true }),
);

export async function balance(who: PublicKey): Promise<number> {
  return (await base.getBalance(who, "confirmed")) / LAMPORTS_PER_SOL;
}

/** Free devnet SOL for a player: Menko's faucet endpoint first, then the public devnet airdrop. */
export async function fundPlayer(who: PublicKey): Promise<"ok" | "faucet-down"> {
  try {
    const r = await fetch("/api/fund", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: who.toBase58() }),
    });
    if (r.ok) {
      const { signature } = await r.json();
      if (signature) await base.confirmTransaction(signature, "confirmed");
      return "ok";
    }
  } catch {
    /* try the public faucet */
  }
  try {
    const sig = await base.requestAirdrop(who, LAMPORTS_PER_SOL / 2);
    await base.confirmTransaction(sig, "confirmed");
    return "ok";
  } catch {
    return "faucet-down";
  }
}

// ───────────────────────── accounts ─────────────────────────
export const STATUS = {
  OPEN: 0,
  FULL: 1,
  PULLING: 2,
  PULLED: 3,
  MARKET: 4,
  DONE: 5,
  PAID: 6,
  CANCELLED: 7,
  VOID: 8,
} as const;
export const NO_PULL = 255;

export type Item = { asset: number; rarity: number; weight: number; qtyNano: number };
export type PackView = { address: string; name: string; priceLamports: number; items: Item[]; totalWeight: number };
/** dir: 0 = not slammed yet, 1 = up, 2 = down. */
export type SlamView = { card: number; dir: number; price: number };
export type BattleView = {
  address: string;
  layer: "solana" | "er";
  seed: string;
  creator: string;
  pack: string;
  entryLamports: number;
  mode: number;
  teams: number;
  seatCount: number;
  rounds: number;
  joined: number;
  status: number;
  seats: string[];
  isBot: boolean[];
  items: Item[];
  totalWeight: number;
  pulls: number[][];
  round: number;
  vrfPending: number;
  vrfRequestedAt: number;
  randomness: string[];
  nextAt: number;
  bellAt: number;
  openPrices: number[];
  bellPrices: number[];
  values: number[];
  winnerMask: number;
  reactions: { who: string; emoji: number }[];
  reactionSeq: number;
  createdAt: number;
  lastProgressAt: number;
  slams: SlamView[];
  /** Session key per seat (the system address when the owner set none). */
  sessions: string[];
};

const num = (x: BN | number) => (typeof x === "number" ? x : Number(x.toString()));
const name24 = (bytes: number[]) => new TextDecoder().decode(Uint8Array.from(bytes)).replace(/\0+$/, "");
const toHex = (a: number[]) => a.map((b) => b.toString(16).padStart(2, "0")).join("");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toBattle(address: string, layer: "solana" | "er", b: any): BattleView {
  const itemCount = b.itemCount as number;
  return {
    address,
    layer,
    seed: b.seed.toString(),
    creator: b.creator.toBase58(),
    pack: b.pack.toBase58(),
    entryLamports: num(b.entryLamports),
    mode: b.mode,
    teams: b.teams,
    seatCount: b.seatCount,
    rounds: b.rounds,
    joined: b.joined,
    status: b.status,
    seats: b.seats.map((s: PublicKey) => s.toBase58()),
    isBot: b.isBot,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: b.items.slice(0, itemCount).map((i: any) => ({
      asset: i.asset,
      rarity: i.rarity,
      weight: i.weight,
      qtyNano: num(i.qtyNano),
    })),
    totalWeight: b.totalWeight,
    pulls: b.pulls,
    round: b.round,
    vrfPending: b.vrfPending,
    vrfRequestedAt: num(b.vrfRequestedAt),
    randomness: b.randomness.map(toHex),
    nextAt: num(b.nextAt),
    bellAt: num(b.bellAt),
    openPrices: b.openPrices.map(num),
    bellPrices: b.bellPrices.map(num),
    values: b.values.map(num),
    winnerMask: b.winnerMask,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    reactions: b.reactions.map((r: any) => ({ who: r.who.toBase58(), emoji: r.emoji })),
    reactionSeq: b.reactionSeq,
    createdAt: num(b.createdAt),
    lastProgressAt: num(b.lastProgressAt),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    slams: b.slams.map((s: any) => ({ card: s.card, dir: s.dir, price: num(s.price) })),
    sessions: b.sessions.map((s: PublicKey) => s.toBase58()),
  };
}

export const decodeBattle = (address: string, layer: "solana" | "er", data: Buffer) =>
  toBattle(address, layer, baseProgram.coder.accounts.decode("battle", data));

/** Reads the battle from wherever it lives right now: Solana, or the Ephemeral Rollup while delegated. */
export async function fetchBattle(address: string): Promise<BattleView | null> {
  const pk = new PublicKey(address);
  const info = await base.getAccountInfo(pk, "confirmed");
  if (!info) return null;
  if (info.owner.equals(PROGRAM_ID)) return decodeBattle(address, "solana", info.data);
  if (info.owner.equals(DELEGATION_PROGRAM)) {
    const eri = await er.getAccountInfo(pk, "confirmed");
    if (eri && eri.owner.equals(PROGRAM_ID)) return decodeBattle(address, "er", eri.data);
    // Just delegated: the ER clones it on first touch. Show the last Solana copy meanwhile.
    return decodeBattle(address, "er", info.data);
  }
  return null;
}

export async function fetchPack(address: string): Promise<PackView> {
  const p = await (baseProgram.account as any).pack.fetch(new PublicKey(address));
  return {
    address,
    name: name24(p.name as number[]),
    priceLamports: num(p.priceLamports as BN),
    totalWeight: p.totalWeight as number,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (p.items as any[]).slice(0, p.itemCount as number).map((i) => ({
      asset: i.asset,
      rarity: i.rarity,
      weight: i.weight,
      qtyNano: num(i.qtyNano),
    })),
  };
}

const BATTLE_DISC = bs58.encode(Uint8Array.from(idl.accounts.find((a) => a.name === "Battle")!.discriminator));
const STATUS_OFFSET = 95;

/** Battles waiting for players (on Solana) and battles being played (on the ER). */
/** Battles in one state, straight from Solana (or the rollup while they're being played). Throws if it can't ask. */
export async function battlesIn(where: "open" | "live" | "done"): Promise<BattleView[]> {
  const filters = [
    { memcmp: { offset: 0, bytes: BATTLE_DISC } },
    ...(where === "live" ? [] : [{ memcmp: { offset: STATUS_OFFSET, bytes: bs58.encode([where === "open" ? STATUS.OPEN : STATUS.PAID]) } }]),
  ];
  const rows = await (where === "live" ? er : base).getProgramAccounts(PROGRAM_ID, { filters });
  return rows.flatMap((a) => {
    try {
      return [decodeBattle(a.pubkey.toBase58(), where === "live" ? "er" : "solana", a.account.data)];
    } catch {
      return [];
    }
  });
}

export async function listBattles(): Promise<{ open: BattleView[]; live: BattleView[]; done: BattleView[]; settled: number }> {
  const filters = (status?: number) => [
    { memcmp: { offset: 0, bytes: BATTLE_DISC } },
    ...(status === undefined ? [] : [{ memcmp: { offset: STATUS_OFFSET, bytes: bs58.encode([status]) } }]),
  ];
  const [open, paid, live] = await Promise.all([
    base.getProgramAccounts(PROGRAM_ID, { filters: filters(STATUS.OPEN) }).catch(() => []),
    base.getProgramAccounts(PROGRAM_ID, { filters: filters(STATUS.PAID) }).catch(() => []),
    er.getProgramAccounts(PROGRAM_ID, { filters: filters() }).catch(() => []),
  ]);
  const dec = (layer: "solana" | "er") => (a: { pubkey: PublicKey; account: { data: Buffer } }) => {
    try {
      return decodeBattle(a.pubkey.toBase58(), layer, a.account.data);
    } catch {
      return null;
    }
  };
  const byNew = (x: BattleView, y: BattleView) => y.createdAt - x.createdAt;
  const now = chainNow();
  return {
    open: open.map(dec("solana")).filter((b): b is BattleView => !!b).sort(byNew),
    live: live
      .map(dec("er"))
      .filter((b): b is BattleView => !!b && b.status >= STATUS.FULL && b.status <= STATUS.DONE && now - b.lastProgressAt < 600)
      .sort(byNew),
    done: paid.map(dec("solana")).filter((b): b is BattleView => !!b).sort(byNew),
    settled: paid.length,
  };
}

// ───────────────────────── oracle prices (read on the ER) ─────────────────────────
export type Quote = { raw: number; publishTime: number };

function decodePrice(data: Buffer): Quote | null {
  if (data.length < 8 + 32 + 2 + 32 + 8) return null;
  let o = 8 + 32;
  o += data[o] === 0 ? 2 : 1; // VerificationLevel: Partial{u8} | Full
  o += 32; // feed id
  const raw = Number(data.readBigInt64LE(o));
  const publishTime = Number(data.readBigInt64LE(o + 8 + 8 + 4));
  return { raw, publishTime };
}

export async function fetchQuotes(assets: number[]): Promise<Record<number, Quote>> {
  const uniq = [...new Set(assets)];
  const infos = await er.getMultipleAccountsInfo(uniq.map((a) => new PublicKey(ASSETS[a].feed)), "confirmed");
  const out: Record<number, Quote> = {};
  infos.forEach((info, i) => {
    const q = info ? decodePrice(info.data as Buffer) : null;
    if (q && q.raw > 0) out[uniq[i]] = q;
  });
  return out;
}

// ───────────────────────── actions ─────────────────────────
const pda = (seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
export const vaultOf = (battle: PublicKey) => pda([Buffer.from("vault"), battle.toBuffer()]);

export type Sent = { sig: string; layer: "solana" | "er" };

async function sendEr(tx: Transaction, byWallet = false): Promise<string> {
  tx.feePayer = byWallet ? owner!.publicKey : me.publicKey;
  tx.recentBlockhash = (await er.getLatestBlockhash()).blockhash;
  if (!byWallet) tx.sign(me);
  const signed = byWallet ? await owner!.sign(tx) : tx;
  const sig = await er.sendRawTransaction(signed.serialize(), { skipPreflight: true });
  const res = await er.confirmTransaction(sig, "confirmed");
  if (res.value.err) throw new Error(`ER transaction failed: ${JSON.stringify(res.value.err)}`);
  return sig;
}

export async function createBattle(opts: {
  pack: string;
  seats: number;
  rounds: number;
  crazy: boolean;
  teams: boolean;
  bots: number;
}): Promise<{ battle: string; sent: Sent[] }> {
  const seed = new BN(Date.now());
  const who = player();
  const battle = pda([Buffer.from("battle"), who.toBuffer(), seed.toArrayLike(Buffer, "le", 8)]);
  const vault = vaultOf(battle);
  const ixs = [
    await baseProgram.methods
      .createBattle(seed, opts.seats, opts.rounds, opts.crazy ? 1 : 0, opts.teams ? 1 : 0)
      .accountsPartial({ creator: who, pack: new PublicKey(opts.pack), battle, vault })
      .instruction(),
    ...(await sessionIxs(battle, 0)),
  ];
  // Bots take the last seats, so humans can join seats 1, 2, …
  for (let i = 0; i < opts.bots; i++) {
    ixs.push(
      await baseProgram.methods
        .addBot(opts.seats - 1 - i)
        .accountsPartial({ player: who, battle, vault })
        .instruction(),
    );
  }
  // A full table goes straight into the rollup in the same transaction.
  if (opts.bots === opts.seats - 1) ixs.push(await delegateIx(battle, who, seed, who));
  const sig = await sendAsPlayer(ixs);
  return { battle: battle.toBase58(), sent: [{ sig, layer: "solana" }] };
}

const delegateIx = (battle: PublicKey, creator: PublicKey, seed: BN, payer = me.publicKey) =>
  baseProgram.methods
    .delegateBattle(creator, seed)
    .accountsPartial({ payer, battle })
    .remainingAccounts([{ pubkey: ER_VALIDATOR, isSigner: false, isWritable: false }])
    .instruction();

export async function joinBattle(b: BattleView, seat: number): Promise<Sent> {
  const battle = new PublicKey(b.address);
  const ix = await baseProgram.methods
    .joinBattle(seat)
    .accountsPartial({ player: player(), battle, vault: vaultOf(battle) })
    .instruction();
  const sig = await sendAsPlayer([ix, ...(await sessionIxs(battle, seat))]);
  return { sig, layer: "solana" };
}

/** The creator can stop waiting and give every empty seat to a bot. One approval with a wallet. */
export async function fillWithBots(b: BattleView): Promise<Sent> {
  const battle = new PublicKey(b.address);
  const ixs = await Promise.all(
    b.seats
      .slice(0, b.seatCount)
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s === PublicKey.default.toBase58())
      .map(({ i }) => baseProgram.methods.addBot(i).accountsPartial({ player: player(), battle, vault: vaultOf(battle) }).instruction()),
  );
  return { sig: await sendAsPlayer(ixs), layer: "solana" };
}

export async function cancelOrRefund(b: BattleView): Promise<Sent> {
  const battle = new PublicKey(b.address);
  // Only the creator can cancel an open table early; a voided one refunds for anyone.
  const byWallet = b.status === STATUS.OPEN && b.creator === owner?.publicKey.toBase58();
  const ix = await baseProgram.methods
    .cancelBattle()
    .accountsPartial({ caller: byWallet ? owner!.publicKey : me.publicKey, battle, vault: vaultOf(battle), creator: new PublicKey(b.creator) })
    .remainingAccounts(seatMetas(b))
    .instruction();
  const sig = byWallet ? await sendAsPlayer([ix]) : await baseProgram.provider.sendAndConfirm!(new Transaction().add(ix));
  return { sig, layer: "solana" };
}
export const canFill = (b: BattleView) => b.status === STATUS.OPEN && b.creator === player().toBase58();
export const canCancel = (b: BattleView) => b.status === STATUS.OPEN && isMine(b.creator);

const seatMetas = (b: BattleView): AccountMeta[] =>
  b.seats.slice(0, b.seatCount).map((s) => ({ pubkey: new PublicKey(s), isSigner: false, isWritable: true }));

const feedMetas = (b: BattleView): AccountMeta[] =>
  [...new Set(b.items.map((i) => ASSETS[i.asset].feed))].map((f) => ({
    pubkey: new PublicKey(f),
    isSigner: false,
    isWritable: false,
  }));

export type Step =
  | "delegate"
  | "request_round"
  | "open_market"
  | "ring_bell"
  | "settle"
  | "payout"
  | "refund"
  | "abandon";

/** What the battle needs next, if anything is due now. Any visitor's browser may run it. */
export function nextStep(b: BattleView, nowSec: number): Step | null {
  const S = STATUS;
  if (b.layer === "solana") {
    if (b.status === S.FULL) return "delegate";
    if (b.status === S.DONE) return "payout";
    if (b.status === S.VOID) return "refund";
    return null;
  }
  if (b.status === S.DONE || b.status === S.VOID) return "settle";
  const stalled = nowSec >= b.lastProgressAt + 180;
  if ((b.status === S.FULL || b.status === S.PULLING) && b.round < b.rounds) {
    if (nowSec < b.nextAt) return null;
    if (b.vrfPending !== 0 && nowSec < b.vrfRequestedAt + 8) return stalled ? "abandon" : null;
    return "request_round";
  }
  if (b.status === S.PULLED && nowSec >= b.nextAt) return "open_market";
  if (b.status === S.MARKET && nowSec >= b.bellAt) return "ring_bell";
  return stalled ? "abandon" : null;
}

export async function runStep(step: Step, b: BattleView): Promise<Sent> {
  const battle = new PublicKey(b.address);
  switch (step) {
    case "delegate": {
      const ix = await delegateIx(battle, new PublicKey(b.creator), new BN(b.seed));
      const sig = await baseProgram.provider.sendAndConfirm!(new Transaction().add(ix));
      return { sig, layer: "solana" };
    }
    case "request_round": {
      const tx = await erProgram.methods
        .requestRound(Math.floor(Math.random() * 256))
        .accountsPartial({ payer: me.publicKey, battle, oracleQueue: EPHEMERAL_VRF_QUEUE })
        .transaction();
      return { sig: await sendEr(tx), layer: "er" };
    }
    case "open_market":
    case "ring_bell": {
      const m = step === "open_market" ? erProgram.methods.openMarket() : erProgram.methods.ringBell();
      const tx = await m.accountsPartial({ caller: me.publicKey, battle }).remainingAccounts(feedMetas(b)).transaction();
      return { sig: await sendEr(tx), layer: "er" };
    }
    case "abandon": {
      const tx = await erProgram.methods.abandon().accountsPartial({ caller: me.publicKey, battle }).transaction();
      return { sig: await sendEr(tx), layer: "er" };
    }
    case "settle": {
      const tx = await erProgram.methods.settle().accountsPartial({ payer: me.publicKey, battle }).transaction();
      return { sig: await sendEr(tx), layer: "er" };
    }
    case "payout": {
      const sig = await baseProgram.methods
        .payout()
        .accountsPartial({ caller: me.publicKey, battle, vault: vaultOf(battle), creator: new PublicKey(b.creator) })
        .remainingAccounts(seatMetas(b))
        .rpc();
      return { sig, layer: "solana" };
    }
    case "refund":
      return cancelOrRefund(b);
  }
}

/** The player's move: slam one card and call its price up (1) or down (2). */
export async function slam(b: BattleView, seat: number, card: number, dir: number): Promise<Sent> {
  const feed = new PublicKey(ASSETS[b.items[b.pulls[seat][card]].asset].feed);
  // The browser key signs whenever it owns the seat or holds its session, so there is no pop-up.
  const guest = me.publicKey.toBase58();
  const byWallet = !!owner && b.seats[seat] !== guest && b.sessions[seat] !== guest;
  const tx = await erProgram.methods
    .slam(seat, card, dir)
    .accountsPartial({ caller: byWallet ? owner!.publicKey : me.publicKey, battle: new PublicKey(b.address) })
    .remainingAccounts([{ pubkey: feed, isSigner: false, isWritable: false }])
    .transaction();
  return { sig: await sendEr(tx, byWallet), layer: "er" };
}

export type Cheat = "twice" | "rival" | "bell";
export type CheatResult = { blocked: boolean; text: string; sig?: string };

/** Sends a transaction that breaks the rules, signed by this browser's key, and reports what the program said. */
export async function tryCheat(kind: Cheat, b: BattleView, seat: number): Promise<CheatResult> {
  const battle = new PublicKey(b.address);
  const accounts = { caller: me.publicKey, battle };
  let tx: Transaction;
  if (kind === "bell") {
    tx = await erProgram.methods.ringBell().accountsPartial(accounts).remainingAccounts(feedMetas(b)).transaction();
  } else {
    const target = kind === "twice" ? seat : (seat + 1) % b.seatCount;
    const card = kind === "twice" ? (b.slams[seat].card + 1) % b.rounds : 0;
    const feed = new PublicKey(ASSETS[b.items[b.pulls[target][card]].asset].feed);
    tx = await erProgram.methods
      .slam(target, card, 1)
      .accountsPartial(accounts)
      .remainingAccounts([{ pubkey: feed, isSigner: false, isWritable: false }])
      .transaction();
  }
  tx.feePayer = me.publicKey;
  tx.recentBlockhash = (await er.getLatestBlockhash()).blockhash;
  tx.sign(me);
  const sig = await er.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  const { value } = await er.confirmTransaction(sig, "confirmed");
  if (!value.err) return { blocked: false, sig, text: "The bell was due by then, so it was allowed to ring." };
  const code = (value.err as { InstructionError?: [number, { Custom?: number }] }).InstructionError?.[1]?.Custom;
  const known = (idl.errors as { code: number; name: string; msg?: string }[]).find((e) => e.code === code);
  if (known?.name === "WrongStage") return { blocked: true, sig, text: "The slam window had already closed." };
  return { blocked: true, sig, text: known?.msg ? `The program said: "${known.msg}".` : "The program refused it." };
}

export async function react(b: BattleView, emoji: number): Promise<Sent> {
  const tx = await erProgram.methods
    .react(emoji)
    .accountsPartial({ who: me.publicKey, battle: new PublicKey(b.address) })
    .transaction();
  return { sig: await sendEr(tx), layer: "er" };
}

/** Live updates from the ER over websocket (sub-second), with the decoder applied. */
export function watchEr(address: string, cb: (b: BattleView) => void): () => void {
  const id = er.onAccountChange(
    new PublicKey(address),
    (info) => {
      if (!info.owner.equals(PROGRAM_ID)) return;
      try {
        cb(decodeBattle(address, "er", info.data as Buffer));
      } catch {
        /* ignore */
      }
    },
    { commitment: "confirmed" },
  );
  return () => {
    er.removeAccountChangeListener(id).catch(() => {});
  };
}
