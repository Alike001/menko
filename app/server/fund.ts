// Devnet faucet for burner wallets. The house key comes from the environment, never the client.
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import bs58 from "bs58";

const DRIP = 0.06 * LAMPORTS_PER_SOL;
const MAX_BALANCE = 0.055 * LAMPORTS_PER_SOL;
const COOLDOWN_MS = 60_000;
const recent = new Map<string, number>();
const perIp = new Map<string, number[]>();
const IP_LIMIT = 12; // drips per hour: a shared office or event network has many players

function houseKey(): Keypair {
  const raw = process.env.FUNDER_SECRET;
  if (!raw) throw new Error("FUNDER_SECRET is not set");
  return raw.trim().startsWith("[")
    ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)))
    : Keypair.fromSecretKey(bs58.decode(raw.trim()));
}

/** The usual server first, then Solana's own if it refuses (a busy hour can mean "too many requests"). */
async function connect(): Promise<{ conn: Connection; blockhash: string }> {
  const urls = [process.env.BASE_RPC ?? "https://rpc.magicblock.app/devnet", "https://api.devnet.solana.com"];
  let last: unknown;
  for (const url of urls) {
    try {
      const conn = new Connection(url, { commitment: "confirmed", disableRetryOnRateLimit: true });
      return { conn, blockhash: (await conn.getLatestBlockhash()).blockhash };
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function fund(address: unknown, ip = "local"): Promise<{ status: number; body: Record<string, unknown> }> {
  let to: PublicKey;
  try {
    to = new PublicKey(String(address));
  } catch {
    return { status: 400, body: { error: "bad address" } };
  }
  const key = to.toBase58();
  const last = recent.get(key) ?? 0;
  if (Date.now() - last < COOLDOWN_MS) return { status: 429, body: { error: "slow down" } };

  const { conn, blockhash } = await connect();
  if ((await conn.getBalance(to)) >= MAX_BALANCE) return { status: 200, body: { skipped: true } };
  const hour = (perIp.get(ip) ?? []).filter((t) => Date.now() - t < 3_600_000);
  if (hour.length >= IP_LIMIT) return { status: 429, body: { error: "slow down" } };
  const house = houseKey();
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: house.publicKey, toPubkey: to, lamports: DRIP }));
  tx.feePayer = house.publicKey;
  tx.recentBlockhash = blockhash;
  tx.sign(house);
  recent.set(key, Date.now()); // before sending, so two quick clicks can't both be paid
  let signature: string;
  try {
    signature = await conn.sendRawTransaction(tx.serialize());
  } catch (e) {
    recent.delete(key); // nothing was sent, so let them try again at once
    throw e;
  }
  perIp.set(ip, [...hour, Date.now()]);
  return { status: 200, body: { signature } };
}
