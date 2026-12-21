# Menko

**Open the same pack. Slam a card. The market picks the winner.**

Menko is a pack battle for 2 to 4 players on Solana. Everyone opens the same pack at the same moment, and every card is an amount of a real coin at its real price. Then you get one move: slam a card and call its price up or down. Its real move counts ×1000 until the bell. The biggest hand takes the whole pot.

**Play it: https://menko-eight.vercel.app** (no wallet, no sign-up, devnet only)

Built for MagicBlock's Solana Blitz V11, "Play the Market". Short on time? Read [JUDGES.md](JUDGES.md).

The name is from [menko](https://en.wikipedia.org/wiki/Menko), the Japanese card game where you slam your card down to win your friend's.

## Why

Pack-battle sites are popular, and their players don't trust them. Reviews of one of them say "the 'pack bots' will win every time" and "provability fairness is complete lie". Those sites run the bots, odds and balances on their own servers, so nobody can check.

| Complaint | In Menko |
|---|---|
| The bots are rigged | A bot is labelled, paid for by whoever adds it, and draws from the same VRF output as you |
| Fairness can't be checked | The battle page recomputes every card from the VRF output in your browser |
| The site keeps a cut | The winner gets the whole pot |
| Withdrawals get reversed | Nothing to withdraw: the program pays the winner from the vault |

## How a battle runs

1. **Sit down.** Each seat pays the same entry into a vault on Solana. The vault is never delegated.
2. **Pull.** The table moves into an Ephemeral Rollup. Each round, one VRF draw deals a card to every seat.
3. **Slam.** 20 seconds, one move per seat. The card's value becomes `value × (1 ± 1000 × price move)`, kept between 0 and 3×.
4. **Bell.** Cards are valued at the oracle price, the result is committed to Solana, and the vault pays out.

Why ×1000? We measured the feeds: over 20 seconds SOL, BTC and ETH typically moved 0.02–0.04% (`scripts/volatility.mjs`). Without the boost the market would almost never change a result.

Also in the game: Crazy mode (lowest hand wins), 2v2, invite links, spectating, and live reactions.

## What MagicBlock does here

| Product | Used for | Code |
|---|---|---|
| Ephemeral Rollups | Pulls, slams, reactions and the bell, with no fees or pop-ups | `delegate_battle`, `settle` |
| VRF, inside the rollup | Every card, and every bot's slam | `request_round`, `round_callback` |
| Pricing Oracle | Slam and bell prices from 13 live feeds | `oracle.rs` |

In four test battles against a bot on the live site, click to payout took 35 to 49 seconds, and slams showed on screen in 0.5 to 2.1 seconds.

## Proof on devnet

Program: [`FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314`](https://explorer.solana.com/address/FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314?cluster=devnet)

One full battle with two human players and a bot (`5wZEGkeddvy3EQDoQ5jWGZDyMbxeJeBYz3LoDwwDmXP8`), from `scripts/e2e.ts`:

| # | Step | Where | Link |
|---|---|---|---|
| 1 | `create_battle` | Solana | [transaction](https://explorer.solana.com/tx/3XgJCQGa6kNhZcsdTCduavYQ9xPwLUtftzstWXhQtYzWGRPjco5UArSi5SQYDbQdiJxxoMze7hzF4oqx7NERSoST?cluster=devnet) |
| 2 | `join_battle (second player)` | Solana | [transaction](https://explorer.solana.com/tx/3xiQHQ53gJtJ9ySu8ZfVW1DfaJzmNinEs5RGNo8sNizbFBSjrViE8Ccj3TaqQbScETQF6bNRmqswmhUYrYQeqCv9?cluster=devnet) |
| 3 | `add_bot (battle full)` | Solana | [transaction](https://explorer.solana.com/tx/4fdqE5yS6vWNFoNapJCrwY4wTTjNUBNf8UaXP6gfkMi4rLxop3uDoHb6HZeib9MQLt5tFZksjoDgwjB5sWm17AJw?cluster=devnet) |
| 4 | `delegate_battle` | Solana | [transaction](https://explorer.solana.com/tx/4HJwEfpiqJwNAQGg2HzVeiDWzQgLhtv63su3N7fktzYQvzNoHbzwkncj4wSctm78Gqd9bsiCkuRRxw7hDfehMYVJ?cluster=devnet) |
| 5 | `request_round 1` | Rollup | [transaction](https://explorer.solana.com/tx/mWy4rMT4rVY7nootU9vi3TydufG8GXPaMskkYewE6J5V9UQ7ho9MBtjymwFvfosZEcYxy5t1nrLGovf3GNVjJo6?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 6 | `request_round 2` | Rollup | [transaction](https://explorer.solana.com/tx/4s4S199nU5Dje4ZEE9ZuLRCVa7UTXexvw7gebVpvVSyS5LHer8HgJcg7RuHPnPaihJJ2EJgSkgZSobbmyxTrzWcL?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 7 | `request_round 3` | Rollup | [transaction](https://explorer.solana.com/tx/5h59ijMsP5TZgR8iwzHf4MEiBNaUeEP16Q96jpm7GfBFD1G3gPHeZ6eDTCXucTkXiq1UT2JCuFrEeYdrUGVpBdb6?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 8 | `open_market` | Rollup | [transaction](https://explorer.solana.com/tx/xqpq4ueWrQCSxLkbsBUnkYtJHn2AgjsMoU9DVRqtRhy4xUGBVhcnoG7KmxUg61H4o4kJvdC3sxE5hvJadPD5y7i?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 9 | `slam: player 1 calls UP` | Rollup | [transaction](https://explorer.solana.com/tx/iFg3iqFsqMPbW53wRZQJqsu1UL5HDaDroyjEnWP4gEXHncn6Q1otf23yktxPNu8aFDEmvDEW6rkFtWx4PrPnASD?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 10 | `slam: player 2 calls DOWN` | Rollup | [transaction](https://explorer.solana.com/tx/32u4pd6nxc9zpn2naeWYVfjXz4XZp9jggRXRUtjEWzUH1EJpMZyxreDJwbqkRm1cKq6VQgFD4FWpS2FYnjBTQcaj?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 11 | `ring_bell` | Rollup | [transaction](https://explorer.solana.com/tx/2TXuqtJY1n9QSXz3FAjADEGhPB1USymf99vmYX3VBVtbSP6AFwtjpBcxpmSUBeRbtFjuAGC57Lq6e5PmfAMLvjgH?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 12 | `settle (commit + undelegate)` | Rollup | [transaction](https://explorer.solana.com/tx/4nrJv6kRTYLYiEH7JKmTyDZBwumNJSdY3h2ZAcCKxsbPHtj1Qn2Yvt9x18HKNkCF7CHwrYkKhiN2v6mpx7poYoeN?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 13 | `payout` | Solana | [transaction](https://explorer.solana.com/tx/57Thq834dxMsFiycdbxcCYfCXH5KbfRzLuzeywSQhv5Jb5fZkJiyYC7wchtb43dv7k5qoeZV8hugJG52cmqwPpYW?cluster=devnet) |

The same script tries to cheat, and fails if any of these is accepted:

- delegate before the table is full: rejected with `WrongStage`
- hand the battle to an unknown validator: rejected with `UnknownValidator`
- pay out before the battle is played: rejected with `WrongStage`
- slam twice: rejected with `BadSlam`
- slam someone else's card: rejected with `BadSlam`
- ring the bell early: rejected with `TooEarly`
- redirect the pot to another wallet: rejected with `BadSeatAccounts`

## Safety

- Payout only works on Solana, after the rollup has committed the battle back.
- The table can only be delegated to MagicBlock's three devnet validators, and draws only come from MagicBlock's VRF queue.
- Odds are copied into the battle at creation, so they can't change mid-game.
- Prices are checked for account, owner, feed id, sign and age (30 seconds at most).
- If VRF or the oracle stalls for three minutes, anyone can void the battle and every entry is refunded.

**Limits.** Devnet only and not audited. The abandon path hasn't been exercised on a live stall. Practice mode draws cards in your browser and is labelled as such; only its prices are live.

## Run it

```bash
cargo test --manifest-path programs/menko/Cargo.toml --lib
cargo build-sbf --arch v3 --manifest-path programs/menko/Cargo.toml   # devnet rejects v0 builds

cd scripts && npm i
KEYPAIR=~/wallet.json npx tsx e2e.ts eu      # full battle plus cheat attempts
KEYPAIR=~/wallet.json npx tsx cancel.ts      # refund path

cd ../app && npm i && npm run dev            # set FUNDER_SECRET to run the devnet faucet
```

`programs/menko` is the Anchor program, `app` the web app, `scripts` the devnet runs. What broke along the way is in [docs/SPIKE.md](docs/SPIKE.md).
