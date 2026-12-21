// A battle that stopped moving must give every entry back. Finds this key's stalled sealed battles
// on the private rollup, voids them (anyone can, after 3 minutes) and checks the refunds on Solana.
//
// Usage: KEYPAIR=~/wallet.json npx tsx frozen.ts
import { AnchorProvider, Program, Wallet } from "@anchor-lang/core";
import { getAuthToken } from "@magicblock-labs/ephemeral-rollups-sdk";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { createPrivateKey, sign as edSign } from "node:crypto";
import fs from "node:fs";
import os from "node:os";

const idl = JSON.parse(fs.readFileSync(new URL("../idl/menko.json", import.meta.url), "utf8"));
const PER_RPC = "https://devnet-tee.magicblock.app";
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync((process.env.KEYPAIR ?? "~/.config/solana/id.json").replace("~", os.homedir()), "utf8"))));
const key = createPrivateKey({ key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), payer.secretKey.slice(0, 32)]), format: "der", type: "pkcs8" });
const { token } = await getAuthToken(PER_RPC, payer.publicKey, async (m) => new Uint8Array(edSign(null, m, key)));
const base = new Connection(process.env.BASE_RPC ?? "https://api.devnet.solana.com", "confirmed");
const per = new Connection(`${PER_RPC}?token=${token}`, "confirmed");
const on = (c: Connection) => new Program(idl, new AnchorProvider(c, new Wallet(payer), { commitment: "confirmed", skipPreflight: c === per }));
const [b1, p1] = [on(base), on(per)];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pda = (seed: string, k: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from(seed), k.toBuffer()], b1.programId)[0];
const landed = async (sig: string) => {
  for (let i = 0; i < 50; i++) {
    const st = (await per.getSignatureStatuses([sig])).value[0];
    if (st) { if (st.err) throw new Error(JSON.stringify(st.err)); return sig; }
    await sleep(200);
  }
  throw new Error("no status");
};
const send = async (tx: any) => {
  tx.feePayer = payer.publicKey;
  tx.recentBlockhash = (await per.getLatestBlockhash()).blockhash;
  tx.sign(payer);
  return landed(await per.sendRawTransaction(tx.serialize(), { skipPreflight: true }));
};

const rows = (await (p1.account as any).battle.all()).filter((r: any) => r.account.creator.equals(payer.publicKey) && r.account.status < 5 && Date.now() / 1000 - Number(r.account.lastProgressAt) > 180);
console.log(`${rows.length} stalled battle(s)`);
for (const { publicKey: battle, account: b } of rows) {
  const box = pda("sealed", battle);
  console.log(`${battle.toBase58()} stuck in status ${b.status}`);
  await send(await p1.methods.abandon().accountsPartial({ caller: payer.publicKey, battle }).transaction());
  await send(await p1.methods.settle().accountsPartial({ payer: payer.publicKey, battle }).remainingAccounts([{ pubkey: box, isSigner: false, isWritable: true }]).transaction());
  for (let i = 0; i < 60 && !(await base.getAccountInfo(battle))?.owner.equals(b1.programId); i++) await sleep(700);
  const seats: PublicKey[] = b.seats.slice(0, b.seatCount);
  const other = seats.find((s) => !s.equals(payer.publicKey));
  const before = other ? await base.getBalance(other) : 0;
  const sig = await b1.methods.cancelBattle().accountsPartial({ caller: payer.publicKey, battle, vault: pda("vault", battle), creator: b.creator })
    .remainingAccounts(seats.map((pubkey) => ({ pubkey, isSigner: false, isWritable: true }))).rpc();
  const got = other ? (await base.getBalance(other)) - before : 0;
  console.log(`  refunded: the other player got ${got / 1e9} SOL back (entry ${Number(b.entryLamports) / 1e9}) ${sig}`);
}
