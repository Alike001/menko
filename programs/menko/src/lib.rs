//! Menko: pack battles for real crypto, on MagicBlock.
//!
//! Players open the same pack round by round. Every pull is drawn by MagicBlock VRF
//! inside an Ephemeral Rollup. Every card is an amount of a real asset, valued at the
//! live price from the MagicBlock Pricing Oracle when the bell rings. The highest total
//! (or the lowest, in Crazy mode) takes the pot. Entries never leave a vault on Solana
//! that is never delegated; the result is committed back to Solana before anyone is paid.
use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral, vrf, vrf_callback};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;
use ephemeral_rollups_sdk::vrf::{
    self as mbvrf,
    consts::program_identity_pubkey,
    instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
    types::SerializableAccountMeta,
};

pub mod error;
pub mod oracle;
pub mod state;

use error::MenkoError;
use oracle::{read_price, value_micro_usd, ASSETS};
pub use state::*;

declare_id!("FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314");

pub const PACK_SEED: &[u8] = b"pack";
pub const BATTLE_SEED: &[u8] = b"battle";
pub const VAULT_SEED: &[u8] = b"vault";

/// MagicBlock's devnet ER validators (Asia, Europe, US). A battle can't be handed to anyone else.
pub const ER_VALIDATORS: [Pubkey; 3] = [
    pubkey!("MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57"),
    pubkey!("MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e"),
    pubkey!("MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd"),
];

const PROGRAM_IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);

#[ephemeral]
#[program]
pub mod menko {
    use super::*;

    // ───────────────────────────── Solana (base layer) ─────────────────────────────

    /// Publish a pack. Packs are immutable: new odds mean a new pack (new version).
    pub fn create_pack(
        ctx: Context<CreatePack>,
        name: [u8; 24],
        version: u16,
        price_lamports: u64,
        items: Vec<PackItem>,
    ) -> Result<()> {
        require!(!items.is_empty() && items.len() <= MAX_ITEMS, MenkoError::BadPack);
        require!(price_lamports > 0, MenkoError::BadPack);
        let mut total: u32 = 0;
        let mut arr = [PackItem::default(); MAX_ITEMS];
        for (i, it) in items.iter().enumerate() {
            require!((it.asset as usize) < ASSETS.len(), MenkoError::UnknownAsset);
            require!(it.weight > 0 && it.qty_nano > 0, MenkoError::BadPack);
            total = total.checked_add(it.weight as u32).ok_or(MenkoError::MathOverflow)?;
            arr[i] = *it;
        }
        let pack = &mut ctx.accounts.pack;
        pack.authority = ctx.accounts.authority.key();
        pack.name = name;
        pack.version = version;
        pack.price_lamports = price_lamports;
        pack.item_count = items.len() as u8;
        pack.total_weight = total;
        pack.items = arr;
        pack.bump = ctx.bumps.pack;
        Ok(())
    }

    /// Open a battle on a pack and take seat 0. The entry goes into the battle's vault.
    pub fn create_battle(
        ctx: Context<CreateBattle>,
        seed: u64,
        seat_count: u8,
        rounds: u8,
        mode: u8,
        teams: u8,
    ) -> Result<()> {
        require!(
            (2..=MAX_SEATS as u8).contains(&seat_count) && (1..=MAX_ROUNDS as u8).contains(&rounds),
            MenkoError::BadBattleConfig
        );
        require!(mode <= mode::CRAZY && teams <= teams::TWO_V_TWO, MenkoError::BadBattleConfig);
        require!(teams == teams::FREE_FOR_ALL || seat_count == 4, MenkoError::BadTeams);

        let pack = &ctx.accounts.pack;
        let now = Clock::get()?.unix_timestamp;
        let creator = ctx.accounts.creator.key();
        let b = &mut ctx.accounts.battle;
        b.seed = seed;
        b.creator = creator;
        b.pack = pack.key();
        b.pack_version = pack.version;
        b.entry_lamports = pack.price_lamports;
        b.mode = mode;
        b.teams = teams;
        b.seat_count = seat_count;
        b.rounds = rounds;
        b.joined = 1;
        b.status = status::OPEN;
        b.seats = [Pubkey::default(); MAX_SEATS];
        b.seats[0] = creator;
        b.is_bot = [false; MAX_SEATS];
        b.item_count = pack.item_count;
        b.total_weight = pack.total_weight;
        b.items = pack.items;
        b.pulls = [[NO_PULL; MAX_ROUNDS]; MAX_SEATS];
        b.created_at = now;
        b.bump = ctx.bumps.battle;
        b.vault_bump = ctx.bumps.vault;

        let v = &mut ctx.accounts.vault;
        v.battle = b.key();
        v.bump = ctx.bumps.vault;

        pay_entry(
            &ctx.accounts.creator.to_account_info(),
            &ctx.accounts.vault.to_account_info(),
            &ctx.accounts.system_program,
            pack.price_lamports,
        )
    }

