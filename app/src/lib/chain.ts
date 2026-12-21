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
import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";
import idl from "../idl/menko.json";
import { ASSETS } from "./assets";

export const PROGRAM_ID = new PublicKey(idl.address);
export const DELEGATION_PROGRAM = new PublicKey("DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh");
const PERMISSION_PROGRAM = new PublicKey("ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1");
const MAGIC_PROGRAM = new PublicKey("Magic11111111111111111111111111111111111111");
const EPHEMERAL_VAULT = new PublicKey("MagicVau1t999999999999999999999999999999999");
const EPHEMERAL_VRF_QUEUE = new PublicKey("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");

export const BASE_RPC = import.meta.env.VITE_BASE_RPC ?? "https://rpc.magicblock.app/devnet";
export const ER_RPC = import.meta.env.VITE_ER_RPC ?? "https://devnet-eu.magicblock.app";
export const ER_VALIDATOR = new PublicKey(import.meta.env.VITE_ER_VALIDATOR ?? "MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e");

/** MagicBlock's Private Ephemeral Rollup: sealed battles are played here. */
export const PRIVATE_RPC = import.meta.env.VITE_PRIVATE_RPC ?? "https://devnet-tee.magicblock.app";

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

/** Where something happened: Solana, the open rollup or the private one. */
export type Layer = "solana" | "er" | "private";
const cluster = (layer: Layer) =>
  layer === "solana" ? "devnet" : `custom&customUrl=${encodeURIComponent(layer === "er" ? ER_RPC : PRIVATE_RPC)}`;
export const explorerTx = (sig: string, layer: Layer) => `https://explorer.solana.com/tx/${sig}?cluster=${cluster(layer)}`;
export const explorerAccount = (a: string, layer: Layer = "solana") => `https://explorer.solana.com/address/${a}?cluster=${cluster(layer)}`;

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

// ───────────────────────── private rollup ─────────────────────────
// It only takes transactions from someone who has signed in: the browser key signs a one-line
// challenge and gets a pass for it. No pop-up, and the wallet isn't involved.
const PASS_KEY = `menko.pass.${me.publicKey.toBase58()}`;
let pass: Promise<string> | null = null;
async function getPass(): Promise<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(PASS_KEY) ?? "null") as { token: string; until: number } | null;
    if (saved && saved.until > Date.now() + 3_600_000) return saved.token;
  } catch {
    /* ask for a new one */
  }
  const pubkey = me.publicKey.toBase58();
  const signal = AbortSignal.timeout(9000);
  const { challenge } = await (await fetch(`${PRIVATE_RPC}/auth/challenge?pubkey=${pubkey}`, { signal })).json();
  const signature = bs58.encode(ed25519.sign(new TextEncoder().encode(challenge), me.secretKey.slice(0, 32)));
  const r = await fetch(`${PRIVATE_RPC}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pubkey, challenge, signature }),
    signal,
  });
  const { token, expiresAt } = await r.json();
  if (!token) throw new Error("The private rollup did not let this browser in");
  const until = !expiresAt ? Date.now() + 86_400_000 : expiresAt > 1e12 ? expiresAt : expiresAt * 1000;
  localStorage.setItem(PASS_KEY, JSON.stringify({ token, until }));
  return token;
}
const ourPass = () => (pass ??= getPass().catch((e) => {
  pass = null;
  throw e;
}));

/** Reading public accounts there needs no pass; sending and listening do. */
const hush = new Connection(PRIVATE_RPC, {
  commitment: "confirmed",
  fetch: async (_url, init) => {
    const r = await fetch(`${PRIVATE_RPC}?token=${await ourPass()}`, init);
    if (r.status === 401 || r.status === 403) {
      pass = null;
      localStorage.removeItem(PASS_KEY);
    }
    return r;
  },
});
const rollupOf = (b: { sealed: boolean }) => (b.sealed ? hush : er);

/** Can we play sealed right now? If the private rollup is down, battles are played in the open. */
async function privateIsUp(): Promise<boolean> {
  const slow = new Promise<boolean>((r) => setTimeout(() => r(false), 9000));
  return Promise.race([slow, hush.getLatestBlockhash().then(() => true, () => false)]);
}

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
  if (!owner) return sendAsGuest(ixs);
  const { blockhash, lastValidBlockHeight } = await base.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: owner.publicKey, blockhash, lastValidBlockHeight }).add(...ixs);
  const signed = await owner.sign(tx);
  return land(signed.serialize(), 60_000);
}

const TIMED_OUT = "Solana timed out";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits for a Solana transaction by asking for its status, so a dropped live connection can't leave us hanging. */
async function landed(sig: string, ms: number, again?: () => void): Promise<string> {
  const until = Date.now() + ms;
  for (let i = 1; Date.now() < until; i++) {
    const st = (await base.getSignatureStatuses([sig]).catch(() => null))?.value[0];
    if (st?.err) throw new Error(`Solana refused it: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return sig;
    if (i % 5 === 0) again?.();
    await wait(500);
  }
  throw new Error(TIMED_OUT);
}

