use anchor_lang::prelude::*;

pub const MAX_SEATS: usize = 4;
pub const MAX_ROUNDS: usize = 5;
pub const MAX_ITEMS: usize = 12;
pub const MAX_REACTIONS: usize = 8;
pub const NO_PULL: u8 = u8::MAX;

/// Seconds a round stays on screen before the next one can be requested.
pub const REVEAL_SECS: i64 = 1;
/// Length of the slam window between the last pull and the bell.
pub const MARKET_SECS: i64 = 20;
/// A slammed card's price move counts this many times (0.03% on the market = 30% on the card).
pub const SLAM_BOOST: i128 = 1_000;
/// A slammed card is worth at most this many times its normal value (and never less than 0).
pub const SLAM_MAX_MULT: i128 = 3;
/// A VRF request older than this can be replaced (the old callback is then ignored).
pub const VRF_RETRY_SECS: i64 = 8;
/// An unfilled battle can be cancelled by anyone after this long.
pub const OPEN_TIMEOUT_SECS: i64 = 600;
/// A battle with no progress for this long on the ER can be voided and refunded.
pub const ABANDON_SECS: i64 = 180;
/// Oracle prices older than this (vs the ER clock) are rejected.
pub const MAX_PRICE_AGE_SECS: i64 = 30;

/// One possible card in a pack: an amount of a real asset, with a draw weight.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace, PartialEq, Eq, Debug)]
pub struct PackItem {
    /// Index into `ASSETS`.
    pub asset: u8,
    /// 0 common, 1 rare, 2 epic, 3 legendary (display only).
    pub rarity: u8,
    /// Relative draw weight (> 0).
    pub weight: u16,
    /// Amount of the asset, in nano-units (1e-9 of one token).
    pub qty_nano: u64,
}

/// A pack design. Immutable once created: a change means a new pack (new version).
#[account]
#[derive(InitSpace)]
pub struct Pack {
    pub authority: Pubkey,
    pub name: [u8; 24],
    pub version: u16,
    /// Price of one seat, in lamports.
    pub price_lamports: u64,
    pub item_count: u8,
    pub total_weight: u32,
    pub items: [PackItem; MAX_ITEMS],
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace, PartialEq, Eq, Debug)]
pub struct Reaction {
    pub who: Pubkey,
    pub emoji: u8,
}

pub mod dir {
    pub const NONE: u8 = 0;
    pub const UP: u8 = 1;
    pub const DOWN: u8 = 2;
    /// The seat has slammed, but what it chose stays in the battle's `Sealed` box until the bell.
    pub const SEALED: u8 = 3;
}

/// The one move each seat makes in the slam window: pick a card, call its price up or down.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace, PartialEq, Eq, Debug)]
pub struct Slam {
    /// Which of the seat's cards (round index).
    pub card: u8,
    /// `dir::NONE` until the seat slams.
    pub dir: u8,
    /// Oracle price when the card was slammed.
    pub price: i64,
}

pub mod status {
    /// Waiting for players.
    pub const OPEN: u8 = 0;
    /// All seats filled; ready to delegate and pull.
    pub const FULL: u8 = 1;
    /// Pulling rounds on the ER.
    pub const PULLING: u8 = 2;
    /// All pulls done; waiting for the market minute to open.
    pub const PULLED: u8 = 3;
    /// Market minute running until `bell_at`.
    pub const MARKET: u8 = 4;
    /// Bell rung, winners known; waiting for settlement on Solana.
    pub const DONE: u8 = 5;
    /// Paid out on Solana.
    pub const PAID: u8 = 6;
    /// Cancelled before filling, or voided after stalling; entries refunded.
    pub const CANCELLED: u8 = 7;
    /// Stalled on the ER and voided; waiting for refunds on Solana.
    pub const VOID: u8 = 8;
}

pub mod mode {
    pub const NORMAL: u8 = 0;
    /// Lowest total wins.
    pub const CRAZY: u8 = 1;
    /// Flag on top of the mode: slams stay hidden until the bell (Private Ephemeral Rollup).
    pub const SEALED: u8 = 2;
}

pub mod teams {
    pub const FREE_FOR_ALL: u8 = 0;
    /// Seats 0+1 vs seats 2+3.
    pub const TWO_V_TWO: u8 = 1;
}

#[account]
#[derive(InitSpace)]
pub struct Battle {
    pub seed: u64,
    pub creator: Pubkey,
    pub pack: Pubkey,
    pub pack_version: u16,
    pub entry_lamports: u64,
    pub mode: u8,
    pub teams: u8,
    pub seat_count: u8,
    pub rounds: u8,
    pub joined: u8,
    pub status: u8,
    /// Seat owners. A bot seat is owned (and paid for) by the creator.
    pub seats: [Pubkey; MAX_SEATS],
    pub is_bot: [bool; MAX_SEATS],
    /// Snapshot of the pack's odds at creation: they cannot change mid-battle.
    pub item_count: u8,
    pub total_weight: u32,
    pub items: [PackItem; MAX_ITEMS],
    /// pulls[seat][round] = item index, NO_PULL if not drawn yet.
    pub pulls: [[u8; MAX_ROUNDS]; MAX_SEATS],
    /// Completed rounds.
    pub round: u8,
    /// 0 = no request in flight, otherwise the round number + 1 being drawn.
    pub vrf_pending: u8,
    pub vrf_nonce: u8,
    pub vrf_requested_at: i64,
    /// Last VRF output per round (for the verify page).
    pub randomness: [[u8; 32]; MAX_ROUNDS],
    pub next_at: i64,
    pub bell_at: i64,
    /// Prices per pack item asset at the start of the market minute and at the bell.
    pub open_prices: [i64; MAX_ITEMS],
    pub bell_prices: [i64; MAX_ITEMS],
    /// Final value per seat, in micro-USD.
    pub values: [u64; MAX_SEATS],
    /// Bit i set = seat i shares the pot.
    pub winner_mask: u8,
    pub reactions: [Reaction; MAX_REACTIONS],
    pub reaction_seq: u32,
    pub created_at: i64,
    /// Last time the battle moved forward on the ER (for the abandon timeout).
    pub last_progress_at: i64,
    pub bump: u8,
    pub vault_bump: u8,
    /// One slam per seat.
    pub slams: [Slam; MAX_SEATS],
    /// Optional session key per seat. It can slam for the seat and nothing else: entries,
    /// refunds and winnings only ever move to and from the seat owner.
    pub sessions: [Pubkey; MAX_SEATS],
}

impl Battle {
    pub fn is_sealed(&self) -> bool {
        self.mode & mode::SEALED != 0
    }
    /// The mode without the sealed flag: `mode::NORMAL` or `mode::CRAZY`.
    pub fn base_mode(&self) -> u8 {
        self.mode & !mode::SEALED
    }
}

/// The box that keeps every slam of a sealed battle until the bell. On the Private Ephemeral
/// Rollup its permission is private with no members: nobody can read it, the players included.
#[account]
#[derive(InitSpace)]
pub struct Sealed {
    pub battle: Pubkey,
    /// What each player slammed.
    pub slams: [Slam; MAX_SEATS],
    /// Second half of the last VRF output. It decides the bots' slams, so it stays here too.
    pub secret: [u8; 16],
    pub bump: u8,
}

/// Holds every entry. Lives on Solana and is never delegated.
#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub battle: Pubkey,
    pub bump: u8,
}