    /// Take an empty seat.
    pub fn join_battle(ctx: Context<JoinBattle>, seat: u8) -> Result<()> {
        let player = ctx.accounts.player.key();
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::OPEN, MenkoError::WrongStage);
        require!(!b.seats[..b.seat_count as usize].contains(&player), MenkoError::AlreadySeated);
        take_seat(b, seat, player, false)?;
        let entry = b.entry_lamports;
        pay_entry(
            &ctx.accounts.player.to_account_info(),
            &ctx.accounts.vault.to_account_info(),
            &ctx.accounts.system_program,
            entry,
        )
    }

    /// Fill an empty seat with an open bot. The creator pays the seat and owns its winnings.
    /// The bot pulls from the same VRF draw as everyone else: no edge, fully visible.
    pub fn add_bot(ctx: Context<JoinBattle>, seat: u8) -> Result<()> {
        let player = ctx.accounts.player.key();
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::OPEN, MenkoError::WrongStage);
        require_keys_eq!(player, b.creator, MenkoError::NotCreator);
        take_seat(b, seat, player, true)?;
        let entry = b.entry_lamports;
        pay_entry(
            &ctx.accounts.player.to_account_info(),
            &ctx.accounts.vault.to_account_info(),
            &ctx.accounts.system_program,
            entry,
        )
    }

    /// Let a key kept in the player's browser slam for this seat, so a wallet signs once to sit
    /// down and never again. Only the seat's owner can set it, and only before the table is delegated.
    pub fn set_session(ctx: Context<SetSession>, seat: u8, session: Pubkey) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::OPEN || b.status == status::FULL, MenkoError::WrongStage);
        let s = seat as usize;
        require!(
            s < b.seat_count as usize && !b.is_bot[s] && b.seats[s] == ctx.accounts.owner.key(),
            MenkoError::NotSeatOwner
        );
        b.sessions[s] = session;
        Ok(())
    }

    /// Move a full battle into the Ephemeral Rollup. Anyone can call it.
    pub fn delegate_battle(ctx: Context<DelegateBattle>, creator: Pubkey, seed: u64) -> Result<()> {
        {
            require_keys_eq!(*ctx.accounts.battle.owner, crate::ID, MenkoError::WrongStage);
            let data = ctx.accounts.battle.try_borrow_data()?;
            let b = Battle::try_deserialize(&mut &data[..])?;
            require!(b.status == status::FULL, MenkoError::WrongStage);
        }
        let validator = ctx.remaining_accounts.first().ok_or(MenkoError::UnknownValidator)?.key();
        require!(ER_VALIDATORS.contains(&validator), MenkoError::UnknownValidator);
        ctx.accounts.delegate_battle(
            &ctx.accounts.payer,
            &[BATTLE_SEED, creator.as_ref(), &seed.to_le_bytes()],
            DelegateConfig { validator: Some(validator), ..Default::default() },
        )?;
        Ok(())
    }

    /// After the result is committed back to Solana: pay the winners from the vault.
    /// Remaining accounts: the owner of every seat, in seat order (writable).
    pub fn payout<'info>(ctx: Context<'info, Payout<'info>>) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::DONE, MenkoError::WrongStage);
        let n = b.seat_count as usize;
        require!(ctx.remaining_accounts.len() >= n, MenkoError::BadSeatAccounts);
        for i in 0..n {
            require_keys_eq!(ctx.remaining_accounts[i].key(), b.seats[i], MenkoError::BadSeatAccounts);
        }
        let vault_info = ctx.accounts.vault.to_account_info();
        let rent_min = Rent::get()?.minimum_balance(vault_info.data_len());
        let pot = vault_info.lamports().saturating_sub(rent_min);
        let winners = b.winner_mask.count_ones() as u64;
        require!(winners > 0, MenkoError::WrongStage);
        let share = pot / winners;
        for i in 0..n {
            if b.winner_mask & (1 << i) != 0 && share > 0 {
                vault_info.sub_lamports(share)?;
                ctx.remaining_accounts[i].add_lamports(share)?;
            }
        }
        b.status = status::PAID;
        emit!(Paid { battle: b.key(), winner_mask: b.winner_mask, share });
        Ok(())
    }

    /// Cancel a battle that never filled, or refund one voided on the ER: every entry goes back.
    /// The creator can cancel any time while open; anyone can after OPEN_TIMEOUT_SECS.
    /// Remaining accounts: the owner of every seat, in seat order (writable).
    pub fn cancel_battle<'info>(ctx: Context<'info, Payout<'info>>) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        let now = Clock::get()?.unix_timestamp;
        if b.status != status::VOID {
            require!(b.status == status::OPEN, MenkoError::WrongStage);
            let is_creator = ctx.accounts.caller.key() == b.creator;
            require!(
                is_creator || now >= b.created_at.saturating_add(OPEN_TIMEOUT_SECS),
                MenkoError::CannotCancel
            );
        }
        let n = b.seat_count as usize;
        require!(ctx.remaining_accounts.len() >= n, MenkoError::BadSeatAccounts);
        let vault_info = ctx.accounts.vault.to_account_info();
        for i in 0..n {
            if b.seats[i] != Pubkey::default() {
                require_keys_eq!(ctx.remaining_accounts[i].key(), b.seats[i], MenkoError::BadSeatAccounts);
                vault_info.sub_lamports(b.entry_lamports)?;
                ctx.remaining_accounts[i].add_lamports(b.entry_lamports)?;
            }
        }
        b.status = status::CANCELLED;
        Ok(())
    }

    // ─────────────────────────── Ephemeral Rollup ───────────────────────────

    /// Ask MagicBlock VRF for the next round's pulls. Anyone can call it (players,
    /// spectators, a crank): it only works when the next round is due.
    pub fn request_round(ctx: Context<RequestRound>, client_seed: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::FULL || b.status == status::PULLING, MenkoError::WrongStage);
        require!(b.round < b.rounds, MenkoError::WrongStage);
        require!(now >= b.next_at, MenkoError::TooEarly);
        if b.vrf_pending != 0 {
            require!(
                now >= b.vrf_requested_at.saturating_add(VRF_RETRY_SECS),
                MenkoError::DrawInFlight
            );
        }
        b.status = status::PULLING;
        b.vrf_nonce = b.vrf_nonce.wrapping_add(1);
        b.vrf_pending = b.round + 1;
        b.vrf_requested_at = now;
        let round = b.round;
        let nonce = b.vrf_nonce;

        let mut caller_seed = [client_seed; 32];
        caller_seed[..8].copy_from_slice(&b.seed.to_le_bytes());
        caller_seed[8] = round;
        caller_seed[9] = nonce;

        let ix = create_request_randomness_ix_const(
            RequestRandomnessParams {
                payer: ctx.accounts.payer.key(),
                oracle_queue: ctx.accounts.oracle_queue.key(),
                callback_program_id: crate::ID,
                callback_discriminator: instruction::RoundCallback::DISCRIMINATOR.to_vec(),
                caller_seed,
                accounts_metas: Some(vec![SerializableAccountMeta {
                    pubkey: ctx.accounts.battle.key(),
                    is_signer: false,
                    is_writable: true,
                }]),
                callback_args: Some(vec![round, nonce]),
            },
            PROGRAM_IDENTITY,
        );
        ctx.accounts.invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }

    /// VRF callback: deal one card to every seat for this round.
    pub fn round_callback(
        ctx: Context<RoundCallback>,
        randomness: [u8; 32],
        round: u8,
        nonce: u8,
    ) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        // Ignore late or superseded draws instead of failing (idempotent).
        if b.status != status::PULLING
            || b.vrf_pending != round + 1
            || b.round != round
            || b.vrf_nonce != nonce
        {
            msg!("menko: ignored stale draw round={} nonce={}", round, nonce);
            return Ok(());
        }
        for seat in 0..b.seat_count as usize {
            // Each seat reads its own 4 bytes of this round's VRF output.
            let o = seat * 4;
            let word = u32::from_le_bytes([randomness[o], randomness[o + 1], randomness[o + 2], randomness[o + 3]]);
            let roll = word % b.total_weight;
            b.pulls[seat][round as usize] = pick_item(&b.items[..b.item_count as usize], roll);
        }
        b.randomness[round as usize] = randomness;
        b.round = round + 1;
        b.vrf_pending = 0;
        let now = Clock::get()?.unix_timestamp;
        b.next_at = now.saturating_add(REVEAL_SECS);
        b.last_progress_at = now;
        if b.round == b.rounds {
            b.status = status::PULLED;
        }
        emit!(RoundDrawn { battle: b.key(), round, pulls: b.pulls.map(|p| p[round as usize]) });
        Ok(())
    }

    /// Open the slam window: snapshot every card's live price. Bots slam right away, with the
    /// card and direction taken from the last round's VRF output, so nobody steers them.
    /// Remaining accounts: the oracle feed of each asset in the pack (any order).
    pub fn open_market<'info>(ctx: Context<'info, MarketStep<'info>>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::PULLED, MenkoError::WrongStage);
        require!(now >= b.next_at, MenkoError::TooEarly);
        b.open_prices = snapshot_prices(b, ctx.remaining_accounts, now)?;
        let last = b.randomness[b.rounds as usize - 1];
        for seat in 0..b.seat_count as usize {
            if b.is_bot[seat] {
                let (card, dir) = bot_slam(last[16 + seat], b.rounds);
                let price = b.open_prices[b.pulls[seat][card as usize] as usize];
                b.slams[seat] = Slam { card, dir, price };
            }
        }
        b.bell_at = now.saturating_add(MARKET_SECS);
        b.last_progress_at = now;
        b.status = status::MARKET;
        Ok(())
    }

    /// The player's move: slam one of your cards and call its price up or down. From this
    /// moment its move counts SLAM_BOOST times. One slam per seat, and it can't be undone.
    /// Remaining accounts: the oracle feed of the slammed card's asset.
    pub fn slam<'info>(
        ctx: Context<'info, MarketStep<'info>>,
        seat: u8,
        card: u8,
        direction: u8,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::MARKET && now < b.bell_at, MenkoError::WrongStage);
        let s = seat as usize;
        require!(
            s < b.seat_count as usize
                && !b.is_bot[s]
                && can_play(b, s, &ctx.accounts.caller.key())
                && card < b.rounds
                && (direction == dir::UP || direction == dir::DOWN)
                && b.slams[s].dir == dir::NONE,
            MenkoError::BadSlam
        );
        let asset = b.items[b.pulls[s][card as usize] as usize].asset;
        let feed = ctx.remaining_accounts.first().ok_or(MenkoError::MissingPriceFeed)?;
        let price = read_price(asset, feed, now)?;
        b.slams[s] = Slam { card, dir: direction, price };
        emit!(Slammed { battle: b.key(), seat, card, direction, price });
        Ok(())
    }

    /// Ring the bell: value every card at the live price and pick the winners.
    /// Remaining accounts: the oracle feed of each asset in the pack (any order).
    pub fn ring_bell<'info>(ctx: Context<'info, MarketStep<'info>>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.battle;
        require!(b.status == status::MARKET, MenkoError::WrongStage);
        require!(now >= b.bell_at, MenkoError::TooEarly);
        let prices = snapshot_prices(b, ctx.remaining_accounts, now)?;
        b.bell_prices = prices;

        let n = b.seat_count as usize;
        let mut values = [0u64; MAX_SEATS];
        for (seat, value) in values.iter_mut().enumerate().take(n) {
            let mut total: u64 = 0;
            for r in 0..b.rounds as usize {
                let idx = b.pulls[seat][r];
                if idx == NO_PULL {
                    continue;
                }
                let it = b.items[idx as usize];
                let mut v = value_micro_usd(it.asset, it.qty_nano, prices[idx as usize])?;
                let slam = b.slams[seat];
                if slam.dir != dir::NONE && slam.card as usize == r {
                    v = slam_value(v, slam, prices[idx as usize])?;
                }
                total = total.checked_add(v).ok_or(MenkoError::MathOverflow)?;
            }
            *value = total;
        }
        b.values = values;
        b.winner_mask = winners(&values, n, b.mode, b.teams);
        b.status = status::DONE;
        emit!(BellRung { battle: b.key(), values, winner_mask: b.winner_mask });
        Ok(())
    }

    /// Live reactions from players and spectators: free and instant on the ER.
    pub fn react(ctx: Context<React>, emoji: u8) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        let slot = (b.reaction_seq as usize) % MAX_REACTIONS;
        b.reactions[slot] = Reaction { who: ctx.accounts.who.key(), emoji };
        b.reaction_seq = b.reaction_seq.wrapping_add(1);
        Ok(())
    }

    /// Void a battle that stopped moving on the ER (VRF or oracle outage), so it can be
    /// committed back and every entry refunded on Solana. Anyone can call it.
    pub fn abandon(ctx: Context<MarketStep>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.battle;
        require!(
            matches!(b.status, status::FULL | status::PULLING | status::PULLED | status::MARKET),
            MenkoError::WrongStage
        );
        require!(now >= b.last_progress_at.saturating_add(ABANDON_SECS), MenkoError::TooEarly);
        b.status = status::VOID;
        Ok(())
    }

    /// Commit the finished (or voided) battle back to Solana and release it from the ER.
    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        let st = ctx.accounts.battle.status;
        require!(st == status::DONE || st == status::VOID, MenkoError::WrongStage);
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.battle.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
}

