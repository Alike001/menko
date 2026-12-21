# Phase 0 spike log

Goal: prove the five MagicBlock pieces Menko depends on work on devnet before any UI is built.

| # | Check | Result | Notes |
|---|-------|--------|-------|
| 1 | Pricing Oracle readable on the ERs | PASS (2026-12-20) | 13 feeds (SOL BTC ETH JUP BONK WIF PENGU HYPE TRUMP JTO RAY PYTH POPCAT) live on devnet-as, devnet-eu, devnet-us and devnet; owner `PriCems…`, 144-byte accounts, publish time within seconds. devnet-eu runs validator 2.2.0, the others 2.1.3. |
| 2 | Delegate battle to an ER | PASS | `delegate_battle` pins the validator (devnet-as `MAS1Dt9…`) via remaining accounts; the ER sees the account within ~1 s. |
| 3 | VRF request + callback inside the ER | PASS | Ephemeral queue `5hBR571…`, scoped identity. Callback lands 3.2–4.4 s after the request: the UI must cover this with the pack-tear animation (and can pre-request the next round during the reveal). |
| 4 | Market minute + bell read prices on the ER | PASS | `open_market` / `ring_bell` read 5 feeds as remaining accounts; values matched the live prices. |
| 5 | Commit + undelegate, then payout from the vault on Solana | PASS | Battle owner returns to Menko on Solana within seconds; `payout` pays the pot and closes the vault. |
| 6 | Hydra crank driving rounds | deferred | Not needed for the core loop: every step is permissionless and time-gated, so the web client (or any spectator) advances the battle. Revisit as an upgrade. |

## Findings and fixes

- `anchor-lang = "=1.0.2"` alone resolves the macro crates (`anchor-derive-accounts`, `anchor-syn`, …) to 1.2.2, whose `init` codegen calls `system_program::create_account_allow_prefund`, which 1.0.2 lacks. Fix: `cargo update -p <crate> --precise 1.0.2` for every anchor macro crate (Cargo.lock is committed).
- `ephemeral-rollups-sdk 0.18.2` has no `idl-build` feature; do not forward it.
- The oracle's stored exponent is wrong; Menko takes exponents from `pyth_lazer_list.json` (BONK is 10, the rest 8).
- Devnet now refuses new SBPF v0 deployments (`Detected sbpf_version required by the executable which are not enabled`). Build with `cargo build-sbf --arch v3`; MagicBlock's own oracle program is v3 and the ERs run it.
- `Battle` (~1.1 KB) and `Pack` overflowed the 4 KB stack in `create_battle` (v0: access violation at 0x0; v3: "account data too small for instruction"). Fix: `Box<Account<…>>` for both.
- `anchor idl build -o` needs the output directory to exist.

> Update 2026-12-21: the program gained the Slam move, fixed ER validators and a fixed VRF queue; REVEAL is 1 s and the window 20 s. Growing the program needed `solana program extend` before the upgrade. devnet-eu draws took 1.3–2.2 s against 2.6–4.0 s on devnet-as from our location, so the app uses devnet-eu.

## First full run (2026-12-20, devnet-as)

Battle `G85bJ5Fkrf9EHhCeVxwgZn1mrSu2wKp4BqMyG559cnpE`: create → bot → delegate → 3 VRF rounds → market minute → bell ($41.41 vs $64.97, bot won) → settle → payout (status 6). Explorer links: `scripts/out/`.

Gate: core loop works on devnet. UI work can start.
