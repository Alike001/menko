// One full Menko battle on devnet, end to end, with explorer links for every step.
//
//   Solana:  create battle -> a second player joins -> add bot -> delegate to the Ephemeral Rollup
//   ER:      3 rounds of VRF pulls -> open the slam window -> players slam -> bell (oracle prices) -> settle
//   Solana:  wait for the commit -> pay the winner from the vault
//
// Along the way it tries to cheat, and fails if any cheat is accepted.
//
// Usage: KEYPAIR=~/wallet.json npx tsx e2e.ts [as|eu|us]
import { AnchorProvider, BN, Program, Wallet } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const idl = JSON.parse(fs.readFileSync(path.join(here, "../target/idl/menko.json"), "utf8"));

const BASE_RPC = process.env.BASE_RPC ?? "https://api.devnet.solana.com";
const REGION = (process.argv[2] ?? "as") as "as" | "eu" | "us";
const ER = {
  as: { rpc: "https://devnet-as.magicblock.app", validator: "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57" },
  eu: { rpc: "https://devnet-eu.magicblock.app", validator: "MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e" },
  us: { rpc: "https://devnet-us.magicblock.app", validator: "MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd" },
}[REGION];
const EPHEMERAL_VRF_QUEUE = new PublicKey("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");

// Asset index (programs/menko/src/oracle.rs) -> oracle feed account.
const FEEDS: Record<number, string> = {
  0: "ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu", // SOL
  1: "71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr", // BTC
  2: "5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG", // ETH
  3: "G2kZYbT2e2qig54RH8FY6G5ihq1QsxTZsNVuAZMV7AW2", // JUP
  4: "4WWpu2fva3uZjmZS95fezYFfoydmYi3PU7ApnqG9cYss", // BONK
};
const SYMBOL = ["SOL", "BTC", "ETH", "JUP", "BONK"];

const NANO = 1_000_000_000n;
const ITEMS = [
  { asset: 0, rarity: 0, weight: 45, qtyNano: new BN((NANO / 4n).toString()) }, // 0.25 SOL
  { asset: 3, rarity: 0, weight: 30, qtyNano: new BN((60n * NANO).toString()) }, // 60 JUP
  { asset: 4, rarity: 1, weight: 15, qtyNano: new BN((5_000_000n * NANO).toString()) }, // 5M BONK
  { asset: 2, rarity: 2, weight: 8, qtyNano: new BN((NANO / 40n).toString()) }, // 0.025 ETH
  { asset: 1, rarity: 3, weight: 2, qtyNano: new BN((NANO / 500n).toString()) }, // 0.002 BTC
];

