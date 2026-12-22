# Menko

**Open the same pack. Slam a card. The market picks the winner.**

**Play now: https://menko-eight.vercel.app** · no wallet, no sign-up, free · [Docs](https://menko-eight.vercel.app/#/docs) · [For judges: three minutes](JUDGES.md)

**Watch the 2-minute demo: https://youtu.be/UJLnjRT7u8U**

![Menko](app/public/og.png)

Built for MagicBlock's Solana Blitz V11, "Play the Market". It runs on Solana **devnet** with free test SOL.

**Contents:** [What it is](#what-it-is) · [Test every feature](#test-every-feature) · [If something goes wrong](#if-something-goes-wrong) · [Why](#why) · [How it works](#how-it-works) · [Proof](#proof-on-devnet) · [Safety](#safety) · [Test it locally](#test-it-locally) · [License](#license)

## What it is

Menko is a one-minute card battle for 2 to 4 players.

1. Everyone at the table opens the **same pack** at the same moment.
2. Every card is an amount of a **real coin**, worth its real price right now. A "0.25 SOL" card is worth whatever 0.25 SOL is worth.
3. You get one move, the **slam**: pick a card and call its price up or down. From then on its real price move counts 1,000 times.
4. Your slam is **sealed**: nobody can see or copy it until the bell.
5. When the bell rings, every slam is shown and the biggest hand **takes the whole pot**. The house keeps nothing.

The name comes from [menko](https://en.wikipedia.org/wiki/Menko), the Japanese game where you slam your card down to win your friend's.

| Word | Meaning |
|---|---|
| Pack | A short list of cards, each with its odds |
| Slam | Your one move: a card, plus up or down |
| Bell | The end of the 20-second slam window |
| Pot | Everyone's entry added together |
| Devnet | Solana's test network. Its SOL is free and has no value |
| Rollup | MagicBlock's fast lane for Solana, where the battle is played |
| Sealed | Hidden from everyone until the bell, using MagicBlock's private rollup |

### Questions people ask

**Will my wallet pop up?** Only if you choose **My wallet** under "Play as", and then once per battle. Guests never see a pop-up.

**Can I see my rival's slam, or copy it?** No. You see **slam sealed** next to their name and nothing else. All the slams come out together at the bell. If MagicBlock's private rollup is ever down, new battles are played in the open instead, and no **sealed** label shows.

**How many people can play?** Two to four at a table. Bots can fill empty seats, and anyone with the battle's link can watch.

**How many games are there?** Three games (Classic, Crazy and 2 v 2), and each can be played with three packs of cards.

## Test every feature

Follow this from top to bottom and you will have seen everything. Parts A to C need only a browser.

### A. Learn it (1 minute, nothing on chain)

| # | Do this | You should see |
|---|---|---|
| 1 | Open the [home page](https://menko-eight.vercel.app). Point at a side card to bring it forward, then press **Slam it up** or **Slam it down** | The card's value moves with the live price for 10 seconds, then the result |
| 2 | Press **Practice first** and open the packs | A practice battle against a bot |
| 3 | When the clock starts, press **Up** or **Down** under one of your cards | The card tilts and shows its multiplier, such as ×1.40 |
| 4 | Wait for the bell | The winner, **Why?** (what your cards and your slam each added), and a yellow box with the slam that would have been best |

### B. Play a real battle as a guest (1 minute, on Solana devnet)

| # | Do this | You should see |
|---|---|---|
| 5 | Press **Play now** on the home page, or open [Play](https://menko-eight.vercel.app/#/play). Leave **Classic**, **Market Mix**, **Me against bots** and **Guest** selected, and press **Start the battle** | A test key is made and funded for you, then the table opens. No wallet pops up, because you're a guest |
| 6 | Watch the three rounds | One card for you and one for the bot each round, drawn by MagicBlock VRF |
| 7 | Read the line under the title, then slam a card | It says how much you're winning or losing by, and what a right or wrong call does. After the slam: what each 0.01% price move does to your card. The bot shows only **slam sealed** |
| 8 | Before the bell, press the four buttons under **While you wait, try to cheat** | Each says **Blocked**. "Peek at the slams" asks the private rollup for the sealed box and gets nothing; the other three show the program's answer |
| 9 | Tap an emoji | It floats up the table, for everyone watching |
| 10 | Wait for the bell | The bot's slam appears on its card. Then the result, **Why?**, your best slam, and then **Paid out**. If the bot wins, the pot still comes back to you, because you paid for its seat |

![The cheat buttons, with all four attempts blocked](docs/img/cheat.png)

### C. Check it and play again

| # | Do this | You should see |
|---|---|---|
| 11 | Scroll to **What just happened** | Each move your browser sent, linked to Solana Explorer. Moves that touched the sealed box say **private**: the rollup shows those to nobody. For a "rollup tx", Explorer first asks to use MagicBlock's server: press **Connect** |
| 12 | Look at **Check the draw yourself** | Your browser redoes every draw, and each round says **matches** |
| 13 | Press **Watch the replay** | The battle again, rebuilt from what the chain stored, with the same final totals |
| 14 | Press **Share on X** | A post with a link that opens the replay. You don't have to send it |
| 15 | Press **Rematch**, or **All games** at the top to go back and choose something else | A new battle with the same settings, or the lobby |

![The result, with the best-slam box and Rematch](docs/img/result.png)

### D. Play with a friend (2 minutes)

| # | Do this | You should see |
|---|---|---|
| 16 | In Play, choose **Me and friends** and 3 players, then press **Open the table** | An open table with a five-character **table code**, an invite link and a QR code |
| 17 | On a phone or in a private window, open Play, type the code under **Got a friend's code?** and press **Join**. Then tap **Take this seat** | You're both at the table. The second player needs no wallet either. The link and the QR code work too |
| 18 | One seat is still empty, so press **Fill empty seats with bots** on the first screen. Then slam on both screens | The battle starts, and both screens show the same cards. Each of you sees only your own slam. At the bell, both screens show every slam and the same winner |
| 19 | Open the link in a third window without sitting down | You can watch the battle live |
| 20 | Open another table and press **Close the table and refund**. Or go back to Play: your own table is first under **Open seats**, with **Close and refund** next to it | The table closes and the entry goes back to you. A table nobody joined for an hour gets the same button for everyone, and the refund still goes to its players |

![An open table with its code, invite link and QR code](docs/img/invite.png)

### E. Play with your own wallet (2 minutes)

| # | Do this | You should see |
|---|---|---|
| 21 | **Do this first:** set your wallet to Devnet. In Phantom: **Settings → Developer Settings → Testnet Mode**, then Solana Devnet. Skip it and Phantom blocks the battle, saying it "failed to simulate" | Your devnet balance |
| 22 | In Play, under **Play as**, choose **My wallet** and pick Phantom, Solflare, Backpack or another Solana wallet. **Connect wallet** at the top does the same | Your wallet's name and balance under **Play as** |
| 23 | No test SOL? Click your address, then **Get test SOL** | Your balance goes up |
| 24 | Press **Start the battle** and approve it | Your wallet opens **once**. After that you slam with no pop-ups |
| 25 | Win | The program sends the pot straight to your wallet. There is nothing to claim: the result says "0.02 SOL is now in your Phantom", with a link to check |
| 26 | Under **Play as**, choose **Guest** | You're a guest again |

### F. The other modes

| # | Do this | You should see |
|---|---|---|
| 27 | Under **Choose a game**, pick **Crazy** | The smallest hand wins, so you want your slam to go wrong |
| 28 | Choose 3 or 4 players, or 5 cards each | A bigger table or longer hands |
| 29 | Pick **2 v 2** | Four players in two teams. Each pair adds its hands together, and the winning pair splits the pot |
| 30 | Try the **Meme Pack** and **Blue Chips** | Different coins, with their odds shown on the card |
| 31 | Scroll down in Play | Battles being played, open seats (yours first, with **Close and refund**), finished battles to replay, **Your battles** with what each one paid you, and the leaderboard |
| 32 | Open [Docs → The slam](https://menko-eight.vercel.app/#/docs/slam) and drag the slider | How a small price move becomes a big swing |
| 33 | Press the speaker at the top | Sound on or off |
| 34 | Open the site on a phone | Everything works there too, with all your slam buttons on one screen |

One feature can't be tested by hand: if a battle stops moving for three minutes, anyone can void it and every entry is refunded. `scripts/frozen.ts` does this on devnet with battles we left stuck on purpose, and the other player got the full entry back.

## If something goes wrong

| You see | Do this |
|---|---|
| "The test-SOL faucet is busy" | Wait a minute and try again. If you use a wallet, you can also get devnet SOL from [faucet.solana.com](https://faucet.solana.com) |
| The same message, again and again | One internet connection gets 12 top-ups an hour, so many private windows can use them up. Keep playing in the same browser instead. Running locally? Check that `FUNDER_SECRET` is set, its wallet has SOL, and restart `npm run dev` |
| Your wallet shows 0 SOL | It's probably on Mainnet. Switch it to Devnet |
| Phantom says "Failed to simulate" or "Proceeding is unsafe" | It is on Mainnet, so it can't check a devnet battle. Switch it to Devnet (step 21) and press the button again |
| "Waiting for Phantom" | Unlock it and approve Menko in its window. No window? Click its icon at the top of your browser, or press **Ask Phantom again** |
| "We couldn't reach Solana's test network" | Check your internet and try again. As a guest, Menko has already tried twice for you |
| Your wallet isn't in the list | Refresh after installing it. On a phone, open Menko inside the wallet app's browser |
| You cancelled the approval | Nothing was sent. Press the button again |
| You missed the 20-second slam | The battle still finishes. Your cards count at their normal value |
| You closed the tab mid-battle | Open the same link again. The battle can carry on from there |

## Why

Pack-battle sites are popular, and their players don't trust them. Reviews of one of them say "the 'pack bots' will win every time" and "provability fairness is complete lie". Those sites run the bots, odds and balances on their own servers, so nobody can check.

| Complaint | In Menko |
|---|---|
| The bots are rigged | A bot is labelled, paid for by whoever adds it, and draws from the same VRF output as you. If it wins, its share goes to the player who paid for it |
| Fairness can't be checked | The battle page recomputes every card in your browser, and lets you try to cheat |
| The site keeps a cut | The winner gets the whole pot |
| Withdrawals get reversed | Nothing to withdraw: the program pays the winner from the vault |

## How it works

```mermaid
flowchart LR
  A[Sit down<br/>entry goes to the vault] --> B[Table moves to the<br/>private rollup]
  B --> C[Rounds<br/>VRF deals the cards]
  C --> D[Slam, sealed<br/>20 seconds]
  D --> E[Bell<br/>slams shown, oracle prices]
  E --> F[Result goes back<br/>to Solana]
  F --> G[Vault pays<br/>the winner]
```

The entries wait in a vault that never leaves Solana. Only the table and its sealed box move to the rollup.

| MagicBlock product | Used for | Code |
|---|---|---|
| Ephemeral Rollups | Pulls, slams, reactions and the bell, with no fees or pop-ups | `delegate_battle`, `settle` |
| **Private Ephemeral Rollup** | Keeping every slam secret until the bell | `seal_battle`, `lock_box`, `slam_sealed` |
| VRF, inside the rollup | Every card, and every bot's slam | `request_round`, `round_callback` |
| Pricing Oracle | Slam and bell prices from 13 live feeds | `oracle.rs` |

Session keys are our own, inside the program (`set_session`): your wallet approves once, and your browser's key can then slam for that seat only.

**Sealed slams.** Each battle has a box, a small account that holds the slams. On the private rollup its permission is private with **no members**, so the rollup shows it to nobody, not even the player who slammed. The program refuses to deal a card until that lock is on. The battle itself stays public, so anyone can still watch. Bots are sealed too: half of the last VRF draw decides their slam, and that half goes straight into the box. At the bell the program opens the box, copies the slams and the missing half into the battle, and everything can be checked again.

**The slam:** `value × (1 ± 1000 × price move)`, kept between 0 and 3×. Why 1,000? We measured the feeds: over 20 seconds SOL, BTC and ETH typically moved 0.02–0.04% (`scripts/volatility.mjs`). Without the boost the market would almost never change a result.

**Speed:** in our test battles against a bot on the live site, click to payout took 35 to 49 seconds, and slams showed on screen in 0.5 to 2.7 seconds.

## Proof on devnet

Program: [`FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314`](https://explorer.solana.com/address/FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314?cluster=devnet)

**Every battle so far, with its links: [docs/BATTLES.md](docs/BATTLES.md).** 98 battles, 79 paid out, 44 of them sealed. Each row links the battle, the transaction that opened it and the one that paid or refunded it. `npx tsx scripts/ledger.ts` writes a fresh list; it only reads.

Below, two battles step by step: one sealed, one in the open.

### A sealed battle, with spies

`scripts/sealed.ts` played this battle ([`GTu3vxqdvX7t8ZcLZenFwBj2rZgnLLsJCgh4BLdkX4UV`](https://explorer.solana.com/address/GTu3vxqdvX7t8ZcLZenFwBj2rZgnLLsJCgh4BLdkX4UV?cluster=devnet)) on MagicBlock's private rollup. After the slams and before the bell, four different viewers tried to read them: a visitor, a signed-in stranger, the rival, and the player who slammed.

| What they tried | On the sealed box | On the public battle, as a control |
|---|---|---|
| Read the account | nothing | works |
| Read it in a batch with others | nothing | works |
| List the program's accounts | missing from the list | listed |
| Open the transaction | nothing | works |
| Listen for live updates (one spy) | 0 heard | 2 heard |

The spy also saved every transaction it could open and searched them after the bell. The random bytes for rounds 1 and 2, which are public, were in there. The secret half of round 3, which decides the bot's slam, was not.

| Step | Where | Link |
|---|---|---|
| Create, seal, join and add a bot | Solana | [transaction](https://explorer.solana.com/tx/5gsicXjhXpneLmcYiw88xzGbu7JGQY5GUWRZV2EFLQx4QXSCBJqSh7uqijnTQZRDy2xsv34FxMjEBwFq1MSijkdH?cluster=devnet) |
| Move the battle and its box to the private rollup | Solana | [transaction](https://explorer.solana.com/tx/VmsPNNdQurfE7TKusfHueUHKzi89QhMsxiFf1z2WR5ycpUB8RAkM8TKHe2egousEPWwdaUKKarj7vS36zLsn8dU?cluster=devnet) |
| `lock_box` | Private rollup | hidden |
| `request_round 1` | Private rollup | [transaction](https://explorer.solana.com/tx/5hQft9fD4SpejuA38fr3vnUGxyKD6z7WSHgycy5m22xUZn2XFW846oEAqsJsnUp9ht8uU2E57tJnGY5RafjNx4iq?cluster=custom&customUrl=https%3A%2F%2Fdevnet-tee.magicblock.app) |
| `request_round 2` | Private rollup | [transaction](https://explorer.solana.com/tx/5pdLShreQtXdjE9DxceiVuGF1ktwJLurSxup9xDU5J6fyJF2EkkEPTemB7NkffwbrZWWDPSXzrwURh14VhAqbDQj?cluster=custom&customUrl=https%3A%2F%2Fdevnet-tee.magicblock.app) |
| `request_round 3` | Private rollup | [transaction](https://explorer.solana.com/tx/4Q4x3tCHSgQJpr9GU4gsuaXa7t67Ys8NmC34H28eeaGkDgos8wA6n2Rtm1y3rD3UnUDxnUknRPiHZ2Bp5Dt54vqc?cluster=custom&customUrl=https%3A%2F%2Fdevnet-tee.magicblock.app) |
| `open_market` | Private rollup | [transaction](https://explorer.solana.com/tx/5pGgotg4K3jSUtsWvZU8PwMXhfQnNHzWMeJiMqmqDywebTR1PixfgMdTFKRNeG9vHVj7Bnmq9XnVX1MqnPW9UC3x?cluster=custom&customUrl=https%3A%2F%2Fdevnet-tee.magicblock.app) |
| `slam_sealed`, twice | Private rollup | hidden |
| `ring_bell` | Private rollup | hidden: it opened the box |
| `settle` | Private rollup | hidden: it carried the box |
| `payout` | Solana | [transaction](https://explorer.solana.com/tx/2SfbFHpmshjGehEQ2PXAowRGyVbdwppifH1PDxPiqmiteKE7euhTx4xuwPjip1QFxg1HrgH7oAhXU7XbgqpFtWra?cluster=devnet) |

"Hidden" means the private rollup won't show that transaction to anyone, because it touched the box. The program also refused to deal a card before the box was locked (`BoxNotLocked`).

### Every step of an open battle

One full battle with two human players and a bot (`FCW5zbtbHNugrYnqWyjGpyb2UKJ8fw2XkDQpSP9sD82C`), from `scripts/e2e.ts`. This one is played in the open, so every step has a public link. Player 2 signs once; a session key that holds no SOL makes their slam.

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
- An open table can only be delegated to MagicBlock's three devnet validators, a sealed one only to its private validator, and draws only come from MagicBlock's VRF queue.
- Odds are copied into the battle at creation, so they can't change mid-game.
- Prices are checked for account, owner, feed id, sign and age (30 seconds at most).
- If a battle stops moving for three minutes, anyone can void it and every entry is refunded.

**Limits.** Devnet only and not audited. Sealed slams rely on MagicBlock's secure hardware (a TEE) and its operator to keep the box shut, and on us not changing the program. The seat, the time of a slam and the cards are public; only the choice is hidden. Practice mode draws cards in your browser and is labelled as such; only its prices are live.

## Test it locally

This runs the site on your computer. It uses the Menko program that is already on devnet, so you don't have to deploy anything.

**You need** [Node.js](https://nodejs.org) 22.12 or newer, and Git. No Solana tools.

**1. Get the code**

```bash
git clone https://github.com/Alike001/menko
cd menko/app
npm install
```

**2. Make a test wallet**

```bash
npm run setup
```

This creates a new devnet wallet, writes it to `app/.env.local` and prints its address. It never touches your own wallet.

**3. Give it free test SOL**

Open [faucet.solana.com](https://faucet.solana.com), choose **Devnet**, paste the address and ask for 1 SOL. Run `npm run setup` again to see the balance. Each new guest gets 0.06 SOL from it, so 1 SOL is about 16 guests.

**4. Start the site**

```bash
npm run dev
```

Open http://localhost:5173 and follow [Test every feature](#test-every-feature), using your local address instead of the live one. To scan the QR code with a phone on the same Wi-Fi, start with `npm run dev -- --host` and open the "Network" address it prints on your computer.

In a hurry? Skip steps 2 and 3. Practice works without them, and so do battles with a wallet that already has devnet SOL.

### Environment variables

They go in `app/.env.local`. [`app/.env.example`](app/.env.example) lists them all. Restart `npm run dev` after a change.

| Variable | Needed? | What it does | Default |
|---|---|---|---|
| `FUNDER_SECRET` | For guest play and **Get test SOL** | Secret key of the devnet wallet that hands out test SOL, as a list of 64 numbers. `npm run setup` fills it in | none |
| `BASE_RPC` | No | Solana devnet address used by the faucet | `https://rpc.magicblock.app/devnet` |
| `VITE_BASE_RPC` | No | Solana devnet address used by the browser. Visitors can see it, so don't put a private API key in it | `https://rpc.magicblock.app/devnet` |
| `VITE_PRIVATE_RPC` | No | MagicBlock private rollup that sealed battles run on | `https://devnet-tee.magicblock.app` |
| `VITE_ER_RPC` | No | MagicBlock rollup for open battles and live prices | `https://devnet-eu.magicblock.app` |
| `VITE_ER_VALIDATOR` | No | The validator behind that rollup. Change both together | `MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e` |

Never commit `.env.local` (git already ignores it), and never use a wallet that holds real money.

### Run the automatic tests

These play on devnet with the same test wallet, so do steps 2 and 3 first. They use less than 0.1 SOL.

```bash
cd ../scripts
npm install
KEYPAIR=../dev.keypair.json npx tsx e2e.ts eu      # a full battle plus 9 cheat attempts
KEYPAIR=../dev.keypair.json npx tsx sealed.ts      # a sealed battle, with spies trying to read the slams
KEYPAIR=../dev.keypair.json npx tsx cancel.ts      # the refund path
KEYPAIR=../dev.keypair.json npx tsx frozen.ts      # voids and refunds your battles that got stuck, if any
npx tsx ledger.ts                                  # lists every battle with its links into docs/BATTLES.md (sends nothing)
```

`KEYPAIR` is the wallet file that pays. `BASE_RPC` works here too, and defaults to `https://api.devnet.solana.com`.

### Work on the program

This part needs [Rust and the Solana CLI](https://solana.com/docs/intro/installation). Run it from the repo's main folder.

```bash
cargo test --manifest-path programs/menko/Cargo.toml --lib
cargo build-sbf --arch v3 --manifest-path programs/menko/Cargo.toml   # devnet rejects v0 builds
```

| Folder | What's in it |
|---|---|
| `programs/menko` | The Anchor program |
| `app` | The web app and its MDX docs (`app/src/docs`) |
| `scripts` | Devnet test runs |
| `docs` | [What broke along the way](docs/SPIKE.md) and the [design notes](docs/DESIGN.md) |

## License

Menko is open source under the [MIT License](LICENSE). You can use, change and share the code, as long as you keep the copyright notice.