// ───────────────────────────── helpers ─────────────────────────────

/// The seat's owner, or the session key the owner chose for this battle.
fn can_play(b: &Battle, seat: usize, who: &Pubkey) -> bool {
    b.seats[seat] == *who || (b.sessions[seat] != Pubkey::default() && b.sessions[seat] == *who)
}

fn take_seat(b: &mut Battle, seat: u8, owner: Pubkey, bot: bool) -> Result<()> {
    let s = seat as usize;
    require!(s < b.seat_count as usize && b.seats[s] == Pubkey::default(), MenkoError::SeatTaken);
    b.seats[s] = owner;
    b.is_bot[s] = bot;
    b.joined += 1;
    if b.joined == b.seat_count {
        b.status = status::FULL;
        b.last_progress_at = Clock::get()?.unix_timestamp;
    }
    Ok(())
}

fn pay_entry<'info>(
    from: &AccountInfo<'info>,
    vault: &AccountInfo<'info>,
    system_program: &Program<'info, System>,
    lamports: u64,
) -> Result<()> {
    anchor_lang::system_program::transfer(
        CpiContext::new(
            system_program.key(),
            anchor_lang::system_program::Transfer { from: from.clone(), to: vault.clone() },
        ),
        lamports,
    )
}

fn pick_item(items: &[PackItem], mut roll: u32) -> u8 {
    for (i, it) in items.iter().enumerate() {
        let w = it.weight as u32;
        if roll < w {
            return i as u8;
        }
        roll -= w;
    }
    (items.len() - 1) as u8
}

