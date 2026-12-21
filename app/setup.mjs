// npm run setup: makes a devnet test wallet for running Menko locally and writes app/.env.local.
// Safe to run again: it never replaces a key that's already there.
import { Connection, Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const envPath = fileURLToPath(new URL(".env.local", import.meta.url));
const keyPath = fileURLToPath(new URL("../dev.keypair.json", import.meta.url));
const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const found = env.match(/^FUNDER_SECRET=["']?(\[[\d,\s]+\])/m)?.[1];

const saved = found ?? (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, "utf8").trim() : null);
const key = saved ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved))) : Keypair.generate();
const secret = JSON.stringify([...key.secretKey]);
if (!fs.existsSync(keyPath)) fs.writeFileSync(keyPath, secret, { mode: 0o600 });
if (!found) {
  const gap = env && !env.endsWith("\n") ? "\n" : "";
  fs.writeFileSync(envPath, `${env}${gap}FUNDER_SECRET=${secret}\n`, { mode: 0o600 });
}

const address = key.publicKey.toBase58();
const conn = new Connection(process.env.BASE_RPC ?? "https://api.devnet.solana.com", "confirmed");
const sol = await conn.getBalance(key.publicKey).then((l) => l / LAMPORTS_PER_SOL, () => null);
console.log(`\nTest wallet:  ${address}`);
console.log(`Balance:      ${sol === null ? "couldn't reach devnet" : `${sol} devnet SOL`}`);
console.log(`Saved in:     app/.env.local and dev.keypair.json (both ignored by git)\n`);
if (sol !== null && sol >= 0.2) console.log("Ready. Run: npm run dev\n");
else console.log(`Next: open https://faucet.solana.com, choose Devnet, paste the address above and ask for 1 SOL.\nThen run: npm run dev\n`);
