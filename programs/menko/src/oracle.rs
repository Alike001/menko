//! Reads MagicBlock Pricing Oracle feeds (Pyth Lazer republished on the ER).
//!
//! Rules from MagicBlock's own guidance:
//! - read on the ER only (the Solana copies are delegated and stale)
//! - check the account key and the owner `PriCems…`, then decode the PriceUpdateV2 layout
//! - the stored exponent is wrong (+8): take it from the feed list (our `ASSETS` table)
//! - require posted_slot > 0, a positive price, and a fresh publish time
use anchor_lang::prelude::*;

use crate::error::MenkoError;

pub const ORACLE_PROGRAM_ID: Pubkey = pubkey!("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");

pub struct Asset {
    pub symbol: [u8; 6],
    pub feed: Pubkey,
    /// Decimal places of the price (from pyth_lazer_list.json, never from the account).
    pub expo: u32,
}

pub const ASSETS: [Asset; 13] = [
    Asset { symbol: *b"SOL   ", feed: pubkey!("ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu"), expo: 8 },
    Asset { symbol: *b"BTC   ", feed: pubkey!("71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr"), expo: 8 },
    Asset { symbol: *b"ETH   ", feed: pubkey!("5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG"), expo: 8 },
    Asset { symbol: *b"JUP   ", feed: pubkey!("G2kZYbT2e2qig54RH8FY6G5ihq1QsxTZsNVuAZMV7AW2"), expo: 8 },
    Asset { symbol: *b"BONK  ", feed: pubkey!("4WWpu2fva3uZjmZS95fezYFfoydmYi3PU7ApnqG9cYss"), expo: 10 },
    Asset { symbol: *b"WIF   ", feed: pubkey!("Cy6KSY9DCcJ5HiKL3H4ir6XiSC1PczCCJj7LEe9Y8A7x"), expo: 8 },
    Asset { symbol: *b"PENGU ", feed: pubkey!("4guYu7di8tSfFgt7hWntxr2v4ZJLf6yp4X8Dq7ECEbqW"), expo: 8 },
    Asset { symbol: *b"HYPE  ", feed: pubkey!("CxEkVoCUwSAprvAhdWRPH63JeioQVNDtyZYEMRXuLu6x"), expo: 8 },
    Asset { symbol: *b"TRUMP ", feed: pubkey!("C2UFtZHYkcNR6a1Z7chMd82UwYDZZN2SNVhSFoiksCKZ"), expo: 8 },
    Asset { symbol: *b"JTO   ", feed: pubkey!("G27CrnbG37qfRH15eaXbPtNQ48VagMttoJQBarpRK5nc"), expo: 8 },
    Asset { symbol: *b"RAY   ", feed: pubkey!("uXugBZDXUvFnBYF5Yizrf8TqfxsgnKBXWEEDZRC3ZtY"), expo: 8 },
    Asset { symbol: *b"PYTH  ", feed: pubkey!("8s2NFDX4KSoFPndkajFmWAjGhG7hhH1qnkLu4EMZqzHF"), expo: 8 },
    Asset { symbol: *b"POPCAT", feed: pubkey!("AuiyyRtjbTfrnoALr48n8yzXTNYN96Q2Rrh9bBirLHdc"), expo: 8 },
];

#[derive(AnchorDeserialize)]
enum VerificationLevel {
    #[allow(dead_code)]
    Partial { num_signatures: u8 },
    Full,
}

#[derive(AnchorDeserialize)]
struct PriceFeedMessage {
    feed_id: [u8; 32],
    price: i64,
    _conf: u64,
    _exponent: i32,
    publish_time: i64,
    _prev_publish_time: i64,
    _ema_price: i64,
    _ema_conf: u64,
}

/// Mirrors Pyth's `PriceUpdateV2` field layout (what MagicBlock's `PriceUpdateV3` stores).
#[derive(AnchorDeserialize)]
struct PriceUpdate {
    _write_authority: Pubkey,
    _verification_level: VerificationLevel,
    price_message: PriceFeedMessage,
    posted_slot: u64,
}

/// Returns the raw price (scaled by 10^ASSETS[asset].expo) after all safety checks.
pub fn read_price(asset: u8, feed: &AccountInfo, now: i64) -> Result<i64> {
    let a = ASSETS.get(asset as usize).ok_or(MenkoError::UnknownAsset)?;
    require_keys_eq!(feed.key(), a.feed, MenkoError::WrongPriceFeed);
    require_keys_eq!(*feed.owner, ORACLE_PROGRAM_ID, MenkoError::WrongPriceFeed);
    let data = feed.try_borrow_data()?;
    require!(data.len() > 8, MenkoError::BadPriceData);
    let mut slice: &[u8] = &data[8..];
    let update = PriceUpdate::deserialize(&mut slice).map_err(|_| MenkoError::BadPriceData)?;
    let msg = update.price_message;
    require!(msg.feed_id == a.feed.to_bytes(), MenkoError::WrongPriceFeed);
    require!(update.posted_slot > 0, MenkoError::BadPriceData);
    require!(msg.price > 0, MenkoError::BadPriceData);
    require!(
        now.saturating_sub(msg.publish_time) <= MAX_PRICE_AGE_SECS_ORACLE,
        MenkoError::StalePrice
    );
    Ok(msg.price)
}

const MAX_PRICE_AGE_SECS_ORACLE: i64 = crate::state::MAX_PRICE_AGE_SECS;

/// Value of `qty_nano` units at `price` (scaled by 10^expo), in micro-USD.
pub fn value_micro_usd(asset: u8, qty_nano: u64, price: i64) -> Result<u64> {
    let a = ASSETS.get(asset as usize).ok_or(MenkoError::UnknownAsset)?;
    // qty_nano * price / 1e9 / 10^expo * 1e6  ==  qty_nano * price / (1e3 * 10^expo)
    let denom: u128 = 1_000u128
        .checked_mul(10u128.checked_pow(a.expo).ok_or(MenkoError::MathOverflow)?)
        .ok_or(MenkoError::MathOverflow)?;
    let v = (qty_nano as u128)
        .checked_mul(price as u128)
        .ok_or(MenkoError::MathOverflow)?
        / denom;
    u64::try_from(v).map_err(|_| MenkoError::MathOverflow.into())
}
