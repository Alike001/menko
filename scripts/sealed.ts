// One sealed battle on devnet, end to end, inside MagicBlock's Private Ephemeral Rollup.
//
//   Solana:  create + seal -> a second player joins -> add bot -> delegate the battle and its box
//   PER:     lock the box -> VRF rounds -> slam window -> sealed slams -> bell opens the box -> settle
//   Solana:  pay the winner
//
// While the slams are sealed it tries to read them in every way we know, and fails if one works.
//
// Usage: KEYPAIR=~/wallet.json npx tsx sealed.ts
import { AnchorProvider, BN, Program, Wallet } from "@anchor-lang/core";
import { getAuthToken, permissionPdaFromAccount } from "@magicblock-labs/ephemeral-rollups-sdk";
import bs58 from "bs58";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { createPrivateKey, sign as edSign } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const idl = JSON.parse(fs.readFileSync(path.join(here, "../idl/menko.json"), "utf8"));
const BASE_RPC = process.env.BASE_RPC ?? "https://api.devnet.solana.com";
const PER_RPC = "https://devnet-tee.magicblock.app";
const QUEUE = new PublicKey("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");
const VAULT = new PublicKey("MagicVau1t999999999999999999999999999999999");
const MAGIC = new PublicKey("Magic11111111111111111111111111111111111111");
const PERMISSIONS = new PublicKey("ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1");
// Asset index (programs/menko/src/oracle.rs) -> oracle feed account.
const FEEDS = [
  "ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu", // SOL
  "71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr", // BTC
  "5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG", // ETH
  "G2kZYbT2e2qig54RH8FY6G5ihq1QsxTZsNVuAZMV7AW2", // JUP
  "4WWpu2fva3uZjmZS95fezYFfoydmYi3PU7ApnqG9cYss", // BONK
].map((k) => ({ pubkey: new PublicKey(k), isSigner: false, isWritable: false }));

const payer = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(fs.readFileSync((process.env.KEYPAIR ?? "~/.config/solana/id.json").replace("~", os.homedir()), "utf8"))),
);
const rival = Keypair.generate();
/** A dropped connection is not a result: ask again. */
const again: typeof fetch = async (url, init) => {
  for (let i = 0; ; i++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    } catch (e) {
      if (i === 5) throw e;
    }
  }
};
const base = new Connection(BASE_RPC, { commitment: "confirmed", fetch: again });
// Transactions need a signed-in connection; `connectAs` signs a challenge with the key, no pop-up.
const per = await connectAs(payer);
const w = new Wallet(payer);
const onBase = new Program(idl, new AnchorProvider(base, w, { commitment: "confirmed" }));
const onPer = new Program(idl, new AnchorProvider(per, w, { commitment: "confirmed", skipPreflight: true }));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ro = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
const rw = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: true });
const say = (s: string) => console.log(s);

const sent: string[] = [];
/** Sends a transaction to the private rollup and waits for its result. */
async function send(step: string, tx: Transaction, signer = payer): Promise<string> {
  tx.feePayer = signer.publicKey;
  tx.recentBlockhash = (await per.getLatestBlockhash()).blockhash;
  tx.sign(signer);
  const t = Date.now();
  const sig = await per.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  for (let i = 0; i < 60; i++) {
    const st = (await per.getSignatureStatuses([sig])).value[0];
    if (st) {
      sent.push(sig);
      if (st.err) throw new Error(`${step} failed: ${JSON.stringify(st.err)}`);
      say(`  ✓ ${step} (${Date.now() - t} ms) ${sig}`);
      return sig;
    }
    await sleep(150);
  }
  throw new Error(`${step}: no status for ${sig}`);
}

const get = async (p: Program, battle: PublicKey) => (p.account as any).battle.fetch(battle, "confirmed");

async function connectAs(k: Keypair): Promise<Connection> {
  const pkcs8 = Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), k.secretKey.slice(0, 32)]);
  const key = createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" });
  const auth = await getAuthToken(PER_RPC, k.publicKey, async (m) => new Uint8Array(edSign(null, m, key)));
  return new Connection(`${PER_RPC}?token=${auth.token}`, { commitment: "confirmed", fetch: again, wsEndpoint: `${PER_RPC.replace("https", "wss")}?token=${auth.token}` });
}

/** What this viewer can learn about an account and a transaction, through every door we know. */
async function look(c: Connection, account: PublicKey, sig: string, battle: PublicKey, program: PublicKey) {
  const doors: Record<string, () => Promise<unknown>> = {
    "read it": async () => (await c.getAccountInfo(account))?.data.length,
    "read it in a batch": async () => (await c.getMultipleAccountsInfo([battle, account]))[1]?.data.length,
    "list the program's accounts": async () => (await c.getProgramAccounts(program)).some((a) => a.pubkey.equals(account)),
    "open the transaction": async () => {
      const t = await c.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
      return t?.transaction.message.compiledInstructions.length || t?.meta?.logMessages?.length;
    },
  };
  const open: string[] = [];
  await Promise.all(Object.entries(doors).map(async ([name, run]) => {
    if (await run().catch(() => undefined)) open.push(name);
  }));
  return { open, doors: Object.keys(doors) };
}