const keyPath = (process.env.KEYPAIR ?? "~/.config/solana/id.json").replace("~", os.homedir());
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyPath, "utf8"))));
const rival = Keypair.generate(); // second human player, funded for this run
const session = Keypair.generate(); // player 2's session key: never funded, can only slam
const wallet = new Wallet(payer);
const base = new Connection(BASE_RPC, "confirmed");
const er = new Connection(ER.rpc, { commitment: "confirmed", wsEndpoint: ER.rpc.replace("https", "wss") });
const baseProgram = new Program(idl, new AnchorProvider(base, wallet, { commitment: "confirmed" }));
const erProgram = new Program(idl, new AnchorProvider(er, wallet, { commitment: "confirmed", skipPreflight: true }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const proof: { step: string; layer: string; link: string }[] = [];
function log(step: string, layer: "Solana" | "ER", sig: string) {
  const link =
    layer === "Solana"
      ? `https://explorer.solana.com/tx/${sig}?cluster=devnet`
      : `https://explorer.solana.com/tx/${sig}?cluster=custom&customUrl=${encodeURIComponent(ER.rpc)}`;
  proof.push({ step, layer, link });
  console.log(`  ✓ ${step.padEnd(28)} ${layer.padEnd(6)} ${link}`);
}

/** Runs an instruction that must be rejected with the given program error. */
async function mustFail(what: string, code: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (e) {
    const text = `${e} ${JSON.stringify((e as any).logs ?? "")}`;
    const n = (idl.errors as { code: number; name: string }[]).find((x) => x.name === code)!.code;
    if (!text.includes(code) && !text.includes(String(n)) && !text.includes(`0x${n.toString(16)}`)) {
      throw new Error(`"${what}" failed for the wrong reason: ${text.slice(0, 400)}`);
    }
    blocked.push(`${what} -> ${code}`);
    console.log(`  ✗ blocked: ${what} (${code})`);
    return;
  }
  throw new Error(`CHEAT ACCEPTED: ${what}`);
}
const blocked: string[] = [];

async function sendEr(step: string, tx: Transaction, signer = payer) {
  tx.feePayer = signer.publicKey;
  tx.recentBlockhash = (await er.getLatestBlockhash()).blockhash;
  tx.sign(signer);
  const sig = await er.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  await er.confirmTransaction(sig, "confirmed");
  const st = await er.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
  if (st?.meta?.err) {
    throw new Error(`${step} failed on the ER: ${JSON.stringify(st.meta.err)}\n${st.meta.logMessages?.join("\n")}`);
  }
  log(step, "ER", sig);
  return sig;
}

const fetchBattle = (p: Program, battle: PublicKey) => (p.account as any).battle.fetch(battle, "confirmed");

async function main() {
  console.log(`Menko e2e on devnet, ER ${REGION} (${ER.rpc})\nplayer ${payer.publicKey.toBase58()}\n`);
  const programId = baseProgram.programId;

  // 1. Pack (reused across runs: same authority, name and version)
  const name = Buffer.alloc(24);
  name.write("Market Mix");
  const version = 1;
  const verLe = Buffer.alloc(2);
  verLe.writeUInt16LE(version);
  const [pack] = PublicKey.findProgramAddressSync([Buffer.from("pack"), payer.publicKey.toBuffer(), name, verLe], programId);
  if (!(await base.getAccountInfo(pack))) {
    const sig = await baseProgram.methods
      .createPack([...name], version, new BN(10_000_000), ITEMS)
      .accountsPartial({ authority: payer.publicKey, pack })
      .rpc();
    log("create_pack", "Solana", sig);
  } else console.log(`  · pack ${pack.toBase58()} already exists`);

  // 2. Battle: 3 seats, 3 rounds, normal mode; seat 1 is a second human, seat 2 an open bot.
  const seed = new BN(Date.now());
  const [battle] = PublicKey.findProgramAddressSync(
    [Buffer.from("battle"), payer.publicKey.toBuffer(), seed.toArrayLike(Buffer, "le", 8)],
    programId,
  );
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), battle.toBuffer()], programId);
  let sig = await baseProgram.methods
    .createBattle(seed, 3, 3, 0, 0)
    .accountsPartial({ creator: payer.publicKey, pack, battle, vault })
    .rpc();
  log("create_battle", "Solana", sig);
  await mustFail("delegate before the table is full", "WrongStage", () =>
    baseProgram.methods.delegateBattle(payer.publicKey, seed).accountsPartial({ payer: payer.publicKey, battle })
      .remainingAccounts([{ pubkey: new PublicKey(ER.validator), isSigner: false, isWritable: false }]).rpc());
  sig = await baseProgram.provider.sendAndConfirm!(new Transaction().add(
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: rival.publicKey, lamports: 15_000_000 }),
    await baseProgram.methods.joinBattle(1).accountsPartial({ player: rival.publicKey, battle, vault }).instruction(),
    await baseProgram.methods.setSession(1, session.publicKey).accountsPartial({ owner: rival.publicKey, battle }).instruction(),
  ), [rival]);
  log("join_battle + set_session (player 2)", "Solana", sig);
  await mustFail("give someone else's seat to your own session key", "NotSeatOwner", () =>
    baseProgram.methods.setSession(1, payer.publicKey).accountsPartial({ owner: payer.publicKey, battle }).rpc());
  sig = await baseProgram.methods.addBot(2).accountsPartial({ player: payer.publicKey, battle, vault }).rpc();
  log("add_bot (battle full)", "Solana", sig);

  await mustFail("hand the battle to an unknown validator", "UnknownValidator", () =>
    baseProgram.methods.delegateBattle(payer.publicKey, seed).accountsPartial({ payer: payer.publicKey, battle })
      .remainingAccounts([{ pubkey: rival.publicKey, isSigner: false, isWritable: false }]).rpc());
  await mustFail("pay out before the battle is played", "WrongStage", () =>
    baseProgram.methods.payout().accountsPartial({ caller: payer.publicKey, battle, vault, creator: payer.publicKey }).rpc());

  // 3. Delegate to the chosen ER validator.
  sig = await baseProgram.methods
    .delegateBattle(payer.publicKey, seed)
    .accountsPartial({ payer: payer.publicKey, battle })
    .remainingAccounts([{ pubkey: new PublicKey(ER.validator), isSigner: false, isWritable: false }])
    .rpc();
  log("delegate_battle", "Solana", sig);

  // Wait until the ER sees it.
  for (let i = 0; i < 60; i++) {
    const acc = await er.getAccountInfo(battle).catch(() => null);
    if (acc && acc.owner.equals(programId)) break;
    await sleep(500);
  }

  // 4. Three VRF rounds inside the ER.
  let b = await fetchBattle(erProgram, battle);
  const rounds = b.rounds as number;
  for (let r = 0; r < rounds; r++) {
    // Respect the reveal pause between rounds.
    const wait = Number(b.nextAt) * 1000 - Date.now();
    if (wait > 0) await sleep(wait + 300);
    const tx = await erProgram.methods
      .requestRound(Math.floor(Math.random() * 255))
      .accountsPartial({ payer: payer.publicKey, battle, oracleQueue: EPHEMERAL_VRF_QUEUE })
      .transaction();
    const t0 = Date.now();
    await sendEr(`request_round ${r + 1}`, tx);
    for (let i = 0; i < 80; i++) {
      b = await fetchBattle(erProgram, battle);
      if ((b.round as number) > r) break;
      await sleep(250);
    }
    if ((b.round as number) <= r) throw new Error(`VRF callback for round ${r + 1} never arrived`);
    const pulls = (b.pulls as number[][]).slice(0, 3).map((s) => SYMBOL[ITEMS[s[r]].asset]);
    console.log(`    round ${r + 1} drawn in ${Date.now() - t0} ms: ${pulls.join(" / ")}`);
  }

  // 5. Market minute + bell, priced by the MagicBlock oracle on the ER.
  const feeds = [...new Set(ITEMS.map((i) => FEEDS[i.asset]))].map((k) => ({
    pubkey: new PublicKey(k),
    isSigner: false,
    isWritable: false,
  }));
  {
    const wait = Number(b.nextAt) * 1000 - Date.now();
    if (wait > 0) await sleep(wait + 300);
  }
  let tx = await erProgram.methods.openMarket().accountsPartial({ caller: payer.publicKey, battle }).remainingAccounts(feeds).transaction();
  await sendEr("open_market", tx);
  b = await fetchBattle(erProgram, battle);

  // The players' move: slam the best card, one up, one down.
  const slam = async (label: string, who: Keypair, seat: number, dir: number, card?: number) => {
    const worth = (b.pulls as number[][])[seat].slice(0, rounds).map((i) => (Number(b.openPrices[i].toString()) * Number(b.items[i].qtyNano.toString())) / (ITEMS[i].asset === 4 ? 100 : 1));
    const c = card ?? worth.indexOf(Math.max(...worth));
    const feed = new PublicKey(FEEDS[ITEMS[(b.pulls as number[][])[seat][c]].asset]);
    const itx = await erProgram.methods.slam(seat, c, dir).accountsPartial({ caller: who.publicKey, battle })
      .remainingAccounts([{ pubkey: feed, isSigner: false, isWritable: false }]).transaction();
    const t = Date.now();
    await sendEr(label, itx, who);
    return Date.now() - t;
  };
  const ms = await slam("slam: player 1 calls UP", payer, 0, 1);
  console.log(`    confirmed in ${ms} ms`);
  await mustFail("slam twice", "BadSlam", () => slam("x", payer, 0, 2));
  await mustFail("slam someone else's card", "BadSlam", () => slam("x", payer, 1, 1));
  await mustFail("use a session key on another seat", "BadSlam", () => slam("x", session, 0, 1));
  await slam("slam: player 2's session key calls DOWN", session, 1, 2);
  await mustFail("ring the bell early", "TooEarly", async () =>
    sendEr("x", await erProgram.methods.ringBell().accountsPartial({ caller: payer.publicKey, battle }).remainingAccounts(feeds).transaction()));

  const bellWait = Number(b.bellAt) * 1000 - Date.now();
  console.log(`    slam window: bell in ${Math.max(0, Math.round(bellWait / 1000))} s`);
  if (bellWait > 0) await sleep(bellWait + 1200);
  tx = await erProgram.methods.ringBell().accountsPartial({ caller: payer.publicKey, battle }).remainingAccounts(feeds).transaction();
  await sendEr("ring_bell", tx);
  b = await fetchBattle(erProgram, battle);
  const values = (b.values as BN[]).slice(0, 3).map((v) => Number(v.toString()) / 1e6);
  console.log(`    at the bell: ${values.map((v) => `$${v.toFixed(2)}`).join(" / ")}  winners mask ${b.winnerMask}`);

  // 6. Commit + undelegate back to Solana.
  tx = await erProgram.methods.settle().accountsPartial({ payer: payer.publicKey, battle }).transaction();
  await sendEr("settle (commit + undelegate)", tx);
  for (let i = 0; i < 120; i++) {
    const acc = await base.getAccountInfo(battle, "confirmed");
    if (acc && acc.owner.equals(programId)) break;
    await sleep(1000);
  }

  // 7. Pay the winner from the vault on Solana.
  const seats = (b.seats as PublicKey[]).slice(0, 3);
  await mustFail("redirect the pot to another wallet", "BadSeatAccounts", () =>
    baseProgram.methods.payout().accountsPartial({ caller: payer.publicKey, battle, vault, creator: payer.publicKey })
      .remainingAccounts(seats.map(() => ({ pubkey: payer.publicKey, isSigner: false, isWritable: true }))).rpc());
  sig = await baseProgram.methods
    .payout()
    .accountsPartial({ caller: payer.publicKey, battle, vault, creator: payer.publicKey })
    .remainingAccounts(seats.map((s) => ({ pubkey: s, isSigner: false, isWritable: true })))
    .rpc();
  log("payout", "Solana", sig);
  const done = await fetchBattle(baseProgram, battle);
  console.log(`\nbattle ${battle.toBase58()} status ${done.status} (6 = paid)`);

  fs.mkdirSync(path.join(here, "out"), { recursive: true });
  fs.writeFileSync(
    path.join(here, "out", `e2e-${seed.toString()}.json`),
    JSON.stringify({ region: REGION, battle: battle.toBase58(), values, proof, blocked }, null, 2),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
