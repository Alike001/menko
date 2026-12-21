# Menko

**Open the same pack. Slam a card. The market picks the winner.**

Menko is a pack battle for 2 to 4 players on Solana. Everyone opens the same pack at the same moment, and every card is an amount of a real coin at its real price. Then you get one move: slam a card and call its price up or down. Its real move counts ×1000 until the bell. The biggest hand takes the whole pot.

**Play it: https://menko-eight.vercel.app** (no wallet needed, devnet only) · [Docs](https://menko-eight.vercel.app/#/docs)

![Menko](app/public/og.png)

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

## Three ways to play

- **Practice:** in your browser, with live prices. Nothing goes on chain.
- **Guest:** a real devnet battle with a test key made and funded for you.
- **Your wallet:** Phantom, Solflare, Backpack or any Wallet Standard wallet. You approve once per battle. That one transaction pays your seat, names a session key, adds the bots and moves the table to the rollup.

Also in the game: Crazy mode (lowest hand wins), 2v2, invite links, spectating, and live reactions.

## What MagicBlock does here

| Product | Used for | Code |
|---|---|---|
| Ephemeral Rollups | Pulls, slams, reactions and the bell, with no fees or pop-ups | `delegate_battle`, `settle` |
| VRF, inside the rollup | Every card, and every bot's slam | `request_round`, `round_callback` |
| Session keys (our own, in the program) | One wallet approval per battle; the key can only slam for its own seat | `set_session`, `slam` |
| Pricing Oracle | Slam and bell prices from 13 live feeds | `oracle.rs` |

In four test battles against a bot on the live site, click to payout took 35 to 49 seconds, and slams showed on screen in 0.5 to 2.1 seconds.

## Proof on devnet

Program: [`FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314`](https://explorer.solana.com/address/FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314?cluster=devnet)

One full battle with two human players and a bot (`FCW5zbtbHNugrYnqWyjGpyb2UKJ8fw2XkDQpSP9sD82C`), from `scripts/e2e.ts`. Player 2 signs once; a session key that holds no SOL makes their slam.

| # | Step | Where | Link |
|---|---|---|---|
| 1 | `create_battle` | Solana | [transaction](https://explorer.solana.com/tx/dck3p6nt3zuKWAqMbYcqYqmGxfMZ2GwypWzC7NKM962Q8QMayUztz6savvR3f9WHeiGzNDtrmbrtobfX5n2WQ5o?cluster=devnet) |
| 2 | `join_battle + set_session (player 2)` | Solana | [transaction](https://explorer.solana.com/tx/3tUg4f7hGsw24wVVk1xCnEeBHKKtfMHc4tXFbD6dSj6vgG6YYXwJGBbGk4SN91S6K5xPLEWATwDQopCzT9bqep71?cluster=devnet) |
| 3 | `add_bot (battle full)` | Solana | [transaction](https://explorer.solana.com/tx/65hfeExUSMDXKP2k34n3N3kVZSCLDFbdbuzofTGAeJziJtAHdvEYZQqbrpUX5DsUp2oTfTQv4yJxjCdy3HKtb4J5?cluster=devnet) |
| 4 | `delegate_battle` | Solana | [transaction](https://explorer.solana.com/tx/2aGHCfWCSKah7jVQoTfd5dFrDnFQSJQueTHn8tPw5BASnGzJMZnSPUMokjgrXu9sEehQCrxZnKjL8AJ4xE9PbfdW?cluster=devnet) |
| 5 | `request_round 1` | Rollup | [transaction](https://explorer.solana.com/tx/4KXCERgeUn9oiKSMJkuNyprwmHTEaEJDqvdQoCopy9R7c6L6zLaQt9wan63Rp6vqcLKn2V1uPM22DtNCXb7LpPPi?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 6 | `request_round 2` | Rollup | [transaction](https://explorer.solana.com/tx/5Ln3eCbMu4YMSfhGVBj9ve5fvKsEVdB3EKjowdgvWHzdgeCAF81ZuYVNzX7211UyX11uuYKmZejHD8p9w7TR2zxd?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 7 | `request_round 3` | Rollup | [transaction](https://explorer.solana.com/tx/s4vNLS5Ex7bm26zoqnsKQbpcBWWJGdNE6LNSNXfSSwxvetTaCiFtxRwWaAgkwizU2sDa3W4ewEPSySjUm8pg8Ye?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 8 | `open_market` | Rollup | [transaction](https://explorer.solana.com/tx/3QDabr7oRZRq8jJWrWSPU2NqgRMGKtgVkQMufzSQGHRoUcEatr57DrtBttjJ1h5ju8hb4XQYUjn3gN6i4A9YLH5v?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 9 | `slam: player 1 calls UP` | Rollup | [transaction](https://explorer.solana.com/tx/3XKJo1iUFz4xvYgqkemC1xCa8tbQ6Avjz8Fr7Sw9CQQzwkeMUobZJApjqTtbeqtcthC3ftvQpwfE44GHcmFS2iwH?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 10 | `slam: player 2's session key calls DOWN` | Rollup | [transaction](https://explorer.solana.com/tx/4Ue2L9BVdwKyvvTfmBjRuMr53chiU2sVY23NjHRqVCMyrmJiJtVLjwx4hL2SnD5TPycrPohfTUY1rMxXiVAM9GKu?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 11 | `ring_bell` | Rollup | [transaction](https://explorer.solana.com/tx/29d6Pi7qtQSZRNWyk3H2ju2vBA64aHLSobhsmH8z5jqjX799R7pLypfLR8VgL9qNochzEPY4hqUk1Qc4zuPo6woW?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 12 | `settle (commit + undelegate)` | Rollup | [transaction](https://explorer.solana.com/tx/3p7hdGE6Go8Ddg5ocWX4vscHPupRWEaEbNztoMTjXQEJiGTqiDKfX7WSqFDrx9Scf9dnrZf1RWQ9FLzzEXB861aM?cluster=custom&customUrl=https%3A%2F%2Fdevnet-eu.magicblock.app) |
| 13 | `payout` | Solana | [transaction](https://explorer.solana.com/tx/2bujgUcDVtDSXLC2uza7f4TiShSGBzSXxCa6qb27AAGDRE5HTmai42JTKNRkLwu7NAfSGrSJt3DABNthMbTJKFG5?cluster=devnet) |

The same script tries to cheat, and fails if any of these 9 attacks is accepted:

- delegate before the table is full: rejected with `WrongStage`
- give someone else's seat to your own session key: rejected with `NotSeatOwner`
- hand the battle to an unknown validator: rejected with `UnknownValidator`
- pay out before the battle is played: rejected with `WrongStage`
- slam twice: rejected with `BadSlam`
- slam someone else's card: rejected with `BadSlam`
- use a session key on another seat: rejected with `BadSlam`
- ring the bell early: rejected with `TooEarly`
- redirect the pot to another wallet: rejected with `BadSeatAccounts`

## Safety

- A session key can slam for its seat in one battle. It can't spend, redirect winnings or play another seat.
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