/// A bot's slam from one VRF byte: low bit = direction, the rest = card.
fn bot_slam(byte: u8, rounds: u8) -> (u8, u8) {
    ((byte >> 1) % rounds, if byte & 1 == 0 { dir::UP } else { dir::DOWN })
}

/// Value of a slammed card: base x (1 + SLAM_BOOST x move in the called direction),
/// kept between 0 and SLAM_MAX_MULT x base.
pub fn slam_value(base: u64, slam: Slam, bell_price: i64) -> Result<u64> {
    require!(slam.price > 0, MenkoError::BadPriceData);
    let start = slam.price as i128;
    let mut diff = bell_price as i128 - start;
    if slam.dir == dir::DOWN {
        diff = -diff;
    }
    let base = base as i128;
    let boosted = diff
        .checked_mul(SLAM_BOOST)
        .and_then(|d| d.checked_add(start))
        .and_then(|d| d.checked_mul(base))
        .ok_or(MenkoError::MathOverflow)?
        / start;
    u64::try_from(boosted.clamp(0, base * SLAM_MAX_MULT)).map_err(|_| MenkoError::MathOverflow.into())
}

fn snapshot_prices(b: &Battle, feeds: &[AccountInfo], now: i64) -> Result<[i64; MAX_ITEMS]> {
    let mut out = [0i64; MAX_ITEMS];
    for i in 0..b.item_count as usize {
        let asset = b.items[i].asset;
        let want = ASSETS[asset as usize].feed;
        let feed = feeds.iter().find(|a| a.key() == want).ok_or(MenkoError::MissingPriceFeed)?;
        out[i] = read_price(asset, feed, now)?;
    }
    Ok(out)
}