/** Sends a signed transaction, and keeps re-sending the same one until Solana has it. */
async function land(raw: Uint8Array, ms: number): Promise<string> {
  const sig = await base.sendRawTransaction(raw);
  return landed(sig, ms, () => void base.sendRawTransaction(raw, { skipPreflight: true }).catch(() => {}));
}

/**
 * The browser key signs silently, so if Solana drops the transaction we can try once more by ourselves.
 * Every instruction sent this way can only work once (a seat, a table, a payout), so a retry can't pay twice.
 */
async function sendAsGuest(ixs: TransactionInstruction[]): Promise<string> {
  const once = async () => {
    const { blockhash, lastValidBlockHeight } = await base.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: me.publicKey, blockhash, lastValidBlockHeight }).add(...ixs);
    tx.sign(me);
    return { raw: tx.serialize(), sig: bs58.encode(tx.signature!) };
  };
  const first = await once();
  try {
    return await land(first.raw, 25_000);
  } catch (e) {
    if (!/timed? ?out|failed to fetch|aborted/i.test((e as Error).message)) throw e;
  }
  try {
    return await land((await once()).raw, 40_000);
  } catch (e) {
    // The second try also fails if the first one got through after all.
    return landed(first.sig, 1_500).catch(() => {
      throw e;
    });
  }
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
      if (signature) await landed(signature, 40_000);
      return "ok";
    }
  } catch {
    /* try the public faucet */
  }
  try {
    const sig = await base.requestAirdrop(who, LAMPORTS_PER_SOL / 2);
    await landed(sig, 40_000);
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
/** dir: 0 = not slammed yet, 1 = up, 2 = down, 3 = slammed, but sealed until the bell (card is -1). */
export type SlamView = { card: number; dir: number; price: number };
export type BattleView = {
  address: string;
  layer: "solana" | "er";
  /** Slams stay hidden until the bell, on the Private Ephemeral Rollup. */
  sealed: boolean;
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
  const view: BattleView = {
    address,
    layer,
    seed: b.seed.toString(),
    creator: b.creator.toBase58(),
    pack: b.pack.toBase58(),
    entryLamports: num(b.entryLamports),
    mode: b.mode & 1,
    sealed: (b.mode & 2) !== 0,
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
  // A sealed slam says nothing but "done". This browser remembers its own, so its player still sees it.
  const seat = mySeat(view);
  view.slams = view.slams.map((s, i) => (s.dir !== 3 ? s : ((i === seat && recall(address)) || { card: -1, dir: 3, price: 0 })));
  return view;
}

const slamKey = (address: string) => `menko.slam.${address}`;
function recall(address: string): SlamView | null {
  try {
    return JSON.parse(localStorage.getItem(slamKey(address)) ?? "null");
  } catch {
    return null;
  }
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
    const last = decodeBattle(address, "er", info.data);
    const eri = await rollupOf(last).getAccountInfo(pk, "confirmed");
    if (eri && eri.owner.equals(PROGRAM_ID)) return decodeBattle(address, "er", eri.data);
    // Just delegated: the ER clones it on first touch. Show the last Solana copy meanwhile.
    return last;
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

/** Battles in one state, straight from Solana (or the rollup while they're being played). Throws if it can't ask. */
export async function battlesIn(where: "open" | "live" | "private" | "done"): Promise<BattleView[]> {
  const playing = where === "live" || where === "private";
  const filters = [
    { memcmp: { offset: 0, bytes: BATTLE_DISC } },
    ...(playing ? [] : [{ memcmp: { offset: STATUS_OFFSET, bytes: bs58.encode([where === "open" ? STATUS.OPEN : STATUS.PAID]) } }]),
  ];
  const rows = await (where === "live" ? er : where === "private" ? hush : base).getProgramAccounts(PROGRAM_ID, { filters });
  return rows.flatMap((a) => {
    try {
      return [decodeBattle(a.pubkey.toBase58(), playing ? "er" : "solana", a.account.data)];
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
  const [open, paid, live, hidden] = await Promise.all([
    base.getProgramAccounts(PROGRAM_ID, { filters: filters(STATUS.OPEN) }).catch(() => []),
    base.getProgramAccounts(PROGRAM_ID, { filters: filters(STATUS.PAID) }).catch(() => []),
    er.getProgramAccounts(PROGRAM_ID, { filters: filters() }).catch(() => []),
    hush.getProgramAccounts(PROGRAM_ID, { filters: filters() }).catch(() => []),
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
    live: [...live, ...hidden]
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
/** The box that holds a sealed battle's slams, and the lock that keeps everyone out of it. */
const boxOf = (battle: PublicKey) => pda([Buffer.from("sealed"), battle.toBuffer()]);
const lockOf = (box: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("permission:"), box.toBuffer()], PERMISSION_PROGRAM)[0];
const meta = (pubkey: PublicKey, isWritable = false): AccountMeta => ({ pubkey, isSigner: false, isWritable });

/** `shut`: the transaction touched the sealed box, so the private rollup shows it to nobody. */
export type Sent = { sig: string; layer: Layer; shut?: boolean };

/** Sends to the private rollup with this browser's key (or the wallet's) and waits for the outcome. */
async function sendPrivate(tx: Transaction, byWallet = false): Promise<{ sig: string; err: unknown }> {
  tx.feePayer = byWallet ? owner!.publicKey : me.publicKey;
  tx.recentBlockhash = (await hush.getLatestBlockhash()).blockhash;
  if (!byWallet) tx.sign(me);
  const signed = byWallet ? await owner!.sign(tx) : tx;
  const sig = await hush.sendRawTransaction(signed.serialize(), { skipPreflight: true });
  const until = Date.now() + 15_000;
  while (Date.now() < until) {
    const st = (await hush.getSignatureStatuses([sig]).catch(() => null))?.value[0];
    if (st) return { sig, err: st.err };
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("The private rollup timed out");
}
const toRollup = async (b: BattleView, tx: Transaction, shut: boolean, byWallet = false): Promise<Sent> => {
  if (!b.sealed) return { sig: await sendEr(tx, byWallet), layer: "er" };
  const { sig, err } = await sendPrivate(tx, byWallet);
  if (err) throw new Error(`ER transaction failed: ${JSON.stringify(err)}`);
  return { sig, layer: "private", shut };
};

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
  const up = privateIsUp();
  const seed = new BN(Date.now());
  const who = player();
  const battle = pda([Buffer.from("battle"), who.toBuffer(), seed.toArrayLike(Buffer, "le", 8)]);
  const vault = vaultOf(battle);
  const ixs = [
    await baseProgram.methods
      .createBattle(seed, opts.seats, opts.rounds, opts.crazy ? 1 : 0, opts.teams ? 1 : 0)
      .accountsPartial({ creator: who, pack: new PublicKey(opts.pack), battle, vault })
      .instruction(),
  ];
  const sealed = await up;
  if (sealed) ixs.push(await baseProgram.methods.sealBattle().accountsPartial({ creator: who, battle, sealed: boxOf(battle) }).instruction());
  ixs.push(...(await sessionIxs(battle, 0)));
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
  // (If that makes it too big, the battle page does it as its first step.)
  if (opts.bots === opts.seats - 1) {
    const all = [...ixs, await delegateIx(battle, who, seed, sealed, who)];
    if (fits(all, who)) ixs.push(all[all.length - 1]);
  }
  const sig = await sendAsPlayer(ixs);
  return { battle: battle.toBase58(), sent: [{ sig, layer: "solana" }] };
}

function fits(ixs: TransactionInstruction[], feePayer: PublicKey): boolean {
  try {
    const tx = new Transaction({ feePayer, recentBlockhash: PublicKey.default.toBase58() }).add(...ixs);
    return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length <= 1232;
  } catch {
    return false;
  }
}

const delegateIx = (battle: PublicKey, creator: PublicKey, seed: BN, sealed: boolean, payer = me.publicKey) =>
  sealed
    ? baseProgram.methods.delegateSealedBattle(creator, seed).accountsPartial({ payer, battle, sealed: boxOf(battle) }).instruction()
    : baseProgram.methods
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
  const sig = byWallet ? await sendAsPlayer([ix]) : await sendAsGuest([ix]);
  return { sig, layer: "solana" };
}
export const canFill = (b: BattleView) => b.status === STATUS.OPEN && b.creator === player().toBase58();
export const canCancel = (b: BattleView) => b.status === STATUS.OPEN && isMine(b.creator);
/** Nobody came. The program lets anyone close a table after ten minutes; the page waits an hour before offering it. */
export const isStale = (b: BattleView) => b.status === STATUS.OPEN && chainNow() - b.createdAt > 3600;

/**
 * True when `next` is an earlier moment of the battle than `now`. While a battle moves between Solana and
 * the rollup, one of them still has an old copy, and showing it would make the page jump back.
 */
export function isEarlier(next: BattleView, now: BattleView): boolean {
  const S = STATUS;
  const place = (b: BattleView) => (b.layer === "solana") === (b.status === S.DONE || b.status === S.VOID || b.status === S.OPEN);
  const at = (b: BattleView) => [
    b.status === S.VOID ? S.DONE : b.status === S.CANCELLED ? S.PAID : b.status,
    b.joined,
    b.round,
    b.slams.filter((s) => s.dir !== 0).length,
    place(b) ? 1 : 0,
    b.lastProgressAt,
    b.reactionSeq,
  ];
  const [a, z] = [at(next), at(now)];
  const i = a.findIndex((v, k) => v !== z[k]);
  return i >= 0 && a[i] < z[i];
}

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
  const box = boxOf(battle);
  const lock = lockOf(box);
  switch (step) {
    case "delegate": {
      const ix = await delegateIx(battle, new PublicKey(b.creator), new BN(b.seed), b.sealed);
      const sig = await sendAsGuest([ix]);
      return { sig, layer: "solana" };
    }
    case "request_round": {
      const tx = await erProgram.methods
        .requestRound(Math.floor(Math.random() * 256))
        .accountsPartial({ payer: me.publicKey, battle, oracleQueue: EPHEMERAL_VRF_QUEUE })
        .remainingAccounts(b.sealed ? [meta(lock)] : [])
        .preInstructions(
          // The first draw of a sealed battle also locks its box; the program won't deal before that.
          b.sealed && b.round === 0
            ? [
                await erProgram.methods
                  .lockBox()
                  .accountsPartial({ payer: me.publicKey, sealed: box, permission: lock, ephemeralVault: EPHEMERAL_VAULT, magicProgram: MAGIC_PROGRAM, permissionProgram: PERMISSION_PROGRAM })
                  .instruction(),
              ]
            : [],
        )
        .transaction();
      return toRollup(b, tx, b.round === 0);
    }
    case "open_market":
    case "ring_bell": {
      const m = step === "open_market" ? erProgram.methods.openMarket() : erProgram.methods.ringBell();
      const tx = await m.accountsPartial({ caller: me.publicKey, battle })
        .remainingAccounts([...feedMetas(b), ...(b.sealed && step === "ring_bell" ? [meta(box)] : [])])
        .transaction();
      return toRollup(b, tx, step === "ring_bell");
    }
    case "abandon": {
      const tx = await erProgram.methods.abandon().accountsPartial({ caller: me.publicKey, battle }).transaction();
      return toRollup(b, tx, false);
    }
    case "settle": {
      const tx = await erProgram.methods.settle().accountsPartial({ payer: me.publicKey, battle }).remainingAccounts(b.sealed ? [meta(box, true)] : []).transaction();
      return toRollup(b, tx, true);
    }
    case "payout": {
      const ix = await baseProgram.methods
        .payout()
        .accountsPartial({ caller: me.publicKey, battle, vault: vaultOf(battle), creator: new PublicKey(b.creator) })
        .remainingAccounts(seatMetas(b))
        .instruction();
      return { sig: await sendAsGuest([ix]), layer: "solana" };
    }
    case "refund":
      return cancelOrRefund(b);
  }
}

/** The player's move: slam one card and call its price up (1) or down (2). */
/** `seen`: the live price on the player's screen as they slam. */
export async function slam(b: BattleView, seat: number, card: number, dir: number, seen = 0): Promise<Sent> {
  const feed = new PublicKey(ASSETS[b.items[b.pulls[seat][card]].asset].feed);
  // The browser key signs whenever it owns the seat or holds its session, so there is no pop-up.
  const guest = me.publicKey.toBase58();
  const byWallet = !!owner && b.seats[seat] !== guest && b.sessions[seat] !== guest;
  const caller = byWallet ? owner!.publicKey : me.publicKey;
  const tx = await slamCall(b, seat, card, dir, caller).remainingAccounts([meta(feed)]).transaction();
  if (!b.sealed) return toRollup(b, tx, false, byWallet);
  // Nobody can read the box, this page included, so remember the call here. The price is the live
  // one we see now; the exact one comes out with the bell.
  const asset = b.items[b.pulls[seat][card]].asset;
  const keep = (price: number) => localStorage.setItem(slamKey(b.address), JSON.stringify({ card, dir, price }));
  keep(seen);
  // Without a price on screen yet, ask for one, but don't hold the slam up for it.
  if (!seen) fetchQuotes([asset]).then((q) => recall(b.address) && keep(q[asset]?.raw ?? 0), () => {});
  try {
    return await toRollup(b, tx, true, byWallet);
  } catch (e) {
    localStorage.removeItem(slamKey(b.address));
    throw e;
  }
}

const slamCall = (b: BattleView, seat: number, card: number, dir: number, caller: PublicKey) => {
  const battle = new PublicKey(b.address);
  return b.sealed
    ? erProgram.methods.slamSealed(seat, card, dir).accountsPartial({ caller, battle, sealed: boxOf(battle) })
    : erProgram.methods.slam(seat, card, dir).accountsPartial({ caller, battle });
};

/** Asks the private rollup for the battle and for its box, in one go. Only the battle should come back. */
async function peek(b: BattleView): Promise<CheatResult> {
  const battle = new PublicKey(b.address);
  const [open, box] = await hush.getMultipleAccountsInfo([battle, boxOf(battle)], "confirmed");
  if (!open) throw new Error("no answer");
  return box
    ? { blocked: false, text: "The box could be read." }
    : { blocked: true, text: "The private rollup handed over the table, but not the box with the slams." };
}

export type Cheat = "peek" | "twice" | "rival" | "bell";
export type CheatResult = { blocked: boolean; text: string; sig?: string };
const layerOf = (b: BattleView): Layer => (b.sealed ? "private" : "er");
export { layerOf };

/** Sends a transaction that breaks the rules, signed by this browser's key, and reports what the program said. */
export async function tryCheat(kind: Cheat, b: BattleView, seat: number): Promise<CheatResult> {
  if (kind === "peek") return peek(b);
  const battle = new PublicKey(b.address);
  const accounts = { caller: me.publicKey, battle };
  let tx: Transaction;
  if (kind === "bell") {
    tx = await erProgram.methods.ringBell().accountsPartial(accounts).remainingAccounts([...feedMetas(b), ...(b.sealed ? [meta(boxOf(battle))] : [])]).transaction();
  } else {
    const target = kind === "twice" ? seat : (seat + 1) % b.seatCount;
    const card = kind === "twice" ? (b.slams[seat].card + 1) % b.rounds : 0;
    const feed = new PublicKey(ASSETS[b.items[b.pulls[target][card]].asset].feed);
    tx = await slamCall(b, target, card, 1, me.publicKey).remainingAccounts([meta(feed)]).transaction();
  }
  let sig: string | undefined;
  let value: { err: unknown };
  if (b.sealed) {
    // It touches the box, so there is no public page to link to.
    value = await sendPrivate(tx);
  } else {
    tx.feePayer = me.publicKey;
    tx.recentBlockhash = (await er.getLatestBlockhash()).blockhash;
    tx.sign(me);
    sig = await er.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    value = (await er.confirmTransaction(sig, "confirmed")).value;
  }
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
  return toRollup(b, tx, false);
}

/** Live updates from the rollup over websocket (sub-second), with the decoder applied. */
export function watchEr(address: string, sealed: boolean, cb: (b: BattleView) => void): () => void {
  let stop = () => {};
  let off = false;
  const listen = (c: Connection) => {
    if (off) return;
    const id = c.onAccountChange(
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
    stop = () => void c.removeAccountChangeListener(id).catch(() => {});
  };
  if (sealed) ourPass().then((token) => listen(privateSocket(token)), () => {}); // the page also polls
  else listen(er);
  return () => {
    off = true;
    stop();
  };
}
let socket: { token: string; c: Connection } | null = null;
const privateSocket = (token: string) => {
  if (socket?.token !== token)
    socket = { token, c: new Connection(PRIVATE_RPC, { commitment: "confirmed", wsEndpoint: `${PRIVATE_RPC.replace("https", "wss")}?token=${token}` }) };
  return socket.c;
};
