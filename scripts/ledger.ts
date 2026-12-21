// Lists every Menko battle on devnet with its links, and writes docs/BATTLES.md. Read-only: it sends nothing.
import { BorshCoder } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const idl = JSON.parse(fs.readFileSync(path.join(here, "../idl/menko.json"), "utf8"));
const conn = new Connection(process.env.BASE_RPC ?? "https://api.devnet.solana.com", "confirmed");
const program = new PublicKey(idl.address);
const coder = new BorshCoder(idl);
const disc = bs58.encode(Buffer.from(idl.accounts.find((a: { name: string }) => a.name === "Battle").discriminator));
const NAMES = ["open", "full", "dealing", "dealt", "slam window", "bell rung", "paid", "cancelled, refunded", "voided"];
const tx = (s: string) => `[tx](https://explorer.solana.com/tx/${s}?cluster=devnet)`;
const acct = (a: string) => `[${a.slice(0, 4)}…${a.slice(-4)}](https://explorer.solana.com/address/${a}?cluster=devnet)`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function retry<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      if (i > 5) throw e;
      await wait(800 * (i + 1));
    }
  }
}

const rows = await retry(() => conn.getProgramAccounts(program, { filters: [{ memcmp: { offset: 0, bytes: disc } }] }));
const battles = rows.flatMap((r) => {
  try {
    return [{ address: r.pubkey.toBase58(), b: coder.accounts.decode("Battle", r.account.data) }];
  } catch {
    return []; // an account from an older layout
  }
});
battles.sort((x, y) => Number(y.b.created_at ?? y.b.createdAt) - Number(x.b.created_at ?? x.b.createdAt));

const out: string[] = [];
let i = 0;
for (const { address, b } of battles) {
  // Oldest signature is the creation, newest the payout or refund.
  const sigs = await retry(() => conn.getSignaturesForAddress(new PublicKey(address), { limit: 50 }));
  const ok = sigs.filter((s) => !s.err);
  const first = ok.at(-1)?.signature;
  const last = ok[0]?.signature;
  const seats = b.seat_count ?? b.seatCount;
  const entry = Number(b.entry_lamports ?? b.entryLamports) / 1e9;
  const mode = (b.mode & 2 ? "sealed" : "open") + (b.mode & 1 ? ", Crazy" : "") + (b.teams ? ", 2 v 2" : "");
  const bots = (b.is_bot ?? b.isBot).slice(0, seats).filter(Boolean).length;
  const when = new Date(Number(b.created_at ?? b.createdAt) * 1000).toISOString().slice(0, 16).replace("T", " ");
  out.push(
    `| ${when} | ${acct(address)} | ${mode} | ${seats} (${bots} bot${bots === 1 ? "" : "s"}) | ${Number((entry * seats).toFixed(4))} | ${NAMES[b.status] ?? b.status} | ${first ? tx(first) : ""} | ${last && last !== first ? tx(last) : ""} | ${ok.length} |`,
  );
  if (++i % 10 === 0) console.log(i, "of", battles.length);
  await wait(120);
}
const paid = battles.filter((x) => x.b.status === 6).length;
const sealed = battles.filter((x) => x.b.status === 6 && x.b.mode & 2).length;
const md = `# Every Menko battle on devnet

Written by \`scripts/ledger.ts\` on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC from program [\`${idl.address}\`](https://explorer.solana.com/address/${idl.address}?cluster=devnet). Run it again for a fresh list.

**${battles.length}** battles, **${paid}** paid out (**${sealed}** of them sealed).

- **First tx** created the table, on Solana. **Last tx** paid the pot out of the vault, or refunded every entry.
- What happened in between (VRF draws, slams, the bell) ran on MagicBlock's rollups. Sealed battles ran on the private one, which shows those transactions to nobody. Open the battle account to see where it is now.
- **Solana txs** counts the successful transactions on Solana that touched the battle account.

| Created (UTC) | Battle | Kind | Seats | Pot (SOL) | Ended | First tx | Last tx | Solana txs |
|---|---|---|---|---|---|---|---|---|
${out.join("\n")}
`;
fs.writeFileSync(path.join(here, "../docs/BATTLES.md"), md);
console.log(`wrote docs/BATTLES.md: ${battles.length} battles, ${paid} paid, ${sealed} sealed`);
