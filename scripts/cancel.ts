// Opens a table, lets a second player sit, then cancels it: both entries must come back.
import { AnchorProvider, BN, Program, Wallet } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const idl = JSON.parse(fs.readFileSync(path.join(here, "../idl/menko.json"), "utf8"));
const keyPath = (process.env.KEYPAIR ?? "~/.config/solana/id.json").replace("~", os.homedir());
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyPath, "utf8"))));
const rival = Keypair.generate();
const conn = new Connection(process.env.BASE_RPC ?? "https://api.devnet.solana.com", "confirmed");
const program = new Program(idl, new AnchorProvider(conn, new Wallet(payer), { commitment: "confirmed" }));
const pack = new PublicKey("9YSsgyyDf7P9Ls3qRtfeEp46ocQ7bPZG7MSLA3JTUsqg");
const seed = new BN(Date.now());
const pda = (s: Buffer[]) => PublicKey.findProgramAddressSync(s, program.programId)[0];
const battle = pda([Buffer.from("battle"), payer.publicKey.toBuffer(), seed.toArrayLike(Buffer, "le", 8)]);
const vault = pda([Buffer.from("vault"), battle.toBuffer()]);

await program.provider.sendAndConfirm!(
  new Transaction().add(
    await program.methods.createBattle(seed, 3, 3, 0, 0).accountsPartial({ creator: payer.publicKey, pack, battle, vault }).instruction(),
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: rival.publicKey, lamports: 15_000_000 }),
    await program.methods.joinBattle(1).accountsPartial({ player: rival.publicKey, battle, vault }).instruction(),
  ),
  [rival],
);
const before = await conn.getBalance(rival.publicKey, "confirmed");
const b = await (program.account as any).battle.fetch(battle, "confirmed");
const sig = await program.methods
  .cancelBattle()
  .accountsPartial({ caller: payer.publicKey, battle, vault, creator: payer.publicKey })
  .remainingAccounts((b.seats as PublicKey[]).slice(0, 3).map((pubkey) => ({ pubkey, isSigner: false, isWritable: true })))
  .rpc();
const after = await conn.getBalance(rival.publicKey, "confirmed");
if (after - before !== 10_000_000) throw new Error(`refund was ${after - before} lamports, expected 10000000`);
if (await conn.getAccountInfo(vault, "confirmed")) throw new Error("vault still open");
console.log(`cancel: second player refunded 0.01 SOL, vault closed. https://explorer.solana.com/tx/${sig}?cluster=devnet`);
