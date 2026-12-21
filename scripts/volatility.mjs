// How far do oracle prices really move in 20 s? Used to tune SLAM_BOOST. ~50 s run.
import { PublicKey, Connection } from "@solana/web3.js";
const c = new Connection("https://devnet-as.magicblock.app", "confirmed");
const F = { SOL: 6, BTC: 1, ETH: 2, JUP: 92, BONK: 9, WIF: 10, PENGU: 97, HYPE: 110, TRUMP: 203, POPCAT: 130 };
const O = new PublicKey("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");
const k = Object.keys(F);
const pk = k.map((x) => PublicKey.findProgramAddressSync(["price_feed", "pyth-lazer", String(F[x])].map((s) => Buffer.from(s)), O)[0]);
const S = [];
const t0 = Date.now();
while (Date.now() - t0 < 50000) {
  const a = await c.getMultipleAccountsInfo(pk);
  S.push([Date.now(), a.map((i) => Number(i.data.readBigInt64LE(40 + (i.data[40] === 0 ? 2 : 1) + 32)))]);
  await new Promise((r) => setTimeout(r, 500));
}
k.forEach((n, i) => {
  const m = [];
  let ch = 0;
  S.forEach((s, a) => {
    if (a && s[1][i] !== S[a - 1][1][i]) ch++;
    const b = S.findIndex((x) => x[0] >= s[0] + 20000);
    if (b > 0) m.push(Math.abs(S[b][1][i] / s[1][i] - 1) * 1e4);
  });
  m.sort((x, y) => x - y);
  console.log(n.padEnd(7), "20s move, bps: median", m[m.length >> 1]?.toFixed(2), "max", m.at(-1)?.toFixed(2), "| updates", `${ch}/${S.length}`);
});