/// Bitmask of winning seats. Ties share. Crazy mode: lowest wins. 2v2: team totals.
pub fn winners(values: &[u64; MAX_SEATS], n: usize, mode: u8, teams_mode: u8) -> u8 {
    let better = |a: u64, b: u64| if mode == mode::CRAZY { a < b } else { a > b };
    if teams_mode == teams::TWO_V_TWO && n == 4 {
        let a = values[0].saturating_add(values[1]);
        let c = values[2].saturating_add(values[3]);
        return if a == c {
            0b1111
        } else if better(a, c) {
            0b0011
        } else {
            0b1100
        };
    }
    let mut best = values[0];
    for &v in values.iter().take(n).skip(1) {
        if better(v, best) {
            best = v;
        }
    }
    let mut mask = 0u8;
    for (i, &v) in values.iter().enumerate().take(n) {
        if v == best {
            mask |= 1 << i;
        }
    }
    mask
}

// ───────────────────────────── accounts ─────────────────────────────

#[derive(Accounts)]
#[instruction(name: [u8; 24], version: u16)]
pub struct CreatePack<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Pack::INIT_SPACE,
        seeds = [PACK_SEED, authority.key().as_ref(), &name, &version.to_le_bytes()],
        bump
    )]
    pub pack: Box<Account<'info, Pack>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(seed: u64)]
