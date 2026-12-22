# For judges: three minutes

Rather watch first? [The 2-minute demo](https://youtu.be/UJLnjRT7u8U) shows every feature.

1. **Practice (30 seconds).** Open https://menko-eight.vercel.app and press **Practice first**, or slam the card right there in the header. Slam a card when asked. This runs in your browser with live oracle prices, so you learn the game before touching a chain.
2. **Real battle (under a minute).** Press **Play now** at the top of the home page, then **Start the battle**. A devnet key is made and funded for you. Prefer your wallet? Switch it to **Devnet** first (Phantom: Settings → Developer Settings → Testnet Mode), then in Play choose **My wallet** under "Play as": you approve once, then no pop-ups.
3. **Try to cheat.** After you slam, press the four cheat buttons under the table. One asks the private rollup for the slams and gets nothing. The others send real cheating transactions, and the program refuses each one.
4. **Check it.** **What just happened** links every transaction your browser sent, and **Check the draw yourself** recomputes each card from the VRF output. At the bell the bot's hidden slam appears. Then watch the replay, rebuilt from chain data.
5. **Bring someone.** Play → **Me and friends** → **Open the table**, then share the five-character code, the link or the QR code.

Want to see everything? [34 short steps cover every feature](README.md#test-every-feature).

| You're looking for | Where |
|---|---|
| Creativity | The slam: one timed decision that makes a 0.03% price tick decide a pack battle. It's sealed until the bell, so nobody can copy it |
| Technical depth | [`lib.rs`](programs/menko/src/lib.rs): sealed slams on a Private Ephemeral Rollup, VRF callback bound to round and nonce, oracle reads on the rollup, per-seat session keys, a vault that never leaves Solana, a refund path for stalls |
| What Solana makes possible | A full multiplayer battle with no pop-ups or fees in play, settled on Solana in under a minute |
| MagicBlock products | Ephemeral Rollups, Private Ephemeral Rollup, VRF and the Pricing Oracle, [each with a job](README.md#how-it-works) |
| Proof | [Spies trying to read a sealed slam](README.md#proof-on-devnet), [every step of one battle, and the cheats that were blocked](README.md#proof-on-devnet), and [all 98 battles with their transactions](docs/BATTLES.md) |

Program: [`FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314`](https://explorer.solana.com/address/FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314?cluster=devnet)
