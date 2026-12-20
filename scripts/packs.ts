// Publishes Menko's house packs on devnet (idempotent). Usage: KEYPAIR=… npx tsx packs.ts
import { AnchorProvider, BN, Program, Wallet } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const idl = JSON.parse(fs.readFileSync(path.join(here, "../idl/menko.json"), "utf8"));
const keyPath = (process.env.KEYPAIR ?? "~/.config/solana/id.json").replace("~", os.homedir());
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyPath, "utf8"))));
const conn = new Connection(process.env.BASE_RPC ?? "https://api.devnet.solana.com", "confirmed");
const program = new Program(idl, new AnchorProvider(conn, new Wallet(payer), { commitment: "confirmed" }));

// asset index: SOL0 BTC1 ETH2 JUP3 BONK4 WIF5 PENGU6 HYPE7 TRUMP8 JTO9 RAY10 PYTH11 POPCAT12
const q = (n: number) => new BN(BigInt(Math.round(n * 1e6)) * 1000n + "");
const PACKS = [
  {
    name: "Meme Pack",
    items: [
      { asset: 4, rarity: 0, weight: 40, qtyNano: q(2_500_000) },
      { asset: 5, rarity: 0, weight: 30, qtyNano: q(50) },
      { asset: 6, rarity: 1, weight: 15, qtyNano: q(3000) },
      { asset: 12, rarity: 1, weight: 10, qtyNano: q(600) },
      { asset: 8, rarity: 2, weight: 4, qtyNano: q(30) },
      { asset: 7, rarity: 3, weight: 1, qtyNano: q(1) },
    ],
  },
  {
    name: "Blue Chips",
    items: [
      { asset: 0, rarity: 0, weight: 40, qtyNano: q(0.2) },
      { asset: 2, rarity: 0, weight: 30, qtyNano: q(0.008) },
      { asset: 1, rarity: 1, weight: 18, qtyNano: q(0.0003) },
      { asset: 7, rarity: 2, weight: 10, qtyNano: q(0.3) },
      { asset: 1, rarity: 3, weight: 2, qtyNano: q(0.01) },
    ],
  },
];

for (const p of PACKS) {
  const name = Buffer.alloc(24);
  name.write(p.name);
  const ver = Buffer.alloc(2);
  ver.writeUInt16LE(1);
  const [pack] = PublicKey.findProgramAddressSync(
    [Buffer.from("pack"), payer.publicKey.toBuffer(), name, ver],
    program.programId,
  );
  if (await conn.getAccountInfo(pack)) {
    console.log(`${p.name}: ${pack.toBase58()} (exists)`);
    continue;
  }
  await program.methods
    .createPack([...name], 1, new BN(10_000_000), p.items)
    .accountsPartial({ authority: payer.publicKey, pack })
    .rpc();
  console.log(`${p.name}: ${pack.toBase58()} (created)`);
}