pub struct CreateBattle<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    pub pack: Box<Account<'info, Pack>>,
    #[account(
        init,
        payer = creator,
        space = 8 + Battle::INIT_SPACE,
        seeds = [BATTLE_SEED, creator.key().as_ref(), &seed.to_le_bytes()],
        bump
    )]
    pub battle: Box<Account<'info, Battle>>,
    #[account(
        init,
        payer = creator,
        space = 8 + Vault::INIT_SPACE,
        seeds = [VAULT_SEED, battle.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinBattle<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        mut,
        seeds = [BATTLE_SEED, battle.creator.as_ref(), &battle.seed.to_le_bytes()],
        bump = battle.bump
    )]
    pub battle: Box<Account<'info, Battle>>,
    #[account(mut, seeds = [VAULT_SEED, battle.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetSession<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [BATTLE_SEED, battle.creator.as_ref(), &battle.seed.to_le_bytes()],
        bump = battle.bump
    )]
    pub battle: Box<Account<'info, Battle>>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(creator: Pubkey, seed: u64)]
pub struct DelegateBattle<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: the battle PDA; its state is checked in the handler before delegation.
    #[account(mut, del, seeds = [BATTLE_SEED, creator.as_ref(), &seed.to_le_bytes()], bump)]
    pub battle: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Payout<'info> {
    pub caller: Signer<'info>,
    #[account(
        mut,
        seeds = [BATTLE_SEED, battle.creator.as_ref(), &battle.seed.to_le_bytes()],
        bump = battle.bump
    )]
    pub battle: Box<Account<'info, Battle>>,
    #[account(
        mut,
        close = creator,
        seeds = [VAULT_SEED, battle.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    /// CHECK: receives the vault's rent when it closes.
    #[account(mut, address = battle.creator)]
    pub creator: UncheckedAccount<'info>,
}

#[vrf]
#[derive(Accounts)]
pub struct RequestRound<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub battle: Box<Account<'info, Battle>>,
    /// CHECK: VRF oracle queue (the delegated queue on the ER).
    #[account(
        mut,
        address = mbvrf::consts::DEFAULT_EPHEMERAL_QUEUE
    )]
    pub oracle_queue: UncheckedAccount<'info>,
}

#[vrf_callback]
#[derive(Accounts)]
pub struct RoundCallback<'info> {
    #[account(mut)]
    pub battle: Box<Account<'info, Battle>>,
}