async function main() {
  const program = onBase.programId;
  const name = Buffer.alloc(24);
  name.write("Market Mix");
  const [pack] = PublicKey.findProgramAddressSync([Buffer.from("pack"), payer.publicKey.toBuffer(), name, Buffer.from([1, 0])], program);
  const seed = new BN(Date.now());
  const [battle] = PublicKey.findProgramAddressSync([Buffer.from("battle"), payer.publicKey.toBuffer(), seed.toArrayLike(Buffer, "le", 8)], program);
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), battle.toBuffer()], program);
  const [box] = PublicKey.findProgramAddressSync([Buffer.from("sealed"), battle.toBuffer()], program);
  const lock = permissionPdaFromAccount(box);

  // 1. Solana: create, seal, fill, hand both accounts to the private rollup.
  const m = onBase.methods;
  let sig = await onBase.provider.sendAndConfirm!(new Transaction().add(
    await m.createBattle(seed, 3, 3, 0, 0).accountsPartial({ creator: payer.publicKey, pack, battle, vault }).instruction(),
    await m.sealBattle().accountsPartial({ creator: payer.publicKey, battle, sealed: box }).instruction(),
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: rival.publicKey, lamports: 15_000_000 }),
    await m.joinBattle(1).accountsPartial({ player: rival.publicKey, battle, vault }).instruction(),
    await m.addBot(2).accountsPartial({ player: payer.publicKey, battle, vault }).instruction(),
  ), [rival]);
  say(`  ✓ created, sealed and filled on Solana ${sig}`);
  sig = await m.delegateSealedBattle(payer.publicKey, seed).accountsPartial({ payer: payer.publicKey, battle, sealed: box }).rpc();
  say(`  ✓ battle and box delegated ${sig}`);
  for (let i = 0; i < 60; i++) {
    const [a, b] = await per.getMultipleAccountsInfo([battle, box]).catch(() => []);
    if (a?.owner.equals(program) && b?.owner.equals(program)) break;
    await sleep(400);
  }

  // 2. Private rollup: lock, draw, slam.
  const e = onPer.methods;
  const draw = (n: number) => e.requestRound(n).accountsPartial({ payer: payer.publicKey, battle, oracleQueue: QUEUE }).remainingAccounts([ro(lock)]).transaction();
  let early = "";
  try { await send("draw before the box is locked", await draw(1)); } catch (x) { early = String(x); }
  const code = (idl.errors as { code: number; name: string }[]).find((x) => x.name === "BoxNotLocked")!.code;
  if (!early.includes(String(code))) throw new Error(`a card could be drawn before the box is locked: ${early}`);
  say("  ✗ blocked: draw a card before the box is locked (BoxNotLocked)");
  await send("lock_box", await e.lockBox().accountsPartial({ payer: payer.publicKey, sealed: box, permission: lock, ephemeralVault: VAULT, magicProgram: MAGIC, permissionProgram: PERMISSIONS }).transaction());
  let b = await get(onPer, battle);
  for (let r = 0; r < b.rounds; r++) {
    await sleep(Math.max(0, Number(b.nextAt) * 1000 - Date.now()) + 300);
    const t = Date.now();
    await send(`request_round ${r + 1}`, await draw(r));
    for (let i = 0; i < 80 && b.round <= r; i++) { await sleep(200); b = await get(onPer, battle); }
    if (b.round <= r) throw new Error("VRF callback never arrived");
    say(`    drawn in ${Date.now() - t} ms`);
  }
  await sleep(Math.max(0, Number(b.nextAt) * 1000 - Date.now()) + 300);
  const openSig = await send("open_market", await e.openMarket().accountsPartial({ caller: payer.publicKey, battle }).remainingAccounts(FEEDS).transaction());
  b = await get(onPer, battle);
  const slam = async (who: Keypair, seat: number, dir: number) => {
    const asset = b.items[b.pulls[seat][0]].asset;
    return send(`slam_sealed seat ${seat}`, await e.slamSealed(seat, 0, dir).accountsPartial({ caller: who.publicKey, battle, sealed: box }).remainingAccounts([FEEDS[asset]]).transaction(), who);
  };
  // A spy listens to both accounts live while the players slam.
  const heard = { box: 0, battle: 0 };
  const spyKey = Keypair.generate();
  const [visitor, spy, player2] = [new Connection(PER_RPC, { commitment: "confirmed", fetch: again }), await connectAs(spyKey), await connectAs(rival)];
  spy.onAccountChange(box, () => heard.box++, { commitment: "confirmed" });
  spy.onAccountChange(battle, () => heard.battle++, { commitment: "confirmed" });
  await sleep(1200);
  const slamSig = await slam(rival, 1, 2);
  await slam(payer, 0, 1);

  // 3. Try to look inside. The battle account is the control: the same doors must work on it.
  b = await get(onPer, battle);
  const seen = b.slams.slice(0, 3).map((x: any) => [x.card, x.dir, x.price.toString()]);
  say(`    what everyone sees: slams ${JSON.stringify(seen)}, hidden half of the last draw ${Buffer.from(b.randomness[2].slice(16)).toString("hex")}`);
  if (seen.some((x: any) => x[0] !== 0 || x[1] !== 3 || x[2] !== "0")) throw new Error("the battle account gives a slam away");
  // The last draw's callback carries the bots' secret. Keep everything the spy can open right now, from
  // the battle and from the VRF queue, and search it for the secret once the bell has published it.
  const history = [...new Set((await Promise.all([battle, QUEUE].map((k) => spy.getSignaturesForAddress(k, { limit: 25 }).catch(() => [])))).flat().map((x) => x.signature))];
  const loot = (await Promise.all(history.map((x) => spy.getTransaction(x, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }).catch(() => null)))).filter((x) => !!x);
  const queueNow = (await spy.getAccountInfo(QUEUE))?.data.toString("hex") ?? "";
  const viewers: [string, Connection][] = [["a visitor", visitor], ["a stranger, signed in", spy], ["the other player", per], ["the player who slammed", player2]];
  const results = await Promise.all(viewers.map(async ([who, c]) => ({ who, box: await look(c, box, slamSig, battle, program), control: await look(c, battle, openSig, battle, program) })));
  const early1 = Date.now() / 1000 < Number(b.bellAt);
  const leaks: string[] = [];
  for (const r of results) {
    say(`    ${r.box.open.length ? "!! LEAK" : "✗ hidden"} from ${r.who}: ${r.box.open.join(", ") || `all ${r.box.doors.length} ways failed`}  (same ways on the public battle: ${r.control.open.length} work)`);
    leaks.push(...r.box.open.map((x) => `${r.who}: ${x}`));
    if (r.control.open.length < 2) throw new Error("the control reads failed too, so this run proves nothing");
  }
  say(`    live listening: ${heard.battle} updates from the battle, ${heard.box} from the box`);
  if (heard.box) leaks.push("live updates from the box");
  if (!early1) say("    (note: the checks finished after the bell was due)");

  // 4. The bell opens the box.
  await sleep(Math.max(0, Number(b.bellAt) * 1000 - Date.now()) + 1200);
  await send("ring_bell", await e.ringBell().accountsPartial({ caller: payer.publicKey, battle }).remainingAccounts([...FEEDS, ro(box)]).transaction());
  b = await get(onPer, battle);
  const shown = b.slams.slice(0, 3).map((s: any) => [s.card, s.dir, s.price.toString()]);
  say(`    after the bell: slams ${JSON.stringify(shown)}, last draw ${Buffer.from(b.randomness[2]).toString("hex")}, values ${b.values.slice(0, 3)}`);
  if (shown[0][1] !== 1 || shown[1][1] !== 2 || shown[2][1] === 3) throw new Error("the bell did not reveal the right slams");

  // Every instruction (inner ones too) and log line the spy could open, as hex.
  const hexed = loot.map((t) => [
    ...t!.transaction.message.compiledInstructions.map((i) => Buffer.from(i.data).toString("hex")),
    ...(t!.meta?.innerInstructions ?? []).flatMap((i) => i.instructions.map((x) => bs58.decode(x.data as string)).map((d) => Buffer.from(d).toString("hex"))),
    ...(t!.meta?.logMessages ?? []).map((l) => l + (l.startsWith("Program data: ") ? Buffer.from(l.slice(14), "base64").toString("hex") : "")),
  ].join("|"));
  const draws = b.randomness.slice(0, b.rounds).map((r: number[]) => Buffer.from(r).toString("hex"));
  const found = draws.map((d: string, i: number) => hexed.some((h) => h.includes(i === b.rounds - 1 ? d.slice(32) : d)));
  say(`    the spy opened ${loot.length} transactions before the bell; draws found in them: ${found.map((f: boolean, i: number) => `round ${i + 1} ${f ? "yes" : "no"}`).join(", ")}`);
  if (found[b.rounds - 1] || queueNow.includes(draws[b.rounds - 1].slice(32))) leaks.push("the last draw's secret half");

  await send("settle", await e.settle().accountsPartial({ payer: payer.publicKey, battle }).remainingAccounts([rw(box)]).transaction());
  const t = Date.now();
  for (let i = 0; i < 90; i++) {
    if ((await base.getAccountInfo(battle))?.owner.equals(program)) break;
    await sleep(700);
  }
  say(`    back on Solana after ${Math.round((Date.now() - t) / 1000)} s`);
  sig = await m.payout().accountsPartial({ caller: payer.publicKey, battle, vault, creator: payer.publicKey }).remainingAccounts(b.seats.slice(0, 3).map(rw)).rpc();
  say(`  ✓ payout ${sig}\nbattle ${battle.toBase58()} status ${(await get(onBase, battle)).status} (6 = paid)`);
  if (leaks.length) throw new Error(`LEAKS:\n${leaks.join("\n")}`);
  say("nothing leaked before the bell");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