#[derive(Accounts)]
pub struct MarketStep<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub battle: Box<Account<'info, Battle>>,
}

#[derive(Accounts)]
pub struct React<'info> {
    pub who: Signer<'info>,
    #[account(mut)]
    pub battle: Box<Account<'info, Battle>>,
}

#[commit]
#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub battle: Box<Account<'info, Battle>>,
}

// ───────────────────────────── events ─────────────────────────────

#[event]
pub struct RoundDrawn {
    pub battle: Pubkey,
    pub round: u8,
    pub pulls: [u8; MAX_SEATS],
}

#[event]
pub struct Slammed {
    pub battle: Pubkey,
    pub seat: u8,
    pub card: u8,
    pub direction: u8,
    pub price: i64,
}

#[event]
pub struct BellRung {
    pub battle: Pubkey,
    pub values: [u64; MAX_SEATS],
    pub winner_mask: u8,
}

#[event]
pub struct Paid {
    pub battle: Pubkey,
    pub winner_mask: u8,
    pub share: u64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn winners_free_for_all_and_ties() {
        assert_eq!(winners(&[5, 9, 3, 0], 3, mode::NORMAL, teams::FREE_FOR_ALL), 0b010);
        assert_eq!(winners(&[9, 9, 3, 0], 3, mode::NORMAL, teams::FREE_FOR_ALL), 0b011);
        assert_eq!(winners(&[5, 9, 3, 0], 3, mode::CRAZY, teams::FREE_FOR_ALL), 0b100);
    }

    #[test]
    fn slam_boosts_and_clamps() {
        let up = Slam { card: 0, dir: dir::UP, price: 1_000_000 };
        let down = Slam { dir: dir::DOWN, ..up };
        // +0.03% on the market = +30% on the card, or -30% if you called it down.
        assert_eq!(slam_value(1_000, up, 1_000_300).unwrap(), 1_300);
        assert_eq!(slam_value(1_000, down, 1_000_300).unwrap(), 700);
        assert_eq!(slam_value(1_000, up, 1_000_000).unwrap(), 1_000);
        // Never below zero, never above 3x.
        assert_eq!(slam_value(1_000, down, 1_500_000).unwrap(), 0);
        assert_eq!(slam_value(1_000, up, 1_500_000).unwrap(), 3_000);
    }

    #[test]
    fn bots_slam_a_card_they_hold() {
        for byte in 0..=255u8 {
            let (card, d) = bot_slam(byte, 3);
            assert!(card < 3 && (d == dir::UP || d == dir::DOWN));
        }
    }

    #[test]
    fn winners_two_v_two() {
        assert_eq!(winners(&[5, 5, 3, 3], 4, mode::NORMAL, teams::TWO_V_TWO), 0b0011);
        assert_eq!(winners(&[5, 5, 3, 3], 4, mode::CRAZY, teams::TWO_V_TWO), 0b1100);
        assert_eq!(winners(&[5, 1, 3, 3], 4, mode::NORMAL, teams::TWO_V_TWO), 0b1111);
    }

    #[test]
    fn pick_item_respects_weights() {
        let items = [
            PackItem { asset: 0, rarity: 0, weight: 70, qty_nano: 1 },
            PackItem { asset: 1, rarity: 1, weight: 25, qty_nano: 1 },
            PackItem { asset: 2, rarity: 3, weight: 5, qty_nano: 1 },
        ];
        assert_eq!(pick_item(&items, 0), 0);
        assert_eq!(pick_item(&items, 69), 0);
        assert_eq!(pick_item(&items, 70), 1);
        assert_eq!(pick_item(&items, 94), 1);
        assert_eq!(pick_item(&items, 95), 2);
        assert_eq!(pick_item(&items, 99), 2);
    }

    #[test]
    fn value_uses_feed_list_exponent() {
        // 0.5 SOL at $60.05879766 (expo 8) = $30.02939883 → 30_029_398 micro-USD
        assert_eq!(value_micro_usd(0, 500_000_000, 6_005_879_766).unwrap(), 30_029_398);
        // 1,000,000 BONK at $0.0000020050 (expo 10, price 20050) = $2.005
        assert_eq!(value_micro_usd(4, 1_000_000 * 1_000_000_000, 20_050).unwrap(), 2_005_000);
    }
}
